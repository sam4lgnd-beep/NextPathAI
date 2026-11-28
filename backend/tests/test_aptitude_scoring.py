
import unittest
from unittest.mock import MagicMock, patch

from backend.aptitude.scoring import calculate_aptitude_scores


CATEGORIES = [
    "Analytical Problem-Solving",
    "Logical Reasoning",
    "Numerical Ability",
    "Verbal Ability",
]


def make_questions(correct_per_category=None, incomplete=False):
    correct_per_category = correct_per_category or {
        category: 5 for category in CATEGORIES
    }

    rows = []
    question_id = 1

    for category in CATEGORIES:
        for index in range(5):
            is_correct = index < correct_per_category[category]

            rows.append({
                "question_id": question_id,
                "aptitude_category": category,
                "correct_option": "A",
                "maximum_marks": 1,
                "selected_option": (
                    None if incomplete and question_id == 1
                    else "A" if is_correct
                    else "B"
                ),
            })

            question_id += 1

    return rows


class TestAptitudeScoring(unittest.TestCase):

    def setUp(self):
        self.connection = MagicMock()

        self.assessment_result = MagicMock()
        self.assessment_result.mappings.return_value.first.return_value = {
            "assessment_id": 1,
            "assessment_status": "in_progress",
        }

        self.questions_result = MagicMock()
        self.questions_result.mappings.return_value.all.return_value = (
            make_questions()
        )

        self.connection.execute.side_effect = [
            self.assessment_result,
            self.questions_result,
        ]

    @patch("backend.aptitude.scoring.text", side_effect=lambda query: query)
    def test_perfect_score(self, mock_text):
        result = calculate_aptitude_scores(self.connection, 1)

        self.assertEqual(result["total_questions"], 20)
        self.assertEqual(result["answered_questions"], 20)
        self.assertEqual(result["total_marks"], 20)
        self.assertEqual(result["marks_earned"], 20)
        self.assertEqual(result["overall_aptitude_score"], 100.0)

        for category in CATEGORIES:
            self.assertEqual(result["category_scores"][category], 100.0)

    @patch("backend.aptitude.scoring.text", side_effect=lambda query: query)
    def test_half_score(self, mock_text):
        self.questions_result.mappings.return_value.all.return_value = (
            make_questions({
                category: 2 for category in CATEGORIES
            })
        )

        result = calculate_aptitude_scores(self.connection, 1)

        self.assertEqual(result["overall_aptitude_score"], 40.0)

        for category in CATEGORIES:
            self.assertEqual(result["category_scores"][category], 40.0)

    @patch("backend.aptitude.scoring.text", side_effect=lambda query: query)
    def test_incomplete_assessment_is_rejected(self, mock_text):
        self.questions_result.mappings.return_value.all.return_value = (
            make_questions(incomplete=True)
        )

        with self.assertRaisesRegex(ValueError, "Assessment is incomplete"):
            calculate_aptitude_scores(self.connection, 1)

    @patch("backend.aptitude.scoring.text", side_effect=lambda query: query)
    def test_missing_assessment_is_rejected(self, mock_text):
        self.assessment_result.mappings.return_value.first.return_value = None

        with self.assertRaisesRegex(ValueError, "Assessment not found"):
            calculate_aptitude_scores(self.connection, 1)

    @patch("backend.aptitude.scoring.text", side_effect=lambda query: query)
    def test_completed_assessment_cannot_be_scored_again(self, mock_text):
        self.assessment_result.mappings.return_value.first.return_value = {
            "assessment_id": 1,
            "assessment_status": "completed",
        }

        with self.assertRaisesRegex(ValueError, "cannot be scored in its current status"):
            calculate_aptitude_scores(self.connection, 1)


if __name__ == "__main__":
    unittest.main()
