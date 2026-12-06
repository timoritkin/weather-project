const dns = require('dns');
const net = require('net');
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);

const express = require('express');

const app = express();
const PORT = 3000;

// Serve static files (HTML, CSS, JS) from the "public" folder
app.use(express.static('public'));
app.use(express.json());

// Our first REST API endpoint: GET /api/hello
app.get('/api/hello', (req, res) => {
  res.json({
    message: 'Hello from your Weather API!',
    status: 'ok'
  });
});

// Helper: turn Open-Meteo numeric weather codes into readable text
function describeWeatherCode(code) {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Foggy';
  if (code <= 67) return 'Rainy';
  if (code <= 77) return 'Snowy';
  if (code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Unknown';
}

// GET /api/weather?city=London  OR  /api/weather?lat=32.08&lon=34.78
app.get('/api/weather', async (req, res) => {
  const { city, lat, lon } = req.query;

  if (!city && (!lat || !lon)) {
    return res.status(400).json({
      error: 'Please provide a city or lat & lon coordinates'
    });
  }

  try {
    let latitude = lat;
    let longitude = lon;
    let cityName = 'Your Location';
    let countryName = '';

    // Only look up coordinates if the user searched by city name
    if (!latitude || !longitude) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
      const geoResponse = await fetch(geoUrl);
      const geoData = await geoResponse.json();

      if (!geoData.results || geoData.results.length === 0) {
        return res.status(404).json({
          error: `City "${city}" not found`
        });
      }

      const location = geoData.results[0];
      latitude = location.latitude;
      longitude = location.longitude;
      cityName = location.name;
      countryName = location.country;
    }

    // Fetch live weather for the coordinates
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;
    const weatherResponse = await fetch(weatherUrl);
    const weatherData = await weatherResponse.json();
    const current = weatherData.current;

    // Next 24 hours starting from the current hour
    const startIndex = Math.max(
      0,
      weatherData.hourly.time.findIndex(t => t >= current.time)
    );
    const hourly = weatherData.hourly.time
      .slice(startIndex, startIndex + 24)
      .map((time, i) => ({
        time,
        temperature: weatherData.hourly.temperature_2m[startIndex + i],
        condition: describeWeatherCode(weatherData.hourly.weather_code[startIndex + i])
      }));

    // 7-day forecast
    const daily = weatherData.daily.time.map((date, i) => ({
      date,
      maxTemp: weatherData.daily.temperature_2m_max[i],
      minTemp: weatherData.daily.temperature_2m_min[i],
      condition: describeWeatherCode(weatherData.daily.weather_code[i])
    }));

    res.json({
      city: cityName,
      country: countryName,
      temperature: current.temperature_2m,
      unit: 'C',
      humidity: current.relative_humidity_2m,
      windSpeed: current.wind_speed_10m,
      condition: describeWeatherCode(current.weather_code),
      hourly,
      daily
    });
  } catch (err) {
    console.error('Error fetching weather:', err);
    res.status(500).json({
      error: 'Failed to fetch weather data'
    });
  }
});

// In-memory list of favorite cities (resets when server restarts)
let favorites = [];

// GET /api/favorites -> return all favorites
app.get('/api/favorites', (req, res) => {
  res.json({ favorites });
});

// POST /api/favorites -> add a favorite city (expects { "city": "Tokyo" })
app.post('/api/favorites', (req, res) => {
  const city = req.body.city?.trim();

  if (!city) {
    return res.status(400).json({ error: 'Please provide a city name' });
  }

  const exists = favorites.some(c => c.toLowerCase() === city.toLowerCase());
  if (!exists) {
    favorites.push(city);
  }

  // 201 = Created
  res.status(201).json({ favorites });
});

// DELETE /api/favorites/:city -> remove a favorite city
app.delete('/api/favorites/:city', (req, res) => {
  const target = req.params.city.toLowerCase();
  favorites = favorites.filter(c => c.toLowerCase() !== target);
  res.json({ favorites });
});

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});
