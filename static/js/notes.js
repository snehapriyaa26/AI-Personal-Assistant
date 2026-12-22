document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("notesApp");
  if (!root) return;

  const listUrl = root.dataset.listUrl;
  const grid = document.getElementById("notesGrid");
  const countEl = document.getElementById("notesTotalCount");
  const searchInput = document.getElementById("noteSearchInput");
  const categoryFilter = document.getElementById("noteCategoryFilter");
  const newNoteBtn = document.getElementById("newNoteBtn");

  const editorDialog = document.getElementById("noteEditorDialog");
  const editorTitle = document.getElementById("noteEditorTitle");
  const editorForm = document.getElementById("noteEditorForm");
  const noteIdInput = document.getElementById("noteIdInput");
  const titleInput = document.getElementById("noteTitleInput");
  const contentInput = document.getElementById("noteContentInput");
  const categoryInput = document.getElementById("noteCategoryInput");
  const pinInput = document.getElementById("notePinInput");
  const editorError = document.getElementById("noteEditorError");

  const deleteDialog = document.getElementById("deleteNoteDialog");
  let pendingDeleteId = null;
  let searchTimer = null;

  function renderNotes(notes) {
    grid.innerHTML = "";
    if (!notes.length) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="glass-card p-5 text-center">
            <i class="bi bi-journal-text fs-1 text-subtle mb-2 d-block"></i>
            <h3 class="h5 fw-bold mb-1">No notes found</h3>
            <p class="text-muted-custom mb-3">Create your first personal note or adjust your search filter.</p>
          </div>
        </div>
      `;
      return;
    }

    notes.forEach((note) => {
      const col = document.createElement("div");
      col.className = "col-md-6 col-xl-4";

      const card = document.createElement("article");
      card.className = `glass-card glass-card-hover note-card${note.is_pinned ? " pinned" : ""}`;

      const top = document.createElement("div");
      top.className = "d-flex align-items-center justify-content-between gap-2";
      const badge = document.createElement("span");
      badge.className = "category-badge";
      badge.textContent = note.category_label;

      const pinIcon = document.createElement("button");
      pinIcon.type = "button";
      pinIcon.className = `btn btn-sm border-0 p-1 ${note.is_pinned ? "text-warning" : "text-subtle"}`;
      pinIcon.title = note.is_pinned ? "Unpin note" : "Pin note";
      pinIcon.innerHTML = `<i class="bi ${note.is_pinned ? "bi-pin-angle-fill" : "bi-pin-angle"}"></i>`;
      pinIcon.addEventListener("click", () => togglePin(note));
      top.append(badge, pinIcon);

      const h3 = document.createElement("h3");
      h3.className = "h6 fw-bold mb-0";
      h3.textContent = note.title;

      const body = document.createElement("p");
      body.className = "note-content-preview mb-0";
      body.textContent = note.content;

      const footer = document.createElement("div");
      footer.className = "d-flex align-items-center justify-content-between pt-2 mt-auto border-top";
      footer.style.borderColor = "var(--border)";

      const date = document.createElement("small");
      date.className = "text-subtle";
      date.textContent = note.created_at;

      const actions = document.createElement("div");
      actions.className = "d-flex gap-1";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm btn-glass py-1 px-2";
      editBtn.title = "Edit note";
      editBtn.innerHTML = '<i class="bi bi-pencil-square"></i>';
      editBtn.addEventListener("click", () => openEditor(note));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-glass py-1 px-2 text-danger";
      delBtn.title = "Delete note";
      delBtn.innerHTML = '<i class="bi bi-trash3"></i>';
      delBtn.addEventListener("click", () => requestDelete(note));

      actions.append(editBtn, delBtn);
      footer.append(date, actions);
      card.append(top, h3, body, footer);
      col.appendChild(card);
      grid.appendChild(col);
    });
  }

  async function loadNotes() {
    const params = new URLSearchParams();
    const q = searchInput.value.trim();
    const cat = categoryFilter.value;
    if (q) params.set("search", q);
    if (cat && cat !== "all") params.set("category", cat);

    try {
      const data = await Nova.fetchJSON(`${listUrl}?${params.toString()}`);
      renderNotes(data.notes);
      if (countEl) countEl.textContent = `${data.total} note${data.total === 1 ? "" : "s"}`;
    } catch (err) {
      Nova.toast(err.message || "Could not load notes.", "error");
    }
  }

  function openEditor(note = null) {
    editorError.classList.add("d-none");
    editorError.textContent = "";
    if (note) {
      editorTitle.textContent = "Edit Note";
      noteIdInput.value = note.id;
      titleInput.value = note.title;
      contentInput.value = note.content;
      categoryInput.value = note.category;
      pinInput.checked = Boolean(note.is_pinned);
    } else {
      editorTitle.textContent = "New Note";
      noteIdInput.value = "";
      titleInput.value = "";
      contentInput.value = "";
      categoryInput.value = "general";
      pinInput.checked = false;
    }
    editorDialog.showModal();
  }

  async function togglePin(note) {
    try {
      await Nova.fetchJSON(`${listUrl}${note.id}/`, {
        method: "PUT",
        body: JSON.stringify({
          title: note.title,
          content: note.content,
          category: note.category,
          is_pinned: !note.is_pinned,
        }),
      });
      await loadNotes();
    } catch (err) {
      Nova.toast(err.message || "Unable to update pin state.", "error");
    }
  }

  function requestDelete(note) {
    pendingDeleteId = note.id;
    document.getElementById("deleteNoteTitle").textContent = note.title;
    deleteDialog.showModal();
  }

  deleteDialog.addEventListener("close", async () => {
    const val = deleteDialog.returnValue;
    deleteDialog.returnValue = "";
    if (val !== "delete" || !pendingDeleteId) {
      pendingDeleteId = null;
      return;
    }
    const id = pendingDeleteId;
    pendingDeleteId = null;
    try {
      await Nova.fetchJSON(`${listUrl}${id}/`, { method: "DELETE" });
      Nova.toast("Note deleted.", "success");
      await loadNotes();
    } catch (err) {
      Nova.toast(err.message || "Unable to delete note.", "error");
    }
  });

  editorForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = noteIdInput.value;
    const payload = {
      title: titleInput.value.trim(),
      content: contentInput.value.trim(),
      category: categoryInput.value,
      is_pinned: pinInput.checked,
    };
    if (!payload.title || !payload.content) {
      editorError.textContent = "Both title and content are required.";
      editorError.classList.remove("d-none");
      return;
    }

    try {
      await Nova.fetchJSON(id ? `${listUrl}${id}/` : listUrl, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      editorDialog.close();
      Nova.toast(id ? "Note updated!" : "Note saved!", "success");
      await loadNotes();
    } catch (err) {
      editorError.textContent = err.message || "Failed to save note.";
      editorError.classList.remove("d-none");
    }
  });

  newNoteBtn.addEventListener("click", () => openEditor(null));
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadNotes, 220);
  });
  categoryFilter.addEventListener("change", loadNotes);

  loadNotes();
});
