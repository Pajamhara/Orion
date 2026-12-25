// Météo du jour (Open-Meteo : gratuit, sans clé) et suggestion de tenue d'après la météo et la garde-robe.
// La logique est séparée du réseau (fetchJson est fourni par l'appelant) pour être testable.

/* ---------- Météo ---------- */

// Codes météo WMO -> libellé et icône
function describe(code) {
  const c = Number(code);
  if (c === 0) return { label: "Ciel dégagé", icon: "☀️" };
  if (c === 1 || c === 2) return { label: "Peu nuageux", icon: "🌤️" };
  if (c === 3) return { label: "Couvert", icon: "☁️" };
  if (c === 45 || c === 48) return { label: "Brouillard", icon: "🌫️" };
  if (c >= 51 && c <= 57) return { label: "Bruine", icon: "🌦️" };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { label: c >= 80 ? "Averses" : "Pluie", icon: "🌧️" };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { label: "Neige", icon: "❄️" };
  if (c >= 95 && c <= 99) return { label: "Orage", icon: "⛈️" };
  return { label: "Météo variable", icon: "🌥️" };
}

async function searchCity(fetchJson, query) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, count: "6", language: "fr", format: "json" });
  const json = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
  const list = json && Array.isArray(json.results) ? json.results : [];
  return list
    .filter((r) => r && r.name && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map((r) => ({ name: r.name, region: r.admin1 || "", country: r.country || "", lat: r.latitude, lon: r.longitude }));
}

