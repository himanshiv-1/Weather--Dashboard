/* =============================================
   SMART WEATHER DASHBOARD — APP.JS
   =============================================
   Uses OpenWeatherMap Free API (2.5 endpoints)
   Replace API_KEY below with your own key from
   https://openweathermap.org/api
   ============================================= */

'use strict';

/* ---------- CONFIG ---------- */
const API_KEY = '9b9dcb2fddf17636b922e0148935158c'; // Demo key – replace with your own
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const ICON_URL = 'https://openweathermap.org/img/wn';
const GEO_URL = 'https://api.openweathermap.org/geo/1.0';

/* ---------- STATE ---------- */
let state = {
    unit: 'metric',   // 'metric' | 'imperial'
    theme: 'dark',
    history: [],
    currentWeatherData: null,
    currentForecastData: null,
    tempChart: null,
};

/* ---------- DOM REFS ---------- */
const $ = id => document.getElementById(id);

const DOM = {
    bgLayer: $('bgLayer'),
    bgParticles: $('bgParticles'),
    cityInput: $('cityInput'),
    btnSearch: $('btnSearch'),
    btnLocate: $('btnLocate'),
    btnGetStarted: $('btnGetStarted'),
    suggList: $('suggestionsList'),
    themeToggle: $('themeToggle'),
    themeIcon: $('themeIcon'),
    loadingOver: $('loadingOverlay'),
    errorBanner: $('errorBanner'),
    errorMsg: $('errorMsg'),
    errorClose: $('errorClose'),
    emptyState: $('emptyState'),
    weatherContent: $('weatherContent'),
    // Current
    cityName: $('cityName'),
    countryName: $('countryName'),
    currentDate: $('currentDate'),
    weatherDesc: $('weatherDesc'),
    tempValue: $('tempValue'),
    feelsLike: $('feelsLike'),
    weatherIconImg: $('weatherIconImg'),
    humidity: $('humidity'),
    windSpeed: $('windSpeed'),
    pressure: $('pressure'),
    visibility: $('visibility'),
    sunrise: $('sunrise'),
    sunset: $('sunset'),
    btnCelsius: $('btnCelsius'),
    btnFahrenheit: $('btnFahrenheit'),
    // Info row
    uvIndex: $('uvIndex'),
    uvNote: $('uvNote'),
    uvBar: $('uvBar'),
    cloudCover: $('cloudCover'),
    dewPoint: $('dewPoint'),
    // Forecast
    forecastGrid: $('forecastGrid'),
    hourlyStrip: $('hourlyStrip'),
    // History
    historyPanel: $('historyPanel'),
    historyList: $('historyList'),
    btnClearHist: $('btnClearHistory'),
    // Chart canvas
    tempChart: $('tempChart'),
};

/* =============================================
   INIT
   ============================================= */
function init() {
    loadTheme();
    loadHistory();
    renderHistory();
    spawnParticles();
    attachEventListeners();

    // Auto-fetch last searched city on load
    if (state.history.length > 0) {
        fetchWeatherByCity(state.history[0].city);
    }
}

/* =============================================
   THEME
   ============================================= */
function loadTheme() {
    state.theme = localStorage.getItem('wx-theme') || 'dark';
    applyTheme(state.theme);
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    DOM.themeIcon.textContent = theme === 'dark' ? '🌙' : '☀️';
    state.theme = theme;
    localStorage.setItem('wx-theme', theme);
    if (state.tempChart) updateChartTheme();
}

function toggleTheme() {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

/* =============================================
   PARTICLES
   ============================================= */
function spawnParticles() {
    DOM.bgParticles.innerHTML = '';
    const colors = ['#4f8cff', '#a78bfa', '#34d399', '#f472b6', '#60a5fa'];
    for (let i = 0; i < 22; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const size = Math.random() * 80 + 20;
        p.style.cssText = `
      width: ${size}px;
      height: ${size}px;
      left: ${Math.random() * 100}vw;
      background: ${colors[i % colors.length]};
      animation-duration: ${Math.random() * 18 + 10}s;
      animation-delay: ${Math.random() * 12}s;
    `;
        DOM.bgParticles.appendChild(p);
    }
}

/* =============================================
   EVENT LISTENERS
   ============================================= */
function attachEventListeners() {
    DOM.themeToggle.addEventListener('click', toggleTheme);
    DOM.btnSearch.addEventListener('click', handleSearch);
    DOM.btnLocate.addEventListener('click', handleLocate);
    DOM.btnGetStarted.addEventListener('click', handleLocate);
    DOM.errorClose.addEventListener('click', hideError);
    DOM.btnClearHist.addEventListener('click', clearHistory);
    DOM.btnCelsius.addEventListener('click', () => switchUnit('metric'));
    DOM.btnFahrenheit.addEventListener('click', () => switchUnit('imperial'));

    DOM.cityInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') handleSearch();
    });

    DOM.cityInput.addEventListener('input', debounce(handleSuggestions, 350));

    // Close suggestions on outside click
    document.addEventListener('click', e => {
        if (!DOM.suggList.contains(e.target) && e.target !== DOM.cityInput) {
            closeSuggestions();
        }
    });
}

