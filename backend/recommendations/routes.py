from collections import defaultdict
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from backend.auth import get_current_student
from backend.database import engine


router = APIRouter(
    prefix="/api/recommendations",
    tags=["Course Recommendations"],
)


# ---------------------------------------------------------
# Helpers
# ---------------------------------------------------------

def round_score(value: float | None) -> float | None:
    if value is None:
        return None
    return round(float(value), 2)


def weighted_average(
    category_scores: dict[str, float],
    mappings: list[dict[str, Any]],
) -> float | None:
    """
    Calculate a weighted average using only categories that:
    1. Have a score from the student's assessment.
    2. Have a mapping for the course.
    """

    numerator = 0.0
    denominator = 0.0

    for mapping in mappings:
        category = mapping["category"]
        weight = float(mapping["weight"])

        if category not in category_scores or weight <= 0:
            continue

        numerator += category_scores[category] * weight
        denominator += weight

    if denominator == 0:
        return None

    return numerator / denominator


def get_latest_completed_assessment(connection, student_id: int):
    result = connection.execute(
        text(
            """
            SELECT
                assessment_id,
                interest_score,
                aptitude_score,
                academic_score,
                completed_at
            FROM student_assessments
            WHERE student_id = :student_id
              AND assessment_status = 'completed'
              AND interest_completed = TRUE
              AND aptitude_completed = TRUE
            ORDER BY completed_at DESC NULLS LAST, assessment_id DESC
            LIMIT 1
            """
        ),
        {"student_id": student_id},
    ).mappings().first()

    return dict(result) if result else None


def get_interest_category_scores(connection, assessment_id: int):
    rows = connection.execute(
        text(
            """
            SELECT
                q.interest_category AS category,
                COUNT(r.response_id) AS answered_count,
                AVG(r.response_value) AS average_response
            FROM interest_questions q
            JOIN interest_responses r
                ON r.question_id = q.question_id
            WHERE r.assessment_id = :assessment_id
              AND q.is_active = TRUE
            GROUP BY q.interest_category
            """
        ),
        {"assessment_id": assessment_id},
    ).mappings().all()

    scores = {}

    for row in rows:
        average = float(row["average_response"])

        # Convert the 1–5 response scale into a 0–100 score.
        scores[row["category"]] = round(
            ((average - 1) / 4) * 100,
            2,
        )

    return scores


def get_aptitude_category_scores(connection, assessment_id: int):
    rows = connection.execute(
        text(
            """
            SELECT
                q.aptitude_category AS category,
                COUNT(r.response_id) AS answered_count,
                COALESCE(SUM(r.marks_awarded), 0) AS marks_awarded,
                COALESCE(SUM(q.marks), 0) AS maximum_marks
            FROM aptitude_questions q
            JOIN aptitude_responses r
                ON r.question_id = q.question_id
            WHERE r.assessment_id = :assessment_id
              AND q.is_active = TRUE
            GROUP BY q.aptitude_category
            """
        ),
        {"assessment_id": assessment_id},
    ).mappings().all()

    scores = {}

    for row in rows:
        maximum = float(row["maximum_marks"])

        if maximum <= 0:
            continue

        scores[row["category"]] = round(
            (float(row["marks_awarded"]) / maximum) * 100,
            2,
        )

    return scores


def get_course_mappings(connection):
    interest_rows = connection.execute(
        text(
            """
            SELECT
                course_id,
                interest_category,
                relevance_weight,
                verification_status
            FROM course_interest_mappings
            """
        )
    ).mappings().all()

    aptitude_rows = connection.execute(
        text(
            """
            SELECT
                course_id,
                aptitude_category,
                relevance_weight,
                verification_status
            FROM course_aptitude_mappings
            """
        )
    ).mappings().all()

    interest_mappings = defaultdict(list)
    aptitude_mappings = defaultdict(list)

    for row in interest_rows:
        interest_mappings[row["course_id"]].append(
            {
                "category": row["interest_category"],
                "weight": row["relevance_weight"],
                "verification_status": row["verification_status"],
            }
        )

    for row in aptitude_rows:
        aptitude_mappings[row["course_id"]].append(
            {
                "category": row["aptitude_category"],
                "weight": row["relevance_weight"],
                "verification_status": row["verification_status"],
            }
        )

    return interest_mappings, aptitude_mappings


