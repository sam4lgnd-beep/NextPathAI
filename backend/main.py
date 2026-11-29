import os
from collections import defaultdict

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.database import test_connection, engine
from backend.auth import router as auth_router, get_current_student
from backend.aptitude.routes import router as aptitude_router
from backend.aptitude.scoring import calculate_aptitude_scores
from backend.interests.routes import (
    router as interests_router,
    get_assessment_data as get_interest_assessment_data,
)
from backend.recommendations.routes import router as recommendations_router

app = FastAPI(
    title="NEXT PATH AI",
    description="Kerala Student Career Guidance Platform",
    version="1.0.0",
)


# --------------------------------------------------
# CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:5176",
        "http://127.0.0.1:5176",
        *[
            origin.strip().rstrip("/")
            for origin in os.getenv("FRONTEND_URL", "").split(",")
            if origin.strip()
        ],
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# ROUTERS
# --------------------------------------------------

app.include_router(auth_router)
app.include_router(aptitude_router)
app.include_router(interests_router)
app.include_router(recommendations_router)


# --------------------------------------------------
# RESTORE LATEST STUDENT ASSESSMENT AFTER LOGIN
# --------------------------------------------------

@app.get("/api/assessments/latest")
def get_latest_student_assessment(
    student: dict = Depends(get_current_student),
):
    """Return the authenticated student's latest usable assessment.

    This endpoint is read-only. It never creates or changes an assessment.
    """
    student_id = student["student_id"]

    try:
        with engine.connect() as connection:
            assessment = connection.execute(
                text("""
                    SELECT
                        assessment_id,
                        assessment_status,
                        started_at,
                        deadline_at,
                        duration_minutes,
                        submitted_at,
                        completed_at,
                        interest_score,
                        aptitude_score,
                        interest_completed,
                        aptitude_completed
                    FROM student_assessments
                    WHERE student_id = :student_id
                      AND assessment_status IN ('in_progress', 'completed')
                    ORDER BY
                        COALESCE(completed_at, submitted_at, started_at, created_at) DESC,
                        assessment_id DESC
                    LIMIT 1
                """),
                {"student_id": student_id},
            ).mappings().first()

            if not assessment:
                return {"has_assessment": False}

            assessment_id = assessment["assessment_id"]
            interest_completed = bool(assessment["interest_completed"])
            aptitude_completed = bool(assessment["aptitude_completed"])

            interest_payload = {
                "completed": interest_completed,
                "assessment": None,
                "result": None,
            }

            aptitude_payload = {
                "completed": aptitude_completed,
                "assessment": None,
                "result": None,
            }

            # Interest: restore the saved questionnaire when incomplete and
            # rebuild the category profile from database responses when done.
            interest_data = get_interest_assessment_data(
                connection,
                assessment_id,
                student_id,
            )

            if interest_completed:
                category_values = defaultdict(list)
                for question in interest_data["questions"]:
                    if question["response_value"] is not None:
                        category_values[question["interest_category"]].append(
                            question["response_value"]
                        )

                category_scores = {}
                for category, values in category_values.items():
                    average = sum(values) / len(values)
                    category_scores[category] = round(
                        ((average - 1) / 4) * 100,
                        2,
                    )

                interest_payload["result"] = {
                    "assessment_id": assessment_id,
                    "total_questions": interest_data["total_questions"],
                    "answered_questions": interest_data["answered_questions"],
                    "overall_interest_score": float(
                        assessment["interest_score"]
                        if assessment["interest_score"] is not None
                        else 0
                    ),
                    "category_scores": category_scores,
                }
            else:
                interest_payload["assessment"] = interest_data

            # Aptitude: use the same database-backed scorer as submission.
            if aptitude_completed:
                aptitude_scores = calculate_aptitude_scores(
                    connection,
                    assessment_id,
                    allow_completed=True,
                )
                aptitude_payload["result"] = aptitude_scores
            elif assessment["deadline_at"] is not None:
                # The aptitude timer is started only when the student enters
                # Aptitude Assessment. A NULL deadline means it has not begun.
                questions = connection.execute(
                    text("""
                        SELECT
                            q.question_id,
                            q.aptitude_category,
                            q.question_text,
                            q.option_a,
                            q.option_b,
                            q.option_c,
                            q.option_d,
                            q.marks,
                            q.display_order,
                            r.selected_option
                        FROM aptitude_questions q
                        LEFT JOIN aptitude_responses r
                            ON r.question_id = q.question_id
                            AND r.assessment_id = :assessment_id
                        WHERE q.is_active = TRUE
                        ORDER BY q.display_order
                    """),
                    {"assessment_id": assessment_id},
                ).mappings().all()

                remaining_seconds = 0
                if (
                    assessment["assessment_status"] == "in_progress"
                    and assessment["deadline_at"] is not None
                ):
                    database_now = connection.execute(
                        text("SELECT NOW()")
                    ).scalar()
                    remaining_seconds = max(
                        0,
                        int((assessment["deadline_at"] - database_now).total_seconds()),
                    )

                aptitude_payload["assessment"] = {
                    "assessment_id": assessment_id,
                    "assessment_status": assessment["assessment_status"],
                    "started_at": assessment["started_at"],
                    "deadline_at": assessment["deadline_at"],
                    "duration_minutes": assessment["duration_minutes"],
                    "remaining_seconds": remaining_seconds,
                    "total_questions": len(questions),
                    "answered_questions": sum(
                        1 for question in questions
                        if question["selected_option"] is not None
                    ),
                    "questions": [
                        {
                            "question_id": question["question_id"],
                            "aptitude_category": question["aptitude_category"],
                            "question_text": question["question_text"],
                            "options": {
                                "A": question["option_a"],
                                "B": question["option_b"],
                                "C": question["option_c"],
                                "D": question["option_d"],
                            },
                            "marks": question["marks"],
                            "display_order": question["display_order"],
                            "selected_option": question["selected_option"],
                        }
                        for question in questions
                    ],
                }

            return {
                "has_assessment": True,
                "assessment_id": assessment_id,
                "assessment_status": assessment["assessment_status"],
                "interest_completed": interest_completed,
                "aptitude_completed": aptitude_completed,
                "interest": interest_payload,
                "aptitude": aptitude_payload,
            }

    except HTTPException:
        raise
    except Exception as exc:
        print("LATEST ASSESSMENT RESTORE ERROR:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="Unable to restore the latest assessment.",
        )


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to NEXT PATH AI",
        "status": "running",
    }


