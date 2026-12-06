const API_URL = '/api/weather';     // your endpoint
const USE_DEMO = location.protocol === 'file:' || new URLSearchParams(location.search).has('demo');

const form = document.getElementById('weather-form');
const input = document.getElementById('city-input');
const btn = document.getElementById('search-btn');
const card = document.getElementById('card');
const recentEl = document.getElementById('recent');
const favoritesEl = document.getElementById('favorites');
const locationBtn = document.getElementById('location-btn');

let displayUnit = safeGet('weather-unit') || null; // 'C' | 'F' | null = use API unit

/* ---------- helpers ---------- */
function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function themeFor(condition = '') {
  const c = condition.toLowerCase();
  if (/thunder|storm/.test(c)) return ['storm', '⛈️'];
  if (/snow|sleet|blizzard|ice/.test(c)) return ['snow', '❄️'];
  if (/rain|drizzle|shower/.test(c)) return ['rain', '🌧️'];
  if (/fog|mist|haze|smoke/.test(c)) return ['fog', '🌫️'];
  if (/clear|sun/.test(c)) return ['sunny', '☀️'];
  if (/partly|few clouds/.test(c)) return ['cloudy', '⛅'];
  if (/cloud|overcast/.test(c)) return ['cloudy', '☁️'];
  return ['cloudy', '🌤️'];
}

const toF = (c) => c * 9 / 5 + 32;
const toC = (f) => (f - 32) * 5 / 9;
const kmhToMph = (k) => k * 0.621371;

/* ---------- recent searches ---------- */
function getRecent() {
  try { return JSON.parse(safeGet('weather-recent')) || []; } catch { return []; }
}
function addRecent(city) {
  const list = [city, ...getRecent().filter(c => c.toLowerCase() !== city.toLowerCase())].slice(0, 5);
  safeSet('weather-recent', JSON.stringify(list));
  renderRecent();
}
function renderRecent() {
  recentEl.replaceChildren();
  getRecent().forEach(city => {
    const chip = el('button', 'chip', city);
    chip.type = 'button';
    chip.addEventListener('click', () => { input.value = city; search(city); });
    recentEl.appendChild(chip);
  });
}

/* ---------- rendering ---------- */
function showLoading() {
  card.replaceChildren();
  const sk = el('div', 'skeleton');
  sk.innerHTML = '<div class="sk-title"></div><div class="sk-temp"></div><div class="sk-line"></div><div class="sk-stats"></div>';
  card.appendChild(sk);
}

function showError(message) {
  card.replaceChildren();
  const box = el('div', 'error fade-in');
  box.append(el('div', 'icon', '⚠️'), el('p', '', message));
  const retry = el('button', 'retry', 'Try again');
  retry.type = 'button';
  retry.addEventListener('click', () => { input.focus(); input.select(); });
  box.appendChild(retry);
  card.appendChild(box);
}

function showWeather(data) {
  const [theme, icon] = themeFor(data.condition);
  document.body.dataset.theme = theme;

  const apiUnit = (data.unit || 'C').toUpperCase();
  const unit = displayUnit || apiUnit;

  let temp = Number(data.temperature);
  if (unit !== apiUnit) temp = unit === 'F' ? toF(temp) : toC(temp);

  let wind = Number(data.windSpeed);
  let windUnit = 'km/h';
  if (unit === 'F') { wind = kmhToMph(wind); windUnit = 'mph'; }

  const humidity = Math.max(0, Math.min(100, Number(data.humidity)));

  card.replaceChildren();
  const wrap = el('div', 'fade-in');

  const loc = el('h2', 'location', data.city);
  if (data.country) { loc.append(' ', el('small', '', data.country)); }

  const main = el('div', 'main');
  main.append(el('span', 'icon', icon), el('span', 'temp', `${Math.round(temp)}°`));

  const cond = el('div', 'condition', data.condition);

  const toggle = el('div', 'unit-toggle');
  toggle.setAttribute('role', 'group');
  toggle.setAttribute('aria-label', 'Temperature unit');
  ['C', 'F'].forEach(u => {
    const b = el('button', '', `°${u}`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(u === unit));
    b.addEventListener('click', () => {
      displayUnit = u;
      safeSet('weather-unit', u);
      showWeather(data);
    });
    toggle.appendChild(b);
  });

  const stats = el('div', 'stats');

  const hum = el('div', 'stat');
  hum.append(el('div', 'label', '💧 Humidity'), el('div', 'value', `${Math.round(humidity)}%`));
  const bar = el('div', 'bar');
  const fill = el('span');
  fill.style.width = '0%';
  bar.appendChild(fill);
  hum.appendChild(bar);
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = humidity + '%'; }));

  const win = el('div', 'stat');
  win.append(el('div', 'label', '💨 Wind'), el('div', 'value', `${Math.round(wind)} ${windUnit}`));

  if (data.city && data.city !== 'Your Location') {
  const favBtn = el('button', 'retry', '⭐ Save Favorite');
  favBtn.type = 'button';
  favBtn.addEventListener('click', () => addFavorite(data.city));
  wrap.append(favBtn);
}
  stats.append(hum, win);
  wrap.append(loc, main, cond, toggle, stats);
  // Hourly preview (next 6 hours)
