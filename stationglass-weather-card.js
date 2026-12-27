const DEFAULT_SECTIONS = ['header', 'dials', 'metrics', 'forecast'];
const FORECAST_CACHE_MS = 600000;
const CARDINALS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

const STATION_ENTITY_SCHEMA = [
  { name: 'temperature_entity', label: 'Temperature Sensor', selector: { entity: { domain: 'sensor' } } },
  { name: 'feels_like_entity', label: 'Feels Like / Apparent Temp', selector: { entity: { domain: 'sensor' } } },
  { name: 'wind_speed_entity', label: 'Wind Speed', selector: { entity: { domain: 'sensor' } } },
  { name: 'wind_direction_entity', label: 'Wind Direction (Degrees)', selector: { entity: { domain: 'sensor' } } },
  { name: 'wind_direction_avg_entity', label: 'Wind Direction Average', selector: { entity: { domain: 'sensor' } } },
  { name: 'wind_gust_entity', label: 'Wind Gust', selector: { entity: { domain: 'sensor' } } },
  { name: 'wind_cardinal_entity', label: 'Wind Cardinal Direction', selector: { entity: { domain: 'sensor' } } },
  { name: 'pressure_entity', label: 'Barometric Pressure', selector: { entity: { domain: 'sensor' } } },
  { name: 'pressure_trend_entity', label: 'Pressure Trend', selector: { entity: { domain: 'sensor' } } },
  { name: 'uv_entity', label: 'UV Index', selector: { entity: { domain: 'sensor' } } },
  { name: 'solar_radiation_entity', label: 'Solar Radiation', selector: { entity: { domain: 'sensor' } } },
  { name: 'humidity_entity', label: 'Humidity', selector: { entity: { domain: 'sensor' } } },
  { name: 'dew_point_entity', label: 'Dew Point', selector: { entity: { domain: 'sensor' } } },
  { name: 'rain_today_entity', label: 'Rain Today', selector: { entity: { domain: 'sensor' } } },
  { name: 'rain_ytd_entity', label: 'Rain Year-to-Date', selector: { entity: { domain: 'sensor' } } },
  { name: 'sun_entity', label: 'Sun Entity (Sunrise / Sunset)', selector: { entity: { domain: 'sun' } } },
];

const WEATHER_ENTITY_SCHEMA = [
  { name: 'weather_entity', label: 'Weather Entity', selector: { entity: { domain: 'weather' } } },
];

const STATION_ENTITY_KEYS = STATION_ENTITY_SCHEMA.map((f) => f.name);

const SECTION_LABELS = {
  header: 'Header',
  dials: 'Dials Row',
  metrics: 'Metric Bar Strip',
  forecast: 'Forecast Box',
};

const WX_COND_NAMES = {
  'clear-night': 'Clear Night',
  cloudy: 'Cloudy',
  exceptional: 'Exceptional',
  fog: 'Fog',
  hail: 'Hail',
  lightning: 'Thunderstorms',
  'lightning-rainy': 'Thunderstorms',
  partlycloudy: 'Partly Cloudy',
  pouring: 'Heavy Rain',
  rainy: 'Rain',
  snowy: 'Snow',
  'snowy-rainy': 'Sleet',
  sunny: 'Sunny',
  windy: 'Windy',
  'windy-variant': 'Windy',
};

let uidCounter = 0;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function polar(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const [x1, y1] = polar(cx, cy, r, startDeg);
  const [x2, y2] = polar(cx, cy, r, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
}

function degToCardinal(deg) {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return '—';
  return CARDINALS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
}

function cardinalToDeg(val) {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  const num = Number(val);
  if (!Number.isNaN(num)) return num;
  const idx = CARDINALS.indexOf(String(val || '').trim().toUpperCase());
  return idx >= 0 ? idx * 22.5 : null;
}

function wxCondName(cond) {
  const c = String(cond || '').toLowerCase();
  if (WX_COND_NAMES[c]) return WX_COND_NAMES[c];
  return c ? c.replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : '—';
}

function wxKind(cond, night) {
  const c = String(cond || '').toLowerCase();
  if (c === 'sunrise') return 'sunrise';
  if (c === 'sunset') return 'sunset';
  if (c.includes('lightning')) return 'storm';
  if (c.includes('pouring')) return 'pouring';
  if (c.includes('snowy-rainy') || c.includes('hail')) return 'sleet';
  if (c.includes('snow')) return 'snow';
  if (c.includes('rain')) return 'rain';
  if (c.includes('fog')) return 'fog';
  if (c.includes('windy')) return 'windy';
  if (c === 'clear-night') return 'moon';
  if (c.includes('partly')) return night ? 'partly-night' : 'partly';
  if (c.includes('cloudy')) return night ? 'cloudy-night' : 'cloudy';
  if (c === 'sunny' || c === 'clear') return night ? 'moon' : 'sun';
  if (!c || c === 'unknown' || c === 'unavailable') return 'unknown';
  return night ? 'moon' : 'sun';
}

function wxSunShape(cx, cy, r, id) {
  let s = '<defs><radialGradient id="sg' + id + '" cx="40%" cy="35%" r="70%"><stop offset="0%" stop-color="#fef08a"/><stop offset="45%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#f59e0b"/></radialGradient>' +
    '<radialGradient id="sh' + id + '"><stop offset="60%" stop-color="#fbbf24" stop-opacity=".35"/><stop offset="100%" stop-color="#fbbf24" stop-opacity="0"/></radialGradient></defs>';
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 1.75) + '" fill="url(#sh' + id + ')"/>';
  s += '<g stroke="#fbbf24" stroke-width="' + (r * 0.26) + '" stroke-linecap="round">';
  for (let i = 0; i < 8; i++) {
    const a = i * 45 * Math.PI / 180;
    const r1 = r * 1.38;
    const r2 = r * 1.85;
    s += '<line x1="' + (cx + r1 * Math.cos(a)).toFixed(2) + '" y1="' + (cy + r1 * Math.sin(a)).toFixed(2) + '" x2="' + (cx + r2 * Math.cos(a)).toFixed(2) + '" y2="' + (cy + r2 * Math.sin(a)).toFixed(2) + '"/>';
  }
  s += '</g>';
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#sg' + id + ')"/>';
  return s;
}

function wxMoonShape(cx, cy, r, id) {
  return '<defs><linearGradient id="mg' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient></defs>' +
    '<path d="M' + (cx + r * 0.35) + ' ' + (cy - r) + ' a' + r + ' ' + r + ' 0 1 0 ' + (r * 0.62) + ' ' + (r * 1.77) + ' a' + (r * 0.82) + ' ' + (r * 0.82) + ' 0 0 1 ' + (-r * 0.62) + ' ' + (-r * 1.77) + 'z" fill="url(#mg' + id + ')"/>';
}

function wxCloudShape(id, tint) {
  const top = tint === 'dark' ? '#cbd5e1' : '#ffffff';
  const bot = tint === 'dark' ? '#64748b' : '#b6c2d4';
  return '<defs><linearGradient id="cg' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + top + '"/><stop offset="100%" stop-color="' + bot + '"/></linearGradient></defs>' +
    '<path d="M17 46h29a9 9 0 0 0 1.6-17.86A13 13 0 0 0 22.6 24.2 10.4 10.4 0 0 0 17 46z" fill="url(#cg' + id + ')" stroke="rgba(15,23,42,.25)" stroke-width="0.8"/>' +
    '<ellipse cx="30" cy="28" rx="7" ry="3.2" fill="#ffffff" opacity=".55"/>';
}

function wxDrops(n, y, color) {
  const xs = n === 3 ? [20, 32, 44] : [24, 38];
  return '<g fill="' + color + '">' + xs.map((x) => '<path d="M' + x + ' ' + y + ' c-3.2 4.4 -4.6 6.6 -4.6 8.8 a4.6 4.6 0 0 0 9.2 0 c0-2.2-1.4-4.4-4.6-8.8z" transform="rotate(14 ' + x + ' ' + (y + 6) + ')"/>').join('') + '</g>';
}

function wxIcon(kind, size) {
  const id = ++uidCounter;
  let inner = '';
  switch (kind) {
    case 'sun':
      inner = wxSunShape(32, 32, 12, id);
      break;
    case 'moon':
      inner = wxMoonShape(31, 32, 15, id) + '<circle cx="44" cy="17" r="1.8" fill="#bae6fd"/><circle cx="49" cy="25" r="1.3" fill="#bae6fd"/>';
      break;
    case 'partly':
      inner = wxSunShape(23, 22, 9, id) + '<g transform="translate(4,4)">' + wxCloudShape(id) + '</g>';
      break;
    case 'partly-night':
      inner = '<g transform="translate(-3,-7)">' + wxMoonShape(25, 21, 11, id) + '</g><g transform="translate(6,7)">' + wxCloudShape(id) + '</g>';
      break;
    case 'cloudy':
      inner = '<g transform="translate(-9,-8) scale(.78)">' + wxCloudShape(id + 'b', 'dark') + '</g><g transform="translate(3,4)">' + wxCloudShape(id) + '</g>';
      break;
    case 'cloudy-night':
      inner = '<g transform="translate(7,-10)">' + wxMoonShape(41, 18, 11, id) + '</g><g transform="translate(-9,-6) scale(.78)">' + wxCloudShape(id + 'b', 'dark') + '</g><g transform="translate(3,6)">' + wxCloudShape(id) + '</g>';
      break;
    case 'rain':
      inner = '<g transform="translate(0,-6)">' + wxCloudShape(id, 'dark') + '</g>' + wxDrops(3, 43, '#38bdf8');
      break;
    case 'pouring':
      inner = '<g transform="translate(0,-7)">' + wxCloudShape(id, 'dark') + '</g>' + wxDrops(3, 41, '#0ea5e9') + '<g transform="translate(0,6)">' + wxDrops(2, 43, '#38bdf8') + '</g>';
      break;
    case 'storm':
      inner = '<g transform="translate(0,-6)">' + wxCloudShape(id, 'dark') + '</g>' + wxDrops(2, 43, '#38bdf8') + '<path d="M33 45l-6 10h5l-3 8 9-11h-5l3-7z" fill="#facc15" stroke="#f59e0b" stroke-width=".6"/>';
      break;
    case 'snow':
      inner = '<g transform="translate(0,-6)">' + wxCloudShape(id) + '</g><g fill="#e0f2fe">' + [20, 32, 44].map((x) => '<circle cx="' + x + '" cy="' + (x === 32 ? 56 : 52) + '" r="3"/>').join('') + '</g>';
      break;
    case 'sleet':
      inner = '<g transform="translate(0,-6)">' + wxCloudShape(id, 'dark') + '</g><g fill="#38bdf8"><path d="M22 43 c-3.2 4.4 -4.6 6.6 -4.6 8.8 a4.6 4.6 0 0 0 9.2 0 c0-2.2-1.4-4.4-4.6-8.8z"/></g><g fill="#e0f2fe"><circle cx="40" cy="53" r="3.2"/></g>';
      break;
    case 'fog':
      inner = '<g transform="translate(0,-8)">' + wxCloudShape(id) + '</g><g stroke="#cbd5e1" stroke-width="3.2" stroke-linecap="round" opacity=".9"><line x1="14" y1="52" x2="50" y2="52"/><line x1="20" y1="59" x2="44" y2="59"/></g>';
      break;
    case 'windy':
      inner = '<g transform="translate(0,-8)">' + wxCloudShape(id) + '</g><g stroke="#bae6fd" stroke-width="3" stroke-linecap="round" fill="none"><path d="M10 51h30a4 4 0 1 0 -4 -4"/><path d="M16 59h22a3.5 3.5 0 1 1 -3.5 3.5"/></g>';
      break;
    case 'sunrise':
    case 'sunset':
      inner = '<defs><linearGradient id="hz' + id + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#fbbf24"/></linearGradient>' +
        '<clipPath id="hc' + id + '"><rect x="0" y="0" width="64" height="41"/></clipPath></defs>' +
        '<g clip-path="url(#hc' + id + ')">' + wxSunShape(32, 40, 13, id) + '</g>' +
        '<rect x="6" y="42" width="52" height="4" rx="2" fill="url(#hz' + id + ')"/>';
      break;
    case 'unknown':
      inner = '<circle cx="32" cy="32" r="18" fill="none" stroke="#94a3b8" stroke-width="3"/><text x="32" y="40" text-anchor="middle" fill="#94a3b8" font-size="26" font-weight="800">?</text>';
      break;
    default:
      inner = wxSunShape(32, 32, 12, id);
  }
  return '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '">' + inner + '</svg>';
}

