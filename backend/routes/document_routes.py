
import os
import uuid

from flask import Blueprint, request, jsonify, current_app
from werkzeug.utils import secure_filename

from backend.services.document_service import DocumentService
from backend.services.obligation_service import ObligationService
from backend.services.intelligence_service import IntelligenceService


document_bp = Blueprint(
    "documents",
    __name__,
    url_prefix="/api/documents"
)


# --------------------------------------------------
# FILE VALIDATION
# --------------------------------------------------

def allowed_file(filename):
    if "." not in filename:
        return False

    extension = filename.rsplit(".", 1)[-1].lower()

    return extension in current_app.config["ALLOWED_EXTENSIONS"]


# --------------------------------------------------
# DOCUMENT UPLOAD
# --------------------------------------------------
@document_bp.route("/documents", methods=["GET"])
def get_documents():
    try:
        db = current_app.extensions["database_service"]
        documents = db.get_documents()

        return jsonify({
            "success": True,
            "total_documents": len(documents),
            "data": documents
        }), 200

    except Exception:
        current_app.logger.exception("Failed to retrieve documents")

        return jsonify({
            "success": False,
            "error": "Unable to retrieve documents"
        }), 500

@document_bp.route("/upload", methods=["POST"])
def upload_document():

    if "file" not in request.files:
        return jsonify({
            "success": False,
            "error": "No document uploaded"
        }), 400

    file = request.files["file"]

    if not file.filename:
        return jsonify({
            "success": False,
            "error": "Please select a file"
        }), 400

    if not allowed_file(file.filename):
        return jsonify({
            "success": False,
            "error": "Unsupported file format"
        }), 400

    original_filename = secure_filename(file.filename)

    if not original_filename:
        return jsonify({
            "success": False,
            "error": "Invalid filename"
        }), 400

    extension = original_filename.rsplit(".", 1)[1].lower()

    temporary_filename = f"{uuid.uuid4().hex}.{extension}"

    upload_folder = current_app.config["UPLOAD_FOLDER"]

    os.makedirs(upload_folder, exist_ok=True)

    file_path = os.path.join(
        upload_folder,
        temporary_filename
    )

    try:
        file.save(file_path)

        language = request.form.get("language", "en-IN")

        # Step 1: Extract document text.
        document_service = DocumentService()

        result = document_service.extract_text(
            file_path,
            language
        )

        # Step 2: Generate document ID.
        document_id = str(uuid.uuid4())

        # Step 3: Save document in SQLite.
        database = current_app.extensions["database_service"]

        database.save_document(
            document_id=document_id,
            filename=original_filename,
            extracted_text=result["extracted_text"]
        )

        return jsonify({
            "success": True,
            "message": "Document processed and saved successfully",
            "data": {
                "document_id": document_id,
                "filename": original_filename,
                "job_id": result["job_id"],
                "status": result["status"],
                "extracted_text": result["extracted_text"]
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Document processing or storage error"
        )

        return jsonify({
            "success": False,
            "error": "Document processing failed. Please try again."
        }), 500

    finally:
        if os.path.exists(file_path):
            os.remove(file_path)


# --------------------------------------------------
# DOCUMENT ANALYSIS
# --------------------------------------------------

@document_bp.route("/analyze", methods=["POST"])
def analyze_document():

    data = request.get_json(silent=True) or {}

    document_id = data.get("document_id")

    if not isinstance(document_id, str) or not document_id.strip():
        return jsonify({
            "success": False,
            "error": "Document ID is required"
        }), 400

    document_id = document_id.strip()

    try:
        database = current_app.extensions["database_service"]

        # Step 1: Retrieve saved document.
        document = database.get_document(document_id)

        if document is None:
            return jsonify({
                "success": False,
                "error": "Document not found"
            }), 404

        # Step 2: Avoid duplicate analysis.
        existing_obligations = database.get_obligations(document_id)

        if existing_obligations:
            return jsonify({
                "success": True,
                "message": "Document has already been analyzed",
                "data": {
                    "document_id": document_id,
                    "obligations": existing_obligations
                }
            }), 200

        # Step 3: Extract obligations using Sarvam 105B.
        obligation_service = ObligationService()

        result = obligation_service.extract_obligations(
            document["extracted_text"]
        )
        # Step 3.1: Save AI-generated document metadata.
        metadata_updated = database.update_document_metadata(
            document_id=document_id,
            document_title=result.get("document_title"),
            document_type=result.get("document_type")
        )

        if not metadata_updated:
            raise ValueError(
                f"Could not update document metadata: {document_id}"
        )

        # Step 4: Process obligations.
        intelligence_service = IntelligenceService()

        result["obligations"] = (
            intelligence_service.process_obligations(
                result["obligations"]
            )
        )

        # Step 5: Save obligations.
        saved_ids = database.save_obligations(
            document_id,
            result["obligations"]
        )

        # Include generated database IDs.
        for obligation, obligation_id in zip(
            result["obligations"],
            saved_ids
        ):
            obligation["obligation_id"] = obligation_id

        return jsonify({
            "success": True,
            "message": "Document analyzed and obligations saved successfully",
            "data": {
                "document_id": document_id,
                **result
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Document analysis or storage failed"
        )

        return jsonify({
            "success": False,
            "error": "Document analysis failed. Please try again."
        }), 500


# --------------------------------------------------
# GET GLOBAL OBLIGATIONS BY REVIEW STATUS
# --------------------------------------------------

@document_bp.route("/obligations", methods=["GET"])
def get_global_obligations():

    review_status = request.args.get(
        "review_status", "accepted"
    ).strip().lower()

    allowed_review_statuses = {
        "accepted",
        "rejected",
        "pending"
    }

    if review_status not in allowed_review_statuses:
        return jsonify({
            "success": False,
            "error": "Invalid review_status. Use accepted, rejected, or pending."
        }), 400

    try:
        database = current_app.extensions["database_service"]

        obligations = database.get_obligations_by_review_status(
            review_status
        )
        if review_status == "accepted":
            intelligence_service = IntelligenceService()

            obligations = intelligence_service.refresh_task_intelligence(
                obligations
            )

        return jsonify({
            "success": True,
            "review_status": review_status,
            "total_obligations": len(obligations),
            "data": obligations
        }), 200

    except Exception:
        current_app.logger.exception(
            "Global obligation retrieval failed"
        )

        return jsonify({
            "success": False,
            "error": "Unable to retrieve obligations"
        }), 500


# --------------------------------------------------
# GET DOCUMENT OBLIGATIONS
# --------------------------------------------------

@document_bp.route(
    "/<document_id>/obligations",
    methods=["GET"]
)
def get_document_obligations(document_id):

    database = current_app.extensions["database_service"]

    document = database.get_document(document_id)

    if document is None:
        return jsonify({
            "success": False,
            "error": "Document not found"
        }), 404

    obligations = database.get_obligations(document_id)

    return jsonify({
        "success": True,
        "document_id": document_id,
        "total_obligations": len(obligations),
        "data": obligations
    }), 200
# --------------------------------------------------
# DELETE SAVED DOCUMENT
# --------------------------------------------------

@document_bp.route("/<document_id>", methods=["DELETE"])
def delete_document(document_id):
    try:
        database = current_app.extensions["database_service"]

        deleted = database.delete_document(document_id)

        if not deleted:
            return jsonify({
                "success": False,
                "error": "Document not found"
            }), 404

        return jsonify({
            "success": True,
            "message": "Document and its obligations deleted successfully",
            "document_id": document_id
        }), 200

    except Exception:
        current_app.logger.exception("Document deletion failed")

        return jsonify({
            "success": False,
            "error": "Unable to delete document"
        }), 500

# --------------------------------------------------
# PATCH TASK STATUS
# --------------------------------------------------

@document_bp.route(
    "/obligations/<obligation_id>/status",
    methods=["PATCH"]
)
def update_obligation_status(obligation_id):

    data = request.get_json(silent=True) or {}

    status = data.get("status")

    allowed_statuses = {
        "pending",
        "in_progress",
        "completed",
        "cancelled"
    }

    if status not in allowed_statuses:
        return jsonify({
            "success": False,
            "error": "Invalid status"
        }), 400


    database = current_app.extensions["database_service"]

    obligation = database.get_obligation(obligation_id)

    if obligation is None:
        return jsonify({
            "success": False,
            "error": "Obligation not found"
        }), 404

    if obligation.get("review_status") != "accepted":
        return jsonify({
            "success": False,
            "error": "Only accepted obligations can have their task status updated"
        }), 403

    updated = database.update_obligation_status(
        obligation_id,
        status
    )

    if not updated:
        return jsonify({
            "success": False,
            "error": "Obligation not found"
        }), 404

    return jsonify({
        "success": True,
        "message": "Obligation status updated successfully",
        "obligation_id": obligation_id,
        "status": status
    }), 200


# --------------------------------------------------
# ACCEPT / REJECT OBLIGATION
# --------------------------------------------------

@document_bp.route(
    "/obligations/<obligation_id>/review",
    methods=["PATCH"]
)
def review_obligation(obligation_id):

    data = request.get_json(silent=True) or {}

    decision = data.get("decision")

    allowed_decisions = {
        "accepted",
        "rejected"
    }

    if decision not in allowed_decisions:
        return jsonify({
            "success": False,
            "error": "Decision must be 'accepted' or 'rejected'"
        }), 400

    database = current_app.extensions["database_service"]

    updated = database.update_review_status(
        obligation_id,
        decision
    )

    if not updated:
        return jsonify({
            "success": False,
            "error": "Obligation not found"
        }), 404

    obligation = database.get_obligation(obligation_id)

    return jsonify({
        "success": True,
        "message": f"Obligation {decision} successfully",
        "data": obligation
    }), 200


# --------------------------------------------------
# EDIT OBLIGATION
# --------------------------------------------------

@document_bp.route(
    "/obligations/<obligation_id>",
    methods=["PATCH"]
)
def edit_obligation(obligation_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return jsonify({
            "success": False,
            "error": "Provide at least one field to update"
        }), 400

    allowed_fields = {
        "title",
        "description",
        "deadline",
        "deadline_text",
        "priority"
    }

    invalid_fields = set(data.keys()) - allowed_fields

    if invalid_fields:
        return jsonify({
            "success": False,
            "error": "Unsupported fields: "
                     + ", ".join(sorted(invalid_fields))
        }), 400

    database = current_app.extensions["database_service"]

    try:
        updated = database.update_obligation(
            obligation_id,
            data
        )

        if not updated:
            return jsonify({
                "success": False,
                "error": "Obligation not found"
            }), 404

        obligation = database.get_obligation(obligation_id)

        return jsonify({
            "success": True,
            "message": "Obligation updated successfully",
            "data": obligation
        }), 200

    except ValueError as error:
        return jsonify({
            "success": False,
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Obligation update failed"
        )

        return jsonify({
            "success": False,
            "error": "Unable to update obligation"
        }), 500
