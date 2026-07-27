async function loadHistory() {

    const response = await fetch("/history-api/");

    const chats = await response.json();

    const container = document.getElementById("history-list");

    container.innerHTML = "";

    chats.forEach(chat => {

        container.innerHTML += `

        <div class="history-card">

            <h3>${chat.date}</h3>

            <p><strong>🧑 You:</strong><br>${chat.message}</p>

            <p><strong>🤖 AI:</strong><br>${chat.reply}</p>

        </div>

        `;

    });

}

loadHistory();