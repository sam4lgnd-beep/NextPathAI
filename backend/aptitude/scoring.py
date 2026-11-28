from sqlalchemy import text


EXPECTED_QUESTIONS_PER_CATEGORY = 5

REQUIRED_CATEGORIES = {
    "Analytical Problem-Solving",
    "Logical Reasoning",
    "Numerical Ability",
    "Verbal Ability",
}


def calculate_aptitude_scores(
    connection,
    assessment_id: int,
    allow_completed: bool = False,
) -> dict:
    """Calculate aptitude scores from database-verified saved answers.

    The caller must provide an active SQLAlchemy connection. By default,
    only an in-progress assessment can be scored (the submission workflow).
    Set allow_completed=True only when rebuilding a previously saved result.
    This function never updates the database.
    """

    assessment = connection.execute(
        text("""
            SELECT assessment_id, assessment_status
            FROM student_assessments
            WHERE assessment_id = :assessment_id
        """),
        {"assessment_id": assessment_id},
    ).mappings().first()

    if not assessment:
        raise ValueError("Assessment not found.")

    allowed_statuses = {"in_progress"}
    if allow_completed:
        allowed_statuses.add("completed")

    if assessment["assessment_status"] not in allowed_statuses:
        raise ValueError("This assessment cannot be scored in its current status.")

    rows = connection.execute(
        text("""
            SELECT
                q.question_id,
                q.aptitude_category,
                q.correct_option,
                q.marks AS maximum_marks,
                r.selected_option
            FROM aptitude_questions q
            LEFT JOIN aptitude_responses r
                ON r.question_id = q.question_id
                AND r.assessment_id = :assessment_id
            WHERE q.is_active = TRUE
            ORDER BY q.aptitude_category, q.display_order
        """),
        {"assessment_id": assessment_id},
    ).mappings().all()

    if not rows:
        raise ValueError("No active aptitude questions are available.")

    category_counts = {}
    category_marks = {}
    category_maximums = {}
    total_questions = len(rows)

    for row in rows:
        category = row["aptitude_category"]
        category_counts[category] = category_counts.get(category, 0) + 1
        category_marks.setdefault(category, 0)
        category_maximums[category] = (
            category_maximums.get(category, 0) + row["maximum_marks"]
        )

        if row["selected_option"] is not None:
            if row["selected_option"] == row["correct_option"]:
                category_marks[category] += row["maximum_marks"]

    if total_questions != 20:
        raise ValueError(
            f"Expected 20 active questions, found {total_questions}."
        )

    if set(category_counts) != REQUIRED_CATEGORIES:
        raise ValueError(
            "The active aptitude categories do not match the expected categories."
        )

    for category in REQUIRED_CATEGORIES:
        if category_counts[category] != EXPECTED_QUESTIONS_PER_CATEGORY:
            raise ValueError(
                f"{category} must contain exactly "
                f"{EXPECTED_QUESTIONS_PER_CATEGORY} active questions."
            )

    answered_count = sum(
        1 for row in rows if row["selected_option"] is not None
    )

    if answered_count != total_questions:
        raise ValueError(
            f"Assessment is incomplete: {answered_count}/{total_questions} questions answered."
        )

    category_scores = {}
    for category in sorted(REQUIRED_CATEGORIES):
        maximum = category_maximums[category]
        earned = category_marks[category]
        if maximum <= 0:
            raise ValueError(f"Invalid maximum marks for {category}.")
        category_scores[category] = round((earned / maximum) * 100, 2)

    overall_score = round(
        sum(category_scores.values()) / len(category_scores),
        2,
    )

    return {
        "assessment_id": assessment_id,
        "total_questions": total_questions,
        "answered_questions": answered_count,
        "total_marks": sum(category_maximums.values()),
        "marks_earned": sum(category_marks.values()),
        "category_scores": category_scores,
        "overall_aptitude_score": overall_score,
    }
