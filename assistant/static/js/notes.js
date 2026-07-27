let editingId = null;

async function loadNotes(search = "") {

    const response = await fetch(`/notes-api/?search=${encodeURIComponent(search)}`);
    const notes = await response.json();

    const list = document.getElementById("notes-list");
    list.innerHTML = "";

    notes.forEach(note => {

        const card = document.createElement("div");
        card.className = "note-card";

        card.innerHTML = `
            <h3 class="note-title">${note.title}</h3>
            <p class="note-content">${note.content}</p>

            <div class="actions">
                <button class="edit-btn" onclick="editNote(${note.id}, '${note.title.replace(/'/g,"\\'")}', '${note.content.replace(/'/g,"\\'").replace(/\n/g,"\\n")}')">
                    <i class="fa-solid fa-pen"></i> Edit
                </button>

                <button class="delete-btn" onclick="deleteNote(${note.id})">
                    <i class="fa-solid fa-trash"></i> Delete
                </button>
            </div>
        `;

        list.appendChild(card);
    });

}

document.getElementById("save-note").addEventListener("click", async () => {

    const title = document.getElementById("title").value.trim();
    const content = document.getElementById("content").value.trim();

    if (!title || !content) {
        alert("Please fill all fields.");
        return;
    }

    const url = editingId ? `/notes-api/${editingId}/` : "/notes-api/";

    const method = editingId ? "PUT" : "POST";

    await fetch(url, {
        method: method,
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            title,
            content
        })
    });

    document.getElementById("title").value = "";
    document.getElementById("content").value = "";

    editingId = null;

    loadNotes();
});

document.getElementById("search").addEventListener("keyup", function () {
    loadNotes(this.value);
});

function editNote(id, title, content) {

    editingId = id;

    document.getElementById("title").value = title;
    document.getElementById("content").value = content;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}

async function deleteNote(id) {

    if (!confirm("Delete this note?")) return;

    await fetch(`/notes-api/${id}/`, {
        method: "DELETE"
    });

    loadNotes();

}

loadNotes();