def get_active_courses(connection):
    rows = connection.execute(
        text(
            """
            SELECT
                course_id,
                course_name,
                degree_type,
                field_of_study,
                education_level_id,
                duration_years,
                description
            FROM courses
            WHERE is_active = TRUE
            ORDER BY course_name
            """
        )
    ).mappings().all()

    return [dict(row) for row in rows]


def get_course_offerings(connection, course_id: int):
    rows = connection.execute(
        text(
            """
            SELECT
                o.offering_id,
                o.qualification_title,
                o.specialization,
                o.campus_name,
                o.academic_year,
                o.intake,
                COALESCE(o.management_type, i.management_type)
                    AS management_type,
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
            FROM course_offerings o
            JOIN institutions i
                ON i.institution_id = o.institution_id
            LEFT JOIN universities u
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
            LIMIT 3
            """
        ),
        {"course_id": course_id},
    ).mappings().all()

    return [dict(row) for row in rows]



def get_saved_recommendations(connection, assessment_id: int):
    rows = connection.execute(
        text(
            """
            WITH ranked_recommendations AS (
                SELECT
                    r.recommendation_id,
                    r.assessment_id,
                    r.course_id,
                    r.interest_match_score,
                    r.aptitude_match_score,
                    r.academic_match_score,
                    r.overall_match_score,
                    ROW_NUMBER() OVER (
                        PARTITION BY c.education_level_id
                        ORDER BY
                            r.overall_match_score DESC,
                            r.course_id ASC
                    ) AS rank_position,
                    r.eligibility_status,
                    r.recommendation_explanation,
                    r.is_provisional,
                    r.created_at,
                    c.course_name,
                    c.degree_type,
                    c.field_of_study,
                    c.education_level_id,
                    c.duration_years
                FROM assessment_course_recommendations r
                JOIN courses c
                    ON c.course_id = r.course_id
                WHERE r.assessment_id = :assessment_id
                  AND c.education_level_id IN (3, 4)
            )
            SELECT *
            FROM ranked_recommendations
            WHERE rank_position <= 10
            ORDER BY education_level_id, rank_position
            """
        ),
        {"assessment_id": assessment_id},
    ).mappings().all()

    recommendations = []

    for row in rows:
        item = dict(row)
        item["college_offerings"] = get_course_offerings(
            connection,
            item["course_id"],
        )
        recommendations.append(item)

    return recommendations



# ---------------------------------------------------------
# Generate recommendations
# ---------------------------------------------------------

