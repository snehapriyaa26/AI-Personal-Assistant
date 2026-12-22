document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("chatApp");
  if (!root) return;

  const sendUrl = root.dataset.sendUrl;
  const newUrl = root.dataset.newUrl;
  const convBaseUrl = root.dataset.convBaseUrl; // e.g. /api/conversations/
  const userInitials = root.dataset.userInitials || "U";

  const convListEl = document.getElementById("conversationList");
  const messagesEl = document.getElementById("chatMessages");
  const titleEl = document.getElementById("activeChatTitle");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const sendBtn = document.getElementById("chatSendBtn");
  const newChatBtn = document.getElementById("newChatBtn");
  const deleteActiveBtn = document.getElementById("deleteActiveChatBtn");
  const errorBanner = document.getElementById("chatErrorBanner");
  const deleteDialog = document.getElementById("deleteChatDialog");

  let activeConvId = root.dataset.activeId ? Number(root.dataset.activeId) : null;
  let pendingDeleteId = null;
  let isSending = false;

  function showError(msg) {
    if (!errorBanner) return;
    if (!msg) {
      errorBanner.classList.add("d-none");
      errorBanner.textContent = "";
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.classList.remove("d-none");
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderEmptyState() {
    messagesEl.innerHTML = "";
    const wrapper = document.createElement("div");
    wrapper.id = "chatEmptyState";
    wrapper.className = "m-auto text-center py-4 px-3";
    wrapper.style.maxWidth = "560px";
    wrapper.innerHTML = `
      <div class="stat-icon icon-indigo mx-auto mb-3" style="width:62px;height:62px;border-radius:20px;font-size:1.8rem;">
        <i class="bi bi-stars"></i>
      </div>
      <h2 class="h4 fw-bold mb-2">How can I help you today?</h2>
      <p class="text-muted-custom mb-4">Ask about programming, studies, writing, technology, or everyday planning.</p>
      <div class="d-flex flex-wrap justify-content-center gap-2" id="promptSuggestions">
        <button type="button" class="prompt-chip" data-prompt="Explain Python decorators with a simple example">Python decorators</button>
        <button type="button" class="prompt-chip" data-prompt="Create a 7-day study plan for learning Django">Django study plan</button>
        <button type="button" class="prompt-chip" data-prompt="Summarize how REST APIs work in 5 bullet points">How REST APIs work</button>
        <button type="button" class="prompt-chip" data-prompt="Give me 5 productivity tips for focused deep work">Productivity tips</button>
      </div>
    `;
    messagesEl.appendChild(wrapper);
    wrapper.querySelectorAll("[data-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        input.value = btn.dataset.prompt;
        autoResize();
        form.requestSubmit();
      });
    });
  }

  function appendMessage(role, content, timestamp = "Just now") {
    const empty = document.getElementById("chatEmptyState");
    if (empty) empty.remove();

    const row = document.createElement("div");
    row.className = `message-row ${role}`;

    const avatar = document.createElement("div");
    avatar.className = `msg-avatar ${role === "assistant" ? "ai" : "user"}`;
    if (role === "assistant") {
      avatar.innerHTML = '<i class="bi bi-stars"></i>';
    } else {
      avatar.textContent = userInitials;
    }

    const col = document.createElement("div");
    col.className = "d-flex flex-column";

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    if (role === "assistant") {
      bubble.classList.add("md-content");
      Nova.setSafeMarkdown(bubble, content);
    } else {
      bubble.style.whiteSpace = "pre-wrap";
      bubble.textContent = content;
    }

    const actions = document.createElement("div");
    actions.className = `message-actions ${role === "user" ? "justify-content-end" : ""}`;
    const timeSpan = document.createElement("span");
    timeSpan.textContent = timestamp;
    actions.appendChild(timeSpan);

    if (role === "assistant") {
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn btn-sm p-0 border-0 text-subtle";
      copyBtn.title = "Copy response";
      copyBtn.innerHTML = '<i class="bi bi-clipboard"></i> Copy';
      copyBtn.addEventListener("click", () => Nova.copyText(content, "Response copied!"));
      actions.appendChild(copyBtn);
    }

    col.append(bubble, actions);
    row.append(avatar, col);
    messagesEl.appendChild(row);
    scrollToBottom();
    return row;
  }

  function appendTypingIndicator() {
    const empty = document.getElementById("chatEmptyState");
    if (empty) empty.remove();

    const row = document.createElement("div");
    row.id = "typingIndicator";
    row.className = "message-row assistant";
    row.innerHTML = `
      <div class="msg-avatar ai"><i class="bi bi-stars"></i></div>
      <div class="message-bubble">
        <div class="typing-dots" aria-label="AI is generating a response">
          <span></span><span></span><span></span>
        </div>
      </div>
    `;
    messagesEl.appendChild(row);
    scrollToBottom();
  }

  function removeTypingIndicator() {
    document.getElementById("typingIndicator")?.remove();
  }

  function renderConversationItem(conv) {
    const item = document.createElement("div");
    item.className = `conversation-item${conv.id === activeConvId ? " active" : ""}`;
    item.dataset.id = conv.id;

    const info = document.createElement("div");
    info.className = "min-w-0 flex-grow-1";
    const title = document.createElement("div");
    title.className = "conversation-title";
    title.textContent = conv.title;
    const meta = document.createElement("div");
    meta.className = "conversation-meta";
    meta.textContent = conv.updated_at;
    info.append(title, meta);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "conv-delete-btn";
    delBtn.title = "Delete conversation";
    delBtn.setAttribute("aria-label", `Delete ${conv.title}`);
    delBtn.innerHTML = '<i class="bi bi-trash3"></i>';
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      requestDeleteConversation(conv.id, conv.title);
    });

    item.append(info, delBtn);
    item.addEventListener("click", () => loadConversation(conv.id));
    return item;
  }

  async function refreshConversations() {
    const data = await Nova.fetchJSON(convBaseUrl);
    convListEl.innerHTML = "";
    if (!data.conversations.length) {
      const p = document.createElement("div");
      p.className = "text-center text-subtle small py-4";
      p.textContent = "No conversations yet.";
      convListEl.appendChild(p);
      return;
    }
    data.conversations.forEach((conv) => convListEl.appendChild(renderConversationItem(conv)));
  }

  async function loadConversation(convId) {
    showError("");
    try {
      const data = await Nova.fetchJSON(`${convBaseUrl}${convId}/`);
      activeConvId = data.conversation.id;
      titleEl.textContent = data.conversation.title;
      deleteActiveBtn?.classList.remove("d-none");
      messagesEl.innerHTML = "";
      if (!data.messages.length) {
        renderEmptyState();
      } else {
        data.messages.forEach((m) => appendMessage(m.role, m.content, m.created_at));
      }
      convListEl.querySelectorAll(".conversation-item").forEach((el) => {
        el.classList.toggle("active", Number(el.dataset.id) === activeConvId);
      });
      const url = new URL(window.location.href);
      url.searchParams.set("c", activeConvId);
      window.history.replaceState({}, "", url);
    } catch (err) {
      showError(err.message);
    }
  }

  async function startNewChat() {
    showError("");
    try {
      const { conversation } = await Nova.fetchJSON(newUrl, { method: "POST" });
      activeConvId = conversation.id;
      titleEl.textContent = conversation.title;
      deleteActiveBtn?.classList.remove("d-none");
      renderEmptyState();
      await refreshConversations();
      const url = new URL(window.location.href);
      url.searchParams.set("c", activeConvId);
      window.history.replaceState({}, "", url);
      input.focus();
    } catch (err) {
      showError(err.message);
    }
  }

  function requestDeleteConversation(convId, convTitle) {
    pendingDeleteId = convId;
    const label = document.getElementById("deleteChatName");
    if (label) label.textContent = convTitle || "this conversation";
    deleteDialog?.showModal();
  }

  deleteDialog?.addEventListener("close", async () => {
    const choice = deleteDialog.returnValue;
    deleteDialog.returnValue = "";
    if (choice !== "delete" || !pendingDeleteId) {
      pendingDeleteId = null;
      return;
    }
    const idToDelete = pendingDeleteId;
    pendingDeleteId = null;
    try {
      await Nova.fetchJSON(`${convBaseUrl}${idToDelete}/`, { method: "DELETE" });
      Nova.toast("Conversation deleted.", "success");
      if (idToDelete === activeConvId) {
        activeConvId = null;
        titleEl.textContent = "New Conversation";
        deleteActiveBtn?.classList.add("d-none");
        renderEmptyState();
        const url = new URL(window.location.href);
        url.searchParams.delete("c");
        window.history.replaceState({}, "", url);
      }
      await refreshConversations();
    } catch (err) {
      showError(err.message);
    }
  });

  function autoResize() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }

  input.addEventListener("input", autoResize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSending) return;
    const message = input.value.trim();
    if (!message) return;

    showError("");
    isSending = true;
    sendBtn.disabled = true;
    input.value = "";
    autoResize();

    appendMessage("user", message, "Sending...");
    appendTypingIndicator();

    try {
      const data = await Nova.fetchJSON(sendUrl, {
        method: "POST",
        body: JSON.stringify({
          message,
          conversation_id: activeConvId,
        }),
      });
      removeTypingIndicator();
      activeConvId = data.conversation.id;
      titleEl.textContent = data.conversation.title;
      deleteActiveBtn?.classList.remove("d-none");

      // Update timestamp on last user message
      const userTimes = messagesEl.querySelectorAll(".message-row.user .message-actions span");
      if (userTimes.length) {
        userTimes[userTimes.length - 1].textContent = data.user_message.created_at;
      }

      appendMessage("assistant", data.assistant_message.content, data.assistant_message.created_at);
      await refreshConversations();
      const url = new URL(window.location.href);
      url.searchParams.set("c", activeConvId);
      window.history.replaceState({}, "", url);
    } catch (err) {
      removeTypingIndicator();
      showError(err.message || "Unable to reach the AI assistant right now.");
      if (err.data?.conversation) {
        activeConvId = err.data.conversation.id;
        titleEl.textContent = err.data.conversation.title;
        refreshConversations().catch(() => {});
      }
    } finally {
      isSending = false;
      sendBtn.disabled = false;
      input.focus();
    }
  });

  newChatBtn?.addEventListener("click", startNewChat);
  deleteActiveBtn?.addEventListener("click", () => {
    if (activeConvId) requestDeleteConversation(activeConvId, titleEl.textContent);
  });

  // Wire server-rendered conversation items & prompt chips
  convListEl.querySelectorAll(".conversation-item").forEach((el) => {
    const id = Number(el.dataset.id);
    const title = el.querySelector(".conversation-title")?.textContent || "this conversation";
    el.addEventListener("click", () => loadConversation(id));
    el.querySelector(".conv-delete-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      requestDeleteConversation(id, title);
    });
  });

  document.querySelectorAll("[data-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.dataset.prompt;
      autoResize();
      form.requestSubmit();
    });
  });

  // Wire copy buttons on server-rendered assistant messages
  messagesEl.querySelectorAll("[data-copy-msg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const text = btn.closest(".d-flex")?.querySelector("[data-raw-text]")?.textContent || "";
      Nova.copyText(text, "Response copied!");
    });
  });

  scrollToBottom();
});
