
document.addEventListener("DOMContentLoaded", () => {
    const input = document.getElementById("file-input");
    const dropZone = document.getElementById("drop-zone");
    const fileList = document.getElementById("selected-files");
    const fileCount = document.getElementById("file-count");
    const previewArea = document.getElementById("preview-area");
    const previewName = document.getElementById("preview-name");
    const errors = document.getElementById("upload-errors");
    const clearButton = document.getElementById("clear-files");
    const analyseButton = document.getElementById("analyse-button");

    if (!input || !dropZone) return;

    const MAX_SIZE = 10 * 1024 * 1024;
    const MAX_FILES = 10;

        const allowedTypes = {
        pdf: "application/pdf",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        png: "image/png"
    };

    let documents = [];
    let selectedId = null;
    let nextId = 1;

    function refreshIcons() {
        if (window.lucide) {
            lucide.createIcons();
        }
    }

    function formatSize(bytes) {
        if (bytes < 1024) {
            return `${bytes} B`;
        }

        if (bytes < 1024 * 1024) {
            return `${(bytes / 1024).toFixed(1)} KB`;
        }

        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    function getExtension(name) {
        return name.split(".").pop().toLowerCase();
    }

    function displayErrors(messages) {
        errors.textContent = messages.join("\n");
        errors.hidden = messages.length === 0;
    }

    function validateFile(file) {
        const extension = getExtension(file.name);

        if (!allowedTypes[extension]) {
            return `${file.name}: unsupported file format.`;
        }

        if (file.type && file.type !== allowedTypes[extension]) {
            return `${file.name}: file type does not match its extension.`;
        }

        if (file.size > MAX_SIZE) {
            return `${file.name}: exceeds the 10 MB limit.`;
        }

        if (file.size === 0) {
            return `${file.name}: file is empty.`;
        }

        const duplicate = documents.some(doc =>
            doc.file.name === file.name &&
            doc.file.size === file.size &&
            doc.file.lastModified === file.lastModified
        );

        if (duplicate) {
            return `${file.name}: already selected.`;
        }

        return null;
    }

    function addFiles(files) {
        const messages = [];

        Array.from(files).forEach(file => {
            if (documents.length >= MAX_FILES) {
                messages.push("Maximum 10 documents allowed.");
                return;
            }

            const error = validateFile(file);

            if (error) {
                messages.push(error);
                return;
            }

            const extension = getExtension(file.name);

            const previewBlob = new Blob(
                [file],
                { type: allowedTypes[extension] }
            );

            const documentItem = {
             id: nextId++,
             file: file,
             extension: extension,
             url: URL.createObjectURL(previewBlob),
             backendId: null,
             extractedText: null,
             uploadStatus: "pending"
};

            documents.push(documentItem);

            if (selectedId === null) {
                selectedId = documentItem.id;
            }
        });

        displayErrors([...new Set(messages)]);

        renderDocuments();
    }

    function createEmptyState(icon, heading, message) {
        const container = document.createElement("div");
        container.className = "empty-state";

        const iconElement = document.createElement("i");
        iconElement.setAttribute("data-lucide", icon);

        const title = document.createElement("h3");
        title.textContent = heading;

        const description = document.createElement("p");
        description.textContent = message;

        container.append(iconElement, title, description);

        return container;
    }

    function removeDocument(id) {
        const item = documents.find(doc => doc.id === id);

        if (!item) return;

        documents = documents.filter(doc => doc.id !== id);

        if (selectedId === id) {
            selectedId = documents[0]?.id ?? null;
        }

        renderDocuments();
        URL.revokeObjectURL(item.url);
        displayErrors([]);
    }

    function renderDocuments() {
            if (window.NoticeDoneExtraction) {
        window.NoticeDoneExtraction.reset();
    }
        fileList.replaceChildren();

        fileCount.textContent = documents.length
            ? `${documents.length} document(s) selected`
            : "No documents selected";

        clearButton.hidden = documents.length === 0;
        analyseButton.disabled = documents.length === 0;

        if (documents.length === 0) {
            fileList.append(
                createEmptyState(
                    "file-plus",
                    "Nothing here yet",
                    "Add a notice to get started."
                )
            );
        }

        documents.forEach(item => {
            const row = document.createElement("div");

            row.className = "file-row" +
                (selectedId === item.id ? " selected" : "");

            const select = document.createElement("button");
            select.className = "file-select";
            select.type = "button";

            select.setAttribute(
                "aria-pressed",
                String(selectedId === item.id)
            );

            const icon = document.createElement("i");

            icon.setAttribute(
                "data-lucide",
                item.extension === "pdf" ? "file-text" : "image"
            );

            const info = document.createElement("div");
            info.className = "file-info";

            const name = document.createElement("strong");
            name.textContent = item.file.name;

            const details = document.createElement("small");

            details.textContent =
                `${item.extension.toUpperCase()} · ` +
                `${formatSize(item.file.size)} · Ready`;

            info.append(name, details);
            select.append(icon, info);

            select.addEventListener("click", () => {
                selectedId = item.id;
                renderDocuments();
            });

            const remove = document.createElement("button");
            remove.className = "remove-file";
            remove.type = "button";

            remove.setAttribute(
                "aria-label",
                `Remove ${item.file.name}`
            );

            const removeIcon = document.createElement("i");
            removeIcon.setAttribute("data-lucide", "x");

            remove.append(removeIcon);

            remove.addEventListener("click", () => {
                removeDocument(item.id);
            });

            row.append(select, remove);
            fileList.append(row);
        });

        renderPreview();
        refreshIcons();
    }

    function renderPreview() {
        previewArea.replaceChildren();

        const item = documents.find(doc => doc.id === selectedId);

        if (!item) {
            previewName.textContent =
                "Select a document to inspect it";

            previewArea.append(
                createEmptyState(
                    "file-search",
                    "No document selected",
                    "Your original document will appear here."
                )
            );

            return;
        }

        previewName.textContent = item.file.name;

        if (item.extension === "pdf") {
            const frame = document.createElement("iframe");
            frame.src = item.url;
            frame.title = `Preview of ${item.file.name}`;
            previewArea.append(frame);
        } else {
            const image = document.createElement("img");
            image.src = item.url;
            image.alt = `Preview of ${item.file.name}`;

            image.addEventListener("error", () => {
                previewArea.replaceChildren(
                    createEmptyState(
                        "alert-circle",
                        "Preview unavailable",
                        "This image may be damaged or unsupported."
                    )
                );

                refreshIcons();
            });

            previewArea.append(image);
        }
    }

    dropZone.addEventListener("click", () => {
        input.click();
    });

    dropZone.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            input.click();
        }
    });

    input.addEventListener("change", () => {
        addFiles(input.files);
        input.value = "";
    });

    ["dragenter", "dragover"].forEach(eventName => {
        dropZone.addEventListener(eventName, event => {
            event.preventDefault();
            dropZone.classList.add("dragging");
        });
    });

    dropZone.addEventListener("dragleave", event => {
        if (!dropZone.contains(event.relatedTarget)) {
            dropZone.classList.remove("dragging");
        }
    });

    dropZone.addEventListener("drop", event => {
        event.preventDefault();
        dropZone.classList.remove("dragging");

        if (event.dataTransfer.files.length) {
            addFiles(event.dataTransfer.files);
        }
    });

    clearButton.addEventListener("click", () => {
        const previousDocuments = documents;

        documents = [];
        selectedId = null;

        displayErrors([]);
        renderDocuments();

        previousDocuments.forEach(doc => {
            URL.revokeObjectURL(doc.url);
        });
    });

    