if (data.hourly?.length) {
  const hourlyTitle = el('h3', '', 'Next Hours');
  const hourlyList = el('div', 'stats');
  data.hourly.slice(0, 6).forEach(h => {
    const hourLabel = h.time.slice(11, 16); // e.g. "21:00"
    const tempVal = unit === 'F' ? toF(h.temperature) : h.temperature;
    const item = el('div', 'stat');
    item.append(
      el('div', 'label', hourLabel),
      el('div', 'value', `${Math.round(tempVal)}°`)
    );
    hourlyList.appendChild(item);
  });
  wrap.append(hourlyTitle, hourlyList);
}

// 7-Day forecast
if (data.daily?.length) {
  const dailyTitle = el('h3', '', '7-Day Forecast');
  const dailyList = el('div', '');
  data.daily.forEach(d => {
    const max = unit === 'F' ? toF(d.maxTemp) : d.maxTemp;
    const min = unit === 'F' ? toF(d.minTemp) : d.minTemp;
    const row = el('div', 'details', `${d.date}: ${d.condition} (${Math.round(min)}° / ${Math.round(max)}°)`);
    dailyList.appendChild(row);
  });
  wrap.append(dailyTitle, dailyList);
}
  card.appendChild(wrap);
}

/* ---------- data ---------- */
// params is either { city } or { lat, lon }
async function fetchWeather(params) {
  if (USE_DEMO) {
    const city = params.city || 'Your location';
    await new Promise(r => setTimeout(r, 700));
    const samples = [
      ['Clear sky', 28, 35, 10], ['Light rain', 14, 82, 22], ['Thunderstorm', 19, 90, 35],
      ['Snow', -3, 75, 15], ['Partly cloudy', 21, 55, 12], ['Fog', 9, 95, 4],
    ];
    if (city.toLowerCase() === 'nowhere') {
      throw new Error('City not found. Check the spelling and try again.');
    }
    const s = samples[Math.abs([...city].reduce((a, c) => a + c.charCodeAt(0), 0)) % samples.length];
    return { city, country: 'Demo', condition: s[0], temperature: s[1], unit: 'C', humidity: s[2], windSpeed: s[3] };
  }

  const res = await fetch(`${API_URL}?${new URLSearchParams(params)}`);
  let data;
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function setBusy(busy) {
  btn.disabled = busy;
  locationBtn.disabled = busy;
}

// Shared by the search box and the location button
async function loadWeather(params) {
  setBusy(true);
  showLoading();
  try {
    const data = await fetchWeather(params);
    showWeather(data);
    addRecent(data.city || params.city);
  } catch (err) {
    const offline = err instanceof TypeError;
    showError(offline ? 'Could not connect to the server.' : err.message);
  } finally {
    setBusy(false);
  }
}

function search(city) {
  city = city.trim();
  if (!city) return;
  loadWeather({ city });
}

function useMyLocation() {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }
  setBusy(true);
  showLoading();
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      loadWeather({ lat: latitude, lon: longitude });
    },
    (err) => {
      setBusy(false);
      const messages = {
        1: 'Location access denied. Allow it in your browser, or search for a city.',
        2: 'Could not determine your location. Try searching for a city.',
        3: 'Getting your location timed out. Please try again.',
      };
      showError(messages[err.code] || 'Could not get your location.');
    },
    { timeout: 10000 }
  );
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  search(input.value);
});



locationBtn.addEventListener('click', useMyLocation);

renderRecent();
input.focus();