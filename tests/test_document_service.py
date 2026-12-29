
import io
import unittest
import zipfile
from unittest.mock import patch, MagicMock

from backend.services.document_service import DocumentService


class TestDocumentExtraction(unittest.TestCase):

    def setUp(self):
        # Bypass API-key setup; these tests use mocked Sarvam responses.
        self.service = DocumentService.__new__(DocumentService)
        self.service.client = MagicMock()

    def make_zip(self, files):
        buffer = io.BytesIO()

        with zipfile.ZipFile(buffer, "w") as archive:
            for filename, content in files:
                archive.writestr(filename, content)

        buffer.seek(0)
        return buffer.getvalue()

    @patch("backend.services.document_service.urllib.request.urlopen")
    @patch("backend.services.document_service.time.sleep")
    def test_extracts_all_markdown_files_in_archive_order(
        self, mock_sleep, mock_urlopen
    ):
        zip_bytes = self.make_zip([
            ("page_1.md", "First page: application details."),
            ("page_2.md", "Second page: deadline is 29 December."),
            ("page_3.md", "Third page: interview details.")
        ])

        response = MagicMock()
        response.read.return_value = zip_bytes
        mock_urlopen.return_value.__enter__.return_value = response

        self.service.client.doc_ai.parse.return_value = MagicMock(
            job_id="test-job"
        )
        self.service.client.doc_ai.get_status.return_value = MagicMock(
            status="completed"
        )
        self.service.client.doc_ai.get_download_url.return_value = MagicMock(
            url="https://example.test/result.zip"
        )

        with patch(
            "builtins.open",
            unittest.mock.mock_open(read_data=b"fake document")
        ):
            with patch("os.path.basename", return_value="notice.pdf"):
                with patch("os.path.splitext", return_value=("notice", ".pdf")):
                    result = self.service.extract_text("notice.pdf")

        text = result["extracted_text"]

        self.assertIn("First page", text)
        self.assertIn("Second page", text)
        self.assertIn("Third page", text)

        self.assertLess(
            text.index("First page"),
            text.index("Second page")
        )
        self.assertLess(
            text.index("Second page"),
            text.index("Third page")
        )

        self.assertEqual(result["status"], "completed")

    @patch("backend.services.document_service.urllib.request.urlopen")
    @patch("backend.services.document_service.time.sleep")
    def test_ignores_empty_markdown_files(
        self, mock_sleep, mock_urlopen
    ):
        zip_bytes = self.make_zip([
            ("page_1.md", "First page content."),
            ("page_2.md", "   "),
            ("page_3.md", "Third page content.")
        ])

        response = MagicMock()
        response.read.return_value = zip_bytes
        mock_urlopen.return_value.__enter__.return_value = response

        self.service.client.doc_ai.parse.return_value = MagicMock(
            job_id="test-job"
        )
        self.service.client.doc_ai.get_status.return_value = MagicMock(
            status="completed"
        )
        self.service.client.doc_ai.get_download_url.return_value = MagicMock(
            url="https://example.test/result.zip"
        )

        with patch(
            "builtins.open",
            unittest.mock.mock_open(read_data=b"fake document")
        ):
            with patch("os.path.basename", return_value="notice.pdf"):
                with patch("os.path.splitext", return_value=("notice", ".pdf")):
                    result = self.service.extract_text("notice.pdf")

        self.assertIn("First page content.", result["extracted_text"])
        self.assertIn("Third page content.", result["extracted_text"])
        self.assertNotIn("page_2.md", result["extracted_text"])


if __name__ == "__main__":
    unittest.main()
