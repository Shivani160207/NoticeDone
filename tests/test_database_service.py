
import unittest
import tempfile
import os

from backend.services.database_service import DatabaseService


class TestDatabaseService(unittest.TestCase):

    def setUp(self):
        self.temp_directory = tempfile.TemporaryDirectory()

        database_path = os.path.join(
            self.temp_directory.name,
            "test.db"
        )

        self.database = DatabaseService(database_path)

        import uuid

        self.document_id = str(uuid.uuid4())

        self.database.save_document(
            document_id=self.document_id,
            filename="internship_notice.pdf",
            extracted_text="Submit your application by 29 December.",
            document_type="internship application",
            document_title="Internship Notice"
        )

    def tearDown(self):
        self.temp_directory.cleanup()

    def test_document_saved(self):
        self.assertTrue(self.document_id)

    def test_save_and_retrieve_obligations(self):
        obligations = [{
            "title": "Submit application",
            "description": "Complete the online form.",
            "deadline": "2026-12-29",
            "deadline_text": "29 December 2026",
            "priority": "high",
            "effective_priority": "high",
            "urgency": "upcoming",
            "days_remaining": 4,
            "required_actions": ["Complete form"],
            "dependencies": [],
            "source_evidence": "Submit your application by 29 December.",
            "confidence": 1.0
        }]

        saved_ids = self.database.save_obligations(
            self.document_id,
            obligations
        )

        results = self.database.get_obligations(
            self.document_id
        )

        self.assertEqual(len(saved_ids), 1)
        self.assertEqual(len(results), 1)
        self.assertEqual(
            results[0]["title"],
            "Submit application"
        )
        self.assertEqual(
            results[0]["required_actions"],
            ["Complete form"]
        )


    def test_update_obligation_status(self):
        saved_ids = self.database.save_obligations(
            self.document_id,
            [{
                "title": "Submit application",
                "priority": "high"
            }]
        )

        # Accept the obligation before updating its task status.
        accepted = self.database.update_review_status(
            saved_ids[0],
            "accepted"
        )
        self.assertTrue(accepted)

        updated = self.database.update_obligation_status(
            saved_ids[0],
            "completed"
        )

        self.assertTrue(updated)

        results = self.database.get_obligations(
            self.document_id
        )

        self.assertEqual(results[0]["status"], "completed")

    def test_pending_obligation_status_cannot_be_updated(self):
        saved_ids = self.database.save_obligations(
            self.document_id,
            [{
                "title": "Pending application",
                "priority": "high"
            }]
        )

        updated = self.database.update_obligation_status(
            saved_ids[0],
            "completed"
        )

        self.assertFalse(updated)

        obligation = self.database.get_obligation(saved_ids[0])
        self.assertEqual(obligation["status"], "pending")


    def test_rejected_obligation_status_cannot_be_updated(self):
        saved_ids = self.database.save_obligations(
            self.document_id,
            [{
                "title": "Rejected application",
                "priority": "high"
            }]
        )

        self.database.update_review_status(
            saved_ids[0],
            "rejected"
        )

        updated = self.database.update_obligation_status(
            saved_ids[0],
            "completed"
        )

        self.assertFalse(updated)

        obligation = self.database.get_obligation(saved_ids[0])
        self.assertEqual(obligation["status"], "pending")

    def test_invalid_status_rejected(self):
        with self.assertRaises(ValueError):
            self.database.update_obligation_status(
                "unknown-id",
                "finished"
            )

    def test_nonexistent_document_rejected(self):
        with self.assertRaises(ValueError):
            self.database.save_obligations(
                "nonexistent-document",
                [{
                    "title": "Test task",
                    "priority": "high"
                }]
            )

    def test_retrieve_document(self):
        document = self.database.get_document(
            self.document_id
        )

        self.assertIsNotNone(document)

        self.assertEqual(
            document["filename"],
            "internship_notice.pdf"
        )

        self.assertEqual(
            document["document_title"],
            "Internship Notice"
        )

        self.assertIn(
            "29 December",
            document["extracted_text"]
        )

    def test_nonexistent_document_returns_none(self):
        document = self.database.get_document(
            "nonexistent-id"
        )

        self.assertIsNone(document)


    def test_accept_obligation(self):
        ids = self.database.save_obligations(
            self.document_id,
            [{"title": "Submit application", "priority": "high"}]
        )

        result = self.database.update_review_status(
            ids[0], "accepted"
        )

        self.assertTrue(result)
        self.assertEqual(
            self.database.get_obligation(ids[0])["review_status"],
            "accepted"
        )

    def test_reject_obligation(self):
        ids = self.database.save_obligations(
            self.document_id,
            [{"title": "Attend event", "priority": "medium"}]
        )

        result = self.database.update_review_status(
            ids[0], "rejected"
        )

        self.assertTrue(result)
        self.assertEqual(
            self.database.get_obligation(ids[0])["review_status"],
            "rejected"
        )

    def test_edit_obligation(self):
        ids = self.database.save_obligations(
            self.document_id,
            [{"title": "Old title", "priority": "low"}]
        )

        result = self.database.update_obligation(
            ids[0],
            {
                "title": "Updated title",
                "priority": "high"
            }
        )

        self.assertTrue(result)

        obligation = self.database.get_obligation(ids[0])

        self.assertEqual(obligation["title"], "Updated title")
        self.assertEqual(obligation["priority"], "high")

    def test_invalid_review_status(self):
        with self.assertRaises(ValueError):
            self.database.update_review_status(
                "unknown-id", "approved"
            )

    def test_update_document_metadata(self):
        updated = self.database.update_document_metadata(
            self.document_id,
            document_title="Updated Internship Notice",
            document_type="internship"
        )

        self.assertTrue(updated)

        document = self.database.get_document(
            self.document_id
        )

        self.assertEqual(
            document["document_title"],
            "Updated Internship Notice"
        )

        self.assertEqual(
            document["document_type"],
            "internship"
        )

    def test_update_metadata_preserves_extracted_text(self):
        original_document = self.database.get_document(
            self.document_id
        )

        original_text = original_document["extracted_text"]
        original_filename = original_document["filename"]

        self.database.update_document_metadata(
            self.document_id,
            document_title="New Title",
            document_type="notice"
        )

        updated_document = self.database.get_document(
            self.document_id
        )

        self.assertEqual(
            updated_document["extracted_text"],
            original_text
        )

        self.assertEqual(
            updated_document["filename"],
            original_filename
        )

    def test_update_metadata_for_nonexistent_document(self):
        updated = self.database.update_document_metadata(
            "nonexistent-id",
            document_title="Test",
            document_type="notice"
        )

        self.assertFalse(updated)
    def test_delete_document_and_its_obligations(self):
        # Create obligations for the document.
        saved_ids = self.database.save_obligations(
            self.document_id,
            [
                {
                    "title": "Submit application",
                    "priority": "high"
                },
                {
                    "title": "Upload resume",
                    "priority": "medium"
                }
            ]
        )

        # Delete the document.
        deleted = self.database.delete_document(
            self.document_id
        )

        self.assertTrue(deleted)

        # Confirm document is deleted.
        self.assertIsNone(
            self.database.get_document(self.document_id)
        )

        # Confirm its obligations are deleted.
        self.assertEqual(
            self.database.get_obligations(self.document_id),
            []
        )

        # Confirm individual obligation records are gone.
        for obligation_id in saved_ids:
            self.assertIsNone(
                self.database.get_obligation(obligation_id)
            )

    def test_delete_nonexistent_document(self):
        deleted = self.database.delete_document(
            "nonexistent-document-id"
        )

        self.assertFalse(deleted)

    def test_retry_does_not_overwrite_existing_obligation(self):
        obligation_id = "retry-protection-test"

        self.database.save_obligations(
            self.document_id,
            [{
                "obligation_id": obligation_id,
                "title": "Submit application",
                "priority": "high"
            }]
        )

        self.database.update_review_status(
            obligation_id, "accepted"
        )
        self.database.update_obligation_status(
            obligation_id, "completed"
        )

        # Simulate a retry attempting to save the same obligation.
        self.database.save_obligations(
            self.document_id,
            [{
                "obligation_id": obligation_id,
                "title": "Changed by retry",
                "priority": "low"
            }]
        )

        saved = self.database.get_obligation(obligation_id)

        self.assertEqual(saved["title"], "Submit application")
        self.assertEqual(saved["review_status"], "accepted")
        self.assertEqual(saved["status"], "completed")
    def test_retry_does_not_overwrite_existing_obligation(self):
        obligation_id = "retry-protection-test"

        self.database.save_obligations(
            self.document_id,
            [{
                "obligation_id": obligation_id,
                "title": "Submit application",
                "priority": "high"
            }]
        )

        self.database.update_review_status(
            obligation_id, "accepted"
        )
        self.database.update_obligation_status(
            obligation_id, "completed"
        )

        # A duplicate ID must be rejected, not replaced.
        with self.assertRaises(Exception):
            self.database.save_obligations(
                self.document_id,
                [{
                    "obligation_id": obligation_id,
                    "title": "Changed by retry",
                    "priority": "low"
                }]
            )

        saved = self.database.get_obligation(obligation_id)

        self.assertEqual(saved["title"], "Submit application")
        self.assertEqual(saved["review_status"], "accepted")
        self.assertEqual(saved["status"], "completed")


if __name__ == "__main__":
    unittest.main()
