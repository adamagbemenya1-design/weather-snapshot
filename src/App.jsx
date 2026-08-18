import { useState, useEffect, useCallback } from 'react';

// Weather icon class mapping (weather-icons library)
const WMO_CODE_MAP = {
  0: { label: 'Clear sky', icon: 'wi wi-day-sunny' },
  1: { label: 'Mainly clear', icon: 'wi wi-day-cloudy' },
  2: { label: 'Partly cloudy', icon: 'wi wi-day-cloudy' },
  3: { label: 'Overcast', icon: 'wi wi-cloudy' },
  45: { label: 'Fog', icon: 'wi wi-fog' },
  48: { label: 'Rime fog', icon: 'wi wi-fog' },
  51: { label: 'Light drizzle', icon: 'wi wi-day-showers' },
  53: { label: 'Moderate drizzle', icon: 'wi wi-day-showers' },
  55: { label: 'Dense drizzle', icon: 'wi wi-rain' },
  61: { label: 'Slight rain', icon: 'wi wi-rain' },
  63: { label: 'Moderate rain', icon: 'wi wi-rain' },
  65: { label: 'Heavy rain', icon: 'wi wi-rain-wind' },
  71: { label: 'Slight snow', icon: 'wi-day-snow' },
  73: { label: 'Moderate snow', icon: 'wi wi-snow' },
  75: { label: 'Heavy snow', icon: 'wi wi-snow' },
  80: { label: 'Slight showers', icon: 'wi wi-day-showers' },
  81: { label: 'Moderate showers', icon: 'wi wi-showers' },
  82: { label: 'Violent showers', icon: 'wi wi-showers' },
  95: { label: 'Thunderstorm', icon: 'wi wi-thunderstorm' },
  96: { label: 'Thunderstorm with hail', icon: 'wi wi-thunderstorm' },
  99: { label: 'Thunderstorm with heavy hail', icon: 'wi wi-thunderstorm' },
};

function getWeatherInfo(code) {
  return WMO_CODE_MAP[code] || { label: 'Unknown', icon: 'wi wi-cloudy' };
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

async function fetchWeatherByCoords(lat, lon, signal) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

async function fetchCoordsByCity(city, signal) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error('Geocoding failed');
  const data = await res.json();
  if (!data.results || data.results.length === 0) throw new Error('City not found');
  return data.results[0];
}

