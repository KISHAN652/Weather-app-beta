// Elements
const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const locationBtn = document.getElementById('location-btn');
const unitCheckbox = document.getElementById('unit-checkbox');
const favBtn = document.getElementById('fav-btn');
const toggleChartBtn = document.getElementById('toggle-chart');

const cityNameEl = document.getElementById('city-name');
const dateEl = document.getElementById('current-date');
const tempEl = document.getElementById('temperature');
const iconEl = document.getElementById('weather-icon');
const descEl = document.getElementById('weather-desc');

// Dashboard Elements
const windEl = document.getElementById('wind-speed');
const humidityEl = document.getElementById('humidity');
const uvEl = document.getElementById('uv-index');
const visibilityEl = document.getElementById('visibility');
const aqiEl = document.getElementById('aqi');
const pressureEl = document.getElementById('pressure');
const sunriseEl = document.getElementById('sunrise');
const sunsetEl = document.getElementById('sunset');

const hourlyContainer = document.getElementById('hourly-container');
const forecastContainer = document.getElementById('forecast-container');
const weatherContent = document.getElementById('weather-content');
const skeletonLoader = document.getElementById('skeleton-loader');
const chartContainer = document.getElementById('chart-container');
const errorEl = document.getElementById('error-message');

// State
let isMetric = !unitCheckbox.checked;
let currentWeatherData = null;
let currentCityName = 'London';
let tempChart = null;

const WMO_CODES = {
    0: { desc: 'Clear sky', icon: 'fa-sun', bg: 'weather-clear' },
    1: { desc: 'Mainly clear', icon: 'fa-cloud-sun', bg: 'weather-clear' },
    2: { desc: 'Partly cloudy', icon: 'fa-cloud-sun', bg: 'weather-cloudy' },
    3: { desc: 'Overcast', icon: 'fa-cloud', bg: 'weather-cloudy' },
    45: { desc: 'Fog', icon: 'fa-smog', bg: 'weather-cloudy' },
    48: { desc: 'Depositing rime fog', icon: 'fa-smog', bg: 'weather-cloudy' },
    51: { desc: 'Drizzle: Light', icon: 'fa-cloud-rain', bg: 'weather-rainy' },
    53: { desc: 'Drizzle: Moderate', icon: 'fa-cloud-rain', bg: 'weather-rainy' },
    55: { desc: 'Drizzle: Dense', icon: 'fa-cloud-rain', bg: 'weather-rainy' },
    61: { desc: 'Rain: Slight', icon: 'fa-cloud-showers-heavy', bg: 'weather-rainy' },
    63: { desc: 'Rain: Moderate', icon: 'fa-cloud-showers-heavy', bg: 'weather-rainy' },
    65: { desc: 'Rain: Heavy', icon: 'fa-cloud-showers-heavy', bg: 'weather-rainy' },
    71: { desc: 'Snow fall: Slight', icon: 'fa-snowflake', bg: 'weather-snowy' },
    73: { desc: 'Snow fall: Moderate', icon: 'fa-snowflake', bg: 'weather-snowy' },
    75: { desc: 'Snow fall: Heavy', icon: 'fa-snowflake', bg: 'weather-snowy' },
    95: { desc: 'Thunderstorm', icon: 'fa-bolt', bg: 'weather-cloudy' },
};

// --- API Functions ---

async function getCoordinates(city) {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
    const response = await fetch(url);
    const data = await response.json();
    if (data.length === 0) throw new Error('City not found');
    return {
        lat: data[0].lat,
        lon: data[0].lon,
        name: data[0].display_name.split(',')[0]
    };
}

async function getWeatherData(lat, lon) {
    const units = isMetric ? 'celsius' : 'fahrenheit';
    const windUnits = isMetric ? 'kmh' : 'mph';

    // Fetch Weather + Hourly + Air Quality (using Open-Meteo Air Quality API)
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,uv_index,visibility&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&temperature_unit=${units}&wind_speed_unit=${windUnits}`;

    const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,us_aqi`;

    const [weatherRes, airRes] = await Promise.all([fetch(weatherUrl), fetch(airUrl)]);
    const weatherData = await weatherRes.json();
    const airData = await airRes.json();

    return { ...weatherData, air_quality: airData.current };
}

// --- UI Functions ---

function updateUI() {
    if (!currentWeatherData) return;

    const data = currentWeatherData;
    const current = data.current;

    cityNameEl.textContent = currentCityName;
    dateEl.textContent = new Date().toLocaleDateString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
    });

    tempEl.textContent = Math.round(current.temperature_2m);

    const info = WMO_CODES[current.weather_code] || { desc: 'Unknown', icon: 'fa-cloud', bg: 'weather-default' };
    descEl.textContent = info.desc;
    iconEl.innerHTML = `<i class="fas ${info.icon}"></i>`;

    // Set Dynamic Background
    document.body.className = info.bg;

    // Dashboard
    windEl.textContent = `${current.wind_speed_10m} ${isMetric ? 'km/h' : 'mph'}`;
    humidityEl.textContent = `${current.relative_humidity_2m}%`;
    uvEl.textContent = current.uv_index > 5 ? 'High' : (current.uv_index > 2 ? 'Moderate' : 'Low');
    visibilityEl.textContent = `${(current.visibility / 1000).toFixed(1)} km`;
    aqiEl.textContent = getAQIDesc(data.air_quality.us_aqi);
    pressureEl.textContent = `${Math.round(current.pressure_msl)} hPa`;

    // Solar
    sunriseEl.textContent = formatTime(data.daily.sunrise[0]);
    sunsetEl.textContent = formatTime(data.daily.sunset[0]);

    // Hourly
    renderHourly(data.hourly);

    // 7-Day Forecast
    renderForecast(data.daily);

    // Update Chart if visible
    if (!chartContainer.classList.contains('hidden')) {
        renderChart(data.hourly);
    }
}

