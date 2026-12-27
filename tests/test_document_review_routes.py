
import pytest
from datetime import date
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


def test_global_accepted_obligations_across_multiple_documents(client):
    test_client, database, obligation_ids = client

    # Accept an obligation from the first document.
    database.update_review_status(obligation_ids[0], "accepted")

    # Create a second document.
    second_document_id = "global-test-document-002"

    database.save_document(
        document_id=second_document_id,
        filename="second_notice.pdf",
        extracted_text="Submit the second application."
    )
    second_ids = database.save_obligations(
        second_document_id,
        [{
            "title": "Submit second application",
            "priority": "medium"
        }]
    )

    database.update_review_status(second_ids[0], "accepted")

    response = test_client.get(
        "/api/documents/obligations?review_status=accepted"
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["total_obligations"] == 2

    returned_ids = {
        item["obligation_id"] for item in response.json["data"]
    }

    assert obligation_ids[0] in returned_ids
    assert second_ids[0] in returned_ids


def test_global_api_refreshes_accepted_task_intelligence(client):
    test_client, database, _ = client

    today = date.today().isoformat()

    # Create an obligation with deliberately outdated intelligence.
    saved_ids = database.save_obligations(
        "test-document-001",
        [{
            "title": "Submit application today",
            "deadline": today,
            "priority": "medium",
            "urgency": "upcoming",
            "days_remaining": 10,
            "effective_priority": "medium"
        }]
    )

    obligation_id = saved_ids[0]

    # Accept the obligation.
    database.update_review_status(obligation_id, "accepted")

    # Retrieve accepted obligations through the actual API.
    response = test_client.get(
        "/api/documents/obligations?review_status=accepted"
    )

    assert response.status_code == 200
    assert response.json["success"] is True

    refreshed = next(
        item for item in response.json["data"]
        if item["obligation_id"] == obligation_id
    )

    # Verify dynamically refreshed intelligence.
    assert refreshed["urgency"] == "due_today"
    assert refreshed["days_remaining"] == 0
    assert refreshed["effective_priority"] == "high"

    # Original priority must remain unchanged.
    assert refreshed["priority"] == "medium"

    # Stored database values must remain unchanged.
    stored = database.get_obligation(obligation_id)

    assert stored["urgency"] == "upcoming"
    assert stored["days_remaining"] == 10
    assert stored["effective_priority"] == "medium"


def test_global_obligations_invalid_review_status(client):
    test_client, database, obligation_ids = client

    response = test_client.get(
        "/api/documents/obligations?review_status=invalid"
    )

    assert response.status_code == 400
    assert response.json["success"] is False


def test_global_obligations_empty_results(client):
    test_client, database, obligation_ids = client

    # Fixture obligations are pending, so no rejected obligations exist.
    response = test_client.get(
        "/api/documents/obligations?review_status=rejected"
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["total_obligations"] == 0
    assert response.json["data"] == []


def test_global_obligations_exclude_deleted_documents(client):
    test_client, database, obligation_ids = client

    document_id = "deleted-global-test-document"

    database.save_document(
        document_id=document_id,
        filename="deleted_notice.pdf",
        extracted_text="Test deleted document."
    )

    saved_ids = database.save_obligations(
        document_id,
        [{
            "title": "Deleted document obligation",
            "priority": "high"
        }]
    )

    database.update_review_status(saved_ids[0], "accepted")

    # Delete the document through the API.
    delete_response = test_client.delete(
        f"/api/documents/{document_id}"
    )
    assert delete_response.status_code == 200

    # Check global accepted obligations.
    response = test_client.get(
        "/api/documents/obligations?review_status=accepted"
    )

    assert response.status_code == 200

    returned_ids = {
        item["obligation_id"] for item in response.json["data"]
    }

    assert saved_ids[0] not in returned_ids

def test_accepted_obligation_task_status_can_be_updated(client):
    test_client, database, obligation_ids = client

    obligation_id = obligation_ids[0]

    # First accept the obligation.
    review_response = test_client.patch(
        f"/api/documents/obligations/{obligation_id}/review",
        json={"decision": "accepted"}
    )
    assert review_response.status_code == 200

    # Then update its task status.
    response = test_client.patch(
        f"/api/documents/obligations/{obligation_id}/status",
        json={"status": "completed"}
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["status"] == "completed"


def test_pending_obligation_task_status_is_forbidden(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}/status",
        json={"status": "completed"}
    )

    assert response.status_code == 403
    assert response.json["success"] is False


def test_rejected_obligation_task_status_is_forbidden(client):
    test_client, database, obligation_ids = client

    obligation_id = obligation_ids[0]

    review_response = test_client.patch(
        f"/api/documents/obligations/{obligation_id}/review",
        json={"decision": "rejected"}
    )
    assert review_response.status_code == 200

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_id}/status",
        json={"status": "completed"}
    )

    assert response.status_code == 403
    assert response.json["success"] is False


