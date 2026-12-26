
import pytest

from app import create_app
from backend.services.database_service import DatabaseService


@pytest.fixture
def client(tmp_path):
    # Create Flask application.
    app = create_app()
    app.config["TESTING"] = True

    # Replace the real database with an isolated temporary database.
    database_path = tmp_path / "test_noticedone.db"
    database = DatabaseService(database_path)

    app.extensions["database_service"] = database

    # Create a test document.
    document_id = "test-document-001"

    database.save_document(
        document_id=document_id,
        filename="test_notice.pdf",
        extracted_text="Submit the application by 29 December 2026."
    )

    # Create test obligations.
    obligation_ids = database.save_obligations(
        document_id,
        [
            {
                "title": "Submit internship application",
                "description": "Complete the online application.",
                "deadline": "2026-12-29",
                "priority": "high",
                "effective_priority": "high"
            },
            {
                "title": "Attend interview",
                "description": "Attend the online interview.",
                "deadline": "2027-01-04",
                "priority": "medium",
                "effective_priority": "medium"
            }
        ]
    )

    with app.test_client() as test_client:
        yield test_client, database, obligation_ids


def test_accept_obligation(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}/review",
        json={"decision": "accepted"}
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["data"]["review_status"] == "accepted"


def test_reject_obligation(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[1]}/review",
        json={"decision": "rejected"}
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["data"]["review_status"] == "rejected"


def test_invalid_review_decision(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}/review",
        json={"decision": "maybe"}
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_edit_obligation(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}",
        json={
            "title": "Submit updated internship application",
            "priority": "medium",
            "deadline": "2026-12-30"
        }
    )

    assert response.status_code == 200
    assert response.json["success"] is True

    updated = response.json["data"]

    assert updated["title"] == "Submit updated internship application"
    assert updated["priority"] == "medium"
    assert updated["deadline"] == "2026-12-30"


def test_edit_invalid_priority(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}",
        json={"priority": "urgent"}
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_edit_nonexistent_obligation(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        "/api/documents/obligations/nonexistent-id",
        json={"title": "Updated title"}
    )

    assert response.status_code == 404
    assert response.json["success"] is False


def test_review_nonexistent_obligation(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        "/api/documents/obligations/nonexistent-id/review",
        json={"decision": "accepted"}
    )

    assert response.status_code == 404
    assert response.json["success"] is False
