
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


if __name__ == "__main__":
    unittest.main()