/* =============================================
   SEARCH & SUGGESTIONS
   ============================================= */
async function handleSearch() {
    const city = DOM.cityInput.value.trim();
    if (!city) return;
    closeSuggestions();
    await fetchWeatherByCity(city);
}

async function handleSuggestions() {
    const q = DOM.cityInput.value.trim();
    if (q.length < 2) { closeSuggestions(); return; }

    try {
        const res = await fetch(`${GEO_URL}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${API_KEY}`);
        const data = await res.json();
        if (!Array.isArray(data) || !data.length) { closeSuggestions(); return; }

        DOM.suggList.innerHTML = '';
        data.forEach(place => {
            const li = document.createElement('li');
            li.className = 'suggestion-item';
            li.setAttribute('role', 'option');
            li.innerHTML = `<span class="sug-icon">📍</span>
        <span>${place.name}${place.state ? ', ' + place.state : ''}, ${place.country}</span>`;
            li.addEventListener('click', () => {
                DOM.cityInput.value = place.name;
                closeSuggestions();
                fetchWeatherByCity(place.name);
            });
            DOM.suggList.appendChild(li);
        });
        DOM.suggList.classList.add('open');
    } catch (_) { closeSuggestions(); }
}

function closeSuggestions() {
    DOM.suggList.classList.remove('open');
    DOM.suggList.innerHTML = '';
}

/* =============================================
   GEOLOCATION
   ============================================= */
function handleLocate() {
    if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser.');
        return;
    }
    showLoading();
    navigator.geolocation.getCurrentPosition(
        pos => fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude),
        err => { hideLoading(); showError('Location access denied. Please allow location or search manually.'); }
    );
}

/* =============================================
   API CALLS
   ============================================= */
async function fetchWeatherByCity(city) {
    showLoading();
    try {
        const [weatherRes, forecastRes] = await Promise.all([
            fetch(`${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=${state.unit}`),
            fetch(`${BASE_URL}/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=${state.unit}&cnt=40`)
        ]);

        if (!weatherRes.ok) {
            const err = await weatherRes.json();
            throw new Error(err.message || 'City not found.');
        }

        const weather = await weatherRes.json();
        const forecast = await forecastRes.json();

        state.currentWeatherData = weather;
        state.currentForecastData = forecast;

        renderAll(weather, forecast);
        addToHistory(city);
    } catch (e) {
        showError(e.message || 'Failed to fetch weather data.');
    } finally {
        hideLoading();
    }
}

async function fetchWeatherByCoords(lat, lon) {
    showLoading();
    try {
        const [weatherRes, forecastRes] = await Promise.all([
            fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=${state.unit}`),
            fetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=${state.unit}&cnt=40`)
        ]);

        if (!weatherRes.ok) throw new Error('Unable to fetch weather for your location.');

        const weather = await weatherRes.json();
        const forecast = await forecastRes.json();

        state.currentWeatherData = weather;
        state.currentForecastData = forecast;

        renderAll(weather, forecast);
        addToHistory(weather.name);
        DOM.cityInput.value = weather.name;
    } catch (e) {
        showError(e.message || 'Failed to fetch weather data.');
    } finally {
        hideLoading();
    }
}

/* =============================================
   RENDER ALL
   ============================================= */
function renderAll(weather, forecast) {
    hideError();
    DOM.emptyState.classList.add('hidden');
    DOM.weatherContent.classList.remove('hidden');

    renderCurrentWeather(weather);
    renderInfoRow(weather, forecast);
    renderForecast(forecast);
    renderHourly(forecast);
    renderChart(forecast);
    setBackground(weather);
}