async function reverseGeocode(lat, lon) {
  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&count=1&language=en`);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      const r = data.results[0];
      return [r.name, r.admin1, r.country].filter(Boolean).join(', ');
    }
  } catch {}
  return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
}

function StatCard({ iconClass, label, value, unit }) {
  return (
    <div className="rounded-xl bg-white/60 backdrop-blur-sm p-4 text-center shadow-sm">
      <i className={`${iconClass} text-sky-500 text-xl`} />
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1 mt-1">{label}</p>
      <p className="text-2xl font-bold text-gray-800">
        {value}
        {unit && <span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>}
      </p>
    </div>
  );
}

function ForecastDay({ day }) {
  const info = getWeatherInfo(day.weather_code);
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl bg-white/50 backdrop-blur-sm p-3 shadow-sm min-w-[100px]">
      <span className="text-xs font-medium text-gray-500">{formatDate(day.date)}</span>
      <i className={`${info.icon} text-4xl text-sky-500`} />
      <span className="text-xs text-gray-600">{info.label}</span>
      <span className="text-sm font-bold text-gray-800">
        {Math.round(day.temperature_2m_max)}° / {Math.round(day.temperature_2m_min)}°
      </span>
      {day.precipitation_probability_max > 0 && (
        <span className="text-xs text-blue-500 flex items-center gap-1">
          <i className="wi wi-raindrop text-sm" /> {day.precipitation_probability_max}%
        </span>
      )}
    </div>
  );
}

export default function App() {
  const [weather, setWeather] = useState(null);
  const [locationName, setLocationName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cityInput, setCityInput] = useState('');
  const [fetchKey, setFetchKey] = useState(0);

  const loadWeather = useCallback(async (lat, lon) => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    try {
      const [data, name] = await Promise.all([
        fetchWeatherByCoords(lat, lon, controller.signal),
        reverseGeocode(lat, lon),
      ]);
      setWeather(data);
      setLocationName(name);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setLoading(false);
    }
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cleanup;
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        cleanup = loadWeather(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        cleanup = loadWeather(5.6037, -0.1870);
      }
    );
    return () => cleanup?.();
  }, [loadWeather, fetchKey]);

  const handleCitySearch = async (e) => {
    e.preventDefault();
    const city = cityInput.trim();
    if (!city) return;
    setLoading(true);
    setError(null);
    try {
      const coords = await fetchCoordsByCity(city);
      const cleanup = await loadWeather(coords.latitude, coords.longitude);
      return () => cleanup?.();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    setFetchKey((k) => k + 1);
  };

  const current = weather?.current;
  const daily = weather?.daily;
  const currentInfo = current ? getWeatherInfo(current.weather_code) : null;

  return (
    <div className="app-bg">
      {/* Header */}
      <header className="bg-white/70 backdrop-blur-md shadow-sm sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <i className="wi wi-day-cloudy text-sky-500 text-2xl" />
            Weather Snapshot
          </h1>
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="px-4 py-2 bg-sky-500 hover:bg-sky-600 disabled:bg-sky-300 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <i className={`wi wi-refresh ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* City Search */}
        <form onSubmit={handleCitySearch} className="flex gap-2">
          <div className="flex-1 relative">
            <i className="wi wi-cloud text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 text-lg" />
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Search city (e.g. Accra, London, Tokyo)..."
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/80 backdrop-blur-sm border border-gray-200 focus:outline-none focus:ring-2 focus:ring-sky-400 text-gray-800 placeholder:text-gray-400 shadow-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !cityInput.trim()}
            className="px-6 py-3 bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-300 text-white rounded-xl font-medium transition-colors shadow-sm"
          >
            Search
          </button>
        </form>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <i className="wi wi-day-cloudy-gusts text-5xl text-sky-400 animate-bounce" />
            <p className="text-gray-500 font-medium">Fetching weather data...</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
            <div className="flex items-center justify-center gap-2 mb-2">
              <i className="wi wi-na text-red-500 text-2xl" />
              <p className="text-red-600 font-medium text-lg">{error}</p>
            </div>
            <p className="text-red-400 text-sm">Please try again or search for a different city.</p>
            <button
              onClick={handleRefresh}
              className="mt-4 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition-colors"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Weather Data */}
        {weather && !loading && !error && (
          <>
            {/* Current Weather */}
            <section className="bg-white/70 backdrop-blur-md rounded-2xl p-6 shadow-md">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">{locationName || 'Current Location'}</h2>
                  <p className="text-sm text-gray-500">Updated just now</p>
                </div>
                <i className={`${currentInfo.icon} text-7xl text-sky-500`} />
              </div>

              <div className="mb-4">
                <p className="text-5xl font-bold text-gray-800">
                  {Math.round(current.temperature_2m)}°C
                </p>
                <p className="text-gray-600 mt-1">{currentInfo.label}</p>
                <p className="text-sm text-gray-400">Feels like {Math.round(current.apparent_temperature)}°C</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <StatCard iconClass="wi wi-raindrop" label="Humidity" value={current.relative_humidity_2m} unit="%" />
                <StatCard iconClass="wi wi-strong-wind" label="Wind" value={Math.round(current.wind_speed_10m)} unit="km/h" />
                <StatCard iconClass="wi wi-wind wi-towards-n" label="Wind Dir" value={Math.round(current.wind_direction_10m)} unit="°" />
              </div>
            </section>

            {/* 7-Day Forecast */}
            {daily && (
              <section>
                <h3 className="text-lg font-semibold text-gray-700 mb-3">7-Day Forecast</h3>
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {daily.time.map((date, i) => (
                    <ForecastDay
                      key={date}
                      day={{
                        date,
                        weather_code: daily.weather_code[i],
                        temperature_2m_max: daily.temperature_2m_max[i],
                        temperature_2m_min: daily.temperature_2m_min[i],
                        precipitation_probability_max: daily.precipitation_probability_max[i],
                      }}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

    </div>
  );
}
