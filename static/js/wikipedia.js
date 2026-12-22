document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("wikiApp");
  if (!root) return;

  const url = root.dataset.url;
  const form = document.getElementById("wikiForm");
  const input = document.getElementById("wikiQueryInput");
  const searchBtn = document.getElementById("wikiSearchBtn");
  const loadingBox = document.getElementById("wikiLoading");
  const errorBox = document.getElementById("wikiError");
  const resultBox = document.getElementById("wikiResult");
  const disambigBox = document.getElementById("wikiDisambiguation");

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("d-none");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
  }

  async function runSearch(query) {
    const clean = (query || "").trim();
    if (!clean) {
      showError("Please enter a topic to search.");
      return;
    }
    showError("");
    resultBox.classList.add("d-none");
    disambigBox.classList.add("d-none");
    loadingBox.classList.remove("d-none");
    searchBtn.disabled = true;

    try {
      const { result } = await Nova.fetchJSON(url, {
        method: "POST",
        body: JSON.stringify({ query: clean }),
      });

      if (result.disambiguation) {
        document.getElementById("wikiDisambigMsg").textContent = result.message;
        const list = document.getElementById("wikiDisambigList");
        list.innerHTML = "";
        (result.suggestions || []).forEach((topic) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "prompt-chip";
          btn.textContent = topic;
          btn.addEventListener("click", () => {
            input.value = topic;
            runSearch(topic);
          });
          list.appendChild(btn);
        });
        disambigBox.classList.remove("d-none");
        return;
      }

      document.getElementById("wikiTitle").textContent = result.title;
      document.getElementById("wikiShortDesc").textContent = result.short_description;
      document.getElementById("wikiSummary").textContent = result.summary;
      document.getElementById("wikiLink").href = result.url;

      const img = document.getElementById("wikiImage");
      if (result.image_url) {
        img.src = result.image_url;
        img.alt = result.title;
        img.classList.remove("d-none");
      } else {
        img.classList.add("d-none");
      }

      const relatedWrap = document.getElementById("wikiRelatedWrap");
      const relatedList = document.getElementById("wikiRelatedList");
      relatedList.innerHTML = "";
      if (result.related?.length) {
        result.related.forEach((topic) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "prompt-chip";
          chip.textContent = topic;
          chip.addEventListener("click", () => {
            input.value = topic;
            runSearch(topic);
          });
          relatedList.appendChild(chip);
        });
        relatedWrap.classList.remove("d-none");
      } else {
        relatedWrap.classList.add("d-none");
      }

      const copyBtn = document.getElementById("wikiCopyBtn");
      copyBtn.onclick = () => Nova.copyText(`${result.title}\n\n${result.summary}\n\n${result.url}`, "Wikipedia summary copied!");

      resultBox.classList.remove("d-none");
    } catch (err) {
      showError(err.message || "Unable to fetch Wikipedia article.");
    } finally {
      loadingBox.classList.add("d-none");
      searchBtn.disabled = false;
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch(input.value);
  });

  document.querySelectorAll("[data-wiki-topic]").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.dataset.wikiTopic;
      runSearch(btn.dataset.wikiTopic);
    });
  });
});
