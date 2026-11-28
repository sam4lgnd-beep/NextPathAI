
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from backend.auth import get_current_student
from backend.database import engine


router = APIRouter(
    prefix="/api/interests",
    tags=["Interest Analysis"],
)

EXPECTED_QUESTIONS = 24

EXPECTED_CATEGORIES = {
    "Technology and Computing",
    "Science and Research",
    "Healthcare and Life Sciences",
    "Business, Commerce and Finance",
    "Languages and Literature",
    "History, Economics and Social Sciences",
    "Psychology and Human Behaviour",
    "Islamic Studies and Arabic",
    "Christian Studies and Theology",
    "Creative Arts, Media and Design",
    "Social Work, Education and Public Service",
    "Tourism, Hospitality, Agriculture and Environment",
}


class SaveAnswerRequest(BaseModel):
    question_id: int = Field(gt=0)
    response_value: int = Field(ge=1, le=5)


def get_assessment_data(connection, assessment_id: int, student_id: int):
    assessment = connection.execute(
        text("""
            SELECT
                assessment_id,
                assessment_status,
                interest_score,
                aptitude_score,
                interest_completed,
                aptitude_completed
            FROM student_assessments
            WHERE assessment_id = :assessment_id
              AND student_id = :student_id
        """),
        {
            "assessment_id": assessment_id,
            "student_id": student_id,
        },
    ).mappings().first()

    if not assessment:
        raise HTTPException(
            status_code=404,
            detail="Assessment not found.",
        )

    questions = connection.execute(
        text("""
            SELECT
                question_id,
                interest_category,
                question_text,
                display_order
            FROM interest_questions
            WHERE is_active = TRUE
            ORDER BY display_order, question_id
        """)
    ).mappings().all()

    if len(questions) != EXPECTED_QUESTIONS:
        raise HTTPException(
            status_code=503,
            detail="The interest question bank must contain 24 active questions.",
        )

    category_counts = defaultdict(int)

    for question in questions:
        category_counts[question["interest_category"]] += 1

    if (
        set(category_counts.keys()) != EXPECTED_CATEGORIES
        or any(count != 2 for count in category_counts.values())
    ):
        raise HTTPException(
            status_code=503,
            detail="Each interest category must contain exactly two active questions.",
        )

    responses = connection.execute(
        text("""
            SELECT question_id, response_value
            FROM interest_responses
            WHERE assessment_id = :assessment_id
        """),
        {"assessment_id": assessment_id},
    ).mappings().all()

    answer_map = {
        row["question_id"]: row["response_value"]
        for row in responses
    }

    return {
        "assessment_id": assessment["assessment_id"],
        "assessment_status": assessment["assessment_status"],
        "interest_completed": assessment["interest_completed"],
        "aptitude_completed": assessment["aptitude_completed"],
        "interest_score": assessment["interest_score"],
        "aptitude_score": assessment["aptitude_score"],
        "total_questions": len(questions),
        "answered_questions": len(answer_map),
        "questions": [
            {
                "question_id": question["question_id"],
                "interest_category": question["interest_category"],
                "question_text": question["question_text"],
                "display_order": question["display_order"],
                "response_value": answer_map.get(question["question_id"]),
            }
            for question in questions
        ],
    }


# --------------------------------------------------
# START OR RESUME INTEREST ASSESSMENT
# --------------------------------------------------

@router.post("/start")
def start_interest_assessment(
    student: dict = Depends(get_current_student),
):
    student_id = student["student_id"]

    try:
        with engine.begin() as connection:

            existing = connection.execute(
                text("""
                    SELECT assessment_id
                    FROM student_assessments
                    WHERE student_id = :student_id
                      AND assessment_status = 'in_progress'
                    ORDER BY started_at DESC
                    LIMIT 1
                    FOR UPDATE
                """),
                {"student_id": student_id},
            ).mappings().first()

            if existing:
                assessment_id = existing["assessment_id"]

            else:
                new_assessment = connection.execute(
                    text("""
                        INSERT INTO student_assessments (
                            student_id,
                            assessment_status,
                            started_at,
                            created_at,
                            duration_minutes,
                            aptitude_completed,
                            interest_completed
                        )
                        VALUES (
                            :student_id,
                            'in_progress',
                            NOW(),
                            NOW(),
                            20,
                            FALSE,
                            FALSE
                        )
                        RETURNING assessment_id
                    """),
                    {"student_id": student_id},
                ).mappings().one()

                assessment_id = new_assessment["assessment_id"]

            return get_assessment_data(
                connection,
                assessment_id,
                student_id,
            )

    except HTTPException:
        raise

    except Exception as exc:
        print("INTEREST START ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to start the interest assessment.",
        )