/* =============================================
   CURRENT WEATHER
   ============================================= */
function renderCurrentWeather(w) {
    const unit = state.unit === 'metric' ? '°C' : '°F';
    const windUnit = state.unit === 'metric' ? 'm/s' : 'mph';

    DOM.cityName.textContent = w.name;
    DOM.countryName.textContent = w.sys.country;
    DOM.currentDate.textContent = formatDate(new Date());
    DOM.weatherDesc.textContent = w.weather[0].description;
    DOM.tempValue.textContent = `${Math.round(w.main.temp)}${unit}`;
    DOM.feelsLike.textContent = `Feels like ${Math.round(w.main.feels_like)}${unit}`;
    DOM.humidity.textContent = `${w.main.humidity}%`;
    DOM.windSpeed.textContent = `${Math.round(w.wind.speed)} ${windUnit}`;
    DOM.pressure.textContent = `${w.main.pressure} hPa`;
    DOM.visibility.textContent = `${(w.visibility / 1000).toFixed(1)} km`;
    DOM.sunrise.textContent = formatTime(new Date(w.sys.sunrise * 1000));
    DOM.sunset.textContent = formatTime(new Date(w.sys.sunset * 1000));

    const iconCode = w.weather[0].icon;
    DOM.weatherIconImg.src = `${ICON_URL}/${iconCode}@2x.png`;
    DOM.weatherIconImg.alt = w.weather[0].description;

    // Unit toggle active states
    DOM.btnCelsius.classList.toggle('active', state.unit === 'metric');
    DOM.btnFahrenheit.classList.toggle('active', state.unit === 'imperial');
}

/* =============================================
   INFO ROW – UV, Cloud, Dew
   ============================================= */
function renderInfoRow(w, forecast) {
    // Simulate UV index from weather id (real UV requires paid tier)
    const uv = simulateUV(w);
    DOM.uvIndex.textContent = uv.toFixed(1);
    DOM.uvNote.textContent = uvLabel(uv);
    DOM.uvBar.style.width = `${Math.min((uv / 11) * 100, 100)}%`;

    DOM.cloudCover.textContent = `${w.clouds.all}%`;

    // Dew point approximation: T - ((100 - H) / 5)
    const dewC = w.main.temp - ((100 - w.main.humidity) / 5);
    const dew = state.unit === 'imperial' ? celsiusToF(dewC) : dewC;
    const unit = state.unit === 'metric' ? '°C' : '°F';
    DOM.dewPoint.textContent = `${Math.round(dew)}${unit}`;
}

function simulateUV(w) {
    const hour = new Date().getHours();
    const isDaytime = hour >= 6 && hour <= 18;
    const cloudFactor = 1 - (w.clouds.all / 100) * 0.75;
    const baseuv = isDaytime ? 5 + Math.sin(((hour - 6) / 12) * Math.PI) * 6 : 0;
    return Math.max(0, baseuv * cloudFactor);
}

function uvLabel(uv) {
    if (uv < 3) return 'Low';
    if (uv < 6) return 'Moderate';
    if (uv < 8) return 'High';
    if (uv < 11) return 'Very High';
    return 'Extreme';
}

/* =============================================
   5-DAY FORECAST
   ============================================= */
function renderForecast(forecast) {
    // OpenWeatherMap /forecast gives 3h intervals; pick noon per day
    const dailyMap = {};
    forecast.list.forEach(item => {
        const day = item.dt_txt.split(' ')[0];
        const hour = parseInt(item.dt_txt.split(' ')[1]);
        if (!dailyMap[day] || Math.abs(hour - 12) < Math.abs((dailyMap[day].dt_txt.split(' ')[1] | 0) - 12)) {
            dailyMap[day] = item;
        }
    });

    const days = Object.values(dailyMap).slice(0, 5);
    const unit = state.unit === 'metric' ? '°C' : '°F';

    DOM.forecastGrid.innerHTML = '';
    days.forEach(day => {
        const date = new Date(day.dt * 1000);
        const dayName = formatDayShort(date);
        const icon = day.weather[0].icon;
        const desc = day.weather[0].description;
        const high = Math.round(day.main.temp_max);
        const low = Math.round(day.main.temp_min);

        const card = document.createElement('div');
        card.className = 'forecast-day fade-in';
        card.innerHTML = `
      <div class="forecast-name">${dayName}</div>
      <div class="forecast-icon">
        <img src="${ICON_URL}/${icon}@2x.png" alt="${desc}" width="48" height="48" />
      </div>
      <div class="forecast-temps">
        <span class="fc-high">${high}${unit}</span>
        <span class="fc-low">${low}${unit}</span>
      </div>
      <div class="forecast-desc">${desc}</div>
    `;
        DOM.forecastGrid.appendChild(card);
    });
}

