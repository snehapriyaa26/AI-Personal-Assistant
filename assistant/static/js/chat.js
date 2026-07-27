const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const voiceBtn = document.getElementById("voice-btn");
const newChatBtn = document.getElementById("new-chat-btn");

let recognition = null;

if ("webkitSpeechRecognition" in window) {

    recognition = new webkitSpeechRecognition();

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

}

function scrollToBottom() {

    chatBox.scrollTop = chatBox.scrollHeight;

}

function speak(text) {

    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(text);

    speech.lang = "en-US";
    speech.rate = 1;
    speech.pitch = 1;

    window.speechSynthesis.speak(speech);

}

function highlightCode(element) {

    if (typeof hljs !== "undefined") {

        element.querySelectorAll("pre code").forEach((block) => {

            hljs.highlightElement(block);

        });

    }

}

function addMessage(text, sender) {

    const message = document.createElement("div");

    message.className = `message ${sender}`;

    const avatar = document.createElement("div");

    avatar.className = "avatar";

    avatar.innerHTML = sender === "user" ? "SJ" : "🤖";

    const bubble = document.createElement("div");

    bubble.className = "bubble";

    if (sender === "bot") {

        if (typeof marked !== "undefined") {

            bubble.innerHTML = marked.parse(text);

        } else {

            bubble.innerHTML = text.replace(/\n/g, "<br>");

        }

        highlightCode(bubble);

        speak(text);

    }

    else {

        bubble.textContent = text;

    }

    message.appendChild(avatar);

    message.appendChild(bubble);

    chatBox.appendChild(message);

    scrollToBottom();

}

function showTyping() {

    removeTyping();

    const typing = document.createElement("div");

    typing.className = "message bot";

    typing.id = "typing";

    typing.innerHTML = `
        <div class="avatar">🤖</div>

        <div class="bubble">

            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>

        </div>
    `;

    chatBox.appendChild(typing);

    scrollToBottom();

}

function removeTyping() {

    const typing = document.getElementById("typing");

    if (typing) {

        typing.remove();

    }

}

async function sendMessage() {

    const message = userInput.value.trim();

    if (!message) return;

    const welcome = document.getElementById("welcome-screen");

    if (welcome) {
        welcome.remove();
    }

    addMessage(message, "user");

    userInput.value = "";

    userInput.focus();

    showTyping();

    try {

        const response = await fetch("/chat-api/", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                message: message
            })

        });

        if (!response.ok) {

            throw new Error("Server Error");

        }

        const data = await response.json();

        removeTyping();

        addMessage(data.reply, "bot");

    }

    catch (error) {

        console.error(error);

        removeTyping();

        addMessage("⚠️ Unable to connect to AI.", "bot");

    }

}

if (recognition) {

    recognition.onstart = () => {

        voiceBtn.classList.add("listening");

        userInput.placeholder = "Listening...";

    };

    recognition.onresult = (event) => {

        const transcript = event.results[0][0].transcript;

        userInput.value = transcript;

        sendMessage();

    };

    recognition.onerror = (event) => {

        console.error(event.error);

        alert("Voice recognition failed.");

    };

    recognition.onend = () => {

        voiceBtn.classList.remove("listening");

        userInput.placeholder = "Type your message...";

    };

}

if (voiceBtn) {

    voiceBtn.addEventListener("click", () => {

        if (!recognition) {

            alert("Speech Recognition is not supported in this browser.");

            return;

        }

        recognition.start();

    });

}

function attachCardEvents() {

    document.querySelectorAll(".card").forEach(card => {

        card.onclick = () => {

            userInput.value = card.dataset.prompt;

            sendMessage();

        };

    });

}

function startNewChat() {

    window.speechSynthesis.cancel();

    location.reload();

}

sendBtn.addEventListener("click", sendMessage);

userInput.addEventListener("keydown", (e) => {

    if (e.key === "Enter") {

        sendMessage();

    }

});

if (newChatBtn) {

    newChatBtn.addEventListener("click", startNewChat);

}

attachCardEvents();