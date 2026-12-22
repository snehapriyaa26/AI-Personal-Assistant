document.addEventListener("DOMContentLoaded", () => {
  // Live clock & date
  const timeEl = document.getElementById("dashboardTime");
  const dateEl = document.getElementById("dashboardDate");
  const greetingEl = document.getElementById("dashboardGreeting");

  function updateClock() {
    const now = new Date();
    if (timeEl) {
      timeEl.textContent = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    }
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString([], {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
    if (greetingEl) {
      const hour = now.getHours();
      const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
      const name = greetingEl.dataset.name || "there";
      greetingEl.textContent = `${greet}, ${name}`;
    }
  }

  updateClock();
  setInterval(updateClock, 1000);

  // Dashboard weather widget
  const weatherWidget = document.getElementById("dashboardWeather");
  if (!weatherWidget) return;

  const city = weatherWidget.dataset.city || "London";
  const weatherUrl = weatherWidget.dataset.url;

  async function loadDashboardWeather() {
    try {
      const { weather } = await Nova.fetchJSON(weatherUrl, {
        method: "POST",
        body: JSON.stringify({ city }),
      });
      document.getElementById("dashWeatherIcon").className = `bi ${weather.icon_class} fs-2 text-info`;
      document.getElementById("dashWeatherTemp").textContent = `${weather.temperature}°C`;
      document.getElementById("dashWeatherMeta").textContent = `${weather.city}, ${weather.country} · ${weather.description}`;
      document.getElementById("dashWeatherExtra").textContent = `Humidity ${weather.humidity}% · Wind ${weather.wind_speed} m/s`;
    } catch (err) {
      document.getElementById("dashWeatherIcon").className = "bi bi-cloud-slash fs-2 text-warning";
      document.getElementById("dashWeatherTemp").textContent = "--°C";
      document.getElementById("dashWeatherMeta").textContent = city;
      document.getElementById("dashWeatherExtra").textContent = err.message || "Configure weather API key to view live data.";
    }
  }

  loadDashboardWeather();
});
