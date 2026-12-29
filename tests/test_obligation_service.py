
import unittest

from backend.services.obligation_service import ObligationService


class TestObligationEvidenceNormalization(unittest.TestCase):

    def test_html_table_evidence_matches(self):
        source = """
        <table>
            <tr>
                <th>Submit the online internship application</th>
                <td>29 December 2026, 5:00 PM IST</td>
            </tr>
        </table>
        """

        evidence = (
            "Submit the online internship application "
            "29 December 2026, 5:00 PM IST"
        )

        normalized_source = ObligationService.normalize_text(source)
        normalized_evidence = ObligationService.normalize_text(evidence)

        self.assertIn(normalized_evidence, normalized_source)

    def test_html_entities_are_normalized(self):
        source = "Submit your application &amp; resume."

        evidence = "Submit your application & resume."

        self.assertIn(
            ObligationService.normalize_text(evidence),
            ObligationService.normalize_text(source)
        )

    def test_unrelated_evidence_does_not_match(self):
        source = "<p>Submit your application by 29 December.</p>"

        evidence = "Submit your application by 15 January."

        self.assertNotIn(
            ObligationService.normalize_text(evidence),
            ObligationService.normalize_text(source)
        )


class TestObligationDeadlineEvidence(unittest.TestCase):

    def setUp(self):
        # Validation tests do not need a live Sarvam client.
        self.service = ObligationService.__new__(ObligationService)

        self.source = (
            "Submit the student identity verification form. "
            "The original deadline was 25 December 2026. "
            "Students who missed it must submit immediately."
        )

    def make_result(self, evidence=None, deadline="2026-12-25",
                    deadline_text="25 December 2026"):

        if evidence is None:
            evidence = self.source

        return {
            "document_type": "college_notice",
            "document_title": "Identity Verification",
            "obligations": [
                {
                    "title": "Submit identity verification form",
                    "description": (
                        "The original deadline has passed. "
                        "Students who missed it must submit immediately."
                    ),
                    "deadline": deadline,
                    "deadline_text": deadline_text,
                    "priority": "high",
                    "required_actions": [
                        "Submit the form immediately"
                    ],
                    "dependencies": [],
                    "source_evidence": evidence,
                    "confidence": 0.90,
                    "requires_confirmation": False
                }
            ],
            "eligibility_requirements": [],
            "required_documents": [],
            "important_events": []
        }

    def test_overdue_deadline_is_preserved(self):
        result = self.make_result()

        self.assertTrue(
            self.service.validate_result(result, self.source)
        )

        obligation = result["obligations"][0]

        self.assertEqual(obligation["deadline"], "2026-12-25")
        self.assertEqual(
            obligation["deadline_text"],
            "25 December 2026"
        )

    def test_deadline_missing_from_evidence_is_rejected(self):
        evidence = (
            "Submit the student identity verification form."
        )

        result = self.make_result(evidence=evidence)

        with self.assertRaisesRegex(
            ValueError,
            "Deadline wording is missing from evidence"
        ):
            self.service.validate_result(result, self.source)

    def test_immediate_instruction_does_not_replace_deadline(self):
        result = self.make_result(
            deadline="2026-12-25",
            deadline_text="25 December 2026"
        )

        self.service.validate_result(result, self.source)

        self.assertEqual(
            result["obligations"][0]["deadline"],
            "2026-12-25"
        )

    def test_missing_deadline_wording_is_rejected(self):
        result = self.make_result(deadline_text=None)

        with self.assertRaisesRegex(
            ValueError,
            "Missing original deadline wording"
        ):
            self.service.validate_result(result, self.source)

    def test_unsupported_deadline_is_rejected(self):
        result = self.make_result(
            deadline="2027-01-05",
            deadline_text="5 January 2027"
        )

        with self.assertRaisesRegex(
            ValueError,
            "Deadline wording is missing from evidence"
        ):
            self.service.validate_result(result, self.source)
    def test_mismatched_iso_deadline_is_rejected(self):
        result = self.make_result()
        result["obligations"][0]["deadline"] = "2027-01-05"

        with self.assertRaisesRegex(
            ValueError,
            "Deadline does not match original date wording"
        ):
            self.service.validate_result(result, self.source)



if __name__ == "__main__":
    unittest.main()
