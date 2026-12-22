/* ==========================================================================
   Nova AI Personal Assistant — Shared JS Utilities
   CSRF helper, color-scheme toggle, sidebar drawer, toasts, safe Markdown
   ========================================================================== */

window.Nova = (() => {
  const COLOR_SCHEME_KEY = "color-scheme";
  const systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  /* ---------------- CSRF Helper ---------------- */
  function getCookie(name) {
    const cookies = document.cookie ? document.cookie.split(";") : [];
    for (const raw of cookies) {
      const cookie = raw.trim();
      if (cookie.startsWith(`${name}=`)) {
        return decodeURIComponent(cookie.slice(name.length + 1));
      }
    }
    return "";
  }

  function csrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return getCookie("csrftoken") || (meta ? meta.content : "");
  }

  async function fetchJSON(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const method = (options.method || "GET").toUpperCase();
    if (!["GET", "HEAD", "OPTIONS", "TRACE"].includes(method)) {
      headers.set("X-CSRFToken", csrfToken());
    }
    const response = await fetch(url, { ...options, headers, credentials: "same-origin" });
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok) {
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /* ---------------- Color Scheme (Modern Web Guidance) ---------------- */
  function getStoredScheme() {
    try {
      const val = localStorage.getItem(COLOR_SCHEME_KEY);
      return val === "light" || val === "dark" ? val : null;
    } catch {
      return null;
    }
  }

  function setStoredScheme(value) {
    try {
      if (value === "light" || value === "dark") {
        localStorage.setItem(COLOR_SCHEME_KEY, value);
      } else {
        localStorage.removeItem(COLOR_SCHEME_KEY);
      }
    } catch {
      // Ignore storage errors (private mode / blocked storage)
    }
  }

  function resolvedScheme(override = getStoredScheme()) {
    if (override === "light" || override === "dark") return override;
    return systemDarkQuery.matches ? "dark" : "light";
  }

  function applySchemeMeta(override) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = override ?? "light dark";
    document.documentElement.setAttribute("data-bs-theme", resolvedScheme(override));
  }

  function toggleTheme() {
    const currentRendered = resolvedScheme();
    const target = currentRendered === "dark" ? "light" : "dark";
    const systemValue = systemDarkQuery.matches ? "dark" : "light";
    // Only persist when diverging from OS preference; otherwise revert to system
    const nextStored = target === systemValue ? null : target;
    setStoredScheme(nextStored);
    applySchemeMeta(nextStored);
  }

  function initTheme() {
    applySchemeMeta(getStoredScheme());
    systemDarkQuery.addEventListener("change", () => {
      if (!getStoredScheme()) {
        applySchemeMeta(null);
      }
    });
    window.addEventListener("storage", (e) => {
      if (e.key === COLOR_SCHEME_KEY) {
        applySchemeMeta(getStoredScheme());
      }
    });
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", toggleTheme);
    });
  }

  /* ---------------- Dialog light-dismiss fallback ---------------- */
  function initDialogs() {
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener("pointerdown", (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener("pointerup", (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      });
    }
  }

  /* ---------------- Sidebar Mobile Drawer ---------------- */
  function initSidebar() {
    const sidebar = document.getElementById("appSidebar");
    const overlay = document.getElementById("sidebarOverlay");
    const openBtn = document.getElementById("sidebarToggleBtn");
    const closeBtn = document.getElementById("sidebarCloseBtn");
    if (!sidebar || !overlay) return;

    const close = () => {
      sidebar.classList.remove("open");
      overlay.classList.remove("show");
    };
    const open = () => {
      sidebar.classList.add("open");
      overlay.classList.add("show");
    };

    openBtn?.addEventListener("click", open);
    closeBtn?.addEventListener("click", close);
    overlay.addEventListener("click", close);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
  }

  /* ---------------- Toast Notifications ---------------- */
  function toast(message, type = "info") {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container-custom";
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }

    const icons = {
      success: "bi-check-circle-fill text-success",
      error: "bi-exclamation-triangle-fill text-danger",
      warning: "bi-exclamation-circle-fill text-warning",
      info: "bi-info-circle-fill text-primary",
    };

    const item = document.createElement("div");
    item.className = "toast-item";
    const icon = document.createElement("i");
    icon.className = `bi ${icons[type] || icons.info} fs-5`;
    const span = document.createElement("span");
    span.textContent = message;
    item.append(icon, span);
    container.appendChild(item);

    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transform = "translateY(8px)";
      item.style.transition = "opacity 220ms ease, transform 220ms ease";
      setTimeout(() => item.remove(), 240);
    }, 3400);
  }

  /* ---------------- Safe HTML Escape & Markdown Renderer ---------------- */
  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,!?;:])/g, "$1<em>$2</em>")
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-decoration-underline">$1</a>'
      );
  }

  function renderMarkdownToHTML(rawText) {
    const text = String(rawText ?? "").replace(/\r\n/g, "\n");
    const codeBlocks = [];
    const withPlaceholders = text.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      const safeLang = escapeHTML(lang || "");
      codeBlocks.push(
        `<pre><code${safeLang ? ` class="language-${safeLang}"` : ""}>${escapeHTML(code.trimEnd())}</code></pre>`
      );
      return `\u0000CODE_${idx}\u0000`;
    });

    const lines = withPlaceholders.split("\n");
    const html = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html.push("</ul>"); inUl = false; }
      if (inOl) { html.push("</ol>"); inOl = false; }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      const codeMatch = trimmed.match(/^\u0000CODE_(\d+)\u0000$/);
      if (codeMatch) {
        closeLists();
        html.push(codeBlocks[Number(codeMatch[1])]);
        continue;
      }
      if (!trimmed) {
        closeLists();
        continue;
      }
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        closeLists();
        const lvl = Math.min(headingMatch[1].length + 1, 4);
        html.push(`<h${lvl}>${formatInlineMarkdown(escapeHTML(headingMatch[2]))}</h${lvl}>`);
        continue;
      }
      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (inOl) { html.push("</ol>"); inOl = false; }
        if (!inUl) { html.push("<ul>"); inUl = true; }
        html.push(`<li>${formatInlineMarkdown(escapeHTML(ulMatch[1]))}</li>`);
        continue;
      }
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (inUl) { html.push("</ul>"); inUl = false; }
        if (!inOl) { html.push("<ol>"); inOl = true; }
        html.push(`<li>${formatInlineMarkdown(escapeHTML(olMatch[1]))}</li>`);
        continue;
      }
      closeLists();
      html.push(`<p>${formatInlineMarkdown(escapeHTML(trimmed))}</p>`);
    }
    closeLists();
    return html.join("");
  }

  function setSafeMarkdown(el, rawText) {
    const html = renderMarkdownToHTML(rawText);
    if ("setHTML" in Element.prototype) {
      el.setHTML(html, {
        sanitizer: {
          elements: ["p", "br", "strong", "em", "code", "pre", "ul", "ol", "li", "h2", "h3", "h4", "a"],
          attributes: ["href", "target", "rel", "class"],
        },
      });
    } else {
      // Input is already strictly HTML-escaped before inserting allowlisted tags above
      el.innerHTML = html;
    }
  }

  async function copyText(text, successMsg = "Copied to clipboard!") {
    try {
      await navigator.clipboard.writeText(text);
      toast(successMsg, "success");
    } catch {
      toast("Unable to copy automatically.", "warning");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initSidebar();
    initDialogs();
    // Auto-render server-provided markdown blocks
    document.querySelectorAll("[data-markdown]").forEach((el) => {
      setSafeMarkdown(el, el.textContent);
    });
  });

  return {
    csrfToken,
    fetchJSON,
    toast,
    escapeHTML,
    setSafeMarkdown,
    copyText,
    toggleTheme,
    applySchemeMeta,
    setStoredScheme,
  };
})();
