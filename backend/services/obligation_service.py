
import os
import json
import re
from datetime import date, datetime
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
4. Preserve original wording, punctuation and numbers.
5. Distinguish submission deadlines from event dates.
6. Identify eligibility requirements separately.
7. Identify dependencies only when explicitly supported by the text.
8. If a date is ambiguous, return null and require confirmation.
9. Use ISO date format YYYY-MM-DD only when the date is unambiguous.
10. Return ONLY valid JSON. No markdown or explanations.

OVERDUE DEADLINE HANDLING:

11. Never discard an original deadline merely because it has passed.
12. If an obligation remains outstanding, preserve its historical deadline.
13. Instructions such as "submit immediately", "submit without further delay",
    or "contact the office urgently" do not create a new calendar deadline.
14. If a missed-deadline instruction follows the original deadline in another
    sentence, connect both statements to the same obligation when supported.
15. Preserve both the original deadline and the subsequent instruction.
16. Do not confuse an expired deadline with a missing deadline.

EVIDENCE COMPLETENESS:

17. Evidence must include the action and its relevant deadline context.
18. Include consecutive source sentences when they jointly establish an
    obligation, deadline, prerequisite or missed-deadline instruction.
19. Do not omit mandatory instructions that change what the user must do.
20. Do not combine unrelated document sections into one obligation.
21. If evidence is incomplete or ambiguous, set requires_confirmation to true.
22. Never claim evidence supports a deadline unless the deadline wording
    appears in the supplied document.

OBLIGATION CLASSIFICATION:

23. Distinguish mandatory requirements from optional recommendations.
24. Do not convert optional activities into mandatory obligations.
25. Preserve explicit prerequisites and dependencies.
26. Keep eligibility conditions separate from actionable obligations.
27. Distinguish application submission deadlines from interview dates,
    examination dates, event dates and announcement dates.

CONFIDENCE:

28. Confidence is an internal model estimate, not a calibrated probability.
29. Use lower confidence and require confirmation when dates, dependencies
    or obligation meaning are ambiguous.

Do not treat every event date as a submission deadline.
Do not create tasks from general information.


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
            # Verify that an extracted deadline is supported by its evidence.
            deadline = obligation["deadline"]
            deadline_text = obligation.get("deadline_text")

            if deadline is not None:
                if not isinstance(deadline, str):
                    raise ValueError(
                        f"Invalid deadline type for obligation {index}"
                    )

                try:
                    date.fromisoformat(deadline)
                except ValueError as error:
                    raise ValueError(
                        f"Invalid deadline for obligation {index}"
                    ) from error

                if not isinstance(deadline_text, str) or not deadline_text.strip():
                    raise ValueError(
                        f"Missing original deadline wording for obligation {index}"
                    )

                normalized_deadline_text = self.normalize_text(deadline_text)

                if normalized_deadline_text not in normalized_evidence:
                    raise ValueError(
                        f"Deadline wording is missing from evidence "
                        f"for obligation {index}"
                    )
                # Compare the original date wording with the ISO date.
                supported_formats = (
                    "%d %B %Y",
                    "%d %b %Y",
                    "%B %d, %Y",
                    "%b %d, %Y",
                    "%Y-%m-%d",
                    "%d-%m-%Y",
                    "%d/%m/%Y",
                )

                parsed_deadline = None

                for date_format in supported_formats:
                    try:
                        parsed_deadline = datetime.strptime(
                            deadline_text.strip(),
                            date_format
                        ).date()
                        break
                    except ValueError:
                        continue

                if parsed_deadline is None:
                    raise ValueError(
                        f"Unsupported deadline wording format "
                        f"for obligation {index}: {deadline_text}"
                    )

                if parsed_deadline != date.fromisoformat(deadline):
                    raise ValueError(
                        f"Deadline does not match original date wording "
                        f"for obligation {index}"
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

        return True