async function fetchForecast(fetchJson, { lat, lon }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("Ville non configurée.");
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: "auto", forecast_days: "1",
    daily: "temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,weather_code,wind_speed_10m_max",
    current: "temperature_2m,weather_code",
  });
  const j = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params}`);
  const d = j && j.daily;
  const first = (k) => (d && Array.isArray(d[k]) && Number.isFinite(d[k][0]) ? d[k][0] : null);
  if (first("temperature_2m_max") == null || first("temperature_2m_min") == null) throw new Error("Prévisions indisponibles pour cette ville.");
  const tMax = first("temperature_2m_max"), tMin = first("temperature_2m_min");
  const code = first("weather_code") ?? 0;
  return {
    date: d.time && d.time[0], tMax, tMin,
    feelsMax: first("apparent_temperature_max") ?? tMax, feelsMin: first("apparent_temperature_min") ?? tMin,
    rainProb: first("precipitation_probability_max") ?? 0, rainMm: first("precipitation_sum") ?? 0, windMax: first("wind_speed_10m_max") ?? 0,
    code, current: j.current && Number.isFinite(j.current.temperature_2m) ? j.current.temperature_2m : null,
    ...describe(code),
  };
}

/* ---------- Suggestion ---------- */

// Rôle d'un vêtement d'après le nom de sa catégorie (les catégories sont modifiables : on cherche des mots-clés)
const ROLES = [
  ["underwear", /sous-?v[êe]t|lingerie|chaussette/i],
  ["sport", /sport/i],
  ["dress", /robe|jupe/i],
  ["outer", /veste|manteau|blouson|parka|doudoune|imperm/i],
  ["knit", /pull|gilet|sweat|hoodie/i],
  ["bottom", /pantalon|short|jean|bas|legging|bermuda/i],
  ["shoes", /chaussure|basket|botte|sneaker|sandale|soulier/i],
  ["accessory", /accessoire|[ée]charpe|bonnet|gant|casquette|parapluie|chapeau/i],
  ["top", /haut|t-?shirt|chemise|top|polo|d[ée]bardeur/i],
];
const roleOf = (item) => { const n = item.category_name || ""; const r = ROLES.find(([, re]) => re.test(n)); return r ? r[0] : null; };
const ROLE_LABEL = { top: "haut", knit: "pull ou gilet", outer: "veste ou manteau", bottom: "bas", dress: "robe", shoes: "chaussures", accessory: "accessoire" };

// Bandes de température ressentie et saisons de vêtements qui leur conviennent
function band(feel) {
  if (feel < 8) return { id: "cold", label: "il fait froid", seasons: ["winter"] };
  if (feel < 14) return { id: "cool", label: "il fait frais", seasons: ["autumn", "winter", "spring"] };
  if (feel < 20) return { id: "mild", label: "la température est douce", seasons: ["spring", "autumn", "summer"] };
  if (feel < 26) return { id: "warm", label: "il fait chaud", seasons: ["summer", "spring"] };
  return { id: "hot", label: "il fait très chaud", seasons: ["summer"] };
}
const seasonOk = (item, seasons) => !item.seasons || item.seasons.split(",").some((s) => seasons.includes(s));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);

// items : vêtements possédés (avec category_name, seasons, last_worn, name) ; outfits : tenues avec leurs pièces
function suggest({ weather, items, outfits = [], today, seed = 1 }) {
  const rnd = mulberry32(seed);
  const feel = 0.4 * weather.feelsMin + 0.6 * weather.feelsMax;
  const b = band(feel);
  const rainy = weather.rainProb >= 60 || weather.rainMm >= 3;
  const reasons = [`Il fera ${Math.round(weather.tMin)} à ${Math.round(weather.tMax)} °C (ressenti ${Math.round(feel)} °C) : ${b.label}.`];
  if (rainy) reasons.push(`Risque de pluie de ${Math.round(weather.rainProb)} % : une veste imperméable et des chaussures fermées sont conseillées.`);
  if (weather.windMax >= 40) reasons.push("Vent fort prévu : évite les vêtements trop légers.");

  const pool = items.map((i) => ({ ...i, role: roleOf(i) })).filter((i) => i.role && seasonOk(i, b.seasons));
  const since = (i) => (i.last_worn ? daysBetween(i.last_worn, today) : 999);

  // Choisit la meilleure pièce d'un rôle : on privilégie ce qui n'a pas été porté récemment, avec un peu de hasard
  const pick = (role, { prefer, avoid } = {}) => {
    let c = pool.filter((i) => i.role === role);
    if (avoid) { const f = c.filter((i) => !avoid.test(i.name)); if (f.length) c = f; }
    if (!c.length) return null;
    const fresh = c.filter((i) => since(i) >= 3);
    if (fresh.length) c = fresh;
    const score = (i) => Math.min(30, since(i)) + (i.last_worn ? 0 : 5) + (prefer && prefer.test(i.name) ? 12 : 0) + rnd() * 6;
    return c.map((i) => [score(i), i]).sort((x, y) => y[0] - x[0])[0][1];
  };

  const chosen = [], missing = [];
  const take = (role, opts, required = true) => {
    const it = pick(role, opts);
    if (it) chosen.push(it); else if (required) missing.push(role);
    return it;
  };

  const wantDress = (b.id === "warm" || b.id === "hot" || b.id === "mild") && pool.some((i) => i.role === "dress") && rnd() < 0.35;
  if (wantDress) take("dress");
  else {
    take("top");
    take("bottom", b.id === "hot" ? { prefer: /short|bermuda|lin/i } : b.id === "cold" || b.id === "cool" ? { avoid: /short|bermuda/i } : {});
  }
  if (b.id === "cold" || b.id === "cool") take("knit", {}, true);
  else if (b.id === "mild" && feel < 17) take("knit", {}, false);
  if (b.id === "cold" || b.id === "cool" || rainy) take("outer", rainy ? { prefer: /imperm|pluie|k-?way|parka|gore/i } : {}, true);
  take("shoes", rainy ? { prefer: /botte|boot|imperm|gore/i } : b.id === "hot" ? { prefer: /sandale|basket|sneaker|toile/i } : {});
  if (rainy) take("accessory", { prefer: /parapluie/i }, false);
  else if (b.id === "cold") take("accessory", { prefer: /[ée]charpe|bonnet|gant/i }, false);
  else if (b.id === "hot") take("accessory", { prefer: /casquette|chapeau/i }, false);

  for (const r of [...new Set(missing)]) reasons.push(`Tu n'as pas de ${ROLE_LABEL[r]} adapté à cette météo dans ta garde-robe.`);

  // Tenues enregistrées qui conviennent : toutes les pièces sont possédées et de saison, et la tenue n'a pas été portée depuis 3 jours
  const fits = outfits
    .filter((o) => o.items && o.items.length && o.items.every((i) => i.status === "owned" && seasonOk(i, b.seasons)) && (!o.last_worn || daysBetween(o.last_worn, today) >= 3))
    .map((o) => ({ outfit: o, score: Math.min(60, o.last_worn ? daysBetween(o.last_worn, today) : 60) + rnd() * 6 }))
    .sort((x, y) => y.score - x.score).slice(0, 3).map((x) => x.outfit);

  return { band: b.id, bandLabel: b.label, feel, rainy, items: chosen, missing, reasons, outfits: fits };
}

module.exports = { describe, searchCity, fetchForecast, suggest, roleOf, band, ROLES };