/* =============================================
   HOURLY FORECAST STRIP
   ============================================= */
function renderHourly(forecast) {
    DOM.hourlyStrip.innerHTML = '';
    const unit = state.unit === 'metric' ? '°C' : '°F';

    forecast.list.slice(0, 12).forEach(item => {
        const time = new Date(item.dt * 1000);
        const icon = item.weather[0].icon;
        const pop = Math.round((item.pop || 0) * 100);

        const el = document.createElement('div');
        el.className = 'hourly-item';
        el.innerHTML = `
      <div class="hourly-time">${formatTimeShort(time)}</div>
      <div class="hourly-icon">
        <img src="${ICON_URL}/${icon}.png" alt="${item.weather[0].description}" width="32" height="32" />
      </div>
      <div class="hourly-temp">${Math.round(item.main.temp)}${unit}</div>
      ${pop > 0 ? `<div class="hourly-pop">💧 ${pop}%</div>` : ''}
    `;
        DOM.hourlyStrip.appendChild(el);
    });
}

/* =============================================
   TEMPERATURE TREND CHART
   ============================================= */
function renderChart(forecast) {
    const isDark = state.theme === 'dark';
    const unit = state.unit === 'metric' ? '°C' : '°F';

    // Use first 8 intervals (24h)
    const items = forecast.list.slice(0, 8);
    const labels = items.map(i => formatTimeShort(new Date(i.dt * 1000)));
    const temps = items.map(i => Math.round(i.main.temp));
    const feels = items.map(i => Math.round(i.main.feels_like));

    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const txtColor = isDark ? '#94a8c8' : '#3d5a80';

    const chartData = {
        labels,
        datasets: [
            {
                label: `Temperature (${unit})`,
                data: temps,
                borderColor: '#4f8cff',
                backgroundColor: 'rgba(79,140,255,0.15)',
                borderWidth: 2.5,
                pointBackgroundColor: '#4f8cff',
                pointBorderColor: isDark ? '#060b1a' : '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
                pointHoverRadius: 8,
                fill: true,
                tension: 0.45,
            },
            {
                label: `Feels Like (${unit})`,
                data: feels,
                borderColor: '#a78bfa',
                backgroundColor: 'rgba(167,139,250,0.08)',
                borderWidth: 2,
                borderDash: [5, 4],
                pointBackgroundColor: '#a78bfa',
                pointBorderColor: isDark ? '#060b1a' : '#fff',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 7,
                fill: false,
                tension: 0.45,
            }
        ]
    };

    const opts = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: isDark ? 'rgba(10,18,40,0.92)' : 'rgba(255,255,255,0.92)',
                titleColor: isDark ? '#e8f4ff' : '#0f1c35',
                bodyColor: isDark ? '#94a8c8' : '#3d5a80',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                borderWidth: 1,
                cornerRadius: 10,
                padding: 12,
            }
        },
        scales: {
            x: {
                grid: { color: gridColor },
                ticks: { color: txtColor, font: { size: 11 } },
            },
            y: {
                grid: { color: gridColor },
                ticks: { color: txtColor, font: { size: 11 }, callback: v => `${v}${unit}` },
            }
        }
    };

    if (state.tempChart) {
        state.tempChart.data = chartData;
        state.tempChart.options = opts;
        state.tempChart.update();
    } else {
        state.tempChart = new Chart(DOM.tempChart, { type: 'line', data: chartData, options: opts });
    }
}

function updateChartTheme() {
    if (state.currentForecastData) renderChart(state.currentForecastData);
}

/* =============================================
   WEATHER-BASED BACKGROUND
   ============================================= */
