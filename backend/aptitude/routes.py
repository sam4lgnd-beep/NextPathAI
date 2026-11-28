
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from backend.auth import get_current_student
from backend.database import engine
from backend.aptitude.scoring import calculate_aptitude_scores


router = APIRouter(
    prefix="/api/aptitude",
    tags=["Aptitude Assessment"],
)

ASSESSMENT_DURATION_MINUTES = 20
EXPECTED_QUESTIONS = 20

EXPECTED_CATEGORIES = {
    "Analytical Problem-Solving",
    "Logical Reasoning",
    "Numerical Ability",
    "Verbal Ability",
}


class SaveAnswerRequest(BaseModel):
    question_id: int = Field(gt=0)
    selected_option: Literal["A", "B", "C", "D"]


# --------------------------------------------------
# START OR RESUME APTITUDE ASSESSMENT
# --------------------------------------------------

@router.post("/start")
def start_assessment(
    student: dict = Depends(get_current_student),
):
    student_id = student["student_id"]

    try:
        with engine.begin() as connection:

            existing = connection.execute(
                text("""
                    SELECT
                        assessment_id,
                        started_at,
                        deadline_at,
                        duration_minutes,
                        aptitude_completed
                    FROM student_assessments
                    WHERE student_id = :student_id
                      AND assessment_status = 'in_progress'
                    ORDER BY started_at DESC
                    LIMIT 1
                    FOR UPDATE
                """),
                {"student_id": student_id},
            ).mappings().first()

            if existing and existing["aptitude_completed"]:
                raise HTTPException(
                    status_code=409,
                    detail="Aptitude assessment has already been completed.",
                )

            if existing:

                assessment_id = existing["assessment_id"]
                started_at = existing["started_at"]
                duration = existing["duration_minutes"]

                # Interest-first workflow:
                # Start the aptitude timer only when aptitude begins.
                if existing["deadline_at"] is None:

                    deadline_at = connection.execute(
                        text("""
                            UPDATE student_assessments
                            SET deadline_at =
                                NOW() + make_interval(mins => duration_minutes)
                            WHERE assessment_id = :assessment_id
                            RETURNING deadline_at
                        """),
                        {"assessment_id": assessment_id},
                    ).scalar_one()

                else:

                    still_active = connection.execute(
                        text("SELECT :deadline_at > NOW()"),
                        {"deadline_at": existing["deadline_at"]},
                    ).scalar()

                    if still_active:
                        deadline_at = existing["deadline_at"]

                    else:
                        connection.execute(
                            text("""
                                UPDATE student_assessments
                                SET assessment_status = 'abandoned'
                                WHERE assessment_id = :assessment_id
                            """),
                            {"assessment_id": assessment_id},
                        )

                        existing = None

            # Create a new assessment if no active assessment exists.
            if not existing:

                question_rows = connection.execute(
                    text("""
                        SELECT
                            question_id,
                            aptitude_category,
                            question_text,
                            option_a,
                            option_b,
                            option_c,
                            option_d,
                            marks,
                            display_order
                        FROM aptitude_questions
                        WHERE is_active = TRUE
                        ORDER BY display_order
                    """)
                ).mappings().all()

                if len(question_rows) != EXPECTED_QUESTIONS:
                    raise HTTPException(
                        status_code=503,
                        detail="The aptitude question bank is not ready.",
                    )

                categories = {
                    row["aptitude_category"]
                    for row in question_rows
                }

                if categories != EXPECTED_CATEGORIES:
                    raise HTTPException(
                        status_code=503,
                        detail="The aptitude question categories are invalid.",
                    )

                category_counts = {}

                for row in question_rows:
                    category = row["aptitude_category"]

                    category_counts[category] = (
                        category_counts.get(category, 0) + 1
                    )

                if any(
                    count != 5
                    for count in category_counts.values()
                ):
                    raise HTTPException(
                        status_code=503,
                        detail="Each aptitude category must have five questions.",
                    )

                # assessment_id is GENERATED ALWAYS AS IDENTITY.
                new_assessment = connection.execute(
                    text("""
                        INSERT INTO student_assessments (
                            student_id,
                            assessment_status,
                            started_at,
                            created_at,
                            duration_minutes,
                            deadline_at,
                            aptitude_completed,
                            interest_completed
                        )
                        VALUES (
                            :student_id,
                            'in_progress',
                            NOW(),
                            NOW(),
                            :duration,
                            NOW() + make_interval(mins => :duration),
                            FALSE,
                            FALSE
                        )
                        RETURNING
                            assessment_id,
                            started_at,
                            deadline_at,
                            duration_minutes
                    """),
                    {
                        "student_id": student_id,
                        "duration": ASSESSMENT_DURATION_MINUTES,
                    },
                ).mappings().one()

                assessment_id = new_assessment["assessment_id"]
                started_at = new_assessment["started_at"]
                deadline_at = new_assessment["deadline_at"]
                duration = new_assessment["duration_minutes"]

                question_rows = [
                    {
                        **dict(row),
                        "selected_option": None,
                    }
                    for row in question_rows
                ]

            else:

                # Resume existing assessment and retrieve saved answers.
                question_rows = connection.execute(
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

            if len(question_rows) != EXPECTED_QUESTIONS:
                raise HTTPException(
                    status_code=503,
                    detail="The active question bank has changed.",
                )

            return {
                "assessment_id": assessment_id,
                "assessment_status": "in_progress",
                "started_at": started_at,
                "deadline_at": deadline_at,
                "duration_minutes": duration,
                "total_questions": len(question_rows),
                "questions": [
                    {
                        "question_id": row["question_id"],
                        "aptitude_category": row["aptitude_category"],
                        "question_text": row["question_text"],
                        "options": {
                            "A": row["option_a"],
                            "B": row["option_b"],
                            "C": row["option_c"],
                            "D": row["option_d"],
                        },
                        "marks": row["marks"],
                        "display_order": row["display_order"],
                        "selected_option": row["selected_option"],
                    }
                    for row in question_rows
                ],
            }

    except HTTPException:
        raise

    except Exception as exc:
        print("APTITUDE START ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to start the aptitude assessment.",
        )


# --------------------------------------------------
# SAVE OR UPDATE ANSWER
# --------------------------------------------------

@router.put("/{assessment_id}/answer")
def save_answer(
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
                        deadline_at,
                        aptitude_completed
                    FROM student_assessments
                    WHERE assessment_id = :assessment_id
                      AND student_id = :student_id
                      AND assessment_status = 'in_progress'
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
                    detail="Active assessment not found.",
                )

            if assessment["aptitude_completed"]:
                raise HTTPException(
                    status_code=409,
                    detail="Aptitude assessment has already been completed.",
                )

            if assessment["deadline_at"] is None:
                raise HTTPException(
                    status_code=409,
                    detail="Assessment deadline is missing.",
                )

            remaining = connection.execute(
                text("SELECT :deadline_at > NOW()"),
                {"deadline_at": assessment["deadline_at"]},
            ).scalar()

            if not remaining:
                raise HTTPException(
                    status_code=409,
                    detail="Assessment time has expired.",
                )

            question = connection.execute(
                text("""
                    SELECT question_id, correct_option, marks
                    FROM aptitude_questions
                    WHERE question_id = :question_id
                      AND is_active = TRUE
                """),
                {"question_id": request.question_id},
            ).mappings().first()

            if not question:
                raise HTTPException(
                    status_code=404,
                    detail="Question not found.",
                )

            is_correct = (
                request.selected_option == question["correct_option"]
            )

            marks_awarded = (
                question["marks"] if is_correct else 0
            )

            connection.execute(
                text("""
                    INSERT INTO aptitude_responses (
                        assessment_id,
                        question_id,
                        selected_option,
                        is_correct,
                        marks_awarded,
                        answered_at
                    )
                    VALUES (
                        :assessment_id,
                        :question_id,
                        :selected_option,
                        :is_correct,
                        :marks_awarded,
                        NOW()
                    )
                    ON CONFLICT (assessment_id, question_id)
                    DO UPDATE SET
                        selected_option = EXCLUDED.selected_option,
                        is_correct = EXCLUDED.is_correct,
                        marks_awarded = EXCLUDED.marks_awarded,
                        answered_at = NOW()
                """),
                {
                    "assessment_id": assessment_id,
                    "question_id": request.question_id,
                    "selected_option": request.selected_option,
                    "is_correct": is_correct,
                    "marks_awarded": marks_awarded,
                },
            )

            return {
                "message": "Answer saved successfully.",
                "question_id": request.question_id,
                "saved": True,
            }

    except HTTPException:
        raise

    except Exception as exc:
        print("APTITUDE ANSWER ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to save the answer.",
        )


# --------------------------------------------------
# RETRIEVE ASSESSMENT AND SAVED ANSWERS
# --------------------------------------------------

@router.get("/{assessment_id}")
def get_assessment(
    assessment_id: int,
    student: dict = Depends(get_current_student),
):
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
                        aptitude_score,
                        interest_score,
                        aptitude_completed,
                        interest_completed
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
                    int(
                        (
                            assessment["deadline_at"] - database_now
                        ).total_seconds()
                    ),
                )

            return {
                "assessment_id": assessment["assessment_id"],
                "assessment_status": assessment["assessment_status"],
                "started_at": assessment["started_at"],
                "deadline_at": assessment["deadline_at"],
                "duration_minutes": assessment["duration_minutes"],
                "remaining_seconds": remaining_seconds,
                "submitted_at": assessment["submitted_at"],
                "aptitude_completed": assessment["aptitude_completed"],
                "interest_completed": assessment["interest_completed"],
                "aptitude_score": assessment["aptitude_score"],
                "interest_score": assessment["interest_score"],
                "total_questions": len(questions),
                "answered_questions": sum(
                    1
                    for question in questions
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

    except HTTPException:
        raise

    except Exception as exc:
        print("APTITUDE RETRIEVE ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve the assessment.",
        )


# --------------------------------------------------
# SUBMIT APTITUDE SECTION AND SAVE FINAL SCORE
# --------------------------------------------------

@router.post("/{assessment_id}/submit")
def submit_assessment(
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
                        deadline_at,
                        aptitude_completed,
                        interest_completed
                    FROM student_assessments
                    WHERE assessment_id = :assessment_id
                      AND student_id = :student_id
                      AND assessment_status = 'in_progress'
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
                    detail="Active assessment not found.",
                )

            if assessment["aptitude_completed"]:
                raise HTTPException(
                    status_code=409,
                    detail="Aptitude assessment has already been submitted.",
                )

            if assessment["deadline_at"] is None:
                raise HTTPException(
                    status_code=409,
                    detail="Assessment deadline is missing.",
                )

            remaining = connection.execute(
                text("SELECT :deadline_at > NOW()"),
                {"deadline_at": assessment["deadline_at"]},
            ).scalar()

            if not remaining:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Assessment time has expired. "
                        "Assessment cannot be submitted."
                    ),
                )

            scores = calculate_aptitude_scores(
                connection,
                assessment_id,
            )

            # Complete the overall assessment only when
            # the interest section has also been completed.
            final_status = (
                "completed"
                if assessment["interest_completed"]
                else "in_progress"
            )

            connection.execute(
                text("""
                    UPDATE student_assessments
                    SET
                        aptitude_score = :aptitude_score,
                        aptitude_completed = TRUE,
                        assessment_status = :assessment_status,
                        deadline_at = NULL,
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
                      AND assessment_status = 'in_progress'
                      AND aptitude_completed = FALSE
                """),
                {
                    "aptitude_score": scores["overall_aptitude_score"],
                    "assessment_status": final_status,
                    "is_completed": final_status == "completed",
                    "assessment_id": assessment_id,
                    "student_id": student_id,
                },
            )


            return {
                "message": (
                    "Both assessment sections are completed."
                    if final_status == "completed"
                    else (
                        "Aptitude section completed successfully. "
                        "Please complete Interest Analysis "
                        "to unlock course recommendations."
                    )
                ),
                "assessment_status": final_status,
                "aptitude_completed": True,
                "interest_completed": assessment["interest_completed"],
                **scores,
            }

    except HTTPException:
        raise

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception as exc:
        print("APTITUDE SUBMISSION ERROR:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="Unable to submit the aptitude assessment.",
        )