async function uploadDocument(item) {
    // Avoid uploading the same selected file again.
    if (item.serverDocumentId) {
        return item.serverDocumentId;
    }

    const formData = new FormData();

    formData.append("file", item.file);
    formData.append("language", "en-IN");

    const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(
            result.error || `Upload failed for ${item.file.name}`
        );
    }

    item.serverDocumentId = result.data.document_id;

    return item.serverDocumentId;
}

analyseButton.addEventListener("click", async () => {
    if (!documents.length) return;

    analyseButton.disabled = true;
    analyseButton.textContent = "Uploading documents...";

    const uploadedIds = [];

    try {
        for (const item of documents) {
            const documentId = await uploadDocument(item);
            uploadedIds.push(documentId);
        }

        console.log("Successfully uploaded document IDs:", uploadedIds);

        if (window.NoticeDoneExtraction) {
            await window.NoticeDoneExtraction.start(uploadedIds);
        } else {
            throw new Error("Analysis module is not loaded.");
        }

    } catch (error) {
        console.error("Document upload error:", error);

        displayErrors([error.message]);

        if (typeof showToast === "function") {
            showToast(error.message);
        } else {
            window.alert(error.message);
        }

    } finally {
        analyseButton.disabled = false;
        analyseButton.textContent = "Analyse documents";
    }
});
   window.NoticeDoneUpload = Object.freeze({
    getDocuments() {
        return [...documents];
    }
});

    renderDocuments();
});
