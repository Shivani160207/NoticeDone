
import os
import json
import re
from datetime import date
import html
from sarvamai import SarvamAI


class ObligationService:

    def __init__(self):
        api_key = os.getenv("SARVAM_API_KEY")

        if not api_key:
            raise ValueError("SARVAM_API_KEY missing")

        self.client = SarvamAI(
            api_subscription_key=api_key
        )

    @staticmethod
    def normalize_text(text):
        """Normalize Markdown, HTML, whitespace and capitalization."""

        if not isinstance(text, str):
            return ""

        text = html.unescape(text)

        # Remove Markdown bold and italic markers.
        text = re.sub(r"\*\*(.*?)\*\*", r"\1", text, flags=re.DOTALL)
        text = re.sub(r"__(.*?)__", r"\1", text, flags=re.DOTALL)
        text = re.sub(r"(?<!\*)\*(?!\*)(.*?)\*(?!\*)", r"\1", text)
        text = re.sub(r"(?<!_)_(?!_)(.*?)_(?!_)", r"\1", text)

        # Remove HTML tags.
        text = re.sub(r"<[^>]*>", " ", text)

        return re.sub(r"\s+", " ", text).strip().casefold()

    def extract_obligations(self, extracted_text):

        if not extracted_text or not extracted_text.strip():
            raise ValueError("Document text is empty")

        system_prompt = """
You are NoticeDone's Obligation Intelligence Engine.

Convert official document text into structured, actionable obligations.

STRICT RULES:

1. Only use information present in the document.
2. Never invent deadlines, dates or requirements.
3. Copy source_evidence VERBATIM from the document.
4. Preserve the original wording, punctuation and numbers.
5. Distinguish submission deadlines from event dates.
6. Identify eligibility requirements separately.
7. Identify dependencies only when supported by the text.
8. If a date is ambiguous, return null and require confirmation.
9. Use ISO date format YYYY-MM-DD when the date is clear.
10. Return ONLY valid JSON. No markdown or explanations.

Use this structure:

{
  "document_type": "string",
  "document_title": "string",
  "obligations": [
    {
      "title": "string",
      "description": "string",
      "deadline": "YYYY-MM-DD or null",
      "deadline_text": "original date wording or null",
      "priority": "high, medium or low",
      "required_actions": ["string"],
      "dependencies": ["string"],
      "source_evidence": "exact text from document",
      "confidence": 0.0,
      "requires_confirmation": false
    }
  ],
  "eligibility_requirements": ["string"],
  "required_documents": ["string"],
  "important_events": [
    {
      "event": "string",
      "date": "YYYY-MM-DD or null",
      "source_evidence": "string"
    }
  ]
}

Do not treat every event date as a submission deadline.
Do not create tasks from general information.
"""

        user_prompt = f"""
Analyze the following extracted document.

DOCUMENT TEXT:

{extracted_text}

Extract all actionable obligations and return JSON.
"""

        response = self.client.chat.completions_v2(
            model="sarvam-105b",
            messages=[
                {
                    "role": "system",
                    "content": system_prompt
                },
                {
                    "role": "user",
                    "content": user_prompt
                }
            ],
            temperature=0.1,
            max_tokens=6000,
            reasoning_effort="none"
        )

        if not response.choices:
            raise ValueError("AI returned no response choices")

        choice = response.choices[0]
        message = choice.message
        raw_output = message.content

        if not raw_output:
            raise ValueError(
                f"AI returned empty content. "
                f"Finish reason: {choice.finish_reason}"
            )

        raw_output = raw_output.strip()

        # Remove optional Markdown code fences.
        raw_output = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            raw_output,
            flags=re.IGNORECASE
        ).strip()

        try:
            result = json.loads(raw_output)
        except json.JSONDecodeError as error:
            raise ValueError(
                f"AI returned invalid JSON: {error}"
            ) from error

        self.validate_result(result, extracted_text)

        return result

    def validate_result(self, result, source_text):

        if not isinstance(result, dict):
            raise ValueError("Invalid AI response structure")

        if not isinstance(result.get("obligations"), list):
            raise ValueError("Obligations must be a list")

        normalized_source = self.normalize_text(source_text)

        for index, obligation in enumerate(result["obligations"]):

            if not isinstance(obligation, dict):
                raise ValueError(
                    f"Invalid obligation at index {index}"
                )

            required = [
                "title",
                "deadline",
                "priority",
                "source_evidence"
            ]

            for field in required:
                if field not in obligation:
                    raise ValueError(
                        f"Missing obligation field: {field}"
                    )

            evidence = obligation["source_evidence"]

            if not isinstance(evidence, str) or not evidence.strip():
                raise ValueError(
                    f"Missing evidence for obligation {index}"
                )

            normalized_evidence = self.normalize_text(evidence)

            # Strictly verify that the evidence is present in the source.
            if normalized_evidence not in normalized_source:
                raise ValueError(
                    f"Evidence does not match source text "
                    f"for obligation {index}: {evidence}"
                )

            if obligation["priority"] not in (
                "high", "medium", "low"
            ):
                raise ValueError("Invalid priority")

            confidence = obligation.get("confidence")

            if not isinstance(confidence, (int, float)):
                raise ValueError("Invalid confidence")

            if not 0 <= confidence <= 1:
                raise ValueError(
                    "Confidence must be between 0 and 1"
                )

            deadline = obligation["deadline"]

            if deadline is not None:
                try:
                    date.fromisoformat(deadline)
                except (TypeError, ValueError) as error:
                    raise ValueError(
                        f"Invalid deadline for obligation {index}"
                    ) from error

        return True
