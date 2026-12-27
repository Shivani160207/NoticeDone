
import json
import sqlite3
from datetime import date
from pathlib import Path
import uuid
from contextlib import contextmanager

class DatabaseService:
    def __init__(self, database_path):
        self.database_path = Path(database_path)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self.initialize_database()

    @contextmanager
    def get_connection(self):
        connection = sqlite3.connect(self.database_path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")

        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()


    def initialize_database(self):
        with self.get_connection() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS documents (
                    document_id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    document_type TEXT,
                    document_title TEXT,
                    extracted_text TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                );

                CREATE TABLE IF NOT EXISTS obligations (
                    obligation_id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT,
                    deadline TEXT,
                    deadline_text TEXT,
                    priority TEXT,
                    effective_priority TEXT,
                    urgency TEXT,
                    days_remaining INTEGER,
                    required_actions TEXT,
                    dependencies TEXT,
                    source_evidence TEXT,
                    confidence REAL,
                    requires_confirmation INTEGER DEFAULT 0,
                    is_duplicate INTEGER DEFAULT 0,
                    duplicate_of_index INTEGER,
                    status TEXT DEFAULT 'pending',
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

                    FOREIGN KEY (document_id)
                        REFERENCES documents(document_id)
                );
            """)

            # Safe migration: add review_status to existing databases.
            columns = {
                row["name"]
                for row in connection.execute(
                    "PRAGMA table_info(obligations)"
                ).fetchall()
            }

            if "review_status" not in columns:
                connection.execute("""
                    ALTER TABLE obligations
                    ADD COLUMN review_status TEXT DEFAULT 'pending'
                """)

            connection.commit()

    # --------------------------------------------------
    # DOCUMENT OPERATIONS
    # --------------------------------------------------

    def save_document(
        self,
        document_id,
        filename,
        extracted_text,
        document_type=None,
        document_title=None
    ):
        with self.get_connection() as connection:
            connection.execute("""
                INSERT INTO documents (
                    document_id,
                    filename,
                    document_type,
                    document_title,
                    extracted_text
                )
                VALUES (?, ?, ?, ?, ?)
            """, (
                document_id,
                filename,
                document_type,
                document_title,
                extracted_text
            ))

            connection.commit()


    def update_document_metadata(
        self,
        document_id,
        document_title=None,
        document_type=None
    ):
        with self.get_connection() as connection:
            cursor = connection.execute("""
                UPDATE documents
                SET document_title = ?,
                    document_type = ?
                WHERE document_id = ?
            """, (
                document_title,
                document_type,
                document_id
            ))

            connection.commit()

            return cursor.rowcount > 0


    def get_document(self, document_id):
        with self.get_connection() as connection:
            row = connection.execute("""
                SELECT *
                FROM documents
                WHERE document_id = ?
            """, (document_id,)).fetchone()

            return dict(row) if row else None
    def get_documents(self):
        with self.get_connection() as connection:
            rows = connection.execute("""
                SELECT
                    document_id,
                    filename,
                    document_type,
                    document_title,
                    created_at
                FROM documents
                ORDER BY created_at DESC
            """).fetchall()

            return [dict(row) for row in rows]

    def delete_document(self, document_id):
        with self.get_connection() as connection:

            # Confirm that the document exists.
            document = connection.execute("""
                SELECT document_id
                FROM documents
                WHERE document_id = ?
            """, (document_id,)).fetchone()

            if document is None:
                return False

            # Delete related obligations first because the
            # current foreign key does not use ON DELETE CASCADE.
            connection.execute("""
                DELETE FROM obligations
                WHERE document_id = ?
            """, (document_id,))

            # Delete the document and its extracted text.
            connection.execute("""
                DELETE FROM documents
                WHERE document_id = ?
            """, (document_id,))

            return True
    # --------------------------------------------------
    # OBLIGATION OPERATIONS
    # --------------------------------------------------

    def save_obligations(self, document_id, obligations):
        saved_ids = []

        with self.get_connection() as connection:

            # Confirm that the parent document exists.
            document = connection.execute("""
                SELECT document_id
                FROM documents
                WHERE document_id = ?
            """, (document_id,)).fetchone()

            if document is None:
                raise ValueError(
                    f"Document not found: {document_id}"
                )

            for obligation in obligations:

                obligation_id = (
                    obligation.get("obligation_id")
                    or str(uuid.uuid4())
                )

                required_actions = json.dumps(
                    obligation.get("required_actions", [])
                )

                dependencies = json.dumps(
                    obligation.get("dependencies", [])
                )

                source_evidence = obligation.get("source_evidence")

                if isinstance(source_evidence, (dict, list)):
                    source_evidence = json.dumps(source_evidence)

                duplicate_of = obligation.get(
                    "duplicate_of_index",
                    obligation.get("duplicate_of")
                )

                connection.execute("""
                    INSERT OR REPLACE INTO obligations (
                        obligation_id,
                        document_id,
                        title,
                        description,
                        deadline,
                        deadline_text,
                        priority,
                        effective_priority,
                        urgency,
                        days_remaining,
                        required_actions,
                        dependencies,
                        source_evidence,
                        confidence,
                        requires_confirmation,
                        is_duplicate,
                        duplicate_of_index,
                        status
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    obligation_id,
                    document_id,
                    obligation.get("title"),
                    obligation.get("description"),
                    obligation.get("deadline"),
                    obligation.get("deadline_text"),
                    obligation.get("priority"),
                    obligation.get("effective_priority"),
                    obligation.get("urgency"),
                    obligation.get("days_remaining"),
                    required_actions,
                    dependencies,
                    source_evidence,
                    obligation.get("confidence"),
                    int(bool(obligation.get("requires_confirmation", False))),
                    int(bool(obligation.get("is_duplicate", False))),
                    duplicate_of,
                    obligation.get("status", "pending")
                ))

                saved_ids.append(obligation_id)

        return saved_ids
    def get_obligations_by_review_status(self, review_status):
        allowed_statuses = {
            "accepted",
            "rejected",
            "pending"
        }

        if review_status not in allowed_statuses:
            raise ValueError("Invalid review status.")

        with self.get_connection() as connection:
            rows = connection.execute("""
                SELECT obligations.*
                FROM obligations
                INNER JOIN documents
                    ON obligations.document_id = documents.document_id
                WHERE obligations.review_status = ?
                ORDER BY obligations.created_at ASC
            """, (review_status,)).fetchall()

            results = []

            for row in rows:
                obligation = dict(row)

                obligation["required_actions"] = self._decode_json(
                    obligation.get("required_actions"), []
                )

                obligation["dependencies"] = self._decode_json(
                    obligation.get("dependencies"), []
                )

                obligation["requires_confirmation"] = bool(
                    obligation.get("requires_confirmation")
                )

                obligation["is_duplicate"] = bool(
                    obligation.get("is_duplicate")
                )

                results.append(obligation)

            return results
    def get_obligations(self, document_id):
        with self.get_connection() as connection:
            rows = connection.execute("""
                SELECT *
                FROM obligations
                WHERE document_id = ?
                ORDER BY created_at ASC
            """, (document_id,)).fetchall()

            results = []

            for row in rows:
                obligation = dict(row)

                obligation["required_actions"] = self._decode_json(
                    obligation.get("required_actions"), []
                )

                obligation["dependencies"] = self._decode_json(
                    obligation.get("dependencies"), []
                )

                obligation["requires_confirmation"] = bool(
                    obligation.get("requires_confirmation")
                )

                obligation["is_duplicate"] = bool(
                    obligation.get("is_duplicate")
                )

                results.append(obligation)

            return results

    def get_obligation(self, obligation_id):
        with self.get_connection() as connection:
            row = connection.execute("""
                SELECT *
                FROM obligations
                WHERE obligation_id = ?
            """, (obligation_id,)).fetchone()

            if not row:
                return None

            obligation = dict(row)

            obligation["required_actions"] = self._decode_json(
                obligation.get("required_actions"), []
            )

            obligation["dependencies"] = self._decode_json(
                obligation.get("dependencies"), []
            )

            obligation["requires_confirmation"] = bool(
                obligation.get("requires_confirmation")
            )

            obligation["is_duplicate"] = bool(
                obligation.get("is_duplicate")
            )

            return obligation

    # --------------------------------------------------
    # OBLIGATION STATUS
    # --------------------------------------------------

    def update_obligation_status(self, obligation_id, status):
        allowed_statuses = {
            "pending",
            "in_progress",
            "completed",
            "cancelled"
        }

        if status not in allowed_statuses:
            raise ValueError(
                f"Invalid obligation status: {status}"
            )

        with self.get_connection() as connection:
            cursor = connection.execute("""
                UPDATE obligations
                SET status = ?
                WHERE obligation_id = ?
                    AND review_status = 'accepted'
            """, (status, obligation_id))

            connection.commit()

            return cursor.rowcount > 0

    # --------------------------------------------------
    # OBLIGATION REVIEW: ACCEPT / REJECT
    # --------------------------------------------------

    def update_review_status(self, obligation_id, review_status):
        allowed_review_statuses = {
            "accepted",
            "rejected"
        }

        if review_status not in allowed_review_statuses:
            raise ValueError(
                "Review status must be 'accepted' or 'rejected'."
            )

        with self.get_connection() as connection:
            cursor = connection.execute("""
                UPDATE obligations
                SET review_status = ?
                WHERE obligation_id = ?
            """, (review_status, obligation_id))

            connection.commit()

            return cursor.rowcount > 0

    # --------------------------------------------------
    # OBLIGATION EDITING
    # --------------------------------------------------

    def update_obligation(self, obligation_id, updates):
        if not isinstance(updates, dict):
            raise ValueError("Updates must be provided as a dictionary.")

        allowed_fields = {
            "title",
            "description",
            "deadline",
            "deadline_text",
            "priority"
        }

        if not updates:
            raise ValueError("No changes were provided.")

        invalid_fields = set(updates.keys()) - allowed_fields

        if invalid_fields:
            raise ValueError(
                f"Fields cannot be edited: {', '.join(sorted(invalid_fields))}"
            )

        if "title" in updates:
            title = updates["title"]

            if not isinstance(title, str) or not title.strip():
                raise ValueError("Title cannot be empty.")

            updates = {
                **updates,
                "title": title.strip()
            }

        if "priority" in updates:
            if updates["priority"] not in {"high", "medium", "low"}:
                raise ValueError(
                    "Priority must be high, medium, or low."
                )

        if "deadline" in updates:
            deadline = updates["deadline"]

            if deadline is not None and deadline != "":
                try:
                    date.fromisoformat(deadline)
                except (ValueError, TypeError):
                    raise ValueError(
                        "Deadline must use YYYY-MM-DD format."
                    )
            else:
                updates = {
                    **updates,
                    "deadline": None
                }

        for field in ("description", "deadline_text"):
            if field in updates:
                value = updates[field]

                if value is not None and not isinstance(value, str):
                    raise ValueError(
                        f"{field} must be text or null."
                    )

        assignments = ", ".join(
            f"{field} = ?" for field in updates
        )

        values = list(updates.values())
        values.append(obligation_id)

        with self.get_connection() as connection:
            cursor = connection.execute(
                f"""
                UPDATE obligations
                SET {assignments}
                WHERE obligation_id = ?
                """,
                values
            )

            connection.commit()

            return cursor.rowcount > 0

    # --------------------------------------------------
    # INTERNAL HELPER
    # --------------------------------------------------

    @staticmethod
    def _decode_json(value, default):
        if not value:
            return default

        try:
            return json.loads(value)
        except (json.JSONDecodeError, TypeError):
            return default