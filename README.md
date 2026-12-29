# Stationglass Weather Card

A standalone Home Assistant dashboard card for weather stations and weather entities. It uses a dark-glass layout with a current-conditions header, wind, pressure, and UV dials, a metric strip, and hourly and 5-day forecasts. The card is configured entirely in the visual editor.

## Screenshots

All screenshots use demo data.

### Dense layout

Live station metrics, the hourly forecast with a temperature curve and a sunset marker, and the Full Weather button.

![Dense layout with station metrics, hourly forecast, and Full Weather button](docs/images/view-dense.png)

### Compact layout

A weather-entity-only setup in the Compact density, showing the 5-day forecast. Station sensors are optional; values the weather entity does not provide are shown as a dash.

![Compact weather-entity-only layout with the 5-day forecast](docs/images/view-compact.png)

### Visual editor

The GUI editor with density, section order, visibility toggles, and entity pickers.

![Visual editor showing density, section order, toggles, and entity pickers](docs/images/view-editor.png)

## Features

- Current conditions: icon, temperature, today's high and low, feels-like temperature, and condition
- Wind dial with direction arrow, optional average-direction marker, speed, cardinal direction, and gust
- Pressure dial with optional trend, and a UV dial with optional solar radiation
- Metric strip for humidity, dew point, rain today, and rain year-to-date
- Hourly forecast with precipitation chance, sunrise and sunset markers, and a temperature curve
- 5-day forecast with highs, lows, and precipitation
- Optional action button that opens a dashboard page
- Three densities: Dense, Compact, and Comfortable
- Reorderable sections and individual visibility toggles
- Works with only a weather entity; station sensors can be mapped or filled with Auto-Detect
- Until an entity is configured, and in the card picker, the card shows a demo preview

## Installation

### Marketplace

1. Open Settings > Marketplace (HACS).
2. Search for **Stationglass Weather Card**.
3. Open it and click **Download**.
4. Reload your browser.
5. If the resource is not added automatically, add the card's JavaScript file as a JavaScript module. The Marketplace serves it from `/local/community/stationglass-weather-card/stationglass-weather-card.js`; older HACS installs use `/hacsfiles/stationglass-weather-card/stationglass-weather-card.js`.

### Manual: add as a custom repository

1. Open the Marketplace (Settings > Marketplace) or HACS.
2. Open the menu and choose **Custom repositories**.
3. Add `https://github.com/iBgeek/stationglass-weather-card` and set the category to **Dashboard**.
4. Install **Stationglass Weather Card**.
5. If the resource is not added automatically, add the card's JavaScript file as a JavaScript module. The Marketplace serves it from `/local/community/stationglass-weather-card/stationglass-weather-card.js`; older HACS installs use `/hacsfiles/stationglass-weather-card/stationglass-weather-card.js`.

### Manual

1. Copy `stationglass-weather-card.js` to `/config/www/stationglass-weather-card/stationglass-weather-card.js`.
2. Add a dashboard resource:

```yaml
url: /local/stationglass-weather-card/stationglass-weather-card.js
type: module
```

3. Add the card from the dashboard editor, or use the YAML below.

## Configuration

Open the card editor. It has five sections:

1. **General & Layout** — weather entity, density, units, dials layout, bar strip columns, and section order.
2. **Action Button** — show or hide the button, its label, and the dashboard page it opens.
3. **Sections & Visibility** — show or hide each section, dial, metric, and forecast option, plus the default forecast tab and the number of hourly columns.
4. **Station & Optional Sensors** — optional sensor pickers, plus Auto-Detect Sensors.
5. **Scale & Calibration** — maximum values for the gust dial and the rain bars.

### Options

| Option | Default | Description |
| --- | --- | --- |
| `weather_entity` | none | Weather entity used for the condition, forecasts, and any value without its own sensor. |
| `density` | `dense` | `dense`, `compact`, or `comfortable`. |
| `unit_system` | `auto` | `auto`, `imperial`, or `metric`. Sensor units are used when available. |
| `section_order` | header, dials, metrics, forecast | Order of the four sections. |
| `dials_layout` | `auto` | `auto`, `grid-3`, `grid-2`, or `horizontal`. |
| `metrics_columns` | `auto` | `auto`, `4`, `2`, or `1`. |
| `show_action_button` | `true` | Shows the action button when `action_path` is set. |
| `action_label` | `Full Weather` | Action button label. |
| `action_path` | none | Dashboard path the action button opens, for example `/weather/overview`. |
| `default_forecast_tab` | `hourly` | `hourly` or `daily`. |
| `hourly_hours` | `12` | Number of hourly forecast columns, from 6 to 24. |
| `gust_max` | auto | Full-scale gust value for the wind dial. |
| `rain_today_max` | auto | Full-scale value for the Rain Today bar. |
| `rain_ytd_max` | auto | Full-scale value for the Rain YTD bar. |

Visibility options default to `true`: `show_header`, `show_dials`, `show_wind_dial`, `show_pressure_dial`, `show_uv_dial`, `show_metrics`, `show_humidity`, `show_dew_point`, `show_rain_today`, `show_rain_ytd`, `show_forecast`, `show_hourly_tab`, `show_daily_tab`, `show_sun_markers`, and `show_temp_curve`.

Optional station sensors: `temperature_entity`, `feels_like_entity`, `wind_speed_entity`, `wind_direction_entity`, `wind_direction_avg_entity`, `wind_gust_entity`, `wind_cardinal_entity`, `pressure_entity`, `pressure_trend_entity`, `uv_entity`, `solar_radiation_entity`, `humidity_entity`, `dew_point_entity`, `rain_today_entity`, `rain_ytd_entity`, and `sun_entity` (default `sun.sun`).

### YAML example

```yaml
type: custom:stationglass-weather-card
weather_entity: weather.harbor_station
density: dense
action_label: Full Weather
action_path: /weather/overview
temperature_entity: sensor.harbor_station_temperature
wind_speed_entity: sensor.harbor_station_wind_speed
wind_direction_entity: sensor.harbor_station_wind_direction
wind_gust_entity: sensor.harbor_station_wind_gust
pressure_entity: sensor.harbor_station_pressure
uv_entity: sensor.harbor_station_uv_index
humidity_entity: sensor.harbor_station_humidity
rain_today_entity: sensor.harbor_station_rain_today
```

Replace the example entities with your own.

## License

MIT. See [LICENSE](LICENSE).