def test_nonexistent_obligation_task_status_returns_404(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        "/api/documents/obligations/nonexistent-id/status",
        json={"status": "completed"}
    )

    assert response.status_code == 404
    assert response.json["success"] is False


def test_invalid_task_status_returns_400(client):
    test_client, database, obligation_ids = client

    response = test_client.patch(
        f"/api/documents/obligations/{obligation_ids[0]}/status",
        json={"status": "finished"}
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


def test_analyze_document_saves_metadata(client, monkeypatch):
    test_client, database, _ = client

    # Create a separate document that has not been analyzed.
    document_id = "metadata-test-document"

    database.save_document(
        document_id=document_id,
        filename="metadata_notice.pdf",
        extracted_text="This is a test internship notice."
    )

    # Mock the AI response so the test does not call Sarvam.
    mock_result = {
        "document_title": "Updated Internship Notice",
        "document_type": "internship_application",
        "obligations": []
    }

    monkeypatch.setattr(
        "backend.routes.document_routes.ObligationService.extract_obligations",
        lambda self, extracted_text: mock_result
    )

    # Call the actual Flask analysis endpoint.
    response = test_client.post(
        "/api/documents/analyze",
        json={"document_id": document_id}
    )

    assert response.status_code == 200
    assert response.json["success"] is True

    # Verify metadata was saved in SQLite.
    saved_document = database.get_document(document_id)

    assert saved_document["document_title"] == (
        "Updated Internship Notice"
    )

    assert saved_document["document_type"] == (
        "internship_application"
    )

    # Confirm the original extracted text remains unchanged.
    assert saved_document["extracted_text"] == (
        "This is a test internship notice."
    )
def test_delete_document_and_its_obligations(client):
    test_client, database, obligation_ids = client

    document_id = "test-document-001"

    # Confirm the document and obligations exist before deletion.
    assert database.get_document(document_id) is not None
    assert len(database.get_obligations(document_id)) == 2

    response = test_client.delete(
        f"/api/documents/{document_id}"
    )

    assert response.status_code == 200
    assert response.json["success"] is True
    assert response.json["document_id"] == document_id

    # Confirm the document and its obligations are deleted.
    assert database.get_document(document_id) is None
    assert database.get_obligations(document_id) == []


def test_delete_nonexistent_document(client):
    test_client, database, _ = client

    response = test_client.delete(
        "/api/documents/nonexistent-document"
    )

    assert response.status_code == 404
    assert response.json["success"] is False
    assert response.json["error"] == "Document not found"


def test_delete_document_does_not_affect_other_documents(client):
    test_client, database, _ = client

    # Create a second document.
    second_document_id = "test-document-002"

    database.save_document(
        document_id=second_document_id,
        filename="second_notice.pdf",
        extracted_text="Submit another application."
    )

    database.save_obligations(
        second_document_id,
        [
            {
                "title": "Submit another application",
                "description": "Complete the application.",
                "deadline": "2027-01-10",
                "priority": "medium",
                "effective_priority": "medium"
            }
        ]
    )

    # Delete only the first document.
    response = test_client.delete(
        "/api/documents/test-document-001"
    )

    assert response.status_code == 200

    # The second document and its obligation must remain.
    assert database.get_document(second_document_id) is not None
    assert len(database.get_obligations(second_document_id)) == 1
