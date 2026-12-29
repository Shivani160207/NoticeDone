import io
import os
import time
import zipfile
import urllib.request

from sarvamai import SarvamAI


class DocumentService:

    def __init__(self):
        api_key = os.getenv("SARVAM_API_KEY")

        if not api_key:
            raise ValueError("SARVAM_API_KEY is missing")

        self.client = SarvamAI(
            api_subscription_key=api_key
        )

    def extract_text(self, file_path, language="en-IN"):

        filename = os.path.basename(file_path)

        extension = os.path.splitext(filename)[1].lower()

        mime_types = {
            ".pdf": "application/pdf",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg"
        }

        content_type = mime_types.get(extension)

        if not content_type:
            raise ValueError("Unsupported document format")

        # Step 1: Submit document to Sarvam Vision

        with open(file_path, "rb") as document:

            job = self.client.doc_ai.parse(
                file=[
                    (filename, document, content_type)
                ],
                language=language,
                output_format="md"
            )

        # Step 2: Wait for processing

        terminal_states = {
            "completed",
            "partially_completed",
            "failed",
            "rejected"
        }

        start_time = time.time()
        timeout = 150

        while True:

            status = self.client.doc_ai.get_status(
                job_id=job.job_id
            )

            if status.status in terminal_states:
                break

            if time.time() - start_time > timeout:
                raise TimeoutError(
                    "Document processing timed out"
                )

            time.sleep(3)

        if status.status not in (
            "completed",
            "partially_completed"
        ):
            raise RuntimeError(
                f"Document processing failed: {status.status}"
            )

        # Step 3: Download extracted Markdown

        download = self.client.doc_ai.get_download_url(
            job_id=job.job_id
        )

        with urllib.request.urlopen(
            download.url,
            timeout=60
        ) as response:

            zip_bytes = response.read()

        # Step 4: Read all Markdown files from ZIP

        with zipfile.ZipFile(
            io.BytesIO(zip_bytes)
        ) as archive:

            markdown_files = [
                info for info in archive.infolist()
                if (
                    not info.is_dir()
                    and info.filename.lower().endswith(".md")
                )
            ]

            if not markdown_files:
                raise RuntimeError(
                    "No Markdown output found"
                )

            extracted_sections = []

            for info in markdown_files:
                content = archive.read(info.filename).decode(
                    "utf-8",
                    errors="replace"
                ).strip()

                if content:
                    extracted_sections.append(
                        f"\n\n--- Extracted section: "
                        f"{info.filename} ---\n\n{content}"
                    )

            if not extracted_sections:
                raise RuntimeError(
                    "Markdown files were found, but all were empty"
                )

            extracted_text = "".join(extracted_sections)
        return {
            "job_id": job.job_id,
            "status": status.status,
            "extracted_text": extracted_text
        }