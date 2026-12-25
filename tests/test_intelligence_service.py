
import unittest
from datetime import date

from backend.services.intelligence_service import IntelligenceService


class TestIntelligenceService(unittest.TestCase):

    def setUp(self):
        self.service = IntelligenceService()
        self.reference_date = date(2026, 12, 25)

    def test_overdue_obligation(self):
        result = self.service.process_obligations(
            [{
                "title": "Submit application",
                "deadline": "2026-12-24",
                "priority": "medium"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["urgency"], "overdue")
        self.assertEqual(result[0]["effective_priority"], "high")
        self.assertEqual(result[0]["days_remaining"], -1)

    def test_due_today(self):
        result = self.service.process_obligations(
            [{
                "title": "Submit resume",
                "deadline": "2026-12-25",
                "priority": "low"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["urgency"], "due_today")
        self.assertEqual(result[0]["effective_priority"], "high")

    def test_due_soon(self):
        result = self.service.process_obligations(
            [{
                "title": "Upload documents",
                "deadline": "2026-12-28",
                "priority": "medium"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["urgency"], "due_soon")
        self.assertEqual(result[0]["effective_priority"], "high")

    def test_upcoming(self):
        result = self.service.process_obligations(
            [{
                "title": "Attend interview",
                "deadline": "2027-01-04",
                "priority": "low"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["urgency"], "upcoming")
        self.assertEqual(result[0]["effective_priority"], "medium")

    def test_no_deadline(self):
        result = self.service.process_obligations(
            [{
                "title": "Prepare for interview",
                "deadline": None,
                "priority": "low"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["urgency"], "no_deadline")
        self.assertIsNone(result[0]["days_remaining"])
        self.assertEqual(result[0]["effective_priority"], "low")

    def test_duplicate_detection(self):
        result = self.service.process_obligations(
            [
                {
                    "title": "Submit Resume",
                    "deadline": "2026-12-28",
                    "priority": "high"
                },
                {
                    "title": "  submit   resume  ",
                    "deadline": "2026-12-28",
                    "priority": "medium"
                }
            ],
            self.reference_date
        )

        self.assertFalse(result[0]["is_duplicate"])
        self.assertTrue(result[1]["is_duplicate"])
        self.assertEqual(result[1]["duplicate_of"], 0)

    def test_original_priority_is_preserved(self):
        result = self.service.process_obligations(
            [{
                "title": "Submit application",
                "deadline": "2026-12-25",
                "priority": "medium"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["priority"], "medium")
        self.assertEqual(result[0]["effective_priority"], "high")

    def test_high_priority_is_never_downgraded(self):
        result = self.service.process_obligations(
            [{
                "title": "Submit application",
                "deadline": "2027-01-10",
                "priority": "high"
            }],
            self.reference_date
        )

        self.assertEqual(result[0]["priority"], "high")
        self.assertEqual(result[0]["effective_priority"], "high")

if __name__ == "__main__":
    unittest.main()