# --------------------------------------------------
# HEALTH CHECK
# --------------------------------------------------

@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/health/database")
def database_health():
    try:
        database, username = test_connection()
        return {
            "status": "connected",
            "database": database,
            "username": username,
        }
    except Exception as exc:
        print("DATABASE HEALTH ERROR:", repr(exc))
        raise HTTPException(
            status_code=503,
            detail="Database connection failed",
        )


# --------------------------------------------------
# COURSE CATALOGUE API
# --------------------------------------------------

@app.get("/api/courses")
def get_courses(
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
):
    search_term = q.strip() if q and q.strip() else None
    pattern = f"%{search_term}%" if search_term else None

    sql = text("""
        SELECT
            c.course_id,
            c.course_name,
            c.degree_type,
            c.field_of_study,
            c.duration_years,
            COUNT(DISTINCT co.offering_id) AS total_offerings,
            COUNT(DISTINCT co.institution_id) AS institution_count,
            STRING_AGG(
                DISTINCT u.university_name,
                ', ' ORDER BY u.university_name
            ) AS universities,
            COUNT(*) FILTER (
                WHERE co.verification_status = 'pending'
            ) AS pending_offerings,
            COUNT(*) FILTER (
                WHERE co.verification_status = 'verified'
            ) AS verified_offerings
        FROM public.courses c
        JOIN public.course_offerings co
            ON co.course_id = c.course_id
        JOIN public.universities u
            ON u.university_id = co.university_id
        WHERE c.is_active = TRUE
          AND co.is_active = TRUE
          AND (
              CAST(:pattern AS TEXT) IS NULL
              OR c.course_name ILIKE CAST(:pattern AS TEXT)
              OR co.qualification_title ILIKE CAST(:pattern AS TEXT)
          )
        GROUP BY
            c.course_id,
            c.course_name,
            c.degree_type,
            c.field_of_study,
            c.duration_years
        ORDER BY c.course_name
        LIMIT :limit
    """)

    try:
        with engine.connect() as connection:
            result = connection.execute(
                sql,
                {"pattern": pattern, "limit": limit},
            )
            courses = [dict(row) for row in result.mappings().all()]

        return {
            "total_returned": len(courses),
            "search": search_term,
            "courses": courses,
        }
    except Exception as exc:
        print("COURSE API ERROR:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve courses",
        )


# --------------------------------------------------
# COURSE CATALOGUE: ALL INSTITUTIONS FOR ONE COURSE
# --------------------------------------------------

@app.get("/api/courses/{course_id}/offerings")
def get_all_course_offerings(course_id: int):
    try:
        with engine.connect() as connection:
            course = connection.execute(
                text("""
                    SELECT course_id, course_name
                    FROM public.courses
                    WHERE course_id = :course_id
                      AND is_active = TRUE
                """),
                {"course_id": course_id},
            ).mappings().first()

            if not course:
                raise HTTPException(
                    status_code=404,
                    detail="Course not found",
                )

            rows = connection.execute(
                text("""
                    SELECT
                        o.offering_id,
                        o.qualification_title,
                        o.specialization,
                        o.campus_name,
                        o.academic_year,
                        o.intake,
                        o.management_type,
                        o.approval_body,
                        o.approval_status,
                        o.verification_status,
                        o.source_url,
                        o.last_verified_at,
                        i.institution_id,
                        i.institution_name,
                        i.institution_type,
                        i.district,
                        i.state,
                        i.is_autonomous,
                        u.university_id,
                        u.university_name,
                        u.abbreviation AS university_abbreviation
                    FROM public.course_offerings o
                    JOIN public.institutions i
                        ON i.institution_id = o.institution_id
                    LEFT JOIN public.universities u
                        ON u.university_id = o.university_id
                    WHERE o.course_id = :course_id
                      AND o.is_active = TRUE
                    ORDER BY
                        CASE
                            WHEN o.verification_status = 'verified' THEN 0
                            ELSE 1
                        END,
                        o.last_verified_at DESC NULLS LAST,
                        i.institution_name
                """),
                {"course_id": course_id},
            ).mappings().all()

        offerings = [dict(row) for row in rows]

        return {
            "course_id": course["course_id"],
            "course_name": course["course_name"],
            "total_offerings": len(offerings),
            "offerings": offerings,
        }

    except HTTPException:
        raise
    except Exception as exc:
        print("COURSE OFFERINGS API ERROR:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve course institutions",
        )