@router.post("/generate")
def generate_recommendations(
    current_student: dict = Depends(get_current_student),
):
    student_id = current_student["student_id"]

    with engine.begin() as connection:

        assessment = get_latest_completed_assessment(
            connection,
            student_id,
        )

        if not assessment:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Complete both the interest and aptitude "
                    "assessments before generating recommendations."
                ),
            )

        assessment_id = assessment["assessment_id"]

        interest_scores = get_interest_category_scores(
            connection,
            assessment_id,
        )

        aptitude_scores = get_aptitude_category_scores(
            connection,
            assessment_id,
        )

        if not interest_scores:
            raise HTTPException(
                status_code=400,
                detail="No completed interest responses were found.",
            )

        if not aptitude_scores:
            raise HTTPException(
                status_code=400,
                detail="No completed aptitude responses were found.",
            )

        interest_mappings, aptitude_mappings = get_course_mappings(
            connection
        )

        courses = get_active_courses(connection)

        if not courses:
            raise HTTPException(
                status_code=404,
                detail="No active courses are available.",
            )

        # Identify interest categories without any course mapping.
        all_mapped_interest_categories = {
            mapping["category"]
            for mappings in interest_mappings.values()
            for mapping in mappings
        }

        unmapped_interest_categories = sorted(
            category
            for category in interest_scores
            if category not in all_mapped_interest_categories
        )

        candidates = []

        for course in courses:
            course_id = course["course_id"]

            course_interest_mappings = interest_mappings.get(
                course_id,
                [],
            )

            course_aptitude_mappings = aptitude_mappings.get(
                course_id,
                [],
            )

            interest_match = weighted_average(
                interest_scores,
                course_interest_mappings,
            )

            aptitude_match = weighted_average(
                aptitude_scores,
                course_aptitude_mappings,
            )

            # Ignore courses with no usable assessment mappings.
            available_scores = [
                score
                for score in (interest_match, aptitude_match)
                if score is not None
            ]

            if not available_scores:
                continue

            # Equal contribution from available dimensions.
            # Academic eligibility is deliberately not inferred.
            overall_match = sum(available_scores) / len(available_scores)

            all_course_mappings = (
                course_interest_mappings + course_aptitude_mappings
            )

            has_pending_mapping = any(
                str(mapping["verification_status"]).lower() != "verified"
                for mapping in all_course_mappings
            )

            explanation_parts = []

            if interest_match is not None:
                explanation_parts.append(
                    f"Interest match: {interest_match:.2f}%"
                )

            if aptitude_match is not None:
                explanation_parts.append(
                    f"Aptitude match: {aptitude_match:.2f}%"
                )

            explanation_parts.append(
                "Academic eligibility has not been verified because "
                "education records and subject marks are unavailable."
            )

            if has_pending_mapping:
                explanation_parts.append(
                    "Course mappings are pending verification; "
                    "this recommendation is provisional."
                )

            candidates.append(
                {
                    "course": course,
                    "interest_match": round_score(interest_match),
                    "aptitude_match": round_score(aptitude_match),
                    "overall_match": round_score(overall_match),
                    "is_provisional": True,
                    "explanation": " ".join(explanation_parts),
                }
            )

        if not candidates:
            raise HTTPException(
                status_code=404,
                detail=(
                    "No courses could be matched using the available "
                    "interest and aptitude mappings."
                ),
            )

        candidates.sort(
            key=lambda item: item["overall_match"],
            reverse=True,
        )

        # Save the ranked recommendations.
        for rank, candidate in enumerate(candidates, start=1):
            course_id = candidate["course"]["course_id"]

            connection.execute(
                text(
                    """
                    INSERT INTO assessment_course_recommendations (
                        assessment_id,
                        course_id,
                        interest_match_score,
                        aptitude_match_score,
                        academic_match_score,
                        overall_match_score,
                        rank_position,
                        eligibility_status,
                        recommendation_explanation,
                        is_provisional
                    )
                    VALUES (
                        :assessment_id,
                        :course_id,
                        :interest_match_score,
                        :aptitude_match_score,
                        NULL,
                        :overall_match_score,
                        :rank_position,
                        'not_verified',
                        :recommendation_explanation,
                        TRUE
                    )
                    ON CONFLICT (assessment_id, course_id)
                    DO UPDATE SET
                        interest_match_score = EXCLUDED.interest_match_score,
                        aptitude_match_score = EXCLUDED.aptitude_match_score,
                        academic_match_score = NULL,
                        overall_match_score = EXCLUDED.overall_match_score,
                        rank_position = EXCLUDED.rank_position,
                        eligibility_status = 'not_verified',
                        recommendation_explanation =
                            EXCLUDED.recommendation_explanation,
                        is_provisional = TRUE
                    """
                ),
                {
                    "assessment_id": assessment_id,
                    "course_id": course_id,
                    "interest_match_score": candidate["interest_match"],
                    "aptitude_match_score": candidate["aptitude_match"],
                    "overall_match_score": candidate["overall_match"],
                    "rank_position": rank,
                    "recommendation_explanation": candidate["explanation"],
                },
            )

        recommendations = get_saved_recommendations(
            connection,
            assessment_id,
        )

        return {
            "message": "Course recommendations generated successfully.",
            "assessment_id": assessment_id,
            "student_id": student_id,
            "total_recommendations": len(recommendations),
            "assessment_scores": {
                "interest_overall": assessment["interest_score"],
                "aptitude_overall": assessment["aptitude_score"],
            },
            "interest_category_scores": interest_scores,
            "aptitude_category_scores": aptitude_scores,
            "unmapped_interest_categories": unmapped_interest_categories,
            "academic_eligibility": "not_verified",
            "recommendations_are_provisional": True,
            "recommendations": recommendations,
        }


# ---------------------------------------------------------
# Get the student's latest saved recommendations
# ---------------------------------------------------------

@router.get("/")
def get_recommendations(
    current_student: dict = Depends(get_current_student),
):
    student_id = current_student["student_id"]

    with engine.connect() as connection:

        assessment = get_latest_completed_assessment(
            connection,
            student_id,
        )

        if not assessment:
            raise HTTPException(
                status_code=404,
                detail="No completed assessment was found.",
            )

        recommendations = get_saved_recommendations(
            connection,
            assessment["assessment_id"],
        )

        return {
            "assessment_id": assessment["assessment_id"],
            "total_recommendations": len(recommendations),
            "academic_eligibility": "not_verified",
            "recommendations_are_provisional": True,
            "recommendations": recommendations,
        }