function wxDropIcon(size, dry) {
  const id = ++uidCounter;
  return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '"><defs><linearGradient id="dg' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient></defs>' +
    '<path d="M12 2.5c-4.3 6-6.3 9.1-6.3 12.3a6.3 6.3 0 0 0 12.6 0c0-3.2-2-6.3-6.3-12.3z" fill="' + (dry ? '#475569' : 'url(#dg' + id + ')') + '"/>' +
    '<ellipse cx="9.4" cy="14.6" rx="1.3" ry="2.4" fill="#ffffff" opacity="' + (dry ? '.15' : '.55') + '" transform="rotate(18 9.4 14.6)"/></svg>';
}

function normalizeSectionOrder(order) {
  const raw = Array.isArray(order)
    ? order
    : typeof order === 'string'
      ? order.split(',').map((s) => s.trim())
      : DEFAULT_SECTIONS;
  const seen = new Set();
  const out = [];
  raw.forEach((s) => {
    if (DEFAULT_SECTIONS.includes(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  });
  DEFAULT_SECTIONS.forEach((s) => {
    if (!seen.has(s)) out.push(s);
  });
  return out;
}

function optNum(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normalizeConfig(raw) {
  const c = raw || {};
  const bool = (k, def) => (c[k] === undefined ? def : Boolean(c[k]));
  const str = (k, def) => (typeof c[k] === 'string' ? c[k].trim() : def);
  const density = ['dense', 'compact', 'comfortable'].includes(c.density) ? c.density : 'dense';
  const dialsLayout = ['auto', 'grid-3', 'grid-2', 'horizontal'].includes(c.dials_layout) ? c.dials_layout : 'auto';
  const metricsCols = ['auto', '4', '2', '1'].includes(String(c.metrics_columns)) ? String(c.metrics_columns) : 'auto';
  const unitSystem = ['auto', 'imperial', 'metric'].includes(c.unit_system) ? c.unit_system : 'auto';
  const defaultTab = c.default_forecast_tab === 'daily' ? 'daily' : 'hourly';
  const hourlyHours = clamp(Math.round(Number(c.hourly_hours) || 12), 6, 24);

  const out = {
    type: c.type || 'custom:stationglass-weather-card',
    weather_entity: str('weather_entity', ''),
    density,
    section_order: normalizeSectionOrder(c.section_order),
    dials_layout: dialsLayout,
    metrics_columns: metricsCols,
    unit_system: unitSystem,
    show_action_button: bool('show_action_button', true),
    action_label: str('action_label', 'Full Weather') || 'Full Weather',
    action_path: str('action_path', ''),
    show_header: bool('show_header', true),
    show_dials: bool('show_dials', true),
    show_wind_dial: bool('show_wind_dial', true),
    show_pressure_dial: bool('show_pressure_dial', true),
    show_uv_dial: bool('show_uv_dial', true),
    show_metrics: bool('show_metrics', true),
    show_humidity: bool('show_humidity', true),
    show_dew_point: bool('show_dew_point', true),
    show_rain_today: bool('show_rain_today', true),
    show_rain_ytd: bool('show_rain_ytd', true),
    show_forecast: bool('show_forecast', true),
    show_hourly_tab: bool('show_hourly_tab', true),
    show_daily_tab: bool('show_daily_tab', true),
    default_forecast_tab: defaultTab,
    hourly_hours: hourlyHours,
    show_sun_markers: bool('show_sun_markers', true),
    show_temp_curve: bool('show_temp_curve', true),
    temperature_entity: str('temperature_entity', ''),
    feels_like_entity: str('feels_like_entity', ''),
    wind_speed_entity: str('wind_speed_entity', ''),
    wind_direction_entity: str('wind_direction_entity', ''),
    wind_direction_avg_entity: str('wind_direction_avg_entity', ''),
    wind_gust_entity: str('wind_gust_entity', ''),
    wind_cardinal_entity: str('wind_cardinal_entity', ''),
    pressure_entity: str('pressure_entity', ''),
    pressure_trend_entity: str('pressure_trend_entity', ''),
    uv_entity: str('uv_entity', ''),
    solar_radiation_entity: str('solar_radiation_entity', ''),
    humidity_entity: str('humidity_entity', ''),
    dew_point_entity: str('dew_point_entity', ''),
    rain_today_entity: str('rain_today_entity', ''),
    rain_ytd_entity: str('rain_ytd_entity', ''),
    sun_entity: str('sun_entity', 'sun.sun'),
    gust_max: optNum(c.gust_max),
    rain_today_max: optNum(c.rain_today_max),
    rain_ytd_max: optNum(c.rain_ytd_max),
  };
  Object.keys(c).forEach((key) => {
    if (!(key in out)) out[key] = c[key];
  });
  return out;
}

function pressureScale(unit, value, metric) {
  const u = String(unit || '').trim().toLowerCase().replace(/\s+/g, '');
  let kind = '';
  if (u === 'kpa' || u.includes('kilopascal')) kind = 'kpa';
  else if (u.includes('hpa') || u.includes('mbar') || u.includes('millibar') || u === 'mb') kind = 'hpa';
  else if (u === 'pa' || u === 'pascal' || u === 'pascals') kind = 'pa';
  else if (u.includes('mmhg') || u === 'torr') kind = 'mmhg';
  else if (u.includes('inhg') || u.includes('inch')) kind = 'inhg';
  else if (u.includes('psi')) kind = 'psi';
  else if (!u) kind = value !== null && value > 100 ? 'hpa' : (metric ? 'hpa' : 'inhg');
  else kind = metric ? 'hpa' : 'inhg';
  const scales = {
    hpa: { unit: 'hPa', min: 980, max: 1050, mid: 1013, digits: 0, labelDigits: 0 },
    kpa: { unit: 'kPa', min: 98, max: 105, mid: 101.3, digits: 1, labelDigits: 0 },
    pa: { unit: 'Pa', min: 98000, max: 105000, mid: 101300, digits: 0, labelDigits: 0 },
    mmhg: { unit: 'mmHg', min: 735, max: 788, mid: 760, digits: 0, labelDigits: 0 },
    inhg: { unit: 'inHg', min: 29, max: 31, mid: 30, digits: 2, labelDigits: 1 },
    psi: { unit: 'psi', min: 14.2, max: 15.2, mid: 14.7, digits: 2, labelDigits: 1 },
  };
  return scales[kind];
}

function uvCategory(uv) {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very High';
  return 'Extreme';
}

function buildDemoData() {
  const now = new Date();
  now.setHours(13, 0, 0, 0);
  const baseMs = now.getTime();
  const hConds = ['partlycloudy', 'sunny', 'sunny', 'partlycloudy', 'partlycloudy', 'cloudy', 'rainy', 'rainy', 'partlycloudy', 'clear-night', 'clear-night', 'clear-night'];
  const hTemps = [72, 74, 76, 75, 73, 71, 69, 67, 65, 63, 61, 60];
  const hPops = [0, 0, 0, 5, 10, 20, 45, 40, 15, 5, 0, 0];
  const hourly = hTemps.map((temperature, i) => ({
    datetime: new Date(baseMs + i * 3600000).toISOString(),
    condition: hConds[i % hConds.length],
    temperature,
    precipitation_probability: hPops[i % hPops.length],
  }));
  const dConds = ['partlycloudy', 'sunny', 'rainy', 'partlycloudy', 'sunny'];
  const dHi = [76, 79, 68, 72, 77];
  const dLo = [58, 60, 54, 55, 59];
  const dPrecip = [0, 0, 0.35, 0.04, 0];
  const daily = dConds.map((condition, i) => ({
    datetime: new Date(baseMs + i * 86400000).toISOString(),
    condition,
    temperature: dHi[i],
    templow: dLo[i],
    precipitation: dPrecip[i],
  }));
  const sunEvents = [
    { t: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 18).getTime(), label: 'Sunset' },
    { t: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 7, 12).getTime(), label: 'Sunrise' },
  ];
  return {
    cond: 'partlycloudy',
    temp: 72.4,
    feels: 71,
    tempUnit: '°F',
    wDir: 292,
    wAvgDir: 280,
    wSpd: 6.4,
    wGust: 11.2,
    wCard: 'WNW',
    windUnit: 'mph',
    pressure: 30.08,
    pressureUnit: 'inHg',
    trend: 'rising',
    uv: 4.2,
    solar: 485,
    hum: 54,
    dew: 55,
    rainToday: 0.0,
    rainYtd: 14.2,
    rainUnit: 'in',
    hourly,
    daily,
    sunEvents,
  };
}

function autoDetectEntities(hass) {
  if (!hass || !hass.states) return {};
  const states = Object.values(hass.states);
  const patch = {};

  const weathers = states.filter((s) => s.entity_id.startsWith('weather.'));
  if (weathers.length) {
    const preferred = weathers.find((s) => s.state !== 'unavailable' && s.state !== 'unknown') || weathers[0];
    patch.weather_entity = preferred.entity_id;
  }

  const sensors = states.filter((s) => s.entity_id.startsWith('sensor.') && s.state !== 'unavailable' && s.state !== 'unknown');
  const pick = (predicates) => {
    for (const fn of predicates) {
      const hit = sensors.find(fn);
      if (hit) return hit.entity_id;
    }
    return '';
  };
  const dc = (s) => String(s.attributes?.device_class || '').toLowerCase();
  const unit = (s) => String(s.attributes?.unit_of_measurement || '').toLowerCase();
  const text = (s) => (s.entity_id + ' ' + String(s.attributes?.friendly_name || '')).toLowerCase();

  const matches = {
    temperature_entity: pick([
      (s) => dc(s) === 'temperature' && /weather|outside|outdoor|exterior/.test(text(s)) && !/feel|apparent|dew|indoor|inside/.test(text(s)),
      (s) => dc(s) === 'temperature' && !/feel|apparent|dew|indoor|inside|battery|cpu|disk|water/.test(text(s)),
    ]),
    feels_like_entity: pick([
      (s) => dc(s) === 'temperature' && /feels_like|feels like|apparent_temp|apparent temp/.test(text(s)),
    ]),
    wind_speed_entity: pick([
      (s) => (dc(s) === 'wind_speed' || /mph|km\/h|m\/s|kn/.test(unit(s))) && /wind_speed|wind speed/.test(text(s)) && !/gust|max/.test(text(s)),
      (s) => dc(s) === 'wind_speed' && !/gust/.test(text(s)),
    ]),
    wind_gust_entity: pick([
      (s) => (dc(s) === 'wind_speed' || /mph|km\/h|m\/s|kn/.test(unit(s))) && /gust/.test(text(s)),
    ]),
    wind_direction_entity: pick([
      (s) => /wind_direction|wind_bearing|wind direction|wind bearing/.test(text(s)) && !/average|avg|cardinal/.test(text(s)) && !Number.isNaN(Number(s.state)),
    ]),
    wind_direction_avg_entity: pick([
      (s) => /wind_direction|wind_bearing|wind direction/.test(text(s)) && /average|avg/.test(text(s)),
    ]),
    wind_cardinal_entity: pick([
      (s) => /wind.*cardinal|cardinal.*wind/.test(text(s)),
    ]),
    pressure_entity: pick([
      (s) => (dc(s) === 'atmospheric_pressure' || dc(s) === 'pressure') && /sea_level|barometric|air_pressure|weather/.test(text(s)),
      (s) => dc(s) === 'atmospheric_pressure',
      (s) => /inhg|hpa|mbar/.test(unit(s)),
    ]),
    pressure_trend_entity: pick([
      (s) => /pressure_trend|pressure trend/.test(text(s)),
    ]),
    uv_entity: pick([
      (s) => /uv_index|uv index/.test(text(s)),
    ]),
    solar_radiation_entity: pick([
      (s) => dc(s) === 'irradiance' || /solar_radiation|solar radiation/.test(text(s)) || unit(s) === 'w/m²' || unit(s) === 'w/m2',
    ]),
    humidity_entity: pick([
      (s) => dc(s) === 'humidity' && /weather|outside|outdoor|exterior/.test(text(s)) && !/indoor|inside/.test(text(s)),
      (s) => dc(s) === 'humidity' && !/indoor|inside|bath|bed|living|kitchen/.test(text(s)),
    ]),
    dew_point_entity: pick([
      (s) => /dew_point|dew point/.test(text(s)),
    ]),
    rain_today_entity: pick([
      (s) => (dc(s) === 'precipitation' || /in|mm/.test(unit(s))) && /precip.*today|rain.*today|daily.*rain|daily.*precip/.test(text(s)),
    ]),
    rain_ytd_entity: pick([
      (s) => (dc(s) === 'precipitation' || /in|mm/.test(unit(s))) && /year.*precip|ytd.*rain|rain.*ytd|annual.*rain|rain.*year/.test(text(s)),
    ]),
  };

  Object.entries(matches).forEach(([k, v]) => {
    if (v) patch[k] = v;
  });
  if (hass.states['sun.sun']) patch.sun_entity = 'sun.sun';
  return patch;
}

class StationglassWeatherCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass = null;
    this._config = normalizeConfig({});
    this._tab = 'hourly';
    this._forecasts = { hourly: [], daily: [] };
    this._lastFetch = 0;
    this._fetchedFor = '';
    this._fetching = false;
    this._rendered = false;
    this._lastSig = '';
    this._hourlyBodyH = 0;
    this._trendCols = null;
    this._resizeObs = null;
  }

  static getConfigElement() {
    return document.createElement('stationglass-weather-card-editor');
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    const prevEntity = this._config.weather_entity;
    const prevDefaultTab = this._config.default_forecast_tab;
    this._config = normalizeConfig(config);
    if (this._config.default_forecast_tab !== prevDefaultTab || !this._rendered) {
      this._tab = this._resolveActiveTab();
    } else {
      this._tab = this._resolveActiveTab(this._tab);
    }
    if (prevEntity !== this._config.weather_entity) {
      this._forecasts = { hourly: [], daily: [] };
      this._lastFetch = 0;
      this._fetchedFor = '';
    }
    this._lastSig = '';
    this._renderShell();
    this._update();
    if (this._hass && this._config.weather_entity && !this._fetching) {
      this._fetchForecasts();
    }
  }

  getCardSize() {
    const c = this._config;
    let size = 0;
    if (c.show_header) size += 1;
    if (c.show_dials) size += 2;
    if (c.show_metrics) size += 1;
    if (c.show_forecast) size += 2;
    return Math.max(2, size);
  }

  getGridOptions() {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._rendered) this._renderShell();
    const sig = this._buildSig();
    if (sig !== this._lastSig) {
      this._lastSig = sig;
      this._update();
    }
    const needFetch = this._config.weather_entity &&
      !this._fetching &&
      (this._fetchedFor !== this._config.weather_entity || Date.now() - this._lastFetch > FORECAST_CACHE_MS);
    if (needFetch) this._fetchForecasts();
  }

  connectedCallback() {
    if (!this._resizeObs && typeof ResizeObserver !== 'undefined') {
      this._resizeObs = new ResizeObserver(() => this._drawTrend());
      this._resizeObs.observe(this);
    }
  }

  disconnectedCallback() {
    if (this._resizeObs) {
      this._resizeObs.disconnect();
      this._resizeObs = null;
    }
  }

  _isPickerPreview() {
    let el = this;
    while (el) {
      if (el.tagName === 'HUI-CARD-PICKER' || el.tagName === 'HUI-CARD-PREVIEW') return true;
      el = el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
    }
    return false;
  }

  _isDemoMode() {
    if (this._isPickerPreview() && !this._config.weather_entity && !this._config.temperature_entity) return true;
    if (!this._hass) return true;
    const c = this._config;
    const hasAnyEntity = Boolean(
      c.weather_entity || c.temperature_entity || c.wind_speed_entity || c.pressure_entity ||
      c.uv_entity || c.humidity_entity || c.dew_point_entity || c.rain_today_entity || c.rain_ytd_entity
    );
    return !hasAnyEntity;
  }

  _resolveActiveTab(current) {
    const c = this._config;
    if (c.show_hourly_tab && !c.show_daily_tab) return 'hourly';
    if (!c.show_hourly_tab && c.show_daily_tab) return 'daily';
    if (current === 'hourly' || current === 'daily') return current;
    return c.default_forecast_tab;
  }

  _stateObj(id) {
    if (!id || !this._hass || !this._hass.states) return null;
    return this._hass.states[id] || null;
  }

  _num(id) {
    const s = this._stateObj(id);
    if (!s || s.state === 'unavailable' || s.state === 'unknown') return null;
    const n = Number(s.state);
    return Number.isNaN(n) ? null : n;
  }

  _str(id) {
    const s = this._stateObj(id);
    if (!s || s.state === 'unavailable' || s.state === 'unknown') return null;
    return String(s.state);
  }

  _unitOf(id) {
    const s = this._stateObj(id);
    return s && s.attributes && s.attributes.unit_of_measurement ? String(s.attributes.unit_of_measurement) : '';
  }

  _isMetric() {
    if (this._config.unit_system === 'metric') return true;
    if (this._config.unit_system === 'imperial') return false;
    const sysTemp = this._hass?.config?.unit_system?.temperature || '';
    return sysTemp.includes('C');
  }

  _trackedEntityIds() {
    const c = this._config;
    const ids = [c.weather_entity];
    STATION_ENTITY_KEYS.forEach((k) => {
      if (c[k]) ids.push(c[k]);
    });
    return ids.filter(Boolean);
  }

  _buildSig() {
    if (!this._hass || !this._hass.states) return 'nohass';
    const ids = this._trackedEntityIds();
    let s = this._tab + '|' + this._forecasts.hourly.length + '|' + this._forecasts.daily.length;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const st = this._hass.states[id];
      s += '|' + (st ? st.state : '');
      if (st && st.attributes) {
        if (id === this._config.weather_entity) {
          const a = st.attributes;
          s += '|' + a.temperature + '|' + a.apparent_temperature + '|' + a.humidity + '|' + a.dew_point + '|' + a.pressure + '|' + a.wind_speed + '|' + a.wind_bearing + '|' + a.wind_gust_speed + '|' + a.uv_index;
        } else if (id === this._config.sun_entity) {
          s += '|' + st.attributes.next_rising + '|' + st.attributes.next_setting;
        }
      }
    }
    return s;
  }

  _moreInfo(entityId) {
    if (!entityId || this._isDemoMode()) return;
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      bubbles: true,
      composed: true,
      detail: { entityId },
    }));
  }

  _navigate(path) {
    if (!path) return;
    try {
      window.history.pushState(null, '', path);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    } catch (_) {}
  }

  async _fetchForecasts() {
    const entityId = this._config.weather_entity;
    if (!entityId || !this._hass || !this._hass.callWS) return;
    this._fetching = true;
    try {
      const [hRes, dRes] = await Promise.all([
        this._hass.callWS({
          type: 'call_service',
          domain: 'weather',
          service: 'get_forecasts',
          service_data: { type: 'hourly' },
          target: { entity_id: entityId },
          return_response: true,
        }).catch(() => null),
        this._hass.callWS({
          type: 'call_service',
          domain: 'weather',
          service: 'get_forecasts',
          service_data: { type: 'daily' },
          target: { entity_id: entityId },
          return_response: true,
        }).catch(() => null),
      ]);
      if (this._config.weather_entity !== entityId) return;
      const hList = hRes?.response?.[entityId]?.forecast;
      const dList = dRes?.response?.[entityId]?.forecast;
      if (Array.isArray(hList)) this._forecasts.hourly = hList;
      if (Array.isArray(dList)) this._forecasts.daily = dList;
      this._lastFetch = Date.now();
      this._fetchedFor = entityId;
      this._lastSig = '';
      this._update();
    } catch (_) {
    } finally {
      this._fetching = false;
      this._update();
      if (this._hass && this._config.weather_entity && this._config.weather_entity !== entityId) this._fetchForecasts();
    }
  }

  _sunEvents() {
    const sun = this._stateObj(this._config.sun_entity);
    const a = sun && sun.attributes ? sun.attributes : {};
    const out = [];
    const add = (iso, label) => {
      const t = iso ? Date.parse(iso) : NaN;
      if (Number.isNaN(t)) return;
      for (let k = -1; k <= 1; k++) out.push({ t: t + k * 86400000, label });
    };
    add(a.next_rising, 'Sunrise');
    add(a.next_setting, 'Sunset');
    return out.sort((x, y) => x.t - y.t);
  }

  _isNight(ms, events) {
    let last = null;
    for (const e of events) {
      if (e.t <= ms) last = e;
      else break;
    }
    if (last) return last.label === 'Sunset';
    const next = events.find((e) => e.t > ms);
    return next ? next.label === 'Sunrise' : false;
  }

  _renderShell() {
    this._rendered = true;
    const c = this._config;
    const showAction = Boolean(c.show_action_button && c.action_path);
    const activeDials = [c.show_wind_dial, c.show_pressure_dial, c.show_uv_dial].filter(Boolean).length;
    const activeMetrics = [c.show_humidity, c.show_dew_point, c.show_rain_today, c.show_rain_ytd].filter(Boolean).length;
    const showBothTabs = c.show_hourly_tab && c.show_daily_tab;

    const sectionMarkup = {
      header: c.show_header
        ? '<div class="top">' +
            '<div class="hero-left" id="hero-main">' +
              '<div id="cond-icon"></div>' +
              '<div class="big-temp" id="big-temp">—°</div>' +
              '<div>' +
                '<div class="cond-label" id="cond-label">—</div>' +
                '<div class="hilo" id="hilo"></div>' +
              '</div>' +
            '</div>' +
            (showAction ? '<button type="button" class="nav-btn" id="btn-action">' + escapeHtml(c.action_label) + ' →</button>' : '') +
          '</div>'
        : '',
      dials: c.show_dials && activeDials > 0
        ? '<div class="dials dials-' + c.dials_layout + '" data-count="' + activeDials + '">' +
            (c.show_wind_dial ? '<div class="dial-tile" id="dial-wind"></div>' : '') +
            (c.show_pressure_dial ? '<div class="dial-tile" id="dial-press"></div>' : '') +
            (c.show_uv_dial ? '<div class="dial-tile" id="dial-solar"></div>' : '') +
          '</div>'
        : '',
      metrics: c.show_metrics && activeMetrics > 0
        ? '<div class="mid-strip cols-' + c.metrics_columns + '" data-count="' + activeMetrics + '" id="mid-strip"></div>'
        : '',
      forecast: c.show_forecast && (c.show_hourly_tab || c.show_daily_tab)
        ? '<div class="fc-box">' +
            '<div class="fc-head">' +
              '<span class="fc-title">Forecast</span>' +
              (showBothTabs
                ? '<div class="seg"><button type="button" id="tab-h">HOURLY</button><button type="button" id="tab-d">5-DAY</button></div>'
                : '<span class="fc-badge">' + (c.show_hourly_tab ? 'HOURLY' : '5-DAY') + '</span>') +
            '</div>' +
            '<div class="fc-body" id="fc-body"></div>' +
          '</div>'
        : '',
    };

    const bodyHtml = c.section_order.map((k) => sectionMarkup[k] || '').join('');

    this.shadowRoot.innerHTML =
      '<style>' +
        'svg { pointer-events: none; display: block; }' +
        ':host { display: block; container-type: inline-size; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; color: #f8fafc; }' +
        '.card {' +
          'height: auto; box-sizing: border-box;' +
          'background: linear-gradient(155deg, rgba(17, 24, 39, 0.95), rgba(9, 13, 20, 0.97));' +
          'border: 1px solid rgba(148, 163, 184, 0.18); border-radius: 16px;' +
          'padding: 8px 14px 8px; display: flex; flex-direction: column; gap: 7px; min-height: 0; overflow: hidden;' +
        '}' +
        '.card.density-compact { padding: 7px 11px 7px; gap: 5px; }' +
        '.card.density-compact .dial-tile { padding: 4px 5px; }' +
        '.card.density-compact .dial-tile svg { width: min(116px, 100%); }' +
        '.card.density-compact .mid-strip { padding: 5px 11px; }' +
        '.card.density-compact .fc-box { padding: 5px 10px; }' +
        '.card.density-comfortable { padding: 14px 18px 14px; gap: 11px; }' +
        '.card.density-comfortable .dial-tile { padding: 10px 8px; }' +
        '.card.density-comfortable .mid-strip { padding: 9px 16px; }' +
        '.card.density-comfortable .fc-box { padding: 10px 14px 9px; }' +

        '.top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }' +
        '.hero-left { display: flex; align-items: center; gap: 11px; cursor: pointer; min-width: 0; }' +
        '.hero-left svg { width: clamp(40px, 6.2cqw, 56px); height: auto; flex: none; }' +
        '.big-temp { font-size: clamp(34px, 5.4cqw, 50px); font-weight: 800; letter-spacing: -0.035em; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }' +
        '.cond-label { font-size: clamp(14px, 2cqw, 18px); font-weight: 800; color: #f1f5f9; line-height: 1.15; }' +
        '.hilo { font-size: clamp(12px, 1.6cqw, 15px); font-weight: 700; color: #cbd5e1; margin-top: 2px; font-variant-numeric: tabular-nums; white-space: nowrap; }' +
        '.hilo .hi { color: #f87171; } .hilo .lo { color: #7dd3fc; }' +
        '.nav-btn {' +
          'padding: 6px 14px; border-radius: 999px; font-size: clamp(11px, 1.4cqw, 13px); font-weight: 800;' +
          'letter-spacing: 0.06em; text-transform: uppercase; white-space: nowrap; font-family: inherit;' +
          'background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.45); color: #7dd3fc; cursor: pointer;' +
        '}' +
        '.nav-btn:hover { background: rgba(56, 189, 248, 0.28); color: #ffffff; }' +

        '.micro { font-size: clamp(11px, 1.45cqw, 14px); font-weight: 800; letter-spacing: 0.07em; text-transform: uppercase; color: #e2e8f0; line-height: 1.15; }' +
        '.dials { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }' +
        '.dials.dials-auto[data-count="1"] { grid-template-columns: minmax(0, 1fr); }' +
        '.dials.dials-auto[data-count="2"], .dials.dials-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }' +
        '.dials.dials-horizontal { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); }' +
        '.dial-tile {' +
          'background: rgba(15, 23, 42, 0.76); border: 1px solid rgba(148, 163, 184, 0.15);' +
          'border-radius: 14px; padding: 6px; display: flex; flex-direction: column; align-items: center; gap: 1px; cursor: pointer; min-width: 0;' +
        '}' +
        '.dial-tile:hover { border-color: rgba(56, 189, 248, 0.4); }' +
        '.dial-tile svg { width: min(148px, 100%); height: auto; }' +
        '.dial-sub { font-size: clamp(11.5px, 1.55cqw, 15px); font-weight: 800; color: #e2e8f0; font-variant-numeric: tabular-nums; text-align: center; margin-top: -3px; line-height: 1.15; }' +

        '.mid-strip {' +
          'display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 18px; row-gap: 6px;' +
          'background: rgba(15, 23, 42, 0.74); border: 1px solid rgba(148, 163, 184, 0.14); border-radius: 12px; padding: 6px 14px 7px;' +
        '}' +
        '.mid-strip.cols-auto[data-count="4"] { grid-template-columns: 1fr 1fr 1.12fr 1.12fr; }' +
        '.mid-strip.cols-auto[data-count="3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }' +
        '.mid-strip.cols-auto[data-count="2"], .mid-strip.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }' +
        '.mid-strip.cols-auto[data-count="1"], .mid-strip.cols-1 { grid-template-columns: minmax(0, 1fr); }' +
        '.m-item { display: flex; flex-direction: column; cursor: pointer; min-width: 0; }' +
        '.m-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-variant-numeric: tabular-nums; line-height: 1.2; }' +
        '.m-lbl { font-size: clamp(11.5px, 1.45cqw, 14px); font-weight: 800; color: #cbd5e1; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }' +
        '.m-val { font-size: clamp(11.5px, 1.45cqw, 14px); font-weight: 800; color: #f8fafc; white-space: nowrap; }' +
        '.bar-track { height: 5px; border-radius: 999px; background: rgba(148, 163, 184, 0.18); overflow: hidden; margin-top: 4px; }' +
        '.bar-fill { height: 100%; border-radius: 999px; }' +

        '.fc-box { background: rgba(15, 23, 42, 0.74); border: 1px solid rgba(148, 163, 184, 0.14); border-radius: 14px; padding: 7px 12px 6px; }' +
        '.fc-head { display: flex; align-items: center; justify-content: space-between; padding: 0 4px 4px; }' +
        '.fc-title { font-size: clamp(11.5px, 1.5cqw, 14px); font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #e2e8f0; }' +
        '.fc-badge { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; color: #7dd3fc; }' +
        '.seg { display: inline-flex; background: rgba(30, 41, 59, 0.85); border-radius: 999px; padding: 2px; border: 1px solid rgba(148, 163, 184, 0.18); }' +
        '.seg button { border: none; background: transparent; color: #cbd5e1; font-family: inherit; font-size: clamp(10.5px, 1.35cqw, 12.5px); font-weight: 800; padding: 3px 12px; border-radius: 999px; cursor: pointer; letter-spacing: 0.03em; }' +
        '.seg button.active { background: #38bdf8; color: #0b1120; }' +
        '.fc-loading { font-size: 14px; color: #94a3b8; padding: 6px 4px; }' +

        '.hourly { position: relative; display: grid; padding-bottom: 36px; }' +
        '.hourly.no-curve { padding-bottom: 4px; }' +
        '.h-col { display: flex; flex-direction: column; align-items: center; gap: 2px; padding-top: 2px; min-width: 0; }' +
        '.h-time { font-size: clamp(11px, 1.5cqw, 14px); white-space: nowrap; font-weight: 700; color: #cbd5e1; font-variant-numeric: tabular-nums; height: 18px; line-height: 18px; }' +
        '.h-ico { height: 34px; display: flex; align-items: center; justify-content: center; }' +
        '.h-ico svg { width: clamp(26px, 3.8cqw, 34px); height: auto; }' +
        '.h-pop { height: 17px; line-height: 17px; font-size: clamp(11px, 1.5cqw, 14px); font-weight: 800; color: #38bdf8; font-variant-numeric: tabular-nums; }' +
        '.h-temp { font-size: clamp(14px, 2.2cqw, 20px); font-weight: 800; color: #ffffff; font-variant-numeric: tabular-nums; line-height: 22px; white-space: nowrap; }' +
        '.h-col.sun .h-time { color: #fdba74; }' +
        '.h-col.sun .h-temp { font-size: clamp(11px, 1.55cqw, 14.5px); color: #fdba74; font-weight: 800; }' +
        '.trend { position: absolute; left: 0; right: 0; bottom: 2px; height: 32px; width: 100%; }' +

        '.daily { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-radius: 12px; overflow: hidden; border: 1px solid rgba(255, 255, 255, 0.06); }' +
        '.d-col { display: flex; flex-direction: column; align-items: center; border-left: 1px solid rgba(255, 255, 255, 0.08); padding-bottom: 7px; min-width: 0; }' +
        '.d-col:first-child { border-left: none; }' +
        '.d-day { width: 100%; box-sizing: border-box; text-align: center; background: rgba(255, 255, 255, 0.045); padding: 5px 2px; font-size: clamp(12px, 1.8cqw, 17px); font-weight: 800; color: #f8fafc; border-bottom: 1px solid rgba(255, 255, 255, 0.06); white-space: nowrap; }' +
        '.d-hilo { margin-top: 5px; font-size: clamp(13px, 2cqw, 19px); font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }' +
        '.d-hilo .hi { color: #f87171; } .d-hilo .lo { color: #38bdf8; } .d-hilo .sep { color: #64748b; font-weight: 600; margin: 0 3px; }' +
        '.d-ico { height: 50px; display: flex; align-items: center; justify-content: center; margin-top: 2px; }' +
        '.d-ico svg { width: min(48px, 68%); height: auto; }' +
        '.d-rain { display: flex; align-items: center; gap: 5px; margin-top: 3px; font-size: clamp(11.5px, 1.55cqw, 15px); font-weight: 800; color: #e2e8f0; font-variant-numeric: tabular-nums; white-space: nowrap; }' +
        '.d-rain.dry { color: #94a3b8; }' +
        '.d-rain svg { width: clamp(13px, 1.8cqw, 17px); height: auto; flex: none; }' +

        '@container (max-width: 620px) {' +
          '.card { padding: 10px; gap: 8px; }' +
          '.mid-strip.cols-auto[data-count="4"], .mid-strip.cols-auto[data-count="3"] { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; }' +
          '.nav-btn { padding: 5px 10px; }' +
        '}' +
        '@media (max-height: 1140px) {' +
          '.card.density-dense { padding: 6px 14px; gap: 5px; }' +
          '.card.density-dense .dial-tile svg { width: min(118px, 100%); }' +
          '.card.density-dense .dial-tile { padding: 4px 6px; }' +
          '.card.density-dense .mid-strip { padding: 5px 14px; }' +
          '.card.density-dense .fc-box { padding: 6px 12px 5px; }' +
          '.card.density-dense .hourly { padding-bottom: 26px; }' +
          '.card.density-dense .hourly.no-curve { padding-bottom: 4px; }' +
          '.card.density-dense .trend { height: 24px; }' +
          '.card.density-dense .h-ico { height: 30px; }' +
        '}' +
      '</style>' +
      '<div class="card density-' + c.density + '">' + bodyHtml + '</div>';

    const $ = (id) => this.shadowRoot.getElementById(id);
    if ($('hero-main')) $('hero-main').addEventListener('click', () => this._moreInfo(c.temperature_entity || c.weather_entity));
    if ($('btn-action')) $('btn-action').addEventListener('click', () => this._navigate(c.action_path));
    if ($('dial-wind')) $('dial-wind').addEventListener('click', () => this._moreInfo(c.wind_speed_entity || c.weather_entity));
    if ($('dial-press')) $('dial-press').addEventListener('click', () => this._moreInfo(c.pressure_entity || c.weather_entity));
    if ($('dial-solar')) $('dial-solar').addEventListener('click', () => this._moreInfo(c.uv_entity || c.solar_radiation_entity || c.weather_entity));
    if ($('tab-h')) $('tab-h').addEventListener('click', () => { this._tab = 'hourly'; this._updateTabs(); this._renderForecast(); });
    if ($('tab-d')) $('tab-d').addEventListener('click', () => { this._tab = 'daily'; this._updateTabs(); this._renderForecast(); });
    this._updateTabs();
  }

  _updateTabs() {
    const h = this.shadowRoot.getElementById('tab-h');
    const d = this.shadowRoot.getElementById('tab-d');
    if (h) h.classList.toggle('active', this._tab === 'hourly');
    if (d) d.classList.toggle('active', this._tab === 'daily');
  }

  _readLiveData() {
    const c = this._config;
    const w = this._stateObj(c.weather_entity);
    const wa = (w && w.attributes) || {};
    const metric = this._isMetric();

    const temp = this._num(c.temperature_entity) ?? (wa.temperature !== undefined ? Number(wa.temperature) : null);
    const feels = this._num(c.feels_like_entity) ?? (wa.apparent_temperature !== undefined ? Number(wa.apparent_temperature) : null);
    const tempUnit = this._unitOf(c.temperature_entity) || wa.temperature_unit || (metric ? '°C' : '°F');
    const cond = (w && w.state && w.state !== 'unavailable' && w.state !== 'unknown') ? String(w.state) : '';

    const rawDir = this._num(c.wind_direction_entity) ?? cardinalToDeg(wa.wind_bearing);
    const wDir = rawDir !== null ? rawDir : 0;
    const wAvgDir = c.wind_direction_avg_entity ? this._num(c.wind_direction_avg_entity) : null;
    const wSpd = this._num(c.wind_speed_entity) ?? (wa.wind_speed !== undefined ? Number(wa.wind_speed) : null);
    const wGust = this._num(c.wind_gust_entity) ?? (wa.wind_gust_speed !== undefined ? Number(wa.wind_gust_speed) : null);
    const wCard = (this._str(c.wind_cardinal_entity) || (rawDir !== null ? degToCardinal(rawDir) : '—')).toUpperCase();
    const windUnit = this._unitOf(c.wind_speed_entity) || wa.wind_speed_unit || (metric ? 'km/h' : 'mph');

    const pressure = this._num(c.pressure_entity) ?? (wa.pressure !== undefined ? Number(wa.pressure) : null);
    const rawPUnit = this._unitOf(c.pressure_entity) || wa.pressure_unit || '';
    const pScale = pressureScale(rawPUnit, pressure, metric);
    const pressureUnit = rawPUnit || pScale.unit;
    const trend = c.pressure_trend_entity ? (this._str(c.pressure_trend_entity) || '').toLowerCase() : '';

    const uv = this._num(c.uv_entity) ?? (wa.uv_index !== undefined ? Number(wa.uv_index) : null);
    const solar = c.solar_radiation_entity ? this._num(c.solar_radiation_entity) : null;
    const hum = this._num(c.humidity_entity) ?? (wa.humidity !== undefined ? Number(wa.humidity) : null);
    const dew = this._num(c.dew_point_entity) ?? (wa.dew_point !== undefined ? Number(wa.dew_point) : null);
    const rainToday = c.rain_today_entity ? this._num(c.rain_today_entity) : null;
    const rainYtd = c.rain_ytd_entity ? this._num(c.rain_ytd_entity) : null;
    const rawRainUnit = this._unitOf(c.rain_today_entity) || this._unitOf(c.rain_ytd_entity) || wa.precipitation_unit || '';
    const rainUnit = rawRainUnit || (metric ? 'mm' : 'in');

    return {
      cond,
      temp: Number.isFinite(temp) ? temp : null,
      feels: Number.isFinite(feels) ? feels : null,
      tempUnit,
      wDir,
      hasDir: rawDir !== null,
      wAvgDir,
      wSpd: Number.isFinite(wSpd) ? wSpd : null,
      wGust: Number.isFinite(wGust) ? wGust : null,
      wCard,
      windUnit,
      pressure: Number.isFinite(pressure) ? pressure : null,
      pressureUnit,
      pScale,
      trend,
      uv: Number.isFinite(uv) ? uv : null,
      solar: Number.isFinite(solar) ? solar : null,
      hum: Number.isFinite(hum) ? hum : null,
      dew: Number.isFinite(dew) ? dew : null,
      rainToday: Number.isFinite(rainToday) ? rainToday : null,
      rainYtd: Number.isFinite(rainYtd) ? rainYtd : null,
      rainUnit,
      hourly: this._forecasts.hourly,
      daily: this._forecasts.daily,
      sunEvents: this._sunEvents(),
    };
  }

  _update() {
    if (!this._rendered) return;
    const $ = (id) => this.shadowRoot.getElementById(id);
    const c = this._config;
    const demo = this._isDemoMode();
    const d = demo ? Object.assign(buildDemoData(), { hasDir: true }) : this._readLiveData();
    this._currentData = d;

    if ($('cond-icon')) {
      const isNightNow = demo ? false : (d.cond === 'clear-night' || this._str(c.sun_entity) === 'below_horizon');
      $('cond-icon').innerHTML = wxIcon(wxKind(d.cond, isNightNow), 84);
      $('big-temp').textContent = d.temp !== null ? d.temp.toFixed(1) + '°' : '—°';
      $('cond-label').textContent = wxCondName(d.cond);
      const parts = [];
      if (d.daily.length > 0) {
        const d0 = d.daily[0];
        if (d0.temperature !== undefined) parts.push('<span class="hi">H ' + Math.round(Number(d0.temperature)) + '°</span>');
        if (d0.templow !== undefined) parts.push('<span class="lo">L ' + Math.round(Number(d0.templow)) + '°</span>');
      }
      if (d.feels !== null) parts.push('Feels ' + d.feels.toFixed(0) + '°');
      $('hilo').innerHTML = parts.length ? parts.join(' · ') : '';
    }

    if ($('dial-wind')) {
      const defaultGustMax = /km/i.test(d.windUnit) ? 50 : (/m\/s/i.test(d.windUnit) ? 15 : 30);
      const gustMax = c.gust_max || defaultGustMax;
      const gustVal = d.wGust !== null ? d.wGust : 0;
      const gustEnd = d.wGust !== null ? clamp((gustVal / gustMax) * 359, 0, 359) : 0;
      const avgSvg = d.wAvgDir !== null
        ? '<g transform="rotate(' + d.wAvgDir + ', 100, 98)" opacity="0.6"><line x1="100" y1="98" x2="100" y2="46" stroke="#a78bfa" stroke-width="3.5" stroke-dasharray="6 4"/></g>'
        : '';
      const dirSvg = d.hasDir
        ? '<g transform="rotate(' + d.wDir + ', 100, 98)"><polygon points="100,40 91,62 100,56 109,62" fill="#38bdf8"/></g>'
        : '';
      const subText = d.wGust !== null
        ? 'Gust ' + d.wGust.toFixed(1) + ' ' + escapeHtml(d.windUnit)
        : (d.hasDir ? Math.round(d.wDir) + '° ' + escapeHtml(d.wCard) : '—');
      $('dial-wind').innerHTML =
        '<span class="micro">Wind Direction</span>' +
        '<svg viewBox="0 0 200 198" width="230" height="228">' +
          '<circle cx="100" cy="98" r="62" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="9"/>' +
          (gustEnd > 2 ? '<path d="' + arcPath(100, 98, 62, 0, gustEnd) + '" fill="none" stroke="#38bdf8" stroke-width="9" stroke-linecap="round" opacity="0.55"/>' : '') +
          '<text x="100" y="22" text-anchor="middle" fill="#e2e8f0" font-size="19" font-weight="800">N</text>' +
          '<text x="180" y="105" text-anchor="middle" fill="#cbd5e1" font-size="18" font-weight="800">E</text>' +
          '<text x="100" y="186" text-anchor="middle" fill="#cbd5e1" font-size="18" font-weight="800">S</text>' +
          '<text x="20" y="105" text-anchor="middle" fill="#cbd5e1" font-size="18" font-weight="800">W</text>' +
          avgSvg +
          dirSvg +
          '<text x="100" y="103" text-anchor="middle" fill="#f8fafc" font-size="40" font-weight="800">' + (d.wSpd !== null ? d.wSpd.toFixed(1) : '—') + '</text>' +
          '<text x="100" y="126" text-anchor="middle" fill="#e2e8f0" font-size="18" font-weight="800">' + escapeHtml(d.windUnit.toUpperCase()) + ' · ' + escapeHtml(d.wCard) + '</text>' +
        '</svg>' +
        '<div class="dial-sub">' + subText + '</div>';
    }

    if ($('dial-press')) {
      const pScale = d.pScale || pressureScale(d.pressureUnit, d.pressure, false);
      const pMin = pScale.min;
      const pMax = pScale.max;
      const pMid = pScale.mid;
      const trend = d.trend;
      const trendSym = trend.includes('ris') ? '↑' : (trend.includes('fall') ? '↓' : '→');
      const trendCol = trend.includes('ris') ? '#10b981' : (trend.includes('fall') ? '#f43f5e' : '#38bdf8');
      const pDeg = -120 + clamp(((d.pressure ?? pMid) - pMin) / (pMax - pMin), 0, 1) * 240;
      const [pnx, pny] = polar(100, 104, 64, pDeg);
      const pText = d.pressure !== null ? d.pressure.toFixed(pScale.digits) : '—';
      const subHtml = trend
        ? '<div class="dial-sub" style="color:' + trendCol + '">' + trendSym + ' ' + escapeHtml(trend.toUpperCase()) + '</div>'
        : '<div class="dial-sub" style="color:#94a3b8">BAROMETRIC</div>';
      $('dial-press').innerHTML =
        '<span class="micro">Pressure</span>' +
        '<svg viewBox="0 0 200 184" width="230" height="212">' +
          '<path d="' + arcPath(100, 104, 64, -120, 120) + '" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="12" stroke-linecap="round"/>' +
          (d.pressure !== null && pDeg > -119.5 ? '<path d="' + arcPath(100, 104, 64, -120, pDeg) + '" fill="none" stroke="' + trendCol + '" stroke-width="12" stroke-linecap="round" style="filter:drop-shadow(0 0 5px ' + trendCol + '88)"/>' : '') +
          '<circle cx="' + pnx.toFixed(1) + '" cy="' + pny.toFixed(1) + '" r="8" fill="#f8fafc" stroke="' + trendCol + '" stroke-width="3.5"/>' +
          '<text x="100" y="108" text-anchor="middle" fill="#f8fafc" font-size="40" font-weight="800">' + pText + '</text>' +
          '<text x="100" y="134" text-anchor="middle" fill="#e2e8f0" font-size="19" font-weight="800">' + escapeHtml(d.pressureUnit) + '</text>' +
          '<text x="30" y="172" text-anchor="middle" fill="#94a3b8" font-size="15" font-weight="700">' + pMin.toFixed(pScale.labelDigits) + '</text>' +
          '<text x="170" y="172" text-anchor="middle" fill="#94a3b8" font-size="15" font-weight="700">' + pMax.toFixed(pScale.labelDigits) + '</text>' +
        '</svg>' +
        subHtml;
    }

    if ($('dial-solar')) {
      const uvVal = d.uv !== null ? d.uv : 0;
      const uvCol = uvVal < 3 ? '#10b981' : (uvVal < 6 ? '#f59e0b' : (uvVal < 8 ? '#f97316' : '#f43f5e'));
      const uvDeg = -120 + clamp(uvVal / 11, 0, 1) * 240;
      const [unx, uny] = polar(100, 104, 64, uvDeg);
      const uvGId = 'uvg' + (++uidCounter);
      const uvTitle = d.solar !== null ? 'UV &amp; Solar' : 'UV Index';
      const uvSub = d.solar !== null ? Math.round(d.solar) + ' W/m²' : (d.uv !== null ? uvCategory(uvVal) : '—');
      $('dial-solar').innerHTML =
        '<span class="micro">' + uvTitle + '</span>' +
        '<svg viewBox="0 0 200 184" width="230" height="212">' +
          '<defs><linearGradient id="' + uvGId + '" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#10b981"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#f43f5e"/></linearGradient></defs>' +
          '<path d="' + arcPath(100, 104, 64, -120, 120) + '" fill="none" stroke="url(#' + uvGId + ')" stroke-width="12" stroke-linecap="round" opacity="0.45"/>' +
          (d.uv !== null && uvVal > 0.1 ? '<path d="' + arcPath(100, 104, 64, -120, uvDeg) + '" fill="none" stroke="' + uvCol + '" stroke-width="12" stroke-linecap="round"/>' : '') +
          '<circle cx="' + unx.toFixed(1) + '" cy="' + uny.toFixed(1) + '" r="8" fill="#f8fafc" stroke="' + uvCol + '" stroke-width="3.5"/>' +
          '<text x="100" y="108" text-anchor="middle" fill="#f8fafc" font-size="42" font-weight="800">' + (d.uv !== null ? uvVal.toFixed(1) : '—') + '</text>' +
          '<text x="100" y="134" text-anchor="middle" fill="' + uvCol + '" font-size="18" font-weight="800">UV INDEX</text>' +
        '</svg>' +
        '<div class="dial-sub">' + uvSub + '</div>';
    }

    if ($('mid-strip')) {
      const isMm = /mm/i.test(d.rainUnit);
      const rainSuffix = isMm ? ' mm' : '"';
      const rainTodayMax = c.rain_today_max || (isMm ? 50 : 2);
      const rainYtdMax = c.rain_ytd_max || (isMm ? 900 : 35);
      const isC = d.tempUnit.includes('C');
      const dewPct = d.dew !== null
        ? clamp(isC ? ((d.dew + 5) / 37) * 100 : ((d.dew - 20) / 70) * 100, 4, 100)
        : 4;

      const items = [];
      if (c.show_humidity) {
        items.push({
          eid: c.humidity_entity || c.weather_entity,
          lbl: 'Humidity',
          val: d.hum !== null ? Math.round(d.hum) + '%' : '—',
          pct: d.hum !== null ? clamp(d.hum, 4, 100) : 4,
          col: '#38bdf8',
        });
      }
      if (c.show_dew_point) {
        items.push({
          eid: c.dew_point_entity || c.weather_entity,
          lbl: 'Dew Point',
          val: d.dew !== null ? d.dew.toFixed(0) + '°' : '—',
          pct: dewPct,
          col: '#a78bfa',
        });
      }
      if (c.show_rain_today) {
        items.push({
          eid: c.rain_today_entity || c.weather_entity,
          lbl: 'Rain Today',
          val: d.rainToday !== null ? (isMm ? d.rainToday.toFixed(1) : d.rainToday.toFixed(2)) + rainSuffix : '—',
          pct: d.rainToday !== null ? clamp((d.rainToday / rainTodayMax) * 100, 3, 100) : 3,
          col: '#0ea5e9',
        });
      }
      if (c.show_rain_ytd) {
        items.push({
          eid: c.rain_ytd_entity || c.weather_entity,
          lbl: 'Rain YTD',
          val: d.rainYtd !== null ? (isMm ? d.rainYtd.toFixed(1) : d.rainYtd.toFixed(2)) + rainSuffix : '—',
          pct: d.rainYtd !== null ? clamp((d.rainYtd / rainYtdMax) * 100, 6, 100) : 3,
          col: '#10b981',
        });
      }

      $('mid-strip').innerHTML = items.map((it) =>
        '<div class="m-item" data-eid="' + escapeHtml(it.eid) + '">' +
          '<div class="m-row"><span class="m-lbl">' + it.lbl + '</span><span class="m-val">' + it.val + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + it.pct.toFixed(1) + '%;background:' + it.col + '"></div></div>' +
        '</div>'
      ).join('');
      $('mid-strip').querySelectorAll('[data-eid]').forEach((el) => {
        el.addEventListener('click', () => this._moreInfo(el.getAttribute('data-eid')));
      });
    }

    this._renderForecast();
  }

  _forecastEmptyText() {
    if (!this._config.weather_entity) return 'Select a weather entity to load the forecast.';
    if (this._fetching || this._fetchedFor !== this._config.weather_entity) return 'Loading forecast…';
    return 'No forecast available';
  }

  _renderForecast() {
    const body = this.shadowRoot.getElementById('fc-body');
    const d = this._currentData;
    if (!body || !d) return;
    const c = this._config;
    body.style.height = '';
    this._trendCols = null;

    if (this._tab === 'hourly') {
      const hrs = d.hourly.slice(0, c.hourly_hours);
      if (!hrs.length) {
        body.innerHTML = '<div class="fc-loading">' + this._forecastEmptyText() + '</div>';
        return;
      }
      const events = d.sunEvents;
      const times = hrs.map((h) => Date.parse(h.datetime));
      const winStart = times[0];
      const winEnd = times[times.length - 1] + 3600000;
      const cols = [];

      hrs.forEach((h, i) => {
        const t = times[i];
        const nextT = i < hrs.length - 1 ? times[i + 1] : winEnd;
        const hr = Number.isFinite(t) ? new Date(t).toLocaleTimeString('en-US', { hour: 'numeric' }).replace(' ', '') : '—';
        const night = this._isNight(t, events);
        const pop = Math.round(Number(h.precipitation_probability ?? 0));
        const tempNum = h.temperature === null || h.temperature === undefined || h.temperature === '' ? null : Number(h.temperature);
        const temp = tempNum !== null && Number.isFinite(tempNum) ? Math.round(tempNum) : null;
        cols.push({
          sun: false,
          temp,
          html:
            '<div class="h-col">' +
              '<div class="h-time">' + hr + '</div>' +
              '<div class="h-ico">' + wxIcon(wxKind(h.condition, night), 58) + '</div>' +
              '<div class="h-pop">' + (pop > 0 ? pop + '%' : '') + '</div>' +
              '<div class="h-temp">' + (temp === null ? '—' : temp + '°') + '</div>' +
            '</div>',
        });

        if (c.show_sun_markers) {
          for (const e of events) {
            if (e.t >= winStart && e.t < winEnd && e.t >= t && e.t < nextT) {
              const dt = new Date(e.t);
              const lbl = dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' AM', '').replace(' PM', '');
              cols.push({
                sun: true,
                temp: null,
                html:
                  '<div class="h-col sun">' +
                    '<div class="h-time">' + lbl + '</div>' +
                    '<div class="h-ico">' + wxIcon(e.label === 'Sunrise' ? 'sunrise' : 'sunset', 58) + '</div>' +
                    '<div class="h-pop"></div>' +
                    '<div class="h-temp">' + e.label + '</div>' +
                  '</div>',
              });
            }
          }
        }
      });

      const tmpl = cols.map((col) => (col.sun ? '1.35fr' : 'minmax(0, 1fr)')).join(' ');
      body.innerHTML =
        '<div class="hourly' + (c.show_temp_curve ? '' : ' no-curve') + '" id="hourly" style="grid-template-columns:' + tmpl + '">' +
          cols.map((col) => col.html).join('') +
          (c.show_temp_curve ? '<svg class="trend" id="trend" preserveAspectRatio="none"></svg>' : '') +
        '</div>';
      this._trendCols = cols;
      if (c.show_temp_curve) this._drawTrend();
      this._hourlyBodyH = body.getBoundingClientRect().height || this._hourlyBodyH;
    } else {
      const days = d.daily.slice(0, 5);
      if (!days.length) {
        body.innerHTML = '<div class="fc-loading">' + this._forecastEmptyText() + '</div>';
        return;
      }
      const tempSuffix = d.tempUnit.includes('C') ? '°C' : '°F';
      const isMm = /mm/i.test(d.rainUnit);
      const pUnit = isMm ? 'mm' : 'in';

      body.innerHTML = '<div class="daily">' + days.map((day) => {
        const dt = new Date(day.datetime);
        const name = Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + (dt.getMonth() + 1) + '/' + dt.getDate();
        const hiNum = day.temperature === null || day.temperature === undefined || day.temperature === '' ? null : Number(day.temperature);
        const hi = hiNum !== null && Number.isFinite(hiNum) ? Math.round(hiNum) : null;
        const loSrc = day.templow ?? day.temperature;
        const loNum = loSrc === null || loSrc === undefined || loSrc === '' ? null : Number(loSrc);
        const lo = loNum !== null && Number.isFinite(loNum) ? Math.round(loNum) : null;
        const p = Number(day.precipitation ?? 0);
        const pNum = Number.isFinite(p) ? p : 0;
        const pTxt = pNum > 0 ? (isMm ? pNum.toFixed(1) : pNum.toFixed(2)) : '0';
        return '<div class="d-col">' +
          '<div class="d-day">' + name + '</div>' +
          '<div class="d-hilo"><span class="hi">' + (hi === null ? '—' : hi + '°') + '</span><span class="sep">|</span><span class="lo">' + (lo === null ? '—' : lo + tempSuffix) + '</span></div>' +
          '<div class="d-ico">' + wxIcon(wxKind(day.condition, false), 104) + '</div>' +
          '<div class="d-rain' + (pNum > 0 ? '' : ' dry') + '">' + wxDropIcon(24, pNum <= 0) + '<span>' + pTxt + ' ' + pUnit + '</span></div>' +
        '</div>';
      }).join('') + '</div>';
      if (this._hourlyBodyH) body.style.height = this._hourlyBodyH + 'px';
    }
  }

  _drawTrend() {
    if (this._tab !== 'hourly' || !this._config.show_temp_curve) return;
    const grid = this.shadowRoot.getElementById('hourly');
    const svg = this.shadowRoot.getElementById('trend');
    const cols = this._trendCols;
    if (!grid || !svg || !cols || !cols.length) return;
    const W = Math.round(grid.getBoundingClientRect().width);
    const H = 32;
    if (!W) return;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    const colEls = [...grid.querySelectorAll('.h-col')];
    const g = grid.getBoundingClientRect();
    const pts = [];
    colEls.forEach((el, i) => {
      if (!cols[i] || cols[i].sun || cols[i].temp === null) return;
      const r = el.getBoundingClientRect();
      pts.push({ x: r.left - g.left + r.width / 2, t: cols[i].temp });
    });
    if (!pts.length) {
      svg.innerHTML = '';
      return;
    }
    const ts = pts.map((p) => p.t);
    const mn = Math.min(...ts);
    const mx = Math.max(...ts);
    const yTop = 7;
    const yBot = 25;
    pts.forEach((p) => {
      p.y = mx === mn ? (yTop + yBot) / 2 : yBot - ((p.t - mn) / (mx - mn)) * (yBot - yTop);
    });
    let pathD = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      pathD += ' C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    svg.innerHTML =
      (pts.length > 1 ? '<path d="' + pathD + '" fill="none" stroke="#f1f5f9" stroke-width="2.4" stroke-linecap="round"/>' : '') +
      pts.map((p) => '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.8" fill="#0e1526" stroke="#ffffff" stroke-width="2.2"/>').join('');
  }
}

class StationglassWeatherCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass = null;
    this._config = normalizeConfig({});
    this._rendered = false;
    this._views = [];
    this._viewsLoaded = false;
  }

  setConfig(config) {
    this._config = normalizeConfig(config);
    if (!this._rendered) {
      this._render();
    } else {
      this._syncValues();
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (this.shadowRoot) {
      const wf = this.shadowRoot.getElementById('weather-ha-form');
      const ef = this.shadowRoot.getElementById('entity-ha-form');
      if (wf) wf.hass = hass;
      if (ef) ef.hass = hass;
    }
    if (hass && !this._viewsLoaded) {
      this._viewsLoaded = true;
      this._loadDashboardViews();
    }
  }

  _emit(patch) {
    const next = normalizeConfig(Object.assign({}, this._config, patch));
    this._config = next;
    this.dispatchEvent(new CustomEvent('config-changed', {
      detail: { config: next },
      bubbles: true,
      composed: true,
    }));
  }

  async _loadDashboardViews() {
    if (!this._hass || !this._hass.callWS) return;
    const found = [];
    try {
      const dashboards = await this._hass.callWS({ type: 'lovelace/dashboards/list' }).catch(() => []);
      const targets = [{ url_path: null, title: 'Overview', prefix: '/lovelace' }];
      if (Array.isArray(dashboards)) {
        dashboards.forEach((db) => {
          if (db && db.url_path) {
            targets.push({ url_path: db.url_path, title: db.title || db.url_path, prefix: '/' + db.url_path });
          }
        });
      }
      const configs = await Promise.all(targets.map((t) =>
        this._hass.callWS(t.url_path ? { type: 'lovelace/config', url_path: t.url_path, force: false } : { type: 'lovelace/config', force: false })
          .then((cfg) => ({ target: t, cfg }))
          .catch(() => null)
      ));
      configs.forEach((entry) => {
        if (!entry || !entry.cfg || !Array.isArray(entry.cfg.views)) return;
        entry.cfg.views.forEach((v, idx) => {
          const slug = v.path !== undefined && v.path !== '' ? v.path : String(idx);
          const fullPath = entry.target.prefix + '/' + slug;
          const label = entry.target.title + ' / ' + (v.title || slug) + ' (' + fullPath + ')';
          found.push({ path: fullPath, label });
        });
      });
    } catch (_) {}
    this._views = found;
    this._populateViewSelect();
  }

  _populateViewSelect() {
    const sel = this.shadowRoot && this.shadowRoot.getElementById('view-picker');
    if (!sel) return;
    const cur = this._config.action_path || '';
    sel.innerHTML = '<option value="">— Select a dashboard page —</option>' +
      this._views.map((v) => '<option value="' + escapeHtml(v.path) + '">' + escapeHtml(v.label) + '</option>').join('');
    sel.value = this._views.some((v) => v.path === cur) ? cur : '';
  }

  _toggleRow(key, label) {
    return (
      '<label class="toggle-row">' +
        '<span class="toggle-lbl">' + escapeHtml(label) + '</span>' +
        '<input type="checkbox" class="toggle-chk" data-key="' + key + '" ' + (this._config[key] ? 'checked' : '') + ' />' +
        '<span class="switch-ui"></span>' +
      '</label>'
    );
  }

  _renderOrderList() {
    const wrap = this.shadowRoot && this.shadowRoot.getElementById('order-list');
    if (!wrap) return;
    const order = this._config.section_order;
    wrap.innerHTML = order.map((key, idx) =>
      '<div class="order-row">' +
        '<span class="order-lbl">' + (idx + 1) + '. ' + escapeHtml(SECTION_LABELS[key] || key) + '</span>' +
        '<div class="order-btns">' +
          '<button type="button" class="btn-sm" data-move="' + idx + '" data-dir="-1"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="btn-sm" data-move="' + idx + '" data-dir="1"' + (idx === order.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '</div>' +
      '</div>'
    ).join('');
    wrap.querySelectorAll('button[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.move);
        const dir = Number(btn.dataset.dir);
        const j = i + dir;
        if (j < 0 || j >= order.length) return;
        const next = order.slice();
        const tmp = next[i];
        next[i] = next[j];
        next[j] = tmp;
        this._emit({ section_order: next });
        this._renderOrderList();
      });
    });
  }

  _render() {
    this._rendered = true;
    const hourOpts = [];
    for (let h = 6; h <= 24; h++) {
      hourOpts.push('<option value="' + h + '">' + h + ' hours</option>');
    }

    this.shadowRoot.innerHTML =
      '<style>' +
        '*, *::before, *::after { box-sizing: border-box; }' +
        ':host { display: block; font-family: var(--paper-font-body1_-_font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif); color: var(--primary-text-color, #e2e8f0); }' +
        '.wrap { display: flex; flex-direction: column; gap: 12px; padding: 4px 0 8px; }' +
        'details.sec { border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.24)); border-radius: 12px; background: var(--card-background-color, rgba(15, 23, 42, 0.35)); overflow: hidden; }' +
        'details.sec summary { list-style: none; cursor: pointer; padding: 12px 14px; font-size: 14px; font-weight: 700; display: flex; align-items: center; justify-content: space-between; user-select: none; background: rgba(148, 163, 184, 0.06); }' +
        'details.sec summary::-webkit-details-marker { display: none; }' +
        'details.sec summary::after { content: "▾"; font-size: 13px; color: var(--secondary-text-color, #94a3b8); transition: transform 0.15s ease; }' +
        'details.sec:not([open]) summary::after { transform: rotate(-90deg); }' +
        '.sec-body { padding: 14px; display: flex; flex-direction: column; gap: 12px; border-top: 1px solid var(--divider-color, rgba(148, 163, 184, 0.16)); }' +
        '.grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }' +
        '@media (max-width: 480px) { .grid2 { grid-template-columns: 1fr; } }' +
        '.fld { display: flex; flex-direction: column; gap: 5px; }' +
        '.fld label { font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #94a3b8); }' +
        '.fld input[type="text"], .fld input[type="number"], .fld select {' +
          'width: 100%; padding: 9px 11px; border-radius: 9px;' +
          'border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.3));' +
          'background: var(--secondary-background-color, rgba(15, 23, 42, 0.55));' +
          'color: var(--primary-text-color, #f1f5f9); font-size: 13.5px; font-family: inherit; outline: none;' +
        '}' +
        '.fld input:focus, .fld select:focus { border-color: var(--primary-color, #38bdf8); }' +
        '.inline-row { display: flex; align-items: center; gap: 8px; }' +
        '.inline-row input { flex: 1; }' +
        '.btn-sm { padding: 7px 11px; border-radius: 8px; border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.3)); background: transparent; color: var(--primary-text-color, #e2e8f0); font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; font-family: inherit; }' +
        '.btn-sm:hover:not(:disabled) { background: rgba(148, 163, 184, 0.14); }' +
        '.btn-sm:disabled { opacity: 0.35; cursor: default; }' +
        '.btn-sm.pri { border-color: var(--primary-color, #38bdf8); color: var(--primary-color, #38bdf8); }' +
        '.toggle-list { display: flex; flex-direction: column; gap: 6px; }' +
        '.toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 3px 2px; cursor: pointer; user-select: none; }' +
        '.toggle-lbl { font-size: 13.5px; color: var(--primary-text-color, #e2e8f0); }' +
        '.toggle-chk { display: none; }' +
        '.switch-ui { width: 40px; height: 22px; border-radius: 999px; background: rgba(148, 163, 184, 0.35); position: relative; transition: background 0.15s ease; flex-shrink: 0; }' +
        '.switch-ui::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #ffffff; transition: transform 0.15s ease; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); }' +
        '.toggle-chk:checked + .switch-ui { background: var(--primary-color, #10b981); }' +
        '.toggle-chk:checked + .switch-ui::after { transform: translateX(18px); }' +
        '.sub-hdr { font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--secondary-text-color, #94a3b8); margin-top: 4px; }' +
        '.hint { font-size: 12px; color: var(--secondary-text-color, #94a3b8); line-height: 1.4; }' +
        '.order-list { display: flex; flex-direction: column; gap: 6px; }' +
        '.order-row { display: flex; align-items: center; justify-content: space-between; padding: 7px 10px; border-radius: 9px; background: rgba(148, 163, 184, 0.08); border: 1px solid rgba(148, 163, 184, 0.16); }' +
        '.order-lbl { font-size: 13px; font-weight: 600; }' +
        '.order-btns { display: flex; gap: 6px; }' +
        '.detect-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }' +
      '</style>' +
      '<div class="wrap">' +
        '<details class="sec" open>' +
          '<summary>General &amp; Layout</summary>' +
          '<div class="sec-body">' +
            '<ha-form id="weather-ha-form"></ha-form>' +
            '<div class="grid2">' +
              '<div class="fld"><label>Density</label><select data-select="density"><option value="dense">Dense</option><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></div>' +
              '<div class="fld"><label>Units</label><select data-select="unit_system"><option value="auto">Auto (from Home Assistant)</option><option value="imperial">Imperial (°F, mph, inHg, in)</option><option value="metric">Metric (°C, km/h, hPa, mm)</option></select></div>' +
              '<div class="fld"><label>Dials Layout</label><select data-select="dials_layout"><option value="auto">Auto (adapts to count)</option><option value="grid-3">3-Column Grid</option><option value="grid-2">2-Column Grid</option><option value="horizontal">Horizontal Flow</option></select></div>' +
              '<div class="fld"><label>Bar Strip Columns</label><select data-select="metrics_columns"><option value="auto">Auto (4-up, 2×2 narrow)</option><option value="4">4 Columns</option><option value="2">2 Columns</option><option value="1">1 Column</option></select></div>' +
            '</div>' +
            '<div class="sub-hdr">Section Order</div>' +
            '<div class="order-list" id="order-list"></div>' +
          '</div>' +
        '</details>' +

        '<details class="sec" open>' +
          '<summary>Action Button</summary>' +
          '<div class="sec-body">' +
            this._toggleRow('show_action_button', 'Show Action Button') +
            '<div class="fld"><label>Button Label</label><input type="text" data-text="action_label" placeholder="Full Weather" /></div>' +
            '<div class="fld"><label>Destination Dashboard Page</label><select id="view-picker"><option value="">— Select a dashboard page —</option></select></div>' +
            '<div class="fld"><label>Custom Path (optional)</label><div class="inline-row"><input type="text" data-text="action_path" placeholder="/lovelace/weather" /><button type="button" class="btn-sm" id="btn-clear-path">Clear</button></div></div>' +
            '<div class="hint">The button automatically hides when toggled off or when no destination page is set.</div>' +
          '</div>' +
        '</details>' +

        '<details class="sec">' +
          '<summary>Sections &amp; Visibility</summary>' +
          '<div class="sec-body">' +
            '<div class="sub-hdr">Main Sections</div>' +
            '<div class="toggle-list">' +
              this._toggleRow('show_header', 'Header (Icon, Temp, High/Low)') +
              this._toggleRow('show_dials', 'Dials Row') +
              this._toggleRow('show_metrics', 'Metric Bar Strip') +
              this._toggleRow('show_forecast', 'Forecast Box') +
            '</div>' +
            '<div class="sub-hdr">Dials</div>' +
            '<div class="toggle-list">' +
              this._toggleRow('show_wind_dial', 'Wind Direction & Gust Dial') +
              this._toggleRow('show_pressure_dial', 'Pressure & Trend Dial') +
              this._toggleRow('show_uv_dial', 'UV & Solar Dial') +
            '</div>' +
            '<div class="sub-hdr">Metric Bar Strip</div>' +
            '<div class="toggle-list">' +
              this._toggleRow('show_humidity', 'Humidity') +
              this._toggleRow('show_dew_point', 'Dew Point') +
              this._toggleRow('show_rain_today', 'Rain Today') +
              this._toggleRow('show_rain_ytd', 'Rain YTD') +
            '</div>' +
            '<div class="sub-hdr">Forecast Options</div>' +
            '<div class="toggle-list">' +
              this._toggleRow('show_hourly_tab', 'Hourly Tab') +
              this._toggleRow('show_daily_tab', '5-Day Tab') +
              this._toggleRow('show_sun_markers', 'Sunrise / Sunset Markers') +
              this._toggleRow('show_temp_curve', 'Hourly Temperature Curve') +
            '</div>' +
            '<div class="grid2">' +
              '<div class="fld"><label>Default Forecast Tab</label><select data-select="default_forecast_tab"><option value="hourly">Hourly</option><option value="daily">5-Day</option></select></div>' +
              '<div class="fld"><label>Hourly Columns</label><select data-select="hourly_hours">' + hourOpts.join('') + '</select></div>' +
            '</div>' +
          '</div>' +
        '</details>' +

        '<details class="sec">' +
          '<summary>Station &amp; Optional Sensors</summary>' +
          '<div class="sec-body">' +
            '<div class="detect-bar">' +
              '<span class="hint">Map optional station sensors, or leave blank to fall back to your weather entity.</span>' +
              '<button type="button" class="btn-sm pri" id="btn-autodetect">Auto-Detect Sensors</button>' +
            '</div>' +
            '<div class="hint" id="detect-msg"></div>' +
            '<ha-form id="entity-ha-form"></ha-form>' +
          '</div>' +
        '</details>' +

        '<details class="sec">' +
          '<summary>Scale &amp; Calibration</summary>' +
          '<div class="sec-body">' +
            '<div class="grid2">' +
              '<div class="fld"><label>Wind Gust Dial Max</label><input type="number" step="any" min="1" data-num="gust_max" placeholder="Auto (30 mph / 50 km/h)" /></div>' +
              '<div class="fld"><label>Rain Today Bar Max</label><input type="number" step="any" min="0.1" data-num="rain_today_max" placeholder="Auto (2 in / 50 mm)" /></div>' +
              '<div class="fld"><label>Rain YTD Bar Max</label><input type="number" step="any" min="1" data-num="rain_ytd_max" placeholder="Auto (35 in / 900 mm)" /></div>' +
            '</div>' +
          '</div>' +
        '</details>' +
      '</div>';

    this._bindControls();
    this._setupForms();
    this._renderOrderList();
    this._populateViewSelect();
    this._syncValues();
    if (this._hass && !this._viewsLoaded) {
      this._viewsLoaded = true;
      this._loadDashboardViews();
    }
  }

  _bindControls() {
    const root = this.shadowRoot;
    root.querySelectorAll('input.toggle-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        this._emit({ [chk.dataset.key]: chk.checked });
      });
    });
    root.querySelectorAll('input[data-text]').forEach((inp) => {
      inp.addEventListener('input', () => {
        this._emit({ [inp.dataset.text]: inp.value });
        if (inp.dataset.text === 'action_path') this._populateViewSelect();
      });
    });
    root.querySelectorAll('input[data-num]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const val = optNum(inp.value);
        this._emit({ [inp.dataset.num]: val });
      });
    });
    root.querySelectorAll('select[data-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const key = sel.dataset.select;
        this._emit({ [key]: key === 'hourly_hours' ? Number(sel.value) : sel.value });
      });
    });
    const viewPicker = root.getElementById('view-picker');
    if (viewPicker) {
      viewPicker.addEventListener('change', () => {
        if (viewPicker.value) {
          this._emit({ action_path: viewPicker.value });
          const pathInput = root.querySelector('input[data-text="action_path"]');
          if (pathInput) pathInput.value = viewPicker.value;
        }
      });
    }
    const clearBtn = root.getElementById('btn-clear-path');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this._emit({ action_path: '' });
        this._syncValues();
      });
    }
    const detectBtn = root.getElementById('btn-autodetect');
    if (detectBtn) {
      detectBtn.addEventListener('click', () => {
        const found = autoDetectEntities(this._hass);
        const count = Object.keys(found).length;
        const msg = root.getElementById('detect-msg');
        if (count > 0) {
          this._emit(found);
          this._syncValues();
          if (msg) msg.textContent = 'Detected ' + count + ' matching ' + (count === 1 ? 'entity' : 'entities') + '.';
        } else if (msg) {
          msg.textContent = 'No matching weather or station entities found.';
        }
      });
    }
  }

  _setupForms() {
    const wf = this.shadowRoot.getElementById('weather-ha-form');
    if (wf) {
      wf.schema = WEATHER_ENTITY_SCHEMA;
      wf.computeLabel = (s) => s.label || s.name;
      if (this._hass) wf.hass = this._hass;
      wf.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        const val = ev.detail && ev.detail.value ? ev.detail.value : {};
        this._emit({ weather_entity: val.weather_entity || '' });
      });
    }
    const ef = this.shadowRoot.getElementById('entity-ha-form');
    if (ef) {
      ef.schema = STATION_ENTITY_SCHEMA;
      ef.computeLabel = (s) => s.label || s.name;
      if (this._hass) ef.hass = this._hass;
      ef.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        const val = ev.detail && ev.detail.value ? ev.detail.value : {};
        const patch = {};
        STATION_ENTITY_KEYS.forEach((k) => {
          patch[k] = val[k] || '';
        });
        this._emit(patch);
      });
    }
  }

  _syncValues() {
    const root = this.shadowRoot;
    const c = this._config;
    root.querySelectorAll('input.toggle-chk').forEach((chk) => {
      chk.checked = Boolean(c[chk.dataset.key]);
    });
    root.querySelectorAll('input[data-text]').forEach((inp) => {
      if (root.activeElement !== inp) inp.value = c[inp.dataset.text] || '';
    });
    root.querySelectorAll('input[data-num]').forEach((inp) => {
      if (root.activeElement !== inp) inp.value = c[inp.dataset.num] !== null ? String(c[inp.dataset.num]) : '';
    });
    root.querySelectorAll('select[data-select]').forEach((sel) => {
      sel.value = String(c[sel.dataset.select] ?? '');
    });
    this._populateViewSelect();
    this._renderOrderList();

    const wf = root.getElementById('weather-ha-form');
    if (wf) {
      wf.data = c.weather_entity ? { weather_entity: c.weather_entity } : {};
      if (this._hass) wf.hass = this._hass;
    }
    const ef = root.getElementById('entity-ha-form');
    if (ef) {
      const data = {};
      STATION_ENTITY_KEYS.forEach((k) => {
        if (c[k]) data[k] = c[k];
      });
      ef.data = data;
      if (this._hass) ef.hass = this._hass;
    }
  }
}

if (!customElements.get('stationglass-weather-card')) {
  customElements.define('stationglass-weather-card', StationglassWeatherCard);
}
if (!customElements.get('stationglass-weather-card-editor')) {
  customElements.define('stationglass-weather-card-editor', StationglassWeatherCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === 'stationglass-weather-card')) {
  window.customCards.push({
    type: 'stationglass-weather-card',
    name: 'Stationglass Weather Card',
    description: 'Dark-glass weather station and forecast card with customizable dials, metrics, and hourly/5-day tabs — 100% GUI editable.',
    preview: true,
    documentationURL: 'https://github.com/iBgeek/stationglass-weather-card',
  });
}
