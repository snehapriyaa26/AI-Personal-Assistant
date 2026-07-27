
async function loadProfile() {

    const response = await fetch("/settings-api/");
    const data = await response.json();

    document.getElementById("name").value = data.name;
    document.getElementById("email").value = data.email;
}

document.getElementById("save-btn").addEventListener("click", async () => {

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();

    if (!name || !email) {
        alert("Please fill all fields.");
        return;
    }

    const response = await fetch("/settings-api/", {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify({
            name: name,
            email: email
        })

    });

    const result = await response.json();

    if (result.success) {
        alert("Profile updated successfully!");
    } else {
        alert("Something went wrong.");
    }

});

loadProfile();