# --------------------------------------------------
# RETRIEVE INTEREST ASSESSMENT
# --------------------------------------------------

@router.get("/{assessment_id}")
def get_interest_assessment(
    assessment_id: int,
    student: dict = Depends(get_current_student),
):
    try:
        with engine.connect() as connection:
            return get_assessment_data(
                connection,
                assessment_id,
                student["student_id"],
            )

    except HTTPException:
        raise

    except Exception as exc:
        print("INTEREST RETRIEVE ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve the interest assessment.",
        )


# --------------------------------------------------
# SAVE OR UPDATE INTEREST ANSWER
# --------------------------------------------------

@router.put("/{assessment_id}/answer")
def save_interest_answer(
    assessment_id: int,
    request: SaveAnswerRequest,
    student: dict = Depends(get_current_student),
):
    student_id = student["student_id"]

    try:
        with engine.begin() as connection:

            assessment = connection.execute(
                text("""
                    SELECT
                        assessment_id,
                        assessment_status,
                        interest_completed
                    FROM student_assessments
                    WHERE assessment_id = :assessment_id
                      AND student_id = :student_id
                    FOR UPDATE
                """),
                {
                    "assessment_id": assessment_id,
                    "student_id": student_id,
                },
            ).mappings().first()

            if not assessment:
                raise HTTPException(
                    status_code=404,
                    detail="Assessment not found.",
                )

            if assessment["assessment_status"] != "in_progress":
                raise HTTPException(
                    status_code=409,
                    detail="This assessment is no longer active.",
                )

            if assessment["interest_completed"]:
                raise HTTPException(
                    status_code=409,
                    detail="Interest assessment has already been completed.",
                )

            question = connection.execute(
                text("""
                    SELECT question_id
                    FROM interest_questions
                    WHERE question_id = :question_id
                      AND is_active = TRUE
                """),
                {"question_id": request.question_id},
            ).first()

            if not question:
                raise HTTPException(
                    status_code=404,
                    detail="Active interest question not found.",
                )

            connection.execute(
                text("""
                    INSERT INTO interest_responses (
                        assessment_id,
                        question_id,
                        response_value
                    )
                    VALUES (
                        :assessment_id,
                        :question_id,
                        :response_value
                    )
                    ON CONFLICT (assessment_id, question_id)
                    DO UPDATE SET
                        response_value = EXCLUDED.response_value,
                        answered_at = NOW()
                """),
                {
                    "assessment_id": assessment_id,
                    "question_id": request.question_id,
                    "response_value": request.response_value,
                },
            )

            answered_count = connection.execute(
                text("""
                    SELECT COUNT(*)
                    FROM interest_responses
                    WHERE assessment_id = :assessment_id
                """),
                {"assessment_id": assessment_id},
            ).scalar_one()

            return {
                "message": "Interest response saved successfully.",
                "question_id": request.question_id,
                "response_value": request.response_value,
                "answered_questions": answered_count,
                "saved": True,
            }

    except HTTPException:
        raise

    except Exception as exc:
        print("INTEREST ANSWER ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to save the interest response.",
        )


# --------------------------------------------------
# CALCULATE CATEGORY SCORES AND COMPLETE INTEREST
# --------------------------------------------------