function renderHourly(hourly) {
    hourlyContainer.innerHTML = '';
    const now = new Date().getHours();

    for (let i = now; i < now + 24; i++) {
        const time = new Date(hourly.time[i]).getHours();
        const temp = Math.round(hourly.temperature_2m[i]);
        const code = hourly.weather_code[i];
        const icon = (WMO_CODES[code] || { icon: 'fa-cloud' }).icon;

        const item = document.createElement('div');
        item.className = 'hourly-item';
        item.innerHTML = `
            <p>${time}:00</p>
            <i class="fas ${icon}"></i>
            <span>${temp}°</span>
        `;
        hourlyContainer.appendChild(item);
    }
}

function renderForecast(daily) {
    forecastContainer.innerHTML = '';
    for (let i = 1; i < 7; i++) {
        const date = new Date(daily.time[i]);
        const day = date.toLocaleDateString('en-GB', { weekday: 'short' });
        const code = daily.weather_code[i];
        const icon = (WMO_CODES[code] || { icon: 'fa-cloud' }).icon;
        const max = Math.round(daily.temperature_2m_max[i]);
        const min = Math.round(daily.temperature_2m_min[i]);

        const item = document.createElement('div');
        item.className = 'forecast-item';
        item.innerHTML = `
            <span style="flex:1">${day}</span>
            <span style="flex:1; text-align:center"><i class="fas ${icon}"></i></span>
            <span style="flex:1; text-align:right"><strong>${max}°</strong> / ${min}°</span>
        `;
        forecastContainer.appendChild(item);
    }
}

function renderChart(hourly) {
    const ctx = document.getElementById('tempChart').getContext('2d');
    const labels = [];
    const temps = [];
    const now = new Date().getHours();

    for (let i = now; i < now + 24; i++) {
        labels.push(`${new Date(hourly.time[i]).getHours()}:00`);
        temps.push(hourly.temperature_2m[i]);
    }

    if (tempChart) tempChart.destroy();

    tempChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Temperature',
                data: temps,
                borderColor: '#06b6d4',
                backgroundColor: 'rgba(6, 182, 212, 0.2)',
                borderWidth: 3,
                tension: 0.4,
                fill: true,
                pointRadius: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: {
                duration: 500
            },
            plugins: { legend: { display: false } },
            scales: {
                y: { display: false },
                x: {
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.9)',
                        maxRotation: 0
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    }
                }
            }
        }
    });
}

// --- Helpers ---

function getAQIDesc(aqi) {
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 150) return 'Unhealthy-S';
    return 'Unhealthy';
}

function formatTime(isoStr) {
    return new Date(isoStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

async function searchCity(city, updateHistory = true) {
    if (!city) return;

    weatherContent.classList.add('hidden');
    skeletonLoader.classList.remove('hidden');
    errorEl.classList.add('hidden');

    try {
        const coords = await getCoordinates(city);
        currentCityName = coords.name;
        currentWeatherData = await getWeatherData(coords.lat, coords.lon);
        updateUI();

        weatherContent.classList.remove('hidden');
        if (updateHistory) {
            saveRecent(city);
            localStorage.setItem('lastCity', city);
        }
    } catch (error) {
        console.error(error);
        errorEl.classList.remove('hidden');
    } finally {
        skeletonLoader.classList.add('hidden');
    }
}

function saveRecent(city) {
    let recents = JSON.parse(localStorage.getItem('recentCities') || '[]');
    recents = [city, ...recents.filter(c => c !== city)].slice(0, 5);
    localStorage.setItem('recentCities', JSON.stringify(recents));
}

// --- Event Listeners ---

searchBtn.addEventListener('click', () => searchCity(cityInput.value));
cityInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') searchCity(cityInput.value); });

unitCheckbox.addEventListener('change', () => {
    isMetric = !unitCheckbox.checked;
    document.getElementById('unit-c').classList.toggle('active', isMetric);
    document.getElementById('unit-f').classList.toggle('active', !isMetric);
    if (currentWeatherData) {
        // Simple re-fetch for unit conversion accuracy
        searchCity(currentCityName, false);
    }
});

locationBtn.addEventListener('click', () => {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const { latitude, longitude } = pos.coords;
            // Reverse geocode for city name (optional, but nice)
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
                const data = await res.json();
                currentCityName = data.address.city || data.address.town || data.address.village || 'My Location';
                currentWeatherData = await getWeatherData(latitude, longitude);
                updateUI();
                weatherContent.classList.remove('hidden');
                skeletonLoader.classList.add('hidden');
            } catch (err) {
                console.error(err);
            }
        }, () => {
            errorEl.classList.remove('hidden');
            errorEl.innerHTML = '<p>Location access denied.</p>';
        });
    }
});

toggleChartBtn.addEventListener('click', () => {
    chartContainer.classList.toggle('hidden');
    hourlyContainer.classList.toggle('hidden');
    if (!chartContainer.classList.contains('hidden') && currentWeatherData) {
        renderChart(currentWeatherData.hourly);
    }
});

// Init
window.addEventListener('load', () => {
    const last = localStorage.getItem('lastCity') || 'London';
    searchCity(last, false);
});
