
(() => {
    "use strict";

    const BASE_URL = "/api/documents";

    async function request(path, options = {}) {
        let response;

        try {
            response = await fetch(
                `${BASE_URL}${path}`,
                options
            );
        } catch (error) {
            throw new Error(
                "Unable to connect to NoticeDone server."
            );
        }

        const result = await response.json().catch(() => null);

        if (!response.ok || !result || result.success === false) {
            throw new Error(
                result?.error ||
                result?.message ||
                `Request failed (HTTP ${response.status}).`
            );
        }

        return result;
    }

    function jsonOptions(method, data) {
        return {
            method,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        };
    }

    function requireId(id) {
        if (!id) {
            throw new Error("A valid record ID is required.");
        }

        return encodeURIComponent(id);
    }

    async function uploadDocument(file, language = "en-IN") {
        if (!(file instanceof File)) {
            throw new Error("Please select a valid document.");
        }

        const formData = new FormData();

        formData.append("file", file);
        formData.append("language", language);

        const result = await request("/upload", {
            method: "POST",
            body: formData
        });

        if (!result.data?.document_id) {
            throw new Error(
                "Server did not return a document ID."
            );
        }

        return result.data;
    }

    async function analyzeDocument(documentId) {
        requireId(documentId);

        const result = await request(
            "/analyze",
            jsonOptions("POST", {
                document_id: documentId
            })
        );

        if (!Array.isArray(result.data?.obligations)) {
            throw new Error(
                "Server returned an invalid analysis response."
            );
        }

        return result.data;
    }

    async function getObligations(documentId) {
        const result = await request(
            `/${requireId(documentId)}/obligations`,
            {
                method: "GET"
            }
        );

        if (!Array.isArray(result.data)) {
            throw new Error(
                "Server returned invalid obligation records."
            );
        }

        return result.data;
    }

    async function getDocumentHistory() {
        const result = await request(
            "/documents",
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!Array.isArray(result.data)) {
            throw new Error(
                "Server returned invalid document history."
            );
        }

        return result.data;
    }

    async function getAcceptedObligations() {
        const result = await request(
            "/obligations?review_status=accepted",
            {
                method: "GET",
                cache: "no-store"
            }
        );

        if (!Array.isArray(result.data)) {
            throw new Error(
                "Server returned invalid accepted obligations."
            );
        }

        return result.data;
    }

    async function reviewObligation(obligationId, decision) {
        if (!["accepted", "rejected"].includes(decision)) {
            throw new Error("Invalid review decision.");
        }

        const result = await request(
            `/obligations/${requireId(obligationId)}/review`,
            jsonOptions("PATCH", {
                decision
            })
        );

        return result.data;
    }

    async function editObligation(obligationId, changes) {
        const allowedFields = [
            "title",
            "description",
            "deadline",
            "deadline_text",
            "priority"
        ];

        const payload = Object.fromEntries(
            Object.entries(changes).filter(
                ([key]) => allowedFields.includes(key)
            )
        );

        if (!Object.keys(payload).length) {
            throw new Error("No valid changes provided.");
        }

        const result = await request(
            `/obligations/${requireId(obligationId)}`,
            jsonOptions("PATCH", payload)
        );

        return result.data;
    }

    async function updateTaskStatus(obligationId, status) {
        const allowedStatuses = [
            "pending",
            "in_progress",
            "completed",
            "cancelled"
        ];

        if (!allowedStatuses.includes(status)) {
            throw new Error("Invalid task status.");
        }

        return request(
            `/obligations/${requireId(obligationId)}/status`,
            jsonOptions("PATCH", {
                status
            })
        );
    }

    window.NoticeDoneAPI = Object.freeze({
        uploadDocument,
        analyzeDocument,
        getObligations,
        getAcceptedObligations,
        getDocumentHistory,
        reviewObligation,
        editObligation,
        updateTaskStatus
    });

})();