function setBackground(w) {
    const id = w.weather[0].id;
    const icon = w.weather[0].icon;
    const isNight = icon.endsWith('n');
    const temp = w.main.temp;

    // Remove existing bg classes
    const classes = ['clear-sky-day', 'clear-sky-night', 'cloudy', 'rainy', 'snowy', 'stormy', 'foggy', 'hot'];
    DOM.bgLayer.classList.remove(...classes);

    let bgClass = '';

    if (id >= 200 && id < 300) {
        bgClass = 'stormy';
    } else if (id >= 300 && id < 600) {
        bgClass = 'rainy';
    } else if (id >= 600 && id < 700) {
        bgClass = 'snowy';
    } else if (id >= 700 && id < 800) {
        bgClass = 'foggy';
    } else if (id === 800) {
        bgClass = isNight ? 'clear-sky-night' : (temp > 35 ? 'hot' : 'clear-sky-day');
    } else if (id > 800) {
        bgClass = 'cloudy';
    }

    if (bgClass) DOM.bgLayer.classList.add(bgClass);
    spawnParticles(); // re-randomise particles
}

/* =============================================
   UNIT SWITCH
   ============================================= */
function switchUnit(unit) {
    if (state.unit === unit) return;
    state.unit = unit;

    if (state.currentWeatherData && state.currentForecastData) {
        // Re-fetch with new unit
        const city = state.currentWeatherData.name;
        fetchWeatherByCity(city);
    }
}

function celsiusToF(c) { return (c * 9 / 5) + 32; }

/* =============================================
   SEARCH HISTORY
   ============================================= */
function loadHistory() {
    try {
        state.history = JSON.parse(localStorage.getItem('wx-history')) || [];
    } catch (_) {
        state.history = [];
    }
}

function saveHistory() {
    localStorage.setItem('wx-history', JSON.stringify(state.history));
}

function addToHistory(city) {
    // Remove duplicates (case-insensitive)
    state.history = state.history.filter(h => h.city.toLowerCase() !== city.toLowerCase());
    // Prepend
    state.history.unshift({ city, time: Date.now() });
    // Keep max 10
    if (state.history.length > 10) state.history = state.history.slice(0, 10);
    saveHistory();
    renderHistory();
}

function removeFromHistory(city) {
    state.history = state.history.filter(h => h.city !== city);
    saveHistory();
    renderHistory();
}

function clearHistory() {
    state.history = [];
    saveHistory();
    renderHistory();
}

function renderHistory() {
    DOM.historyList.innerHTML = '';

    if (!state.history.length) {
        const li = document.createElement('li');
        li.className = 'history-empty';
        li.textContent = 'No recent searches yet.';
        DOM.historyList.appendChild(li);
        return;
    }

    state.history.forEach(h => {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.setAttribute('aria-label', `Search for ${h.city}`);
        li.innerHTML = `
      <span class="history-icon">🌍</span>
      <span class="history-city">${h.city}</span>
      <span class="history-time">${timeAgo(h.time)}</span>
      <button class="history-del" aria-label="Remove ${h.city}" title="Remove">✕</button>
    `;
        // City click
        li.addEventListener('click', e => {
            if (e.target.classList.contains('history-del')) return;
            DOM.cityInput.value = h.city;
            fetchWeatherByCity(h.city);
        });
        // Delete button
        li.querySelector('.history-del').addEventListener('click', e => {
            e.stopPropagation();
            removeFromHistory(h.city);
        });
        DOM.historyList.appendChild(li);
    });
}

/* =============================================
   UI HELPERS
   ============================================= */
function showLoading() { DOM.loadingOver.classList.add('active'); }
function hideLoading() { DOM.loadingOver.classList.remove('active'); }

function showError(msg) {
    DOM.errorMsg.textContent = msg;
    DOM.errorBanner.classList.add('show');
    hideLoading();
}
function hideError() { DOM.errorBanner.classList.remove('show'); }

/* =============================================
   DATE / TIME HELPERS
   ============================================= */
function formatDate(d) {
    return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatTime(d) {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatTimeShort(d) {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDayShort(d) {
    const today = new Date();
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);

    if (isSameDay(d, today)) return 'Today';
    if (isSameDay(d, tomorrow)) return 'Tomorrow';
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate();
}

function timeAgo(ts) {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d}d ago`;
    if (h > 0) return `${h}h ago`;
    if (m > 0) return `${m}m ago`;
    return 'just now';
}

/* =============================================
   UTILITY
   ============================================= */
function debounce(fn, delay) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

/* =============================================
   BOOT
   ============================================= */
document.addEventListener('DOMContentLoaded', init);
