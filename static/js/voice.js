(() => {
    "use strict";

    const $ = id => document.getElementById(id);

    const codes = {
        english: "en-IN",
        hindi: "hi-IN",
        kannada: "kn-IN"
    };

    let recorder = null;
    let stream = null;
    let selectedAudio = null;
    let recordedUrl = null;
    let outputUrl = null;
    let busy = false;

    function feedback(message, state = "normal") {
        $("voice-feedback").textContent = message;
        $("voice-feedback").dataset.state = state;
    }

    function updateControls() {
        const recording = recorder?.state === "recording";

        $("voice-start").disabled = busy || recording;
        $("voice-stop").disabled = !recording;
        $("voice-file").disabled = busy || recording;
        $("voice-language").disabled = busy || recording;
        $("voice-transcribe").disabled =
            busy || recording || !selectedAudio;
        $("voice-speak").disabled = busy || recording;
        $("voice-clear").disabled = busy || recording;
    }

    function releaseMicrophone() {
        stream?.getTracks().forEach(track => track.stop());
        stream = null;
    }

    function setAudio(file) {
        selectedAudio = file;

        if (recordedUrl) URL.revokeObjectURL(recordedUrl);

        recordedUrl = URL.createObjectURL(file);

        $("voice-recorded").src = recordedUrl;
        $("voice-recorded").hidden = false;

        updateControls();
    }

    $("voice-start").addEventListener("click", async () => {
        if (busy) return;

        busy = true;
        updateControls();

        try {
            if (!navigator.mediaDevices?.getUserMedia ||
                !window.MediaRecorder) {
                throw new Error(
                    "Recording is unavailable. Please upload audio instead."
                );
            }

            stream = await navigator.mediaDevices.getUserMedia({
                audio: true
            });

            recorder = new MediaRecorder(stream);
            const chunks = [];

            recorder.ondataavailable = event => {
                if (event.data.size) chunks.push(event.data);
            };

            recorder.onstop = () => {
                const mime = recorder.mimeType || "audio/webm";
                const extension = mime.includes("mp4") ? "mp4"
                    : mime.includes("ogg") ? "ogg"
                    : mime.includes("wav") ? "wav"
                    : "webm";

                const file = new File(
                    chunks,
                    `recording.${extension}`,
                    { type: mime }
                );

                releaseMicrophone();

                if (file.size) {
                    setAudio(file);
                    feedback("Recording ready. Select Transcribe audio.");
                } else {
                    feedback("No audio was captured.", "error");
                }

                $("voice-record-title").textContent = "Ready to listen";
                updateControls();
            };

            recorder.onerror = () => {
                releaseMicrophone();
                recorder = null;
                $("voice-record-title").textContent = "Ready to listen";
                feedback("Recording failed. Try uploading audio.", "error");
                updateControls();
            };

            recorder.start();

            $("voice-record-title").textContent = "Listening...";
            feedback("Recording your voice. Press Stop when finished.");

        } catch (error) {
            releaseMicrophone();
            feedback(error.message, "error");
        } finally {
            busy = false;
            updateControls();
        }
    });

    $("voice-stop").addEventListener("click", () => {
        if (recorder?.state === "recording") {
            recorder.stop();
            $("voice-stop").disabled = true;
        }
    });

    $("voice-file").addEventListener("change", event => {
        const file = event.target.files[0];

        if (!file) return;

        setAudio(file);
        feedback("Audio selected. Ready to transcribe.");
    });

    async function apiError(response) {
        const data = await response.json().catch(() => ({}));
        return new Error(data.error || `Request failed (${response.status})`);
    }

    $("voice-transcribe").addEventListener("click", async () => {
        if (busy || !selectedAudio) return;

        busy = true;
        updateControls();
        feedback("Transcribing your audio with Sarvam AI...");

        try {
            const form = new FormData();

            form.append("audio", selectedAudio);
            form.append("language", $("voice-language").value);

            const response = await fetch("/api/voice/transcribe", {
                method: "POST",
                body: form
            });

            if (!response.ok) throw await apiError(response);

            const result = await response.json();

            if (!result.success ||
                typeof result.data?.transcript !== "string") {
                throw new Error("Invalid transcription response.");
            }

            $("voice-text").value = result.data.transcript;

            $("voice-detected").textContent =
                "Detected language: " +
                (result.data.language_code || "Not available");

            feedback("Transcription complete. Review your text.");

        } catch (error) {
            feedback(error.message, "error");
        } finally {
            busy = false;
            updateControls();
        }
    });

    $("voice-speak").addEventListener("click", async () => {
        if (busy) return;

        const text = $("voice-text").value.trim();

        if (!text || text.length > 3000) {
            feedback("Enter between 1 and 3000 characters.", "error");
            return;
        }

        busy = true;
        updateControls();
        feedback("Generating speech with Sarvam AI...");

        try {
            const response = await fetch("/api/voice/speak", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({
                    text,
                    language_code: codes[$("voice-language").value]
                })
            });

            if (!response.ok) throw await apiError(response);

            const blob = await response.blob();

            if (!blob.size || !blob.type.startsWith("audio/")) {
                throw new Error("Invalid audio response.");
            }

            if (outputUrl) URL.revokeObjectURL(outputUrl);

            outputUrl = URL.createObjectURL(blob);

            $("voice-output").src = outputUrl;
            $("voice-output").hidden = false;

            feedback("Speech generated. Press play to listen.");

        } catch (error) {
            feedback(error.message, "error");
        } finally {
            busy = false;
            updateControls();
        }
    });

    $("voice-clear").addEventListener("click", () => {
        $("voice-text").value = "";
        $("voice-detected").textContent = "";
        $("voice-output").pause();
        $("voice-output").removeAttribute("src");
        $("voice-output").hidden = true;

        if (outputUrl) URL.revokeObjectURL(outputUrl);
        outputUrl = null;

        feedback("Transcript cleared.");
    });

    window.addEventListener("pagehide", () => {
        releaseMicrophone();

        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        if (outputUrl) URL.revokeObjectURL(outputUrl);
    });

    updateControls();
})();
