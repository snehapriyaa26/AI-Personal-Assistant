const cityInput = document.getElementById("city");
const searchBtn = document.getElementById("search-btn");

const loading = document.getElementById("loading");
const result = document.getElementById("weather-result");

const cityName = document.getElementById("city-name");
const country = document.getElementById("country");

const temperature = document.getElementById("temperature");
const condition = document.getElementById("condition");
const humidity = document.getElementById("humidity");
const wind = document.getElementById("wind");

searchBtn.addEventListener("click", getWeather);

cityInput.addEventListener("keypress", function(e){

    if(e.key === "Enter"){

        getWeather();

    }

});

async function getWeather(){

    const city = cityInput.value.trim();

    if(city === ""){

        alert("Please enter a city name.");

        return;

    }

    loading.classList.remove("hidden");

    result.classList.add("hidden");

    try{

        const response = await fetch("/weather-api/",{

            method:"POST",

            headers:{

                "Content-Type":"application/json"

            },

            body:JSON.stringify({

                city:city

            })

        });

        const data = await response.json();

        loading.classList.add("hidden");

        if(data.error){

            alert(data.error);

            return;

        }

        cityName.textContent = data.city;

        country.textContent = data.country;

        temperature.textContent = data.temperature + " °C";

        condition.textContent = data.condition;
                humidity.textContent = data.humidity + " %";

        wind.textContent = data.wind + " km/h";

        result.classList.remove("hidden");

    }

    catch(error){

        loading.classList.add("hidden");

        alert("Unable to fetch weather. Please try again.");

        console.error(error);

    }

}

cityInput.addEventListener("input", function(){

    result.classList.add("hidden");

});