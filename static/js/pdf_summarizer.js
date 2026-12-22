document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("pdfApp");
  if (!root) return;

  const summarizeUrl = root.dataset.summarizeUrl;
  const deleteBaseUrl = root.dataset.deleteBaseUrl;
  const notesUrl = root.dataset.notesUrl;

  const dropzone = document.getElementById("pdfDropzone");
  const fileInput = document.getElementById("pdfFileInput");
  const fileInfo = document.getElementById("selectedFileInfo");
  const fileNameEl = document.getElementById("selectedFileName");
  const fileSizeEl = document.getElementById("selectedFileSize");
  const clearFileBtn = document.getElementById("clearPdfBtn");
  const summarizeBtn = document.getElementById("summarizePdfBtn");
  const errorBox = document.getElementById("pdfError");
  const loadingBox = document.getElementById("pdfLoading");
  const resultCard = document.getElementById("pdfResultCard");
  const summaryContent = document.getElementById("pdfSummaryContent");
  const summaryMeta = document.getElementById("pdfSummaryMeta");
  const summaryTitle = document.getElementById("pdfSummaryTitle");
  const copySummaryBtn = document.getElementById("copySummaryBtn");
  const saveAsNoteBtn = document.getElementById("saveSummaryNoteBtn");
  const historyList = document.getElementById("pdfHistoryList");

  let selectedFile = null;
  let lastRecord = null;

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("d-none");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setFile(file) {
    showError("");
    if (!file) {
      selectedFile = null;
      fileInfo.classList.add("d-none");
      summarizeBtn.disabled = true;
      fileInput.value = "";
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      showError("Please select a valid PDF (.pdf) file.");
      return;
    }
    if (file.size === 0) {
      showError("The selected PDF file is empty.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showError("PDF exceeds the 10 MB upload limit.");
      return;
    }
    selectedFile = file;
    fileNameEl.textContent = file.name;
    fileSizeEl.textContent = formatBytes(file.size);
    fileInfo.classList.remove("d-none");
    summarizeBtn.disabled = false;
  }

  function displayRecord(record) {
    lastRecord = record;
    summaryTitle.textContent = record.filename;
    summaryMeta.textContent = `${record.page_count} page${record.page_count === 1 ? "" : "s"} · ${record.char_count.toLocaleString()} characters · ${record.created_at}`;
    Nova.setSafeMarkdown(summaryContent, record.summary);
    resultCard.classList.remove("d-none");
  }

  function prependHistoryItem(record) {
    if (!historyList) return;
    historyList.querySelector(".pdf-empty")?.remove();
    const row = document.createElement("div");
    row.className = "d-flex align-items-center justify-content-between gap-2 p-3 rounded-3 border";
    row.style.borderColor = "var(--border)";
    row.dataset.id = record.id;

    const info = document.createElement("div");
    info.className = "min-w-0";
    info.style.cursor = "pointer";
    const title = document.createElement("div");
    title.className = "fw-semibold small text-truncate";
    title.textContent = record.filename;
    const meta = document.createElement("div");
    meta.className = "text-subtle";
    meta.style.fontSize = "0.75rem";
    meta.textContent = `${record.page_count} pages · ${record.created_at}`;
    info.append(title, meta);
    info.addEventListener("click", () => displayRecord(record));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-sm btn-glass text-danger py-1 px-2";
    delBtn.title = "Delete summary";
    delBtn.innerHTML = '<i class="bi bi-trash3"></i>';
    delBtn.addEventListener("click", async () => {
      try {
        await Nova.fetchJSON(`${deleteBaseUrl}${record.id}/`, { method: "DELETE" });
        row.remove();
        Nova.toast("Summary removed.", "success");
      } catch (err) {
        Nova.toast(err.message, "error");
      }
    });

    row.append(info, delBtn);
    historyList.prepend(row);
  }

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", () => setFile(fileInput.files?.[0] || null));
  clearFileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setFile(null);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
    });
  });
  dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) setFile(file);
  });

  summarizeBtn.addEventListener("click", async () => {
    if (!selectedFile) return;
    showError("");
    loadingBox.classList.remove("d-none");
    summarizeBtn.disabled = true;

    const formData = new FormData();
    formData.append("pdf", selectedFile);

    try {
      const { record } = await Nova.fetchJSON(summarizeUrl, {
        method: "POST",
        body: formData,
      });
      displayRecord(record);
      prependHistoryItem(record);
      Nova.toast("PDF summarized successfully!", "success");
    } catch (err) {
      showError(err.message || "Failed to summarize PDF.");
    } finally {
      loadingBox.classList.add("d-none");
      summarizeBtn.disabled = false;
    }
  });

  copySummaryBtn.addEventListener("click", () => {
    if (lastRecord) Nova.copyText(lastRecord.summary, "Summary copied!");
  });

  saveAsNoteBtn.addEventListener("click", async () => {
    if (!lastRecord) return;
    try {
      await Nova.fetchJSON(notesUrl, {
        method: "POST",
        body: JSON.stringify({
          title: `Summary: ${lastRecord.filename}`,
          content: lastRecord.summary,
          category: "study",
          is_pinned: false,
        }),
      });
      Nova.toast("Saved summary to Notes!", "success");
    } catch (err) {
      Nova.toast(err.message || "Could not save note.", "error");
    }
  });

  // Wire existing history items
  historyList?.querySelectorAll("[data-record-id]").forEach((row) => {
    const id = Number(row.dataset.recordId);
    row.querySelector(".pdf-history-open")?.addEventListener("click", () => {
      const raw = row.querySelector(".pdf-history-raw")?.textContent || "";
      displayRecord({
        id,
        filename: row.dataset.filename,
        page_count: Number(row.dataset.pages || 0),
        char_count: Number(row.dataset.chars || 0),
        summary: raw,
        created_at: row.dataset.created || "",
      });
    });
    row.querySelector(".pdf-history-del")?.addEventListener("click", async () => {
      try {
        await Nova.fetchJSON(`${deleteBaseUrl}${id}/`, { method: "DELETE" });
        row.remove();
        Nova.toast("Summary removed.", "success");
      } catch (err) {
        Nova.toast(err.message, "error");
      }
    });
  });
});
