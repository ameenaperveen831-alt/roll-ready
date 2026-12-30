"use strict";

const $ = (id) => document.getElementById(id);
let config = null;
let requestId = 0;

async function fetchJson(url, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    const reason = error.name === "AbortError" ? "the request timed out" : error.message;
    throw new Error(`Could not load ${label}: ${reason}.`);
  } finally {
    clearTimeout(timer);
  }
}

function validateConfig(c) {
  const numbers = (object, keys) => keys.every((key) => Number.isFinite(object?.[key]));
  const places = [c.defaultLocation, ...(c.otherLocations || [])];
  const valid =
    numbers(c.thresholds, ["maxWindSpeedKmh", "minTempC", "maxTempC", "maxPm25"]) &&
    numbers(c.cautionMargin, ["windKmh", "tempC", "pm25"]) &&
    places.every((p) => p?.name && numbers(p, ["latitude", "longitude"])) &&
    ["good", "caution", "stop"].every((level) => c.statusLabels?.[level]) &&
    c.activity && c.recommendations && Array.isArray(c.checklist);
  if (!valid) throw new Error("config.json has a missing or invalid value. Numbers must not be in quotes.");
  return c;
}

function applyConfig() {
  $("app-title").textContent = config.activity.title;
  $("app-description").textContent = `${config.activity.profile}. ${config.activity.description}`;

  const select = $("location");
  const previous = select.selectedOptions[0]?.textContent;
  const places = [config.defaultLocation, ...(config.otherLocations || [])];
  select.replaceChildren(...places.map((place, i) => new Option(place.name, i)));
  const match = places.findIndex((place) => place.name === previous);
  select.value = String(Math.max(match, 0));

  $("checklist").replaceChildren(...config.checklist.map((text) => {
    const item = document.createElement("li");
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    label.append(box, text);
    item.append(label);
    return item;
  }));
  return places;
}

async function fetchConditions({ latitude, longitude }) {
  const place = `latitude=${latitude}&longitude=${longitude}`;
  const [weather, air] = await Promise.all([
    fetchJson(`https://api.open-meteo.com/v1/forecast?${place}&current=temperature_2m,wind_speed_10m&wind_speed_unit=kmh&timezone=Europe%2FLondon`, "weather data"),
    fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${place}&current=pm2_5&timezone=Europe%2FLondon`, "air quality data")
  ]);
  const data = {
    wind: weather.current?.wind_speed_10m,
    temp: weather.current?.temperature_2m,
    pm: air.current?.pm2_5,
    time: weather.current?.time
  };
  if (![data.wind, data.temp, data.pm].every(Number.isFinite)) {
    throw new Error("Open-Meteo did not return all readings. Try again shortly.");
  }
  return data;
}

function assess({ wind, temp, pm }) {
  const t = config.thresholds;
  const m = config.cautionMargin;
  const upper = (value, limit, margin, high, near) =>
    value > limit ? { level: "stop", key: high, limit }
      : value >= limit - margin ? { level: "caution", key: near, limit }
      : { level: "good", limit };

  let temperature = upper(temp, t.maxTempC, m.tempC, "tempHigh", "tempNearHigh");
  if (temp < t.minTempC) temperature = { level: "stop", key: "tempLow", limit: t.minTempC };
  else if (temp <= t.minTempC + m.tempC && temperature.level !== "stop") {
    temperature = { level: "caution", key: "tempNearLow", limit: t.minTempC };
  }

  return [
    { name: "Wind speed", value: wind, unit: "km/h", range: `Limit: ${t.maxWindSpeedKmh} km/h`,
      ...upper(wind, t.maxWindSpeedKmh, m.windKmh, "windHigh", "windNear") },
    { name: "Temperature", value: temp, unit: "°C", range: `Range: ${t.minTempC} to ${t.maxTempC} °C`, ...temperature },
    { name: "Fine particles (PM2.5)", value: pm, unit: "µg/m³", range: `Limit: ${t.maxPm25} µg/m³`,
      ...upper(pm, t.maxPm25, m.pm25, "pmHigh", "pmNear") }
  ];
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function render(place, data) {
  const results = assess(data);
  const overall = ["stop", "caution", "good"].find((level) => results.some((r) => r.level === level));
  const status = config.statusLabels[overall];

  $("verdict").className = `verdict ${overall}`;
  $("verdict-icon").textContent = status.icon;
  $("verdict-label").textContent = status.label;
  $("verdict-context").textContent = `${place.name}, reading time ${data.time.replace("T", " at ")} (UK time).`;

  const advice = results.filter((r) => r.key).map((r) =>
    (config.recommendations[r.key] || "")
      .replaceAll("{value}", r.value)
      .replaceAll("{limit}", r.limit));
  if (!advice.length) advice.push(config.recommendations.allGood);
  $("advice").replaceChildren(...advice.map((text) => element("li", "", text)));

  $("readings").replaceChildren(...results.map((r) => {
    const item = element("li", r.level, "");
    const state = config.statusLabels[r.level];
    item.append(
      element("strong", "name", r.name),
      element("span", "value", `${r.value} ${r.unit}`),
      element("span", "limit", r.range),
      element("span", "state", `${state.icon} ${state.short}`)
    );
    return item;
  }));
}

function setBusy(busy, message = "") {
  $("loading").hidden = !busy;
  $("loading-text").textContent = message;
  $("refresh").disabled = busy;
  $("location").disabled = busy || !config;
}

function showResults(visible) {
  ["verdict", "advice-section", "details"].forEach((id) => { $(id).hidden = !visible; });
}

// config.json is re-read on every load, so edits apply on the next refresh.
async function load() {
  const current = ++requestId;
  setBusy(true, "Loading settings and live conditions…");
  $("error").hidden = true;
  showResults(false);
  try {
    const fresh = validateConfig(await fetchJson("config.json", "config.json"));
    if (current !== requestId) return;
    config = fresh;
    const places = applyConfig();
    const place = places[Number($("location").value)];
    const data = await fetchConditions(place);
    if (current !== requestId) return;
    render(place, data);
    showResults(true);
  } catch (error) {
    if (current !== requestId) return;
    const hint = location.protocol === "file:" ? " Open the folder with VS Code Live Server." : " Check your connection, then retry.";
    $("error-text").textContent = error.message + hint;
    $("error").hidden = false;
  }
  setBusy(false);
}

function setContrast(on) {
  document.body.classList.toggle("high-contrast", on);
  $("contrast").setAttribute("aria-pressed", String(on));
  $("contrast").textContent = `High contrast: ${on ? "on" : "off"}`;
  try { localStorage.setItem("contrast", on ? "1" : "0"); } catch { /* storage blocked */ }
}

$("contrast").addEventListener("click", () => setContrast(!document.body.classList.contains("high-contrast")));
$("location").addEventListener("change", load);
$("refresh").addEventListener("click", load);
$("retry").addEventListener("click", load);

try { setContrast(localStorage.getItem("contrast") === "1"); } catch { /* storage blocked */ }
load();
