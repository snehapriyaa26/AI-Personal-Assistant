const pdfForm = document.getElementById("pdf-form");
const pdfFile = document.getElementById("pdf-file");
const loading = document.getElementById("loading");
const summary = document.getElementById("summary");
const keyPoints = document.getElementById("key-points");

pdfForm.addEventListener("submit", async function (e) {

    e.preventDefault();

    if (!pdfFile.files.length) {
        alert("Please select a PDF file.");
        return;
    }

    loading.classList.remove("hidden");

    summary.innerHTML = "";
    keyPoints.innerHTML = "";

    const formData = new FormData();
    formData.append("pdf", pdfFile.files[0]);

    try {

        const response = await fetch("/pdf-summary/", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        loading.classList.add("hidden");

        if (data.error) {

            summary.innerHTML =
                `<p style="color:red;">${data.error}</p>`;

            return;
        }

       summary.innerHTML = marked.parse(data.summary);

        if (data.key_points && data.key_points.length > 0) {

            data.key_points.forEach(point => {

                const li = document.createElement("li");

                li.textContent = point;

                keyPoints.appendChild(li);

            });

        }
                else {

            const li = document.createElement("li");
            li.textContent = "No key points found.";
            keyPoints.appendChild(li);

        }

    } catch (error) {

        loading.classList.add("hidden");

        summary.innerHTML = `
            <p style="color:#ef4444;">
                Failed to summarize the PDF. Please try again.
            </p>
        `;

        console.error(error);

    }

});

pdfFile.addEventListener("change", () => {

    summary.innerHTML = `
        <p>Your AI-generated summary will appear here after uploading a PDF.</p>
    `;

    keyPoints.innerHTML = `
        <li>Upload a PDF to generate key points.</li>
    `;

});