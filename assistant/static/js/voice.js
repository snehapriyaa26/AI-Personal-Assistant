const micBtn = document.getElementById("mic-btn");
const result = document.getElementById("result");
const status = document.getElementById("status");

const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {

    status.innerHTML = "❌ Speech Recognition is not supported in this browser.";
    micBtn.disabled = true;

} else {

    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;

    micBtn.addEventListener("click", () => {

        result.value = "";
        status.innerHTML = "🎤 Listening...";
        recognition.start();

    });

    recognition.onresult = async (event) => {

        const text = event.results[0][0].transcript;

        result.value = "🎤 You:\n" + text;

        status.innerHTML = "🤖 Thinking...";

        try {

            const response = await fetch("/chat-api/", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    message: text
                })

            });

            const data = await response.json();

            result.value += "\n\n🤖 AI:\n" + data.reply;

            status.innerHTML = "✅ AI Responded";

            window.speechSynthesis.cancel();

            const speech = new SpeechSynthesisUtterance(data.reply);

            speech.lang = "en-US";
            speech.rate = 1;
            speech.pitch = 1;
            speech.volume = 1;

            window.speechSynthesis.speak(speech);

        } catch (err) {

            console.error(err);

            status.innerHTML = "❌ Could not contact AI.";

        }

    };

    recognition.onerror = (event) => {

        console.log(event);

        switch (event.error) {

            case "not-allowed":
                status.innerHTML = "❌ Microphone permission denied.";
                break;

            case "no-speech":
                status.innerHTML = "❌ No speech detected.";
                break;

            case "audio-capture":
                status.innerHTML = "❌ No microphone found.";
                break;

            default:
                status.innerHTML = "❌ " + event.error;

        }

    };

    recognition.onend = () => {

        if (status.innerHTML === "🎤 Listening...") {

            status.innerHTML = "Press the microphone to start...";

        }

    };

}