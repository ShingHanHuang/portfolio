const form = document.getElementById("contact-form");
const messagesInput = document.getElementById("messages");
const responseEl = document.getElementById("response");
const evidenceSection = document.getElementById("evidence-section");
const evidenceList = document.getElementById("evidence-list");
const confidenceSection = document.getElementById("confidence-section");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const prompt = messagesInput.value.trim();
  if (!prompt) {
    responseEl.textContent = "Please enter a message before submitting.";
    return;
  }

  const retrievalMethod = document.getElementById("retrieval-method").value;

  responseEl.textContent = "Thinking...";
  evidenceSection.hidden = true;
  confidenceSection.hidden = true;

  try {
    const res = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: prompt, retrievalMethod }),
    });

    const data = await res.json();
    responseEl.textContent = data.botResponse ?? "No response received.";

    // Display retrieved evidence
    if (data.retrievedDocuments && data.retrievedDocuments.length > 0) {
      evidenceList.innerHTML = "";
      data.retrievedDocuments.forEach((doc, i) => {
        const li = document.createElement("li");
        const score = doc.relevanceScore != null ? (doc.relevanceScore * 100).toFixed(1) + "%" : "N/A";
        li.innerHTML = `<strong>[${i + 1}] ${doc.docName} — chunk ${doc.chunkIndex} (score: ${score})</strong><br>${doc.chunkText}`;
        evidenceList.appendChild(li);
      });
      evidenceSection.hidden = false;
    }

    // Display confidence metrics
    if (data.confidenceMetrics) {
      const cm = data.confidenceMetrics;
      const fmt = (v) => v != null ? (v * 100).toFixed(1) + "%" : "N/A";
      document.getElementById("conf-overall").textContent = fmt(cm.overallConfidence);
      document.getElementById("conf-retrieval").textContent = fmt(cm.retrievalConfidence);
      document.getElementById("conf-response").textContent = fmt(cm.responseConfidence);
      document.getElementById("conf-method").textContent = cm.retrievalMethod ?? "—";
      confidenceSection.hidden = false;
    }
  } catch (err) {
    responseEl.textContent = "Something went wrong. Please try again.";
  }
});

// Log click events on the "Submit" button
document.getElementById("submit").addEventListener("click", () => {
  logEvent("click", "Send Button");
});
// Log hover and focus events on the input field
document.getElementById("messages").addEventListener("mouseover", () => {
  logEvent("hover", "User Input");
});
document.getElementById("messages").addEventListener("focus", () => {
  logEvent("focus", "User Input");
});
// Function to log events to the server
function logEvent(type, element) {
  fetch("/log-event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      eventType: type,
      elementName: element,
      timestamp: new Date(),
    }),
  });
}

// ── Document upload ──────────────────────────────────────────────────────────

const uploadBtn = document.getElementById("upload-btn");
const documentFileInput = document.getElementById("document-upload");
const uploadStatus = document.getElementById("upload-status");
const documentList = document.getElementById("documents-list");
const fileNameDisplay = document.getElementById("file-name-display");

if (documentFileInput && fileNameDisplay) {
  documentFileInput.addEventListener("change", () => {
    fileNameDisplay.textContent = documentFileInput.files[0]?.name ?? "No file chosen";
  });
}

uploadBtn.addEventListener("click", async () => {
  const file = documentFileInput.files[0];
  if (!file) {
    alert("Choose a file first.");
    return;
  }

  uploadStatus.textContent = "Uploading…";
  uploadBtn.disabled = true;

  const formData = new FormData();
  formData.append("document", file);

  try {
    const res = await fetch("/upload-document", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const err = await res.text();
      uploadStatus.textContent = `Upload failed: ${err}`;
      return;
    }

    const data = await res.json();
    uploadStatus.textContent = `"${data.filename}" uploaded successfully (${data.chunkCount} chunk${data.chunkCount !== 1 ? "s" : ""}).`;
    documentFileInput.value = "";
    await loadDocuments();
  } catch (err) {
    uploadStatus.textContent = "Something went wrong during upload.";
  } finally {
    uploadBtn.disabled = false;
  }
});

async function loadDocuments() {
  try {
    const res = await fetch("/documents");
    if (!res.ok) return;
    const docs = await res.json();

    documentList.innerHTML = "";
    if (docs.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No documents uploaded yet.";
      documentList.appendChild(li);
      return;
    }

    docs.forEach((doc) => {
      const li = document.createElement("li");
      const date = doc.processedAt
        ? new Date(doc.processedAt).toLocaleString()
        : "—";
      li.textContent = `${doc.filename} — ${doc.processingStatus} (${date})`;
      documentList.appendChild(li);
    });
  } catch (err) {
    console.error("Failed to load documents:", err);
  }
}

// Load documents on page initialisation
loadDocuments();
