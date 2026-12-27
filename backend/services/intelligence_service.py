
import re
from datetime import date


class IntelligenceService:
    """Deterministic processing of AI-extracted obligations."""

    PRIORITY_LEVELS = {"high": 3, "medium": 2, "low": 1}

    @staticmethod
    def normalize_text(text):
        """Normalize text for reliable comparisons."""
        if not isinstance(text, str):
            return ""
        return re.sub(r"\s+", " ", text).strip().casefold()

    @staticmethod
    def calculate_urgency(deadline, reference_date):
        """
        Return urgency status and days remaining.

        A missing deadline is not treated as an upcoming task.
        """
        if deadline is None:
            return "no_deadline", None

        try:
            deadline_date = date.fromisoformat(deadline)
        except (TypeError, ValueError):
            raise ValueError(f"Invalid deadline: {deadline}")

        days_remaining = (deadline_date - reference_date).days

        if days_remaining < 0:
            urgency = "overdue"
        elif days_remaining == 0:
            urgency = "due_today"
        elif days_remaining <= 3:
            urgency = "due_soon"
        else:
            urgency = "upcoming"

        return urgency, days_remaining


    def calculate_priority(self, original_priority, urgency):
        """Increase priority when necessary, but never downgrade it."""

        if original_priority not in self.PRIORITY_LEVELS:
            raise ValueError(
                f"Invalid original priority: {original_priority}"
            )

        urgency_priority = {
            "overdue": "high",
            "due_today": "high",
            "due_soon": "high",
            "upcoming": "medium",
            "no_deadline": "low"
        }

        suggested_priority = urgency_priority.get(urgency)

        if suggested_priority is None:
            raise ValueError(f"Invalid urgency: {urgency}")

        # Keep whichever priority is higher.
        if (
            self.PRIORITY_LEVELS[original_priority]
            >= self.PRIORITY_LEVELS[suggested_priority]
        ):
            return original_priority

        return suggested_priority


    def refresh_task_intelligence(self, obligations, reference_date=None):
        """
        Refresh urgency and effective priority for existing tasks.

        Does not modify original priority or duplicate-detection fields.
        """

        if not isinstance(obligations, list):
            raise ValueError("Obligations must be a list")

        if reference_date is None:
            reference_date = date.today()

        if not isinstance(reference_date, date):
            raise ValueError("reference_date must be a date object")

        refreshed = []

        for index, original in enumerate(obligations):
            if not isinstance(original, dict):
                raise ValueError(
                    f"Invalid obligation at index {index}"
                )

            obligation = original.copy()

            original_priority = obligation.get("priority")

            if original_priority not in self.PRIORITY_LEVELS:
                raise ValueError(
                    f"Invalid original priority at index {index}"
                )

            deadline = obligation.get("deadline")

            urgency, days_remaining = self.calculate_urgency(
                deadline,
                reference_date
            )

            effective_priority = self.calculate_priority(
                original_priority,
                urgency
            )

            obligation.update({
                "urgency": urgency,
                "days_remaining": days_remaining,
                "effective_priority": effective_priority
            })

            refreshed.append(obligation)

        return refreshed

    def process_obligations(self, obligations, reference_date=None):
        """
        Enrich extracted obligations with urgency, effective priority,
        and duplicate detection.

        reference_date can be supplied to make testing predictable.
        """
        if not isinstance(obligations, list):
            raise ValueError("Obligations must be a list")

        if reference_date is None:
            reference_date = date.today()

        if not isinstance(reference_date, date):
            raise ValueError("reference_date must be a date object")

        processed = []
        seen_titles = {}

        for index, original in enumerate(obligations):
            if not isinstance(original, dict):
                raise ValueError(
                    f"Invalid obligation at index {index}"
                )

            # Keep the original AI-generated fields unchanged.
            obligation = original.copy()

            title = obligation.get("title")

            if not isinstance(title, str) or not title.strip():
                raise ValueError(
                    f"Missing or invalid title at index {index}"
                )

            original_priority = obligation.get("priority")

            if original_priority not in self.PRIORITY_LEVELS:
                raise ValueError(
                    f"Invalid priority at index {index}"
                )

            deadline = obligation.get("deadline")

            urgency, days_remaining = self.calculate_urgency(
                deadline,
                reference_date
            )

            effective_priority = self.calculate_priority(
                original_priority,
                urgency
            )

            normalized_title = self.normalize_text(title)

            duplicate_of = seen_titles.get(normalized_title)
            is_duplicate = duplicate_of is not None

            if not is_duplicate:
                seen_titles[normalized_title] = index

            obligation.update({
                "urgency": urgency,
                "days_remaining": days_remaining,
                "effective_priority": effective_priority,
                "is_duplicate": is_duplicate,
                "duplicate_of": duplicate_of
            })

            processed.append(obligation)

        return processed
