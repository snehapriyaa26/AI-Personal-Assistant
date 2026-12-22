document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("voiceApp");
  if (!root) return;

  const chatUrl = root.dataset.chatUrl;
  const transcribeUrl = root.dataset.transcribeUrl;
  const speakUrl = root.dataset.speakUrl;

  const micBtn = document.getElementById("voiceMicBtn");
  const statusEl = document.getElementById("voiceStatus");
  const waveEl = document.getElementById("voiceWave");
  const recognizedEl = document.getElementById("recognizedText");
  const responseEl = document.getElementById("voiceResponse");
  const playBtn = document.getElementById("playVoiceBtn");
  const stopBtn = document.getElementById("stopVoiceBtn");
  const serverTtsBtn = document.getElementById("serverTtsBtn");
  const sendTextBtn = document.getElementById("sendVoiceTextBtn");
  const autoSpeakToggle = document.getElementById("autoSpeakToggle");
  const audioInput = document.getElementById("audioUploadInput");
  const audioPlayer = document.getElementById("serverAudioPlayer");
  const errorBox = document.getElementById("voiceError");
  const historyList = document.getElementById("voiceHistoryList");

  let conversationId = root.dataset.convId ? Number(root.dataset.convId) : null;
  let lastSpeechText = "";
  let isListening = false;
  let recognition = null;
  let activeAudioUrl = null;

  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("d-none");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
  }

  function setState(mode, label) {
    micBtn.classList.remove("listening", "speaking");
    waveEl.classList.remove("active");
    if (mode === "listening") {
      micBtn.classList.add("listening");
      waveEl.classList.add("active");
      micBtn.innerHTML = '<i class="bi bi-stop-fill"></i>';
    } else if (mode === "speaking") {
      micBtn.classList.add("speaking");
      waveEl.classList.add("active");
      micBtn.innerHTML = '<i class="bi bi-volume-up-fill"></i>';
    } else {
      micBtn.innerHTML = '<i class="bi bi-mic-fill"></i>';
    }
    statusEl.textContent = label;
  }

  function stopAllSpeech() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioPlayer && !audioPlayer.paused) {
      audioPlayer.pause();
      audioPlayer.currentTime = 0;
    }
    setState("idle", "Ready — click the microphone to speak");
  }

  function speakBrowser(text) {
    if (!text) return;
    stopAllSpeech();
    if (!("speechSynthesis" in window)) {
      speakServer(text);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1;
    utterance.onstart = () => setState("speaking", "Speaking response...");
    utterance.onend = () => setState("idle", "Ready — click the microphone to speak");
    utterance.onerror = () => setState("idle", "Ready — click the microphone to speak");
    window.speechSynthesis.speak(utterance);
  }

  async function speakServer(text) {
    if (!text) return;
    stopAllSpeech();
    showError("");
    setState("speaking", "Synthesizing audio with pyttsx3...");
    try {
      const response = await fetch(speakUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": Nova.csrfToken(),
        },
        credentials: "same-origin",
        body: JSON.stringify({ text }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Server TTS failed.");
      }
      const blob = await response.blob();
      if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
      activeAudioUrl = URL.createObjectURL(blob);
      audioPlayer.src = activeAudioUrl;
      audioPlayer.classList.remove("d-none");
      audioPlayer.onended = () => setState("idle", "Ready — click the microphone to speak");
      await audioPlayer.play();
      setState("speaking", "Playing pyttsx3 audio response...");
    } catch (err) {
      setState("idle", "Ready — click the microphone to speak");
      showError(err.message || "Unable to synthesize speech on server.");
    }
  }

  function addHistoryItem(role, text, time) {
    if (!historyList) return;
    const empty = historyList.querySelector(".voice-empty");
    if (empty) empty.remove();

    const item = document.createElement("div");
    item.className = "p-3 rounded-3 border";
    item.style.borderColor = "var(--border)";
    item.style.background = role === "user" ? "var(--surface-hover)" : "var(--surface-solid)";
    const header = document.createElement("div");
    header.className = "d-flex justify-content-between small text-subtle mb-1";
    header.innerHTML = `<strong>${role === "user" ? "You" : "Nova AI"}</strong><span>${Nova.escapeHTML(time)}</span>`;
    const body = document.createElement("div");
    body.className = "small";
    body.textContent = text;
    item.append(header, body);
    historyList.prepend(item);
  }

  async function askAssistant(promptText) {
    const clean = (promptText || "").trim();
    if (!clean) {
      showError("Please speak or type a message first.");
      return;
    }
    showError("");
    recognizedEl.value = clean;
    setState("idle", "Thinking...");
    sendTextBtn.disabled = true;

    try {
      const data = await Nova.fetchJSON(chatUrl, {
        method: "POST",
        body: JSON.stringify({
          message: clean,
          conversation_id: conversationId,
          is_voice: true,
        }),
      });
      conversationId = data.conversation.id;
      const reply = data.assistant_message.content;
      lastSpeechText = data.speech_text || reply;

      Nova.setSafeMarkdown(responseEl, reply);
      playBtn.disabled = false;
      stopBtn.disabled = false;
      serverTtsBtn.disabled = false;

      addHistoryItem("user", clean, data.user_message.created_at);
      addHistoryItem("assistant", lastSpeechText.slice(0, 260), data.assistant_message.created_at);

      if (autoSpeakToggle?.checked) {
        speakBrowser(lastSpeechText);
      } else {
        setState("idle", "Response ready! Press Play to listen.");
      }
    } catch (err) {
      setState("idle", "Ready — click the microphone to speak");
      showError(err.message || "Unable to reach AI assistant.");
    } finally {
      sendTextBtn.disabled = false;
    }
  }

  if (SpeechRecognitionAPI) {
    recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalTranscript = "";

    recognition.onstart = () => {
      isListening = true;
      finalTranscript = "";
      showError("");
      setState("listening", "Listening... speak clearly now");
    };

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += chunk;
        else interim += chunk;
      }
      recognizedEl.value = (finalTranscript + " " + interim).trim();
    };

    recognition.onerror = (event) => {
      isListening = false;
      setState("idle", "Ready — click the microphone to speak");
      if (event.error !== "no-speech" && event.error !== "aborted") {
        showError(`Microphone error: ${event.error}. You can also type below or upload a WAV clip.`);
      }
    };

    recognition.onend = () => {
      isListening = false;
      if (finalTranscript.trim()) {
        askAssistant(finalTranscript.trim());
      } else {
        setState("idle", "Ready — click the microphone to speak");
      }
    };
  }

  micBtn.addEventListener("click", () => {
    stopAllSpeech();
    if (!recognition) {
      showError("Live browser speech recognition is unavailable in this browser. Please use Chrome/Edge or upload a WAV audio file below.");
      return;
    }
    if (isListening) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch {
        recognition.stop();
      }
    }
  });

  sendTextBtn.addEventListener("click", () => askAssistant(recognizedEl.value));
  playBtn.addEventListener("click", () => speakBrowser(lastSpeechText));
  stopBtn.addEventListener("click", stopAllSpeech);
  serverTtsBtn.addEventListener("click", () => speakServer(lastSpeechText));

  // Backend SpeechRecognition WAV upload
  audioInput?.addEventListener("change", async () => {
    const file = audioInput.files?.[0];
    if (!file) return;
    showError("");
    setState("idle", "Transcribing audio using SpeechRecognition...");
    const formData = new FormData();
    formData.append("audio", file);
    try {
      const { text } = await Nova.fetchJSON(transcribeUrl, {
        method: "POST",
        body: formData,
      });
      recognizedEl.value = text;
      Nova.toast("Audio transcribed!", "success");
      await askAssistant(text);
    } catch (err) {
      setState("idle", "Ready — click the microphone to speak");
      showError(err.message || "Could not transcribe audio file.");
    } finally {
      audioInput.value = "";
    }
  });
});