@router.post("/{assessment_id}/submit")
def submit_interest_assessment(
    assessment_id: int,
    student: dict = Depends(get_current_student),
):
    student_id = student["student_id"]

    try:
        with engine.begin() as connection:

            assessment = connection.execute(
                text("""
                    SELECT
                        assessment_id,
                        assessment_status,
                        aptitude_completed,
                        interest_completed
                    FROM student_assessments
                    WHERE assessment_id = :assessment_id
                      AND student_id = :student_id
                    FOR UPDATE
                """),
                {
                    "assessment_id": assessment_id,
                    "student_id": student_id,
                },
            ).mappings().first()

            if not assessment:
                raise HTTPException(
                    status_code=404,
                    detail="Assessment not found.",
                )

            if assessment["assessment_status"] != "in_progress":
                raise HTTPException(
                    status_code=409,
                    detail="This assessment is no longer active.",
                )

            if assessment["interest_completed"]:
                raise HTTPException(
                    status_code=409,
                    detail="Interest assessment has already been submitted.",
                )

            rows = connection.execute(
                text("""
                    SELECT
                        q.question_id,
                        q.interest_category,
                        r.response_value
                    FROM interest_questions q
                    LEFT JOIN interest_responses r
                        ON r.question_id = q.question_id
                        AND r.assessment_id = :assessment_id
                    WHERE q.is_active = TRUE
                    ORDER BY q.display_order, q.question_id
                """),
                {"assessment_id": assessment_id},
            ).mappings().all()

            total_questions = len(rows)

            if total_questions != EXPECTED_QUESTIONS:
                raise HTTPException(
                    status_code=503,
                    detail="The interest question bank is incomplete.",
                )

            answered_questions = sum(
                1 for row in rows
                if row["response_value"] is not None
            )

            unanswered = [
                row["question_id"]
                for row in rows
                if row["response_value"] is None
            ]

            if unanswered:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Please answer all {EXPECTED_QUESTIONS} questions. "
                        f"{len(unanswered)} question(s) remain unanswered."
                    ),
                )

            category_values = defaultdict(list)
            all_responses = []

            for row in rows:
                response_value = row["response_value"]

                category_values[row["interest_category"]].append(
                    response_value
                )

                all_responses.append(response_value)

            if (
                set(category_values.keys()) != EXPECTED_CATEGORIES
                or any(
                    len(values) != 2
                    for values in category_values.values()
                )
            ):
                raise HTTPException(
                    status_code=503,
                    detail="Interest question categories are invalid.",
                )

            # Calculate each category score.
            # Response scale: 1 to 5.
            # Normalized score: 0% to 100%.

            category_scores = {}

            for category, values in category_values.items():
                average = sum(values) / len(values)

                score = ((average - 1) / 4) * 100

                category_scores[category] = round(score, 2)

            # Calculate the overall score using all 24 answers.
            # This represents average interest strength,
            # NOT the percentage of questions answered.

            overall_average = (
                sum(all_responses) / total_questions
            )

            overall_score = round(
                ((overall_average - 1) / 4) * 100,
                2,
            )

            final_status = (
                "completed"
                if assessment["aptitude_completed"]
                else "in_progress"
            )

            connection.execute(
                text("""
                    UPDATE student_assessments
                    SET
                        interest_score = :interest_score,
                        interest_completed = TRUE,
                        assessment_status = :assessment_status,
                        submitted_at = CASE
                            WHEN :is_completed = TRUE
                            THEN NOW()
                            ELSE NULL
                        END,
                        completed_at = CASE
                            WHEN :is_completed = TRUE
                            THEN NOW()
                            ELSE NULL
                        END
                    WHERE assessment_id = :assessment_id
                      AND student_id = :student_id
                      AND interest_completed = FALSE
                """),
                {
                    "interest_score": overall_score,
                    "assessment_status": final_status,
                    "is_completed": final_status == "completed",
                    "assessment_id": assessment_id,
                    "student_id": student_id,
                },
            )

            return {
                "message": (
                    "Both assessment sections are completed. "
                    "Course recommendations can now be generated."
                    if final_status == "completed"
                    else (
                        "Interest Analysis completed successfully. "
                        "Please complete the Aptitude Assessment "
                        "to unlock course recommendations."
                    )
                ),
                "assessment_id": assessment_id,
                "assessment_status": final_status,
                "interest_completed": True,
                "aptitude_completed": assessment["aptitude_completed"],
                "overall_interest_score": overall_score,
                "total_questions": total_questions,
                "answered_questions": answered_questions,
                "category_scores": category_scores,
            }

    except HTTPException:
        raise

    except Exception as exc:
        print("INTEREST SUBMISSION ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to submit the interest assessment.",
        )
