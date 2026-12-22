document.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("weatherApp");
  if (!root) return;

  const weatherUrl = root.dataset.url;
  const form = document.getElementById("weatherForm");
  const cityInput = document.getElementById("weatherCityInput");
  const searchBtn = document.getElementById("weatherSearchBtn");
  const saveDefaultBtn = document.getElementById("saveDefaultCityBtn");
  const errorBox = document.getElementById("weatherError");
  const loadingBox = document.getElementById("weatherLoading");
  const resultBox = document.getElementById("weatherResult");

  let lastCity = root.dataset.defaultCity || "London";

  function showError(msg) {
    if (!msg) {
      errorBox.classList.add("d-none");
      errorBox.textContent = "";
      return;
    }
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
  }

  function renderWeather(w) {
    lastCity = w.city;
    document.getElementById("wCity").textContent = `${w.city}${w.country ? `, ${w.country}` : ""}`;
    document.getElementById("wDesc").textContent = w.description || w.condition;
    document.getElementById("wTemp").textContent = `${w.temperature}°C`;
    document.getElementById("wFeels").textContent = `Feels like ${w.feels_like}°C · H: ${w.temp_max}° L: ${w.temp_min}°`;
    document.getElementById("wIcon").className = `bi ${w.icon_class} weather-icon-lg`;
    document.getElementById("wHumidity").textContent = `${w.humidity}%`;
    document.getElementById("wWind").textContent = `${w.wind_speed} m/s (${w.wind_kmh} km/h)`;
    document.getElementById("wPressure").textContent = `${w.pressure} hPa`;
    document.getElementById("wVisibility").textContent = w.visibility_km !== null ? `${w.visibility_km} km` : "N/A";
    document.getElementById("wSunrise").textContent = w.sunrise;
    document.getElementById("wSunset").textContent = w.sunset;
    document.getElementById("wUpdated").textContent = `Updated ${w.updated_at}`;
    resultBox.classList.remove("d-none");
  }

  async function lookupCity(city, saveDefault = false) {
    const clean = (city || "").trim();
    if (!clean) {
      showError("Please enter a city name.");
      return;
    }
    showError("");
    loadingBox.classList.remove("d-none");
    searchBtn.disabled = true;

    try {
      const { weather } = await Nova.fetchJSON(weatherUrl, {
        method: "POST",
        body: JSON.stringify({ city: clean, save_default: saveDefault }),
      });
      renderWeather(weather);
      if (saveDefault) {
        Nova.toast(`${weather.city} saved as your default city.`, "success");
      }
    } catch (err) {
      resultBox.classList.add("d-none");
      showError(err.message || "Unable to fetch weather data.");
    } finally {
      loadingBox.classList.add("d-none");
      searchBtn.disabled = false;
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    lookupCity(cityInput.value);
  });

  saveDefaultBtn?.addEventListener("click", () => {
    lookupCity(lastCity || cityInput.value, true);
  });

  document.querySelectorAll("[data-quick-city]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cityInput.value = btn.dataset.quickCity;
      lookupCity(btn.dataset.quickCity);
    });
  });

  // Load default city on arrival
  if (lastCity) {
    lookupCity(lastCity);
  }
});
