/* Demo submission form — logic moved verbatim from the inline script in index.html */
(() => {
        const form = document.querySelector("#demo-form");
        const fileInput = document.querySelector("#demo-file");
        const dropzone = document.querySelector("#dropzone");
        const fileName = document.querySelector("#file-name");
        const dropMain = document.querySelector("#drop-main");
        const status = document.querySelector("#form-status");
        const submitButton = document.querySelector("#submit-button");
        const maxFileSize = 25 * 1024 * 1024;
        const allowedExtensions = /\.(mp3|wav|m4a)$/i;

        function showStatus(message, state) {
          status.textContent = message;
          status.dataset.state = state;
        }

        function updateFile(file) {
          fileName.textContent = file ? file.name : "";
          dropMain.textContent = file ? "Demo selected" : "Drag & drop your demo, or browse";
        }

        function validateFile(file) {
          if (!allowedExtensions.test(file.name)) {
            return "Please choose an MP3, WAV, or M4A audio file.";
          }
          if (file.size > maxFileSize) {
            return "Your demo must be 25 MB or smaller.";
          }
          return "";
        }

        fileInput.addEventListener("change", () => {
          const file = fileInput.files[0];
          updateFile(file);
          if (file) showStatus(validateFile(file), validateFile(file) ? "error" : "");
        });

        ["dragenter", "dragover"].forEach((eventName) => {
          dropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            dropzone.classList.add("dragging");
          });
        });
        ["dragleave", "drop"].forEach((eventName) => {
          dropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            dropzone.classList.remove("dragging");
          });
        });
        dropzone.addEventListener("drop", (event) => {
          const file = event.dataTransfer.files[0];
          if (!file) return;
          const transfer = new DataTransfer();
          transfer.items.add(file);
          fileInput.files = transfer.files;
          updateFile(file);
          const error = validateFile(file);
          showStatus(error, error ? "error" : "");
        });

        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          showStatus("", "");
          const file = fileInput.files[0];
          const link = form.elements.demoUrl.value.trim();
          if (!file && !link) {
            showStatus("Choose an audio file or add a demo link before submitting.", "error");
            return;
          }
          if (file && link) {
            showStatus("Please submit a file or a link, not both.", "error");
            return;
          }
          if (file) {
            const fileError = validateFile(file);
            if (fileError) {
              showStatus(fileError, "error");
              return;
            }
          }
          if (link) {
            try {
              if (new URL(link).protocol !== "https:") throw new Error();
            } catch {
              showStatus("Please enter a valid HTTPS demo link.", "error");
              return;
            }
          }

          submitButton.disabled = true;
          submitButton.textContent = "Transmitting…";
          showStatus("Sending your demo…", "");
          try {
            const apiBase = (window.KX_API_BASE_URL || "").replace(/\/$/, "");
            const sessionResponse = await fetch(`${apiBase}/api/me`, { credentials: "include", headers: { Accept: "application/json" } });
            const session = await sessionResponse.json();
            if (!session.user) throw new Error("SIGN_IN_REQUIRED");

            const response = await fetch(`${apiBase}/api/demos`, { method: "POST", credentials: "include", body: new FormData(form) });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Your demo could not be sent. Please try again later.");
            form.reset();
            updateFile(null);
            showStatus("Demo received — thanks for sending us your sound.", "success");
            window.dispatchEvent(new Event("kx:demos-updated"));
          } catch (error) {
            if (error.message === "SIGN_IN_REQUIRED") {
              showStatus("Create or sign in to an account before submitting a demo.", "error");
              document.querySelector("#auth-backdrop").classList.add("is-open");
              document.body.classList.add("portal-open");
            } else {
              showStatus(error.message || "Your demo could not be sent. Please try again later.", "error");
            }
          } finally {
            submitButton.disabled = false;
            submitButton.innerHTML = 'Transmit demo <span aria-hidden="true">↗</span>';
          }
        });
      })();
