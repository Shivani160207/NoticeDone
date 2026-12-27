
document.addEventListener("DOMContentLoaded", () => {
    const $ = id => document.getElementById(id);

    const workspace = $("extraction-workspace");
    const loading = $("analysis-loading");
    const results = $("extraction-results");
    const errorPanel = $("analysis-error");
    const cards = $("obligation-cards");
    const filter = $("obligation-filter");
    const confirmButton = $("confirm-obligations");
    const analyseButton = $("analyse-button");
    const dialog = $("edit-obligation-dialog");
    const history = $("document-history");
    const historyCount = $("history-count");

    if (!workspace || !analyseButton) return;

    let obligations = [];
    let analysing = false;
    let generation = 0;
    let savedDocuments = [];
    let activeDocumentId = null;
    const reviewErrors = new Map();

    function setEditError(message = "") {
        let panel = $("edit-obligation-error");

        if (!panel) {
            panel = document.createElement("div");
            panel.id = "edit-obligation-error";
            panel.className = "obligation-inline-error";
            panel.setAttribute("role", "alert");
            $("edit-obligation-form").prepend(panel);
        }

        panel.textContent = message;
        panel.hidden = !message;
    }

    function refreshIcons() {
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function notify(message) {
        if (typeof showToast === "function") {
            showToast(message);
        } else {
            window.alert(message);
        }
    }

    function formatDate(date) {
        if (!date) return "Not specified";

        return new Date(date + "T00:00:00")
            .toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    function capitalize(value) {
        return value.charAt(0).toUpperCase() +
            value.slice(1);
    }

    function delay(ms) {
        return new Promise(resolve =>
            setTimeout(resolve, ms)
        );
    }

    function updateStats() {
        const accepted = obligations.filter(
            item => item.status === "accepted"
        ).length;

        const pending = obligations.filter(
            item => item.status === "pending"
        ).length;

        const rejected = obligations.filter(
            item => item.status === "rejected"
        ).length;

        $("extracted-count").textContent =
            obligations.length;

        $("deadline-count").textContent =
            obligations.filter(item => item.deadline).length;

        $("review-count").textContent = pending;
        $("accepted-count").textContent = accepted;

        $("review-summary-text").textContent =
            `${accepted} accepted · ${pending} pending · ` +
            `${rejected} rejected.`;

        confirmButton.disabled =
            accepted === 0 || pending > 0;
    }

    function renderCards() {
        const selectedFilter = filter.value;

        const visible = obligations.filter(item =>
            selectedFilter === "all" ||
            item.status === selectedFilter
        );

        if (!visible.length) {
            cards.innerHTML = `
                <section class="panel obligation-empty">
                    <div class="empty-state">
                        <i data-lucide="inbox"></i>
                        <h3>No matching obligations</h3>
                        <p>Try selecting another filter.</p>
                    </div>
                </section>
            `;

            updateStats();
            refreshIcons();
            return;
        }

        cards.innerHTML = visible.map(item => `
            <article class="obligation-card
                ${escapeHTML(item.status)}">

                <div class="obligation-card-header">

                    <span class="obligation-source">
                        <i data-lucide="file-text"></i>
                        ${escapeHTML(item.source)}

                    </span>

                    <span class="priority-badge
                        priority-${escapeHTML(item.priority)}">
                        ${escapeHTML(capitalize(item.priority))}
                        priority
                    </span>

                </div>

                <h3>${escapeHTML(item.title)}</h3>

                <p class="obligation-description">
                    ${escapeHTML(item.description)}
                </p>

                <div class="obligation-meta">

                    <span class="obligation-meta-item">
                        <i data-lucide="calendar"></i>
                        ${escapeHTML(formatDate(item.deadline))}
                    </span>

                    <span class="review-status
                        status-${escapeHTML(item.status)}">
                        ${escapeHTML(capitalize(item.status))}
                    </span>

                </div>

                <div class="obligation-details">
                    <h4>Eligibility</h4>
                    <p>${escapeHTML(item.eligibility)}</p>
                </div>

                <div class="obligation-details">
                    <h4>Requirements</h4>

                    <ul>
                        ${item.requirements.map(requirement =>
                            `<li>${escapeHTML(requirement)}</li>`
                        ).join("")}
                    </ul>
                </div>

                <div class="evidence-box">

                    <div class="evidence-heading">
                        <i data-lucide="scan-text"></i>
                        Source evidence
                    </div>

                    <blockquote class="evidence-quote">
                        “${escapeHTML(item.evidence)}”
                    </blockquote>

                    <span class="evidence-reference">
                        ${escapeHTML(item.source)} ·
                        Page reference unavailable
                    </span>

                </div>

                <div class="obligation-actions">

                    <button type="button"
                        class="primary-button"
                        data-action="accept"
                        data-id="${escapeHTML(item.id)}"
                        ${item.status === "accepted"
                            ? "disabled" : ""}>

                        <i data-lucide="check"></i>
                        Accept

                    </button>

                    <button type="button"
                        class="outline-button"
                        data-action="edit"
                        data-id="${escapeHTML(item.id)}">

                        <i data-lucide="pencil"></i>
                        Edit

                    </button>

                    <button type="button"
                        class="reject-button"
                        data-action="reject"
                        data-id="${escapeHTML(item.id)}"
                        ${item.status === "rejected"
                            ? "disabled" : ""}>

                        <i data-lucide="x"></i>
                        Reject

                    </button>

                </div>

                ${reviewErrors.has(item.id) ? `
                    <div class="obligation-inline-error"
                         role="alert">
                        ${escapeHTML(reviewErrors.get(item.id))}
                    </div>
                ` : ""}

            </article>
        `).join("");

        updateStats();
        refreshIcons();
    }


    function mapObligation(record, documentItem, analysis) {
        if (!record.obligation_id) {
            throw new Error("Missing backend obligation ID.");
        }

        return {
            id: record.obligation_id,
            documentId: documentItem.backendId,

            title: record.title || "Untitled obligation",
            description: record.description || "",

            source: analysis.document_title ||
                documentItem.file.name,

            page: null,

            deadline: record.deadline || "",
            deadlineText: record.deadline_text || "",

            priority: record.priority || "medium",

            eligibility:
                "Individual eligibility is not available.",

            requirements: Array.isArray(record.required_actions)
                ? record.required_actions
                : [],

            evidence: record.source_evidence || "",

            status: record.review_status || "pending",
            taskStatus: record.status || "pending",

            confidence: record.confidence ?? null,

            dependencies: Array.isArray(record.dependencies)
                ? record.dependencies
                : [],

            requiresConfirmation:
                Boolean(record.requires_confirmation)
        };
    }
    function mapSavedObligation(item, document) {
        return {
            id: item.obligation_id,
            documentId: item.document_id,
            title: item.title,
            description: item.description || "",
            source: document.filename,
            page: "Not available",
            deadline: item.deadline || "",
            deadlineText: item.deadline_text || "",
            priority: item.effective_priority || item.priority || "medium",
            urgency: item.urgency || "",
            eligibility: "See the original document for eligibility details.",
            requirements: item.required_actions || [],
            evidence: item.source_evidence || "No source evidence available.",
            status: item.review_status || "pending",
            taskStatus: item.status || "pending"
        };
    }
    function renderDocumentHistory() {
        if (!history) return;

        historyCount.textContent =
            `${savedDocuments.length} saved document(s)`;

        if (!savedDocuments.length) {
            history.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="folder-open"></i>
                    <p>No saved documents yet.</p>
                    <span>Uploaded and analyzed documents will appear here.</span>
                </div>
            `;
            refreshIcons();
            return;
        }

        history.innerHTML = savedDocuments.map(document => {
            const title =
                document.document_title || document.filename;

            const date = document.created_at
                ? new Date(document.created_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                })
                : "Date unavailable";

            const documentId = escapeHTML(document.document_id);

            return `
                <div class="saved-document-item">
                    <button
                        type="button"
                        class="saved-document-select"
                        data-document-id="${documentId}"
                    >
                        <span class="saved-document-icon">
                            <i data-lucide="file-text"></i>
                        </span>

                        <span class="saved-document-info">
                            <strong>${escapeHTML(title)}</strong>
                            <small>${escapeHTML(date)}</small>
                        </span>
                    </button>

                    <button
                        type="button"
                        class="saved-document-delete"
                        data-delete-document-id="${documentId}"
                        aria-label="Delete ${escapeHTML(title)}"
                    >
                        <i data-lucide="trash-2"></i>
                    </button>
                </div>
            `;
        }).join("");

        refreshIcons();
    }
async function deleteSavedDocument(documentId) {
    const document = savedDocuments.find(
        item => item.document_id === documentId
    );

    if (!document) return;

    const title =
        document.document_title || document.filename;

    const confirmed = window.confirm(
        `Are you sure you want to delete "${title}"?\n\n` +
        "This will permanently delete the saved document " +
        "and all its extracted obligations, including accepted " +
        "and completed tasks. This action cannot be undone."
    );

    if (!confirmed) return;

    try {
        const response = await fetch(
            `/api/documents/${encodeURIComponent(documentId)}`,
            { method: "DELETE" }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.error || "Unable to delete document."
            );
        }

        savedDocuments = savedDocuments.filter(
            item => item.document_id !== documentId
        );

        const wasActive = activeDocumentId === documentId;

        if (wasActive) {
            activeDocumentId = null;
            obligations = [];

            workspace.hidden = true;
            loading.hidden = true;
            results.hidden = true;
            errorPanel.hidden = true;

            updateStats();
        }

        renderDocumentHistory();

        notify("Document and its obligations deleted successfully.");

        if (wasActive) {
            await restoreSavedDocuments();
        }

    } catch (error) {
        console.error("Document deletion failed:", error);
        notify(error.message || "Unable to delete document.");
    }
}

async function selectSavedDocument(documentId) {
    const document = savedDocuments.find(
        item => item.document_id === documentId
    );

    if (!document) return;

    activeDocumentId = documentId;

    const title =
        document.document_title || document.filename;

    await loadSavedDocument(documentId, title);

    renderDocumentHistory();
}
async function restoreSavedDocuments() {
    try {
        const response = await fetch("/api/documents/documents");
        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.error || "Unable to load saved documents."
            );
        }

        savedDocuments = result.data || [];

        renderDocumentHistory();

    } catch (error) {
        console.error("Document history loading failed:", error);

        if (history) {
            historyCount.textContent =
                "Unable to load saved documents.";

            history.innerHTML = `
                <div class="empty-state">
                    <p>Unable to load saved documents.</p>
                </div>
            `;

            refreshIcons();
        }
    }
}

async function startAnalysis() {
        if (analysing) return;

        const documents =
            window.NoticeDoneUpload?.getDocuments() || [];

        if (!documents.length) return;

        analysing = true;
        const currentGeneration = ++generation;
        reviewErrors.clear();

        analyseButton.disabled = true;
        workspace.hidden = false;
        loading.hidden = false;
        results.hidden = true;
        errorPanel.hidden = true;

        obligations = [];

        const progressBar = $("analysis-progress-bar");
        const stage = $("analysis-stage");

        try {
            progressBar.style.width = "0%";

            workspace.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            const api = window.NoticeDoneAPI;

            if (!api) {
                throw new Error("API client unavailable.");
            }

            const extractedObligations = [];
            const totalSteps = documents.length * 3;

            let completedSteps = 0;

            function updateProgress() {
                completedSteps++;

                progressBar.style.width =
                    Math.round(
                        completedSteps / totalSteps * 100
                    ) + "%";
            }

            for (const item of documents) {
                if (currentGeneration !== generation) return;

                stage.textContent =
                    `Extracting text: ${item.file.name}`;

                // Reuse the document already uploaded by upload.js.
                item.backendId =
                    item.backendId || item.serverDocumentId || null;

                if (!item.backendId) {
                    item.uploadStatus = "uploading";

                    try {
                        const uploaded =
                            await api.uploadDocument(
                                item.file,
                                "en-IN"
                            );

                        item.backendId = uploaded.document_id;
                        item.serverDocumentId = uploaded.document_id;
                        item.extractedText = uploaded.extracted_text;
                        item.uploadStatus = "uploaded";

                    } catch (error) {
                        item.uploadStatus = "failed";
                        throw error;
                    }
                }

                if (currentGeneration !== generation) return;

                updateProgress();

                stage.textContent =
                    `Analyzing obligations: ${item.file.name}`;

                if (!item.analysisResult) {
                    item.analysisResult =
                        await api.analyzeDocument(item.backendId);
                }

                if (currentGeneration !== generation) return;

                const analysis = item.analysisResult;

                updateProgress();

                stage.textContent =
                    `Retrieving saved obligations: ${item.file.name}`;

                const records =
                    await api.getObligations(item.backendId);

                if (currentGeneration !== generation) return;

                records.forEach(record => {
                    extractedObligations.push(
                        mapObligation(record, item, analysis)
                    );
                });

                updateProgress();
            }

            if (currentGeneration !== generation) return;

            obligations = extractedObligations;

            filter.value = "all";

            loading.hidden = true;
            results.hidden = false;

            renderCards();

            notify(
                `${obligations.length} real obligation(s) extracted.`
            );

        } catch (error) {
            if (currentGeneration !== generation) return;

            loading.hidden = true;
            results.hidden = true;
            errorPanel.hidden = false;

            $("analysis-error-message").textContent =
                error.message || "Document analysis failed.";

            console.error(error);

        } finally {
            if (currentGeneration === generation) {
                analysing = false;

                analyseButton.disabled =
                    !window.NoticeDoneUpload?.getDocuments().length;
            }
        }
    }

    function openEditor(item) {
        $("edit-obligation-id").value = item.id;
        $("edit-obligation-title").value = item.title;

        $("edit-obligation-description").value =
            item.description;

        $("edit-obligation-deadline").value =
            item.deadline;

        $("edit-obligation-priority").value =
            item.priority;

        setEditError();
        dialog.showModal();
    }

    let reviewSaving = false;

    cards.addEventListener("click", async event => {
        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button || reviewSaving || analysing) return;

        const item = obligations.find(
            entry => entry.id === button.dataset.id
        );

        if (!item) return;

        const action = button.dataset.action;

        if (action === "edit") {
            openEditor(item);
            return;
        }

        if (!["accept", "reject"].includes(action)) return;

        const decision = action === "accept"
            ? "accepted"
            : "rejected";

        if (item.status === decision) return;

        const currentGeneration = generation;

        reviewSaving = true;

        const actionButtons = cards.querySelectorAll(
            "button[data-action]"
        );

        actionButtons.forEach(control => {
            control.disabled = true;
        });

        confirmButton.disabled = true;

        try {
            const api = window.NoticeDoneAPI;

            if (!api) {
                throw new Error("API client unavailable.");
            }

            const saved = await api.reviewObligation(
                item.id,
                decision
            );

            if (!saved ||
                saved.obligation_id !== item.id ||
                saved.review_status !== decision) {
                throw new Error(
                    "Unable to verify saved review state."
                );
            }

            if (currentGeneration !== generation) return;

            item.status = saved.review_status;
            item.taskStatus = saved.status;
            reviewErrors.delete(item.id);

            notify(
                `Obligation ${saved.review_status} successfully.`
            );

        } catch (error) {
            if (currentGeneration !== generation) return;

            const message =
                "Could not save your review. " +
                (error.message || "Please try again.");

            reviewErrors.set(item.id, message);
            notify(message);

            console.error(error);

        } finally {
            reviewSaving = false;

            if (currentGeneration === generation) {
                renderCards();
            }
        }
    });

    $("edit-obligation-form").addEventListener(
        "submit", async event => {

            event.preventDefault();

            if (reviewSaving || analysing) return;

            const item = obligations.find(entry =>
                entry.id === $("edit-obligation-id").value
            );

            if (!item) return;

            const title =
                $("edit-obligation-title").value.trim();

            if (!title) {
                setEditError(
                    "Please enter an obligation title."
                );
                return;
            }

            const changes = {
                title: title,

                description:
                    $("edit-obligation-description").value.trim(),

                deadline:
                    $("edit-obligation-deadline").value || null,

                priority:
                    $("edit-obligation-priority").value
            };

            const currentGeneration = generation;

            const form = $("edit-obligation-form");

            const controls = Array.from(
                form.querySelectorAll(
                    "input, textarea, select, button"
                )
            );

            const previousStates = controls.map(
                control => control.disabled
            );

            reviewSaving = true;

            controls.forEach(control => {
                control.disabled = true;
            });

            confirmButton.disabled = true;

            try {
                const api = window.NoticeDoneAPI;

                if (!api) {
                    throw new Error("API client unavailable.");
                }

                const saved = await api.editObligation(
                    item.id,
                    changes
                );

                if (!saved ||
                    saved.obligation_id !== item.id) {
                    throw new Error(
                        "Unable to verify saved changes."
                    );
                }

                if (currentGeneration !== generation) return;

                item.title = saved.title;
                item.description = saved.description || "";
                item.deadline = saved.deadline || "";
                item.deadlineText = saved.deadline_text || "";
                item.priority = saved.priority;
                item.status = saved.review_status;
                item.taskStatus = saved.status;

                setEditError();
                dialog.close();

                notify("Obligation changes saved successfully.");

            } catch (error) {
                if (currentGeneration !== generation) return;

                const message =
                    "Could not save your changes. " +
                    (error.message || "Please try again.");

                setEditError(message);
                notify(message);

                console.error(error);

            } finally {
                reviewSaving = false;

                controls.forEach((control, index) => {
                    control.disabled = previousStates[index];
                });

                if (currentGeneration === generation) {
                    renderCards();
                }
            }
        }
    );

    $("close-edit-dialog").addEventListener(
        "click", () => dialog.close()
    );

    $("cancel-edit").addEventListener(
        "click", () => dialog.close()
    );

    filter.addEventListener("change", renderCards);
    if (history) {
        history.addEventListener("click", event => {
            const deleteButton = event.target.closest(
                "button[data-delete-document-id]"
            );

            if (deleteButton) {
                deleteSavedDocument(
                    deleteButton.dataset.deleteDocumentId
                );
                return;
            }

            const selectButton = event.target.closest(
                "button[data-document-id]"
            );

            if (!selectButton) return;

            selectSavedDocument(
                selectButton.dataset.documentId
            );
        });
    }

    $("retry-analysis").addEventListener(
        "click", startAnalysis
    );

    confirmButton.addEventListener("click", () => {
        if (reviewSaving || analysing) return;

        const accepted = obligations.filter(
            item => item.status === "accepted"
        );

        if (!accepted.length ||
            obligations.some(item => item.status === "pending")) {
            return;
        }

        notify(
            `Review complete. ${accepted.length} accepted obligation(s) saved. ` +
            "Task integration is not yet available."
        );
    });

    async function loadSavedDocument(
        documentId,
        documentTitle = "Saved document"
    ) {
        if (analysing || reviewSaving) return;

        if (!documentId) {
            notify("Document ID is required.");
            return;
        }

        analysing = true;
        const currentGeneration = ++generation;
        reviewErrors.clear();

        workspace.hidden = false;
        loading.hidden = false;
        results.hidden = true;
        errorPanel.hidden = true;

        analyseButton.disabled = true;

        try {
            $("analysis-stage").textContent =
                "Retrieving saved obligations...";

            $("analysis-progress-bar").style.width = "30%";

            const records =
                await window.NoticeDoneAPI.getObligations(
                    documentId
                );

            if (currentGeneration !== generation) return;

            const documentItem = {
                backendId: documentId,
                file: {
                    name: documentTitle
                }
            };

            const analysis = {
                document_title: documentTitle
            };

            obligations = records.map(record =>
                mapObligation(
                    record,
                    documentItem,
                    analysis
                )
            );

            filter.value = "all";

            $("analysis-progress-bar").style.width = "100%";

            loading.hidden = true;
            results.hidden = false;

            renderCards();

            workspace.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            notify(
                `${obligations.length} saved obligation(s) loaded.`
            );

        } catch (error) {
            if (currentGeneration !== generation) return;

            loading.hidden = true;
            results.hidden = true;
            errorPanel.hidden = false;

            $("analysis-error-message").textContent =
                error.message ||
                "Unable to retrieve saved obligations.";

            console.error(error);

        } finally {
            if (currentGeneration === generation) {
                analysing = false;

                analyseButton.disabled =
                    !window.NoticeDoneUpload?.getDocuments().length;
            }
        }
    }

    window.NoticeDoneExtraction = {
        loadSavedDocument: loadSavedDocument,
        start: startAnalysis,

        reset() {
            generation++;
            analysing = false;
            obligations = [];

            workspace.hidden = true;
            loading.hidden = true;
            results.hidden = true;
            errorPanel.hidden = true;

            cards.replaceChildren();

            if (dialog.open) dialog.close();

            updateStats();
        }
    };

    refreshIcons();
    restoreSavedDocuments();
});
