"use strict";
const $ = id => document.getElementById(id);
const DARK = matchMedia("(prefers-color-scheme: dark)");
const TIERS = ["Write-off", "Passable", "Good", "Excellent"], LETTER = ["W", "P", "G", "E"];
const BLUES = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
const REDS = ["#fbd5d3", "#f5a9a6", "#ec7a78", "#dc4b4c", "#b32f33", "#862025"];
const ORANGES = ["#fde3d3", "#fbc3a3", "#f79c6b", "#f47230", "#cf5515", "#9c3d0c", "#6f2a07"];
const GOLDS = ["#fdf0c4", "#fbdf8a", "#f6c94c", "#e8ae1c", "#c98c0c", "#9c6a08", "#6f4a06"];
const D = {};                                            // data files
const S = { tab: "outlook", day: 0, metric: "good", region: "west_highlands", sday: 0, hill: "278", week: 0, cmetric: "good", smetric: "tier", pattern: 0, vday: 0, vmetric: "kind", cscale: "all", spell: "highlands", uday: 0, umetric: "tier", uarea: "TLI" };
const maps = {}, layers = {};

// ---------- helpers ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function ramp(t, stops = BLUES) {                        // 0..1 -> colour; near zero recedes into the page
  t = Math.max(0, Math.min(1, t));
  const s = DARK.matches ? ["#1d262d", ...stops.slice().reverse()] : ["#f0f3f5", ...stops];
  const x = t * (s.length - 1), i = Math.min(Math.floor(x), s.length - 2), a = rgb(s[i]), b = rgb(s[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * (x - i))).join()})`;
}
function diverge(t) {                                    // -1 poor (red) .. 0 neutral .. +1 good (blue)
  t = Math.max(-1, Math.min(1, t));
  const mid = DARK.matches ? "#323a41" : "#eceff1", ends = t < 0 ? ["#f0a19c", "#d9504f", "#96262b"] : ["#9dc8f7", "#338ced", "#0f4590"];
  const s = [mid, ...ends], x = Math.abs(t) * 3, i = Math.min(Math.floor(x), 2), a = rgb(s[i]), b = rgb(s[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * (x - i))).join()})`;
}
const divLegend = (a, m, b) => `<div class="legend"><span>${a}</span><span class="ramp wide" style="background:linear-gradient(90deg,${[-1, -.67, -.33, 0, .33, .67, 1].map(diverge).join()})"></span><span>${b}</span>${m ? `<span>${m}</span>` : ""}</div>`;
const inkOn = c => {
  const [r, g, b] = c.startsWith("#") ? rgb(c) : c.match(/\d+/g).map(Number);
  return r * .299 + g * .587 + b * .114 > 150 ? "#17212b" : "#fff";
};
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const tierColour = t => css("--t" + t);
const pct = p => p == null ? "no data" : Math.round(p * 100) + "%";
const dt = s => new Date(s.slice(0, 10) + "T12:00:00Z");
const fmt = (s, o) => dt(s).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
const dayShort = s => fmt(s, { weekday: "short", day: "numeric" });
const dayLong = s => fmt(s, { weekday: "long", day: "numeric", month: "long" });
const dm = s => fmt(s, { day: "numeric", month: "short" });
const plus = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekend = s => [0, 6].includes(dt(s).getUTCDay());
const region = id => D.meta.regions.find(r => r.id === id);
const shortName = r => r.name.split(" / ")[0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tip = s => `data-tip="${esc(s)}"`;
const argmax = a => a.indexOf(Math.max(...a));

function seg(id, items, cur, fn) {                       // segmented control
  $(id).innerHTML = items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("");
  $(id).onclick = e => { const b = e.target.closest("button"); if (b) fn(b.dataset.v); };
}
const rampLegend = (a, b, stops) => `<div class="legend"><span>${a}</span><span class="ramp" style="background:linear-gradient(90deg,${[0, .17, .33, .5, .67, .83, 1].map(t => ramp(t, stops)).join()})"></span><span>${b}</span></div>`;
const badge = t => `background:${tierColour(t)};color:${inkOn(tierColour(t))}`;
const tierLegend = (arrows = true) => `<div class="legend">${[3, 2, 1, 0].map(t => `<span><i style="${badge(t)}">${LETTER[t]}</i>${TIERS[t]}</span>`).join("")}${arrows ? "<span>Arrows point the way the wind is blowing at midday</span>" : ""}</div>`;

// tooltips: one element, driven by data-tip on hover, focus or tap
function showTip(e) {
  const t = e.target.closest?.("[data-tip]"), box = $("tip");
  if (!t) { box.hidden = true; return; }
  box.textContent = t.dataset.tip; box.hidden = false;
  const r = t.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top;
  box.style.left = Math.max(6, Math.min(x + 12, innerWidth - box.offsetWidth - 6)) + "px";
  box.style.top = (y - box.offsetHeight - 12 < 4 ? y + 18 : y - box.offsetHeight - 12) + "px";
}
["pointermove", "pointerdown", "focusin"].forEach(n => document.addEventListener(n, showTip));
document.addEventListener("scroll", () => { $("tip").hidden = true; }, true);

// ---------- charts ----------
function lineChart(node, { labels, tips, line, lo, hi, min = 0, max, unit = "", h = 150, refs = [], mark, line2, shade }) {
  const W = Math.max(node.clientWidth, 260), L = 40, R = 10, T = 8, B = 22, n = line.length;
  const x = i => L + (n < 2 ? 0 : i / (n - 1) * (W - L - R));
  const y = v => T + (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min)) * (h - T - B);
  const trace = a => a.map((v, i) => v == null ? "" : `${i && a[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const every = Math.ceil(n / Math.floor((W - L) / 56)), bw = (W - L - R) / Math.max(1, n - 1);
  const ok = lo ? lo.map((v, i) => v != null && hi[i] != null ? i : -1).filter(i => i >= 0) : [];
  node.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${h}" height="${h}">
    ${shade ? `<rect x="${x(shade[0])}" y="${T}" width="${x(Math.min(shade[1], n - 1)) - x(shade[0])}" height="${h - B - T}" fill="var(--band)"/>` : ""}
    ${[min, (min + max) / 2, max].map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}${unit}</text>`).join("")}
    ${ok.length ? `<path d="M${ok.map(i => `${x(i)},${y(hi[i])}`).join("L")}L${ok.slice().reverse().map(i => `${x(i)},${y(lo[i])}`).join("L")}Z" fill="var(--band)"/>` : ""}
    ${refs.map(r => `<line x1="${L}" x2="${W - R}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="var(--ink2)"/><text x="${W - R}" y="${y(r.v) - 4}" text-anchor="end">${r.l}</text>`).join("")}
    ${mark != null ? `<line x1="${x(mark)}" x2="${x(mark)}" y1="${T}" y2="${h - B}" stroke="var(--ink2)"/>` : ""}
    ${line2 ? `<path d="${trace(line2)}" fill="none" stroke="var(--ink2)" stroke-width="2" stroke-dasharray="4 3"/>` : ""}
    <path d="${trace(line)}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    ${labels.map((l, i) => i % every || x(i) > W - 20 ? "" : `<text x="${x(i)}" y="${h - 5}" text-anchor="${i ? "middle" : "start"}">${l}</text>`).join("")}
    ${line.map((v, i) => `<rect x="${x(i) - bw / 2}" y="0" width="${bw}" height="${h - B}" fill="transparent" ${tip(tips[i])}/>`).join("")}</svg>`;
}

function barChart(node, { labels, values, tips, max, h = 150 }) {
  const W = Math.max(node.clientWidth, 260), L = 40, R = 6, T = 8, B = 22, n = values.length;
  const step = (W - L - R) / n, w = Math.max(2, Math.min(24, step - 2));
  const y = v => T + (1 - v / max) * (h - T - B), every = Math.ceil(n / Math.floor((W - L) / 56));
  const bar = (v, i) => {
    const X = L + i * step + (step - w) / 2, H = h - B - y(Math.min(v ?? 0, max)), r = Math.min(4, H, w / 2);
    return H > .5 ? `<path d="M${X},${h - B}v${-(H - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${H - r}z" fill="var(--accent)"/>` : "";
  };
  node.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${h}" height="${h}">
    ${[0, max / 2, max].map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${+t.toFixed(1)}</text>`).join("")}
    ${values.map((v, i) => `${bar(v, i)}<rect x="${L + i * step}" y="0" width="${step}" height="${h - B}" fill="transparent" ${tip(tips[i])}/>`).join("")}
    ${labels.map((l, i) => i % every ? "" : `<text x="${L + (i + .5) * step}" y="${h - 5}" text-anchor="middle">${l}</text>`).join("")}</svg>`;
}

function heat(node, { cls = "", cols, rows, cell, sel, on, pick }) {
  const td = (v, r, i) => {
    const c = cell(v, r, i);
    return `<td class="${on === i ? "on" : ""}" style="background:${c.bg};color:${inkOn(c.bg)}" aria-label="${esc(c.tip)}" ${tip(c.tip)} ${pick ? `data-r="${r.id}" data-i="${i}"` : ""}>${c.t ?? ""}</td>`;
  };
  node.innerHTML = `<table class="heat ${cls}"><thead><tr><th class="row"></th>${cols.map(c => `<th scope="col" ${c.span ? `colspan="${c.span}"` : ""} class="${c.we ? "we" : ""}">${c.l}</th>`).join("")}</tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.id === sel ? "sel" : ""}"><th scope="row" class="row">${pick ? `<button data-r="${r.id}">${r.l}</button>` : r.l}</th>${r.v.map((v, i) => td(v, r, i)).join("")}</tr>`).join("")}</tbody></table>`;
  node.onclick = pick ? e => { const c = e.target.closest("[data-r]"); if (c) pick(c.dataset.r, c.dataset.i == null ? null : +c.dataset.i); } : null;
}

// ---------- maps ----------
const UK = [[51.5, -6.6], [58.7, -1.7]];
function makeMap(id, bounds) {
  if (maps[id]) { maps[id].invalidateSize(); return; }
  const m = maps[id] = L.map(id, { zoomSnap: .25, scrollWheelZoom: false, zoomControl: !/^ex\d/.test(id) });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 15, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
  m.fitBounds(bounds);
  layers[id] = L.layerGroup().addTo(m);
}
function pin(layer, lat, lon, o, click) {
  const arrow = o.arrow == null ? "" : `<svg viewBox="0 0 50 50"><path transform="rotate(${o.arrow} 25 25)" d="M25 0 30 9H20z"/></svg>`;
  const html = `<div class="pin ${o.sel ? "sel" : ""}" style="width:${o.size}px;height:${o.size}px;background:${o.bg};color:${inkOn(o.bg)}" ${tip(o.tip)}>${arrow}${o.text}</div>`;
  L.marker([lat, lon], { alt: o.label, zIndexOffset: o.sel ? 1000 : o.z || 0, icon: L.divIcon({ className: "", iconSize: [o.size, o.size], html }) }).on("click", click).addTo(layer);
}

// ---------- outlook ----------
const METRICS = { good: ["Good or better", BLUES], excellent: ["Excellent", BLUES], writeoff: ["Write-off", REDS] };
const bestWeek = o => o.week.slice().sort((a, b) => b.p - a.p)[0];

function headline() {
  const all = D.meta.regions.map(r => ({ r, o: D.outlook.regions[r.id] }));
  const wk = all.map(x => ({ ...x, w: bestWeek(x.o) })).sort((a, b) => b.w.p - a.w.p)[0];
  const we = all.flatMap(x => x.o.weekends.map(w => ({ ...x, w }))).sort((a, b) => b.w.both - a.w.both)[0];
  const p = wk.w.p;
  const word = p >= .7 ? "A good spell looks likely" : p >= .5 ? "A good spell is more likely than not" : p >= .3 ? "There are hints of a good spell" : "No good spell in sight yet";
  $("headline").innerHTML = `${word}. The best week is in <strong>${wk.r.name}</strong>, from ${dayLong(wk.w.start)}: ${pct(p)} chance of at least four good days out of seven.
    <small>${we ? `Best weekend: ${we.r.name}, ${dm(we.w.start)} to ${dm(plus(we.w.start, 1))}, with a ${pct(we.w.both)} chance that both days are good.` : ""}${D.outlook.rule === D.short.rule ? "" : " This tab hasn't been updated since the wind rule changed, so it's still on the older, stricter one."}</small>`;
}

function drawOutlookMap() {
  makeMap("omap", UK);
  const lay = layers.omap.clearLayers(), [name, stops] = METRICS[S.metric];
  $("omapTitle").textContent = dayLong(D.outlook.dates[S.day]);
  for (const r of D.meta.regions) {
    const o = D.outlook.regions[r.id], p = o[S.metric][S.day];
    pin(lay, r.lat, r.lon, {
      size: 38, bg: ramp(p ?? 0, stops), text: p == null ? "–" : Math.round(p * 100), sel: r.id === S.region, label: r.name, z: Math.round((p ?? 0) * 100),
      tip: `${r.name}\nGood or better: ${pct(o.good[S.day])}\nExcellent: ${pct(o.excellent[S.day])}\nWrite-off: ${pct(o.writeoff[S.day])}`
    }, () => { S.region = r.id; drawOutlook(); });
  }
  $("olegend").innerHTML = rampLegend("0%", `100% chance of ${name}`, stops);
}

function drawOutlookGrid() {
  const ds = D.outlook.dates;
  heat($("ogrid"), {
    cols: ds.map(d => ({ l: fmt(d, { weekday: "narrow" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })), sel: S.region, on: S.day,
    rows: D.meta.regions.map(r => ({ id: r.id, l: shortName(r), v: D.outlook.regions[r.id].good })),
    cell: (v, r, i) => ({ bg: ramp(v ?? 0), t: v >= .5 ? Math.round(v * 100) : "", tip: `${r.l}, ${dayShort(ds[i])}\nGood or better: ${pct(v)}` }),
    pick: (r, i) => { S.region = r; if (i != null) { S.day = i; $("oday").value = i; } drawOutlook(); }
  });
}

function trend(id) {                                     // same calendar days, now against a few runs ago
  const h = D.history;
  if (h.length < 2) return "Changes from run to run will show here once there are a few days of forecasts to compare.";
  const a = h[h.length - 1], b = h[Math.max(0, h.length - 4)];
  const common = a.dates.filter((d, i) => i >= 3 && b.dates.includes(d));
  const mean = r => { const v = common.map(d => r.good[id][r.dates.indexOf(d)]).filter(x => x != null); return v.reduce((s, x) => s + x, 0) / v.length; };
  const x = mean(a) - mean(b), n = Math.abs(Math.round(x * 100));
  if (!isFinite(x)) return "";
  return `${n < 5 ? "Little change" : x > 0 ? "Firming up" : "Fading"} since ${dm(b.run)}: the average chance of a good day is ${x >= 0 ? "up" : "down"} ${n} points.`;
}

function drawRegion() {
  const r = region(S.region), o = D.outlook.regions[S.region], lab = D.outlook.dates.map(dayShort), bw = bestWeek(o);
  const top = r.summits.slice().sort((a, b) => b.height - a.height)[0], h = D.outlook.hills[top.id];
  $("oregion").innerHTML = `<h2>${r.name}</h2><p class="sub">${trend(r.id)}</p><div class="facts">
    <div><b>${pct(bw.p)}</b><span>chance of 4 or more good days in the week from ${dm(bw.start)}</span></div>
    <div><b>${pct(o.p_run3)}</b><span>chance of 3 good days in a row in the next 15</span></div>
    ${o.weekends.map(w => `<div><b>${pct(w.either)}</b><span>chance of at least one good day, weekend of ${dm(w.start)}</span></div>`).join("")}</div>
    <div class="charts"><div><h3>Chance of a Good day or better</h3><div id="c1"></div></div><div><h3>Gusts in the best six hours on ${top.name} (mph)</h3><div id="c2"></div></div>
    <div><h3>Pressure (hPa)</h3><div id="c3"></div></div><div><h3>Rain on ${top.name} (mm a day)</h3><div id="c4"></div></div></div>
    <p class="sub">In the gust, pressure and rain charts, the line is the middle of the 51 runs and the shading covers the central 80%. Wide shading means the runs disagree.</p>`;
  lineChart($("c1"), { labels: lab, line: o.good.map(v => v == null ? null : v * 100), max: 100, unit: "%", mark: S.day, tips: o.good.map((v, i) => `${lab[i]}: ${pct(v)}\nExcellent: ${pct(o.excellent[i])}`) });
  const band = (id, q, u, opt) => lineChart($(id), { labels: lab, lo: q[0], line: q[1], hi: q[2], mark: S.day, tips: q[1].map((v, i) => v == null ? `${lab[i]}: no data` : `${lab[i]}: ${v} ${u}\nLikely range ${q[0][i]} to ${q[2][i]}`), ...opt });
  band("c2", h.gust, "mph", { max: 100, refs: [{ v: 50, l: "50 for Good" }] });
  band("c3", o.pressure, "hPa", { min: 960, max: 1050 });
  band("c4", h.rain, "mm", { max: 40 });
}

function drawExtended() {
  const e = D.outlook.extended, sign = v => (v > 0 ? "+" : "") + v;
  heat($("oext"), {
    cols: e.weeks.map(w => ({ l: `${dm(w)} to ${dm(plus(w, 6))}` })), rows: D.meta.regions.map(r => ({ id: r.id, l: shortName(r), v: e.regions[r.id] })),
    cell: (v, r, i) => ({ bg: ramp(v.days / 5), t: v.days.toFixed(1), tip: `${r.l}, week of ${dm(e.weeks[i])}\n${v.days.toFixed(1)} settled days expected\n${pct(v.p3)} chance of 3 or more\nPressure ${sign(v.pressure_anom)} hPa against normal\nRain ${sign(v.rain_anom)} mm against normal` })
  });
}
function drawOutlook() { drawOutlookMap(); drawOutlookGrid(); drawRegion(); }

// ---------- short range: our 34 hills, or every Munro or Corbett ----------
const LISTS = { munros: "Munros", corbetts: "Corbetts" }, SCOTLAND = [[55.05, -7.2], [58.5, -2.7]];
const HILL = { short: "278", munros: "278", corbetts: null };         // the hill chosen on each tab
const hillsNow = () => {                                  // the set on show: hills in groups, and their forecasts
  const L = LISTS[S.tab] && D[S.tab];
  return L ? { groups: L.areas, hills: L.hills } : { groups: D.meta.regions, hills: D.short.hills };
};
const chooseHill = id => { S.hill = HILL[S.tab] = id; };
const RATINGS = ["a Write-off", "Passable", "Good", "Excellent"];
function confidence(id, i) {                             // how sure are we which side of Good the day falls?
  const d = hillsNow().hills[id].days[i], t = d.tiers;
  const good = t[2] + t[3], agree = d.tier >= 2 ? good : 1 - good;
  return { t, good, agree, word: agree >= .8 ? "High" : agree >= .6 ? "Medium" : "Low" };
}
function clearChance(c) {                                // model cloud cover -> chance of a clear top, as measured at mountain stations
  const X = D.short.cover, P = D.short.chance; let i = 0;
  while (i < X.length - 2 && c > X[i + 1]) i++;
  return 1 - (P[i] + (P[i + 1] - P[i]) * Math.max(0, Math.min(1, (c - X[i]) / (X[i + 1] - X[i]))));
}
const snowText = s => s.depth < 1 ? "none" : s.depth < 5 ? "patchy" : `${s.depth} cm`;
const SM = {                                             // what the hill map can show: [label, text on pin, colour, note]
  tier: ["Rating", d => LETTER[d.tier], d => tierColour(d.tier), ""],
  clear: ["Clear tops", d => Math.round(d.clear * 100), d => ramp(d.clear), "Share of the best six hours likely to have a clear top, in %. The top is out of cloud, but the sky above can still be grey."],
  sun: ["Sunshine", d => Math.round(d.sun * 100), d => ramp(d.sun, GOLDS), "Sunshine as a share of daylight, in %. A clear top gets none if there's cloud higher up. This is for the model's smoothed ground, so a top in cloud can get less, and one above the cloud more."],
  rain: ["Rain", d => Math.round(d.rain), d => ramp(d.rain / 30), "Rain or melted snow over 24 hours, in mm. Good needs under 15, and more than 25 is a Write-off."],
  conf: ["Confidence", (d, c) => c ? c.word[0] : "–", (d, c) => ramp(c ? (c.agree - .4) / .6 : 0), "H high, M medium, L low. This is how sure the forecasts are, taken together, whether the day is good or not."],
  snow: ["Snow lying", d => d.snow.depth, d => ramp(Math.sqrt(d.snow.depth / 60)), "Estimated depth on the summit in cm, before drifting."],
  wind: ["Steady wind", d => d.wind, d => ramp(d.wind / 55, ORANGES), "Strongest steady wind at the summit in the best six hours, in mph. Good needs under 30."],
  gust: ["Gusts", d => d.gust, d => ramp(d.gust / 80, ORANGES), "Strongest gust at the summit in the best six hours, in mph. Good needs under 50."],
  temp: ["Feels like", d => d.feels_min, d => ramp((8 - d.feels_min) / 28), "Coldest wind chill on the summit in daylight, in °C."]
};
function drawShortMap() {
  const { groups, hills } = hillsNow(), many = !!LISTS[S.tab];
  makeMap("smap", UK);
  if (maps.smap.shows !== S.tab) {
    maps.smap.shows = S.tab; maps.smap.fitBounds(many ? SCOTLAND : UK, { animate: false });
    maps.smap.off("zoomend").on("zoomend", () => { if (LISTS[S.tab] && maps.smap.dots !== maps.smap.getZoom() < 8) drawShortMap(); });
  }
  const dots = maps.smap.dots = many && maps.smap.getZoom() < 8;       // hundreds of hills: plain dots until zoomed in
  seg("smetric", Object.entries(SM).map(([k, v]) => [k, v[0]]), S.smetric, v => { S.smetric = v; drawShortMap(); });
  const lay = layers.smap.clearLayers(), [, text, colour, note] = SM[S.smetric];
  for (const r of groups) for (const s of r.summits) {
    const h = hills[s.id], d = h.days[S.sday], c = confidence(s.id, S.sday);
    pin(lay, s.lat, s.lon, {
      size: dots ? 13 : 24, bg: colour(d, c), text: dots ? "" : text(d, c), sel: s.id === S.hill, label: s.name, z: d.tier * 100, arrow: dots ? null : (h.dir[S.sday * 24 + 12] + 180) % 360,
      tip: `${s.name} (${s.height} m): ${TIERS[d.tier]}\n${d.summary}\nSnow lying: ${snowText(d.snow)}${c ? `\nConfidence: ${c.word.toLowerCase()}` : ""}`
    }, () => { chooseHill(s.id); drawShort(); });
  }
  $("slegend").innerHTML = (S.smetric === "tier" ? tierLegend(!dots) : `<p class="sub">${note}${dots ? "" : " Arrows point the way the wind is blowing at midday."}</p>`) + (dots ? `<p class="sub">Zoom in to see the figures and wind arrows.</p>` : "");
}

function cloudSection(canvas, hill, height) {            // time-height cloud picture, interpolated between levels
  const { z, cloud } = hill.profile, nT = z[0].length, nD = hill.days.length, dpr = devicePixelRatio || 1;
  const W = canvas.parentNode.clientWidth - 36, H = 210, top = 2200, B = 22, L = 46, PW = W - L - 4, PH = H - B;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
  const g = canvas.getContext("2d"), X = h => L + h / (24 * nD) * PW, Y = m => PH * (1 - m / top), step = 3;
  const clock = s => +s.slice(0, 2) + +s.slice(3) / 60, cloudRGB = css("--cloud");
  g.scale(dpr, dpr); g.fillStyle = css("--sky"); g.fillRect(L, 0, PW, PH);
  for (let px = 0; px < PW; px += step) {
    const t = Math.min(nT - 1.001, px / PW * nT), i = Math.floor(t), f = t - i, at = (a, l) => a[l][i] * (1 - f) + a[l][i + 1] * f;
    for (let py = 0; py < PH; py += step) {
      const m = top * (1 - py / PH); let c = at(cloud, 0);
      for (let l = 0; l < z.length - 1; l++) {
        const a = at(z, l), b = at(z, l + 1);
        if (m >= a && m <= b) { c = at(cloud, l) + (at(cloud, l + 1) - at(cloud, l)) * (m - a) / (b - a); break; }
      }
      if (c > 3) { g.fillStyle = `rgba(${cloudRGB},${(c / 100 * .85).toFixed(2)})`; g.fillRect(L + px, py, step, Math.min(step, PH - py)); }
    }
  }
  g.font = "11px system-ui"; g.fillStyle = css("--ink2"); g.textAlign = "right";
  for (const m of [0, 500, 1000, 1500, 2000]) g.fillText(m + " m", L - 5, Math.max(9, Y(m) + (m ? 3 : -1)));
  g.textAlign = "center";
  hill.days.forEach((d, i) => {
    g.fillStyle = css("--ink2"); g.fillText(dayShort(d.date), X(i * 24 + 12), H - 6);
    g.fillStyle = css("--ink");
    g.fillRect(X(i * 24), PH - 4, X(clock(d.sunrise)) - X(0), 4);
    g.fillRect(X(i * 24 + clock(d.sunset)), PH - 4, X(24 - clock(d.sunset)) - X(0), 4);
  });
  const limit = D.short.in_cloud, sy = Y(height);          // strip along the summit: solid where we count it as in cloud
  hill.cloud.forEach((c, i) => { if (c >= limit) { g.fillStyle = css("--ink"); g.fillRect(X(i), sy - 5, X(1) - X(0) + .5, 10); } });
  g.strokeStyle = css("--t0"); g.lineWidth = 2; g.beginPath(); g.moveTo(L, Y(height)); g.lineTo(L + PW, Y(height)); g.stroke();
  g.strokeStyle = css("--ink"); g.lineWidth = 1.5; g.strokeRect(X(S.sday * 24) + 1, 1, X(24) - X(0) - 2, PH - 2);
}

const span = (a, b) => a === b ? a : `${a} to ${b}`;
function drawHill() {
  const { groups, hills } = hillsNow(), s = groups.flatMap(r => r.summits).find(x => x.id === S.hill), h = hills[S.hill], d = h.days[S.sday], c = d.camp, snow = d.snow, conf = confidence(S.hill, S.sday);
  const camp = { good: "Fine for a high camp", sheltered: `High camp only on the sheltered ${c.lee} side`, avoid: "Not a night to camp high" }[c.verdict];
  $("hill").innerHTML = `<div class="cardhead"><h2>${s.name}, ${s.height} m</h2><select id="pick" aria-label="Choose a hill">${groups.map(r => `<optgroup label="${esc(r.name)}">${r.summits.map(x => `<option value="${x.id}" ${x.id === S.hill ? "selected" : ""}>${x.name}</option>`).join("")}</optgroup>`).join("")}</select></div>
    <div class="hdays">${h.days.map((x, i) => `<button data-i="${i}" aria-pressed="${i === S.sday}" aria-label="${dayLong(x.date)}: ${TIERS[x.tier]}">${dayShort(x.date)}<br><span class="tier" style="${badge(x.tier)}">${LETTER[x.tier]}</span><br>${x.gust} mph</button>`).join("")}</div>
    <p><span class="pill" style="${badge(d.tier)}">${TIERS[d.tier]}</span> ${d.summary}</p>
    <div class="facts"><div><b>${Math.round(d.clear * 100)}%</b><span>of the best six hours likely to have a clear top</span></div><div><b>${d.sun_h} h</b><span>of sunshine, ${pct(d.sun)} of daylight${d.clear >= .5 && d.sun < .1 && d.sky >= 80 ? ". The cloud is above the top" : ""}</span></div><div><b>${d.wind} mph</b><span>steady wind in the best six hours, likely range ${d.wind_range.join(" to ")}</span></div><div><b>${d.gust} mph</b><span>strongest gust in the best six hours, likely range ${d.gust_range.join(" to ")}${d.gust_day >= d.gust + 8 ? `. Up to ${d.gust_day} at other times of day` : ""}</span></div><div><b>${d.rain} mm</b><span>rain or melted snow in 24 hours${d.rain_range[0] === d.rain_range[1] ? "" : `, likely range ${d.rain_range.join(" to ")}`}</span></div><div><b>${span(d.temp_min, d.temp_max)}°C</b><span>at the summit in daylight</span></div>
      <div><b>${d.feels_min}°C</b><span>coldest with wind chill</span></div><div><b>${span(...d.freeze.map(x => Math.round(x / 50) * 50))} m</b><span>freezing level</span></div>
      <div><b>${snow.depth < 1 ? "None" : snow.depth < 5 ? "Patchy" : `About ${snow.depth} cm`}</b><span>snow lying on top${snow.line == null ? "" : snow.line ? `, and above about ${snow.line} m` : ", and down to sea level"}${snow.new < .5 ? "" : `. ${Math.round(snow.new)} cm fresh in 24 hours`}</span></div></div>
    ${conf ? `<div class="conf"><h3>Confidence: ${conf.word.toLowerCase()}</h3>
      <div class="stack" role="img" aria-label="Chance of each rating">${[3, 2, 1, 0].map(t => conf.t[t] >= .005 ? `<span style="flex:${conf.t[t]};${badge(t)}" ${tip(`${TIERS[t]}: ${pct(conf.t[t])} chance`)}>${conf.t[t] >= .12 ? pct(conf.t[t]) : ""}</span>` : "").join("")}<i></i></div>
      <p class="sub">The chance of each rating, best on the left. The overall rating is wherever the halfway mark falls. ${pct(conf.good)} chance of Good or better.
      ${d.detailed_share === 1 ? "The 51 coarser runs weren't available for this update, so this rests on the detailed forecast alone, and real confidence is lower than shown." : `The detailed forecast alone says ${RATINGS[d.detailed.tier]} (steady wind ${d.detailed.wind} mph, gusts ${d.detailed.gust} mph, top clear ${pct(d.detailed.clear)}). It carries ${pct(d.detailed_share)} of the weight on this day, and the 51 coarser runs carry the rest.`}</p></div>` : ""}
    <p><strong>Camping that night:</strong> ${camp}. Gusts to ${c.gust} mph from the ${c.wind_from}, ${c.rain} mm of rain.</p>
    <p class="sub">Daylight ${d.sunrise} to ${d.sunset}. ${d.temp_min <= 0 ? "Freezing on top, so expect ice or snow underfoot. " : ""}Snow depth is our own estimate and ignores drifting.</p>
    <h3>Cloud from sea level to 2,200 m</h3><p class="sub">This picture and the charts below show the detailed forecast only, so they can look better or worse than the overall rating.</p><canvas id="sect" role="img" aria-label="Cloud cover by height and time. The red line is the summit."></canvas><p class="sub">The greyer it is, the more cloud. The red line is the summit, and it thickens to black in the hours when the top is more likely in cloud than not. The bar along the bottom marks night.</p>
    <div class="charts"><div><h3>Summit wind (mph)</h3><div id="h1"></div></div><div><h3>Rain or melted snow (mm an hour)</h3><div id="h2"></div></div>
      <div><h3>Summit temperature and wind chill (°C)</h3><div id="h3"></div></div><div><h3>Freezing level (m)</h3><div id="h4"></div></div></div>
    <p class="sub">In the wind chart, the solid line is gusts, the dashed line is steady wind and the shading marks the best six hours. In the temperature chart, the solid line is air temperature and the dashed line is wind chill.</p>
    <details><summary>Hour by hour</summary><div class="scroll"><table class="hours"><thead><tr><th>Time</th><th>Chance top is clear</th><th>Temp</th><th>Feels</th><th>Wind</th><th>Gusts</th><th>From</th><th>Rain</th></tr></thead><tbody id="hours"></tbody></table></div></details>`;
  $("pick").onchange = e => { chooseHill(e.target.value); drawShort(); };
  document.querySelector(".hdays").onclick = e => { const b = e.target.closest("button"); if (b) { S.sday = +b.dataset.i; drawShort(); } };
  cloudSection($("sect"), h, s.height);
  const cut = x => x.slice(S.sday * 24, S.sday * 24 + 24), gust = cut(h.gust), wind = cut(h.wind), cloud = cut(h.cloud), rain = cut(h.rain);
  const hh = gust.map((_, i) => String(i).padStart(2, "0") + ":00");
  lineChart($("h1"), { labels: hh, line: gust, line2: wind, shade: [d.best.from, d.best.to], max: 100, refs: [{ v: 50, l: "gusts: 50 for Good" }], tips: gust.map((v, i) => `${hh[i]}: gusts ${v} mph, steady wind ${wind[i]} mph\nChance the top is clear: ${pct(clearChance(cloud[i]))}`) });
  const temp = cut(h.temp), feels = cut(h.feels), fl = cut(h.freeze), dir = cut(h.dir), lo = Math.min(-10, Math.floor(Math.min(...feels) / 10) * 10), top = Math.max(10, Math.ceil(Math.max(...temp) / 10) * 10);
  lineChart($("h3"), { labels: hh, line: temp, line2: feels, min: lo, max: top, refs: [{ v: 0, l: "" }], tips: temp.map((v, i) => `${hh[i]}: ${v}°C, feels like ${feels[i]}°C`) });
  lineChart($("h4"), { labels: hh, line: fl, max: Math.max(2000, Math.ceil(Math.max(...fl) / 1000) * 1000), refs: [{ v: s.height, l: "summit" }], tips: fl.map((v, i) => `${hh[i]}: ${v} m`) });
  $("hours").innerHTML = hh.map((t, i) => `<tr><td>${t}</td><td>${pct(clearChance(cloud[i]))}</td><td>${temp[i]}°C</td><td>${feels[i]}°C</td><td>${wind[i]} mph</td><td>${gust[i]} mph</td><td>${["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(dir[i] / 45) % 8]}</td><td>${rain[i]} mm</td></tr>`).join("");
  barChart($("h2"), { labels: hh, values: rain, max: Math.max(4, Math.ceil(Math.max(...rain))), tips: rain.map((v, i) => `${hh[i]}: ${v} mm`) });
}
function drawRanking() {                                 // every hill in the list on the chosen day, best first
  const { groups, hills } = hillsNow(), typed = ($("find")?.value || "").trim().toLowerCase(), plain = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2019`]/g, "'").toLowerCase();
  const all = groups.flatMap(g => g.summits.map(s => ({ s, area: g.name, d: hills[s.id].days[S.sday], c: confidence(s.id, S.sday) })))
    .sort((a, b) => b.d.tier - a.d.tier || b.c.good - a.c.good || b.d.clear - a.d.clear || a.d.gust - b.d.gust);
  const found = typed ? all.filter(x => plain(x.s.name + " " + x.area).includes(plain(typed))) : all, rows = typed || S.allHills ? found : found.slice(0, 15);
  $("rankTitle").textContent = `${LISTS[S.tab]} on ${dayLong(all[0].d.date)}, best first`;
  $("rankSub").textContent = `${[3, 2, 1, 0].map(t => `${all.filter(x => x.d.tier === t).length} ${TIERS[t]}`).join(", ")}, out of ${all.length}. Choose one for detail.`;
  $("rank").innerHTML = rows.length ? `<table class="hours rank"><thead><tr><th>Hill</th><th>Rating</th><th>Good or better</th><th>Clear top</th><th>Gusts</th></tr></thead><tbody>${rows.map(x => `<tr class="${x.s.id === S.hill ? "sel" : ""}"><td><button data-id="${x.s.id}">${esc(x.s.name)}</button><small>${x.s.height} m, ${esc(x.area)}</small></td><td><span class="tier" style="${badge(x.d.tier)}" ${tip(`${TIERS[x.d.tier]}. ${x.d.summary}`)}>${LETTER[x.d.tier]}</span></td><td>${pct(x.c.good)}</td><td>${pct(x.d.clear)}</td><td>${x.d.gust} mph</td></tr>`).join("")}</tbody></table>` : `<p class="sub">No hill or area matches that.</p>`;
  $("rank").onclick = e => { const b = e.target.closest("button"); if (b) { chooseHill(b.dataset.id); drawShort(); if (innerWidth <= 900) $("hill").scrollIntoView(); } };
  $("rankAll").hidden = !!typed || found.length <= 15; $("rankAll").textContent = S.allHills ? "Show the best 15 only" : `Show all ${all.length}`;
  $("rankAll").onclick = () => { S.allHills = !S.allHills; drawRanking(); };
  $("find").oninput = drawRanking;
}
function drawList() {                                     // a Munros or Corbetts tab: its data is large, so fetch it on first use
  const tab = S.tab, note = $("listNote");
  $("short").classList.toggle("waiting", !D[tab]); note.hidden = !!D[tab];
  if (!D[tab]) {
    note.textContent = `Loading the ${LISTS[tab]}…`;
    getData(tab).then(x => { D[tab] = x; if (S.tab === tab) drawList(); }).catch(() => { if (S.tab === tab) note.textContent = `The ${LISTS[tab]} didn't load. Check your connection, then choose the tab again.`; });
    return;
  }
  const first = Object.values(D[tab].hills)[0].days[0].date, main = D.short.hills["278"].days[0].date;
  if (first !== main) { note.hidden = false; note.textContent = `These hills are from an older update than the rest of the app: ${dayLong(first)}. The latest one didn't finish.`; }
  const known = id => id && D[tab].hills[id];
  if (!known(HILL[tab])) HILL[tab] = D[tab].areas.flatMap(a => a.summits).reduce((a, b) => b.height > a.height ? b : a).id;
  drawShort();
}
function drawShort() {
  S.hill = HILL[S.tab];
  const many = !!LISTS[S.tab]; $("ranking").hidden = !many;
  document.querySelectorAll(".onlyLists").forEach(x => { x.hidden = !many; });
  if (many) drawRanking(); else { $("listNote").hidden = true; $("short").classList.remove("waiting"); }
  seg("sdays", hillsNow().hills[S.hill].days.map((d, i) => [i, dayShort(d.date)]), S.sday, v => { S.sday = +v; drawShort(); });
  drawShortMap(); drawHill();
}

// ---------- valleys ----------
const WX = (() => {                                      // one small picture per kind of day, in the order of D.valleys.kinds
  const sun = (x, y, r) => `<g stroke="#e8a410" stroke-width="1.8" stroke-linecap="round"><circle cx="${x}" cy="${y}" r="${r}" fill="#f6c94c"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} ${x} ${y})" d="M${x} ${y - r - 2.2}v-2"/>`).join("")}</g>`;
  const cloud = (dy, c) => `<path transform="translate(0 ${dy})" fill="${c}" stroke="#66727d" stroke-width="1.2" d="M7 20a4.5 4.5 0 0 1 .6-9 6 6 0 0 1 11.5 1.3A4 4 0 0 1 19 20z"/>`;
  const drops = xs => xs.map(x => `<path d="M${x} 20.5l-1.6 4" stroke="#2370cd" stroke-width="2.2" stroke-linecap="round"/>`).join("");
  return [sun(14, 14, 5.5), sun(18, 10, 4) + cloud(2.5, "#fff"), cloud(-1, "#c3ccd4"), sun(18, 8.5, 3.6) + cloud(-1, "#fff") + drops([11, 16]), cloud(-2, "#c3ccd4") + drops([11, 16]), cloud(-2, "#8d99a5") + drops([8.5, 13.5, 18.5])]
    .map(x => `<svg class="wx" viewBox="0 0 28 28" aria-hidden="true">${x}</svg>`);
})();
const mm = v => v < .1 ? "0 mm" : `${v < 10 ? +v.toFixed(1) : Math.round(v)} mm`;
const VM = {                                             // [label, text on pin, colour, note, value to average over an area]
  kind: ["Overview", d => WX[d.kind], () => css("--card"), ""],
  sun: ["Sunshine", d => Math.round(d.sun * 100), v => ramp(v / .8, GOLDS), "Sunshine as a share of daylight, in %.", d => d.sun, v => Math.round(v * 100)],
  rain: ["Rain", d => Math.round(d.rain), v => ramp(Math.sqrt(v / 20)), "Rain during daylight, in mm. Under 1 mm counts as a dry day.", d => d.rain, v => v < 1 && v >= .1 ? "<1" : Math.round(v)],
  dry: ["Chance of a dry day", d => Math.round(d.dry * 100), v => ramp(v), "Chance of under 1 mm of rain during daylight, in %.", d => d.dry, v => Math.round(v * 100)],
  temp: ["Temperature", d => d.temp_max, v => ramp((v + 2) / 27, ORANGES), "Highest temperature of the day, in °C.", d => d.temp_max, v => Math.round(v)],
  snow: ["Snow lying", () => "", () => css("--card"), ""]
};
const sure = p => p > .95 ? "Over 95%" : p < .05 ? "Under 5%" : pct(p);      // never certain
const runs = (r, unit) => r ? `. Most of the 51 runs say ${span(...r)} ${unit}` : "";
// Snow lying, by height: each listed hill has an estimate every 100 m, and nearby hills are averaged by distance.
const REACH = 60;                                        // km from a listed hill beyond which nothing is drawn
function snowProfile(lat, lon, day) {                    // depth in cm every 100 m, or null if far from our hills
  const w = D.snow.hills.map(h => [h, 111.2 * Math.hypot(h.lat - lat, (h.lon - lon) * Math.cos(lat * Math.PI / 180))]), near = Math.min(...w.map(x => x[1]));
  if (near > REACH) return null;
  const out = [];
  for (let i = 0; i < 15; i++) {
    let a = 0, b = 0;
    for (const [h, km] of w) if (km < near + 60) { const k = 1 / (km + 5) ** 2, d = h.depth[day]; a += k * d[Math.min(i, d.length - 1)]; b += k; }
    out.push(a / b);
  }
  return out;
}
const depthAt = (p, m) => { const x = Math.max(0, Math.min(13.999, m / D.snow.step)), i = Math.floor(x); return p[i] + (p[i + 1] - p[i]) * (x - i); };
const SNOW = [[40, "#4a1a7a", "over 40 cm"], [15, "#7b3fb0", "15 to 40 cm"], [5, "#a97bd1", "5 to 15 cm"], [0, "#d2b5ea", "patchy, under 5 cm"]];
const snowBand = d => d < D.snow.lying ? null : SNOW.find(b => d >= b[0]);
const terrain = new Map();                               // tile -> heights in metres
function heightsOf(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (!terrain.has(k)) terrain.set(k, new Promise((ok, no) => {
    const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = () => { terrain.delete(k); no(Error("terrain " + k)); };
    im.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const p = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) h[i] = p[4 * i] * 256 + p[4 * i + 1] + p[4 * i + 2] / 256 - 32768;
      ok(h);
    };
    im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`;
  }));
  return terrain.get(k);
}
const SnowLayer = L.GridLayer.extend({                   // each 64 px square is shaded from a finer 256 px terrain tile
  options: { pane: "overlayPane", tileSize: 64, maxNativeZoom: 10, opacity: .85, attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>' },
  createTile(at, done) {
    const c = document.createElement("canvas"), z = at.z, n = 2 ** (z + 2), day = this.options.day; c.width = c.height = 256;
    const ll = (px, py) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * (at.y + py / 256) / n))) * 180 / Math.PI, (at.x + px / 256) / n * 360 - 180];
    const B = 32, P = []; let any = false;
    for (let j = 0; j <= 256 / B; j++) for (let i = 0; i <= 256 / B; i++) { const p = snowProfile(...ll(i * B, j * B), day); P.push(p); any ||= p; }
    if (!any) { setTimeout(() => done(null, c), 0); return c; }
    heightsOf(z + 2, at.x, at.y).then(h => {
      const g = c.getContext("2d"), im = g.createImageData(256, 256), W = 256 / B + 1, shade = SNOW.map(b => rgb(b[1]));
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const m = h[y * 256 + x]; if (m < 2) continue;                                       // sea
        const i = x / B | 0, j = y / B | 0, u = x / B - i, v = y / B - j, q = [P[j * W + i], P[j * W + i + 1], P[(j + 1) * W + i], P[(j + 1) * W + i + 1]], k = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
        let a = 0, b = 0; for (let t = 0; t < 4; t++) if (q[t]) { a += k[t] * depthAt(q[t], m); b += k[t]; }
        const s = b && snowBand(a / b); if (!s) continue;
        const o = 4 * (y * 256 + x), f = shade[SNOW.indexOf(s)]; im.data[o] = f[0]; im.data[o + 1] = f[1]; im.data[o + 2] = f[2]; im.data[o + 3] = 255;
      }
      g.putImageData(im, 0, 0); done(null, c);
    }).catch(e => { $("vlegend").querySelector(".fail")?.removeAttribute("hidden"); done(e, c); });
    return c;
  }
});
const cm = v => v < D.snow.lying ? "none" : v < 5 ? "patchy" : `about ${Math.round(v)} cm`;
function areaSnow(r, day) {                              // typical snow line over an area's hills, and the depth on its snowiest top
  const x = r.summits.map(s => D.short.hills[s.id].days[day].snow), l = x.map(s => s.line ?? 9999).sort((a, b) => a - b);
  return { line: l[l.length - 1 >> 1], low: l[0], depth: Math.max(...x.map(s => s.depth)) };
}
const lineText = a => a.low === 9999 ? "none" : a.line === 9999 ? "highest tops" : a.line ? `${Math.round(a.line / 100) * 100} m` : "all levels";
function drawSnow(on) {
  if (layers.snow) { maps.vmap.removeLayer(layers.snow); layers.snow = null; }
  if (!on) return;
  layers.snow = new SnowLayer({ day: S.vday }).addTo(maps.vmap);
  for (const r of D.meta.regions) for (const s of r.summits) {
    const x = D.short.hills[s.id].days[S.vday].snow, b = snowBand(x.depth);
    pin(layers.vmap, s.lat, s.lon, { size: 22, bg: b ? b[1] : css("--page"), text: x.depth < D.snow.lying ? "0" : x.depth, label: s.name, tip: `${s.name} (${s.height} m)\nSnow on top: ${cm(x.depth)}${x.line == null ? "" : `\nLying above about ${x.line} m`}` },
      () => { S.place = D.valleys.places.find(p => p.region === r.id).id; drawValleys(); });
  }
  $("vlegend").innerHTML = `<div class="legend">${SNOW.slice().reverse().map(b => `<span><i style="background:${b[1]}"></i>${b[2]}</span>`).join("")}</div>
    <p class="sub">Estimated snow lying at midday. Numbers are the depth on each summit in cm. Zoom in to see individual hills. Nothing is drawn more than ${REACH} km from our hills.</p><p class="sub fail" hidden>Some of the terrain didn't load, so parts of the map may be missing. Check your connection.</p>`;
}
const valleyWords = d => `${D.valleys.kinds[d.kind]}: ${d.sun_h} h of sun, ${mm(d.rain)} of daytime rain`;
const kindOf = (sun, rain) => rain >= 5 ? 5 : rain >= 1 ? (sun >= .25 ? 3 : 4) : sun >= .5 ? 0 : sun >= .25 ? 1 : 2;      // as valleys.py, for area averages
function drawValleys() {
  const V = D.valleys;
  if (!V) { $("vhead").textContent = "The valley forecast isn't available yet."; return; }
  const P = V.places, days = P[0].days.map(d => d.date), avg = (r, i, f) => mean(P.filter(p => p.region === r).map(p => f(p.days[i])));
  S.place ??= P.find(p => p.region === S.region).id;
  const here = P.find(p => p.id === S.place), all = D.meta.regions.flatMap(r => days.map((date, i) => ({ r, date, sun: avg(r.id, i, d => d.sun), rain: avg(r.id, i, d => d.rain) })));
  const dry = all.filter(x => x.rain < 1).sort((a, b) => b.sun - a.sun)[0], best = dry || all.sort((a, b) => a.rain - b.rain)[0];
  $("vhead").innerHTML = `${dry ? "The sunniest dry day" : "No area has a dry day. The least wet"} is in <strong>${best.r.name}</strong> on ${dayLong(best.date)}: sunshine for ${pct(best.sun)} of daylight and ${mm(best.rain)} of daytime rain.<small>For towns and villages below the hills. The tops are usually wetter, windier and colder.</small>`;
  seg("vdays", days.map((d, i) => [i, dayShort(d)]), S.vday, v => { S.vday = +v; drawValleys(); });
  seg("vmetric", Object.entries(VM).filter(([k]) => k !== "snow" || D.snow).map(([k, v]) => [k, v[0]]), S.vmetric, v => { S.vmetric = v; drawValleys(); });
  const [name, text, colour, note, value, show] = VM[S.vmetric];
  makeMap("vmap", UK);
  const lay = layers.vmap.clearLayers(), snowy = S.vmetric === "snow";
  if (!snowy) for (const p of P) {
    const d = p.days[S.vday];
    pin(lay, p.lat, p.lon, { size: S.vmetric === "kind" ? 30 : 26, bg: colour(value?.(d)), text: text(d), sel: p.id === S.place, label: p.name, tip: `${p.name} (${p.height} m)\n${valleyWords(d)}\n${sure(d.dry)} chance of a dry day\n${span(d.temp_min, d.temp_max)}°C` }, () => { S.place = p.id; drawValleys(); });
  }
  $("vlegend").innerHTML = value ? `<p class="sub">${note}</p>` : `<div class="legend">${V.kinds.map((k, i) => `<span>${WX[i]}${k}</span>`).join("")}</div>`;
  drawSnow(snowy);
  $("vgridSub").textContent = snowy ? "Typical height above which snow is lying on the area's hills. Choose one for detail." : "Average of the places in each area. Choose one for detail.";
  $("vgridTitle").textContent = snowy ? "Snow line by area" : value ? `${name} by area` : "Every area, next 6 days";
  const f = value || (d => d.kind);
  heat($("vgrid"), {
    cols: days.map(d => ({ l: fmt(d, { weekday: "short" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })), sel: here.region, on: S.vday,
    rows: D.meta.regions.map(r => ({ id: r.id, l: shortName(r), v: days.map((_, i) => avg(r.id, i, f)) })),
    cell: (v, r, i) => {
      if (snowy) { const a = areaSnow(region(r.id), i); return { bg: (snowBand(a.depth) || [0, css("--page")])[1], t: lineText(a), tip: `${r.l}, ${dayShort(days[i])}\nSnow line: ${lineText(a)}\nSnowiest top: ${cm(a.depth)}` }; }
      const s = avg(r.id, i, d => d.sun), w = avg(r.id, i, d => d.rain), k = kindOf(s, w);
      return { bg: value ? colour(v) : css("--page"), t: value ? show(v) : WX[k], tip: `${r.l}, ${dayShort(days[i])}\n${V.kinds[k]}\nSunshine ${pct(s)} of daylight, ${mm(w)} of daytime rain` };
    },
    pick: (r, i) => { S.place = P.find(p => p.region === r).id; if (i != null) S.vday = i; drawValleys(); }
  });
  drawPlace(here);
}
function drawPlace(p) {
  const prof = D.snow && snowProfile(p.lat, p.lon, S.vday), local = prof ? depthAt(prof, p.height) : null, cap = t => t[0].toUpperCase() + t.slice(1);
  const d = p.days[S.vday], clock = h => h > +d.sunset.slice(0, 2) ? "sunset" : String(h).padStart(2, "0") + ":00";
  const when = d.rain < 1 && !(d.rain_range?.[1] >= 1) ? "" : d.dry_spell ? ` The longest dry stretch looks like ${clock(d.dry_spell[0])} to ${clock(d.dry_spell[1])}.` : " No dry stretch of two hours or more in daylight.";
  $("vplace").innerHTML = `<div class="cardhead"><h2>${p.name}, ${p.height} m</h2><select id="vpick" aria-label="Choose a place">${D.meta.regions.map(r => `<optgroup label="${esc(r.name)}">${D.valleys.places.filter(x => x.region === r.id).map(x => `<option value="${x.id}" ${x.id === p.id ? "selected" : ""}>${x.name}</option>`).join("")}</optgroup>`).join("")}</select></div>
    <div class="hdays">${p.days.map((x, i) => `<button data-i="${i}" aria-pressed="${i === S.vday}" aria-label="${dayLong(x.date)}: ${D.valleys.kinds[x.kind]}">${dayShort(x.date)}<br>${WX[x.kind]}<br>${mm(x.rain)}</button>`).join("")}</div>
    <p><strong>${D.valleys.kinds[d.kind]}.</strong>${when}${d.snow >= 1 ? ` Snow possible, about ${Math.round(d.snow)} cm.` : ""}${d.thunder ? " Thunder risk." : ""}</p>
    <div class="facts"><div><b>${d.sun_h} h</b><span>of sunshine, ${pct(d.sun)} of daylight${runs(d.sun_range, "h")}</span></div><div><b>${mm(d.rain)}</b><span>of rain in daylight${runs(d.rain_range, "mm")}. ${mm(d.rain24)} over 24 hours</span></div><div><b>${sure(d.dry)}</b><span>chance of a dry day</span></div>
      <div><b>${span(d.temp_min, d.temp_max)}°C</b><span>over 24 hours</span></div><div><b>${d.wind} mph</b><span>strongest steady wind in daylight, gusts to ${d.gust}</span></div>${local == null ? "" : `<div><b>${cap(cm(local))}</b><span>snow lying in the valley, estimated</span></div>`}</div>
    <div class="charts"><div><h3>Rain (mm an hour)</h3><div id="v1"></div></div><div><h3>Temperature (°C)</h3><div id="v2"></div></div></div>
    <p class="sub">The charts show the detailed forecast only, so they can differ from the combined figures above. Daylight ${d.sunrise} to ${d.sunset}.</p>`;
  $("vpick").onchange = e => { S.place = e.target.value; drawValleys(); };
  $("vplace").querySelector(".hdays").onclick = e => { const b = e.target.closest("button"); if (b) { S.vday = +b.dataset.i; drawValleys(); } };
  const cut = x => x.slice(S.vday * 24, S.vday * 24 + 24), rain = cut(p.rain), temp = cut(p.temp), hh = rain.map((_, i) => String(i).padStart(2, "0") + ":00");
  barChart($("v1"), { labels: hh, values: rain, max: Math.max(4, Math.ceil(Math.max(...rain))), tips: rain.map((v, i) => `${hh[i]}: ${v} mm`) });
  lineChart($("v2"), { labels: hh, line: temp, min: Math.min(0, Math.floor(Math.min(...temp) / 10) * 10), max: Math.max(10, Math.ceil(Math.max(...temp) / 10) * 10), tips: temp.map((v, i) => `${hh[i]}: ${v}°C`) });
}

// ---------- UK weather ----------
const UM = {                                             // [label, value, colour, text, note]
  tier: ["Rating", d => d.tier, tierColour, d => LETTER[d.tier]],
  good: ["Good or better", d => d.tiers[2] + d.tiers[3], v => ramp(v), d => pct(d.tiers[2] + d.tiers[3]), "Chance of a day rated Good or better. Darker is more likely."],
  sun: ["Sunshine", d => d.sun, v => ramp(v / .8, GOLDS), d => pct(d.sun), "Share of daylight with sunshine."],
  rain: ["Rain", d => d.rain, v => ramp(Math.sqrt(v / 15)), d => d.rain < .1 ? "0" : d.rain < 10 ? d.rain.toFixed(1) : Math.round(d.rain), "Rain in daylight, in mm."],
  gust: ["Gusts", d => d.gust, v => ramp((v - 10) / 55, REDS), d => d.gust, "Strongest gust in daylight, in mph."],
  high: ["Temperature", d => d.high, v => diverge((10 - v) / 20), d => d.high + "°", "Highest temperature of the day, in °C."]
};
function drawUK() {
  const U = D.uk, A = D.ukAreas;
  if (!U || !A) { $("uhead").textContent = "The UK forecast isn't available yet."; return; }
  const days = U.dates, [name, value, colour, text, note] = UM[S.umetric], good = d => d ? d.tiers[2] + d.tiers[3] : 0, i = S.uday;
  const pick = a => { S.uarea = a; drawUK(); }, biggest = g => Object.keys(U.areas).filter(a => A.areas[a].group === g).sort((a, b) => U.areas[b].places.length - U.areas[a].places.length)[0];
  const L0 = U.areas.TLI.days, near = argmax(L0.map(good)), all = Object.entries(U.areas), here = all.filter(([, a]) => a.days[i] && a.days[i].tier >= 2).length;
  $("uhead").innerHTML = `London's best day is <strong>${dayLong(days[near])}</strong>, with a chance of Good or better of ${sure(good(L0[near])).toLowerCase()}. On ${dayLong(days[i])}, ${here ? `${here} of ${all.length}` : "none of the"} areas are rated Good or better.<small>For days out at low level. These are not hill ratings.${new Date(D.meta.generated) - new Date(U.generated) > 36e5 * 6 ? ` This tab was last updated on ${dayLong(U.generated)}, as its latest update failed.` : ""}</small>`;
  seg("udays", days.map((d, k) => [k, dayShort(d)]), i, v => { S.uday = +v; drawUK(); });
  seg("umetric", Object.entries(UM).map(([k, v]) => [k, v[0]]), S.umetric, v => { S.umetric = v; drawUK(); });
  makeMap("umap", [[49.9, -7.8], [58.8, 1.8]]);
  const lay = layers.umap.clearLayers();
  for (const [id, a] of all) {
    const d = a.days[i], sel = id === S.uarea;
    if (!d) continue;
    const p = L.polygon(A.areas[id].shape, { color: sel ? css("--ink") : css("--page"), weight: sel ? 2.5 : 1, fillColor: colour(value(d)), fillOpacity: .78 }).addTo(lay).on("click", () => pick(id));
    if (sel) p.bringToFront();
    p.getElement().dataset.tip = `${A.areas[id].name}, ${dayShort(days[i])}\n${ukWords(d)}`;
  }
  layers.umap.eachLayer(p => { if (p.options.weight > 2) p.bringToFront(); });
  $("ulegend").innerHTML = S.umetric === "tier" ? tierLegend(false) : `<p class="sub">${note}</p>`;
  $("ugridTitle").textContent = `${name} by region, next ${days.length} days`;
  heat($("ugrid"), {
    cols: days.map(d => ({ l: fmt(d, { weekday: "short" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })), sel: A.areas[S.uarea].group, on: i,
    rows: Object.entries(U.groups).map(([g, v]) => ({ id: g, l: A.groups[g], v: v.days })),
    cell: (d, r, k) => d ? { bg: colour(value(d)), t: text(d), tip: `${r.l}, ${dayShort(days[k])}\n${ukWords(d)}` } : { bg: css("--page"), t: "", tip: `${r.l}: no data` },
    pick: (g, k) => { if (k != null) S.uday = k; pick(A.areas[S.uarea].group === g ? S.uarea : biggest(g)); }
  });
  drawArea(S.uarea);
}
const ukWords = d => `${TIERS[d.tier]}, ${sure(d.tiers[2] + d.tiers[3])} chance of Good or better\n${D.valleys?.kinds[d.kind] ?? ""}: sunshine ${pct(d.sun)} of daylight, ${mm(d.rain)} of daytime rain\nGusts to ${d.gust} mph, ${span(d.low, d.high)}°C`;
function drawArea(id) {
  const U = D.uk, A = D.ukAreas, a = U.areas[id], i = S.uday, d = a.days[i], [rise, sset, light] = a.light[i], far = i >= U.detailed_days;
  const options = Object.entries(A.groups).map(([g, l]) => `<optgroup label="${esc(l)}">${Object.entries(A.areas).filter(([, x]) => x.group === g).map(([k, x]) => `<option value="${k}" ${k === id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`).join("");
  $("uarea").innerHTML = `<div class="cardhead"><h2>${esc(A.areas[id].name)}</h2><select id="upick" aria-label="Choose an area">${options}</select></div>
    <div class="hdays ten">${a.days.map((x, k) => `<button data-i="${k}" aria-pressed="${k === i}" aria-label="${dayLong(U.dates[k])}: ${x ? TIERS[x.tier] : "no data"}">${dayShort(U.dates[k])}<br>${x ? `<span class="tier" style="${badge(x.tier)}">${LETTER[x.tier]}</span><br>${x.high}°C` : "–"}</button>`).join("")}</div>
    ${!d ? "<p>No forecast for this day.</p>" : `<p><span class="pill" style="${badge(d.tier)}">${TIERS[d.tier]}</span> ${(D.valleys?.kinds[d.kind] ?? "") + "."}${d.thunder ? " Thunder risk." : ""}${far ? " This far ahead, the chances matter more than the rating." : ""}</p>
    <div class="facts"><div><b>${sure(d.tiers[2] + d.tiers[3])}</b><span>chance of Good or better</span></div><div><b>${sure(d.dry)}</b><span>chance of a dry day</span></div><div><b>${(d.sun * light).toFixed(1)} h</b><span>of sunshine, ${pct(d.sun)} of daylight</span></div>
      <div><b>${mm(d.rain)}</b><span>of rain in daylight${runs(d.rain_range, "mm")}</span></div><div><b>${d.gust} mph</b><span>strongest gust in daylight${runs(d.gust_range, "mph")}</span></div><div><b>${span(d.low, d.high)}°C</b><span>over 24 hours</span></div></div>
    ${far || a.places.length < 2 ? "" : `<h3>Within the area</h3><div class="scroll"><table class="hours"><thead><tr><th></th><th>Rating</th><th>Rain</th><th>Gusts</th><th>Temperature</th></tr></thead><tbody>${a.places.map(p => { const x = p.days[i]; return `<tr><td>${esc(p.name)}</td><td>${TIERS[x.tier]}</td><td>${mm(x.rain)}</td><td>${x.gust} mph</td><td>${span(x.low, x.high)}°C</td></tr>`; }).join("")}</tbody></table></div><p class="sub">Places show the detailed forecast only, so they can differ from the combined rating above.</p>`}
    <p class="sub">Forecast for ${a.places.map(p => esc(p.name)).join(", ")}. Daylight ${rise} to ${sset}.</p>`}`;
  $("upick").onchange = e => { S.uarea = e.target.value; drawUK(); };
  $("uarea").querySelector(".hdays").onclick = e => { const b = e.target.closest("button"); if (b) { S.uday = +b.dataset.i; drawUK(); } };
}

// ---------- blocking: patterns ----------
const PT = [                                             // what each pattern looks like and how to spot it
  ["A large high sits over or just north-west of Scotland and steers Atlantic lows around it.", "Red centred on Scotland, with isobars wide apart over Britain.", "This is the one to hope for. It raises the odds of a good day by half or more in most areas, though Skye and the southern isles gain less. It's no guarantee: sinking air traps moisture underneath, so you can get sunshine above a sea of cloud, or days of grey murk with the tops just inside it. In winter, a good day is still less likely than not in most areas."],
  ["The high is over Scandinavia, with lows held out in the Atlantic. Britain is in between, often in a south-easterly wind.", "Red over Norway and Finland, blue west of Ireland.", "The NW Highlands gain the most, because the rest of Scotland shelters them from the south-easterly wind. Elsewhere the odds are close to normal, as Atlantic fronts can stall over us."],
  ["Pressure is high over Greenland, which pushes the jet stream and its storms south of us.", "Red over Greenland and Iceland, blue over the Azores or Biscay.", "Better than its reputation. It usually brings cold air from the north or east, and the western and southern hills do well: Skye, the Lakes and the Southern Uplands all beat their usual winter odds comfortably. The far north gains least."],
  ["High pressure stands in mid-Atlantic, west of Ireland, and air comes down to us from the north-west.", "Red west of Ireland, blue over Scandinavia.", "Cloud and showers blow onto north-west slopes, so the Highlands and Snowdonia do worse than usual. The Cheviots hold up best. If the red drifts east, it can become a high over Britain."],
  ["The default Atlantic winter: deep lows pass near Iceland and the jet stream points at Scotland.", "Blue around Iceland, red over Spain and France.", "The worst pattern for the hills, and worse than usual in every area. In summer, the Highlands lose most and the hills of Wales and the Peak District least."],
  ["Low pressure sits over or just west of Britain.", "Blue centred on Britain or Ireland.", "Unsettled and worse than usual almost everywhere, especially in Wales and the Lakes. Skye and the southern isles hold up best."]];

function contours(f, la, lo, levels, X, Y) {             // isobars by marching squares on a refined grid
  const q = 6, ny = (la.length - 1) * q, nx = (lo.length - 1) * q, cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const at = (j, i) => {
    const y = j / q, x = i / q, b = Math.min(Math.floor(y), la.length - 2), c = Math.min(Math.floor(x), lo.length - 2), cl = (v, n) => Math.max(0, Math.min(n - 1, v));
    const row = r => cr(...[-1, 0, 1, 2].map(k => f[cl(r, la.length)][cl(c + k, lo.length)]), x - c);
    return cr(...[-1, 0, 1, 2].map(k => row(b + k)), y - b);
  };
  const G = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => at(j, i)));
  const px = i => X(lo[0] + (lo[1] - lo[0]) * i / q), py = j => Y(la[0] + (la[1] - la[0]) * j / q);
  const lines = levels.map(v => {
    let p = "";
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [[j, i], [j, i + 1], [j + 1, i + 1], [j + 1, i]], e = [];
      for (let k = 0; k < 4; k++) {
        const [a, b] = [c[k], c[(k + 1) % 4]], A = G[a[0]][a[1]], B = G[b[0]][b[1]];
        if ((A < v) !== (B < v)) { const t = (v - A) / (B - A); e.push([px(a[1] + (b[1] - a[1]) * t), py(a[0] + (b[0] - a[0]) * t)]); }
      }
      for (let k = 0; k + 1 < e.length; k += 2) p += `M${e[k].map(n => n.toFixed(1))}L${e[k + 1].map(n => n.toFixed(1))}`;
    }
    return { v, p };
  });
  const marks = [];
  for (let j = 6; j < ny - 5; j++) for (let i = 6; i < nx - 5; i++) {        // highs and lows: extremes of their neighbourhood
    let hi = true, low = true;
    for (let a = -6; a <= 6 && (hi || low); a++) for (let b = -6; b <= 6; b++) if (a || b) { if (G[j + a]?.[i + b] >= G[j][i]) hi = false; if (G[j + a]?.[i + b] <= G[j][i]) low = false; }
    if (hi || low) marks.push({ t: hi ? "H" : "L", v: Math.round(G[j][i]), x: px(i), y: py(j) });
  }
  return { lines, marks };
}
function weatherPicture(e) {                             // satellite photo with that day's isobars
  const [s, w, n, x] = D.patterns.box, W = 700, H = W * (n - s) / (x - w) / .6, X = v => (v - w) / (x - w) * W, Y = v => (n - v) / (n - s) * H;
  const c = contours(e.mslp, D.patterns.lats, D.patterns.lons, Array.from({ length: 26 }, (_, i) => 952 + 4 * i), X, Y);
  return `<svg class="photo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Satellite picture and pressure map for ${dayLong(e.day)}"><image href="img/${e.day}.jpg" width="${W}" height="${H}" preserveAspectRatio="none"/>
    ${c.lines.map(l => `<path d="${l.p}"/>`).join("")}${c.marks.filter(m => m.x > 25 && m.x < W - 25 && m.y > 45 && m.y < H - 20).map(m => `<text x="${m.x}" y="${m.y}">${m.t}<tspan x="${m.x}" dy="17">${m.v}</tspan></text>`).join("")}</svg>`;
}

function drawPatterns() {
  const P = D.patterns, b = D.blocking.index, dates = b.dates;
  if (!P || !b.patterns) { $("pcard").hidden = $("pdetail").hidden = $("ptest").hidden = true; return; }
  heat($("pgrid"), {
    cols: dates.map(d => ({ l: fmt(d, { weekday: "narrow" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })), sel: String(S.pattern),
    rows: P.patterns.map((p, k) => ({ id: String(k), l: p.name, v: b.patterns[k] })),
    cell: (v, r, i) => ({ bg: ramp(v ?? 0), t: v >= .2 ? Math.round(v * 100) : "", tip: `${r.l}, ${dayShort(dates[i])}\n${pct(v)} of runs (usually ${pct(P.patterns[+r.id].freq)})` }),
    pick: r => { S.pattern = +r; drawPatterns(); }
  });
  const p = P.patterns[S.pattern], t = PT[S.pattern], half = [9, 10, 11, 0, 1, 2].includes(new Date().getUTCMonth()) ? "winter" : "summer";
  const then = p.week_later.map((v, k) => [v, k]).sort((a, c) => c[0] - a[0])[0];
  $("pdetail").innerHTML = `<h2>${p.name}</h2><div class="facts"><div><b>${pct(p.freq)}</b><span>of all days, ${P.years.join(" to ")}</span></div><div><b>${p.days} days</b><span>average length of a spell</span></div><div><b>${pct(p.long)}</b><span>of spells last 5 days or more</span></div><div><b>${P.patterns[then[1]].name}</b><span>most common pattern a week later (${pct(then[0])})</span></div></div>
    <div class="duo"><div><h3>Typical pressure, compared with normal</h3><div id="pmap" class="map small"></div></div><div><p>${t[0]}</p><p><strong>What to look for:</strong> ${t[1]}</p><p><strong>For the hills:</strong> ${t[2]}</p></div></div>
    <h3>Share of good hill days, by area</h3><p class="sub">Blue means better than usual for that half of the year, red means worse. The two right-hand columns are the real spells pictured below.</p><div id="pgood" class="scroll"></div>
    <h3>Past examples</h3><div class="duo">${p.examples.map(e => `<figure>${weatherPicture(e)}<figcaption><strong>${dm(e.start)} to ${fmt(e.end, { day: "numeric", month: "long", year: "numeric" })}</strong> (${e.days} days). Pictured on ${dm(e.day)}. ${outcome(e)}</figcaption></figure>`).join("")}</div>
    <p class="sub">White lines are isobars every 4 hPa. Black areas have no picture, because of winter darkness or a gap between satellite passes. Pictures: NASA MODIS Terra.</p>`;
  maps.pmap?.remove(); delete maps.pmap; makeMap("pmap", [[47, -50], [64, 30]]);
  paint("pmap", P.lats, P.lons, p.anom, 14);
  const U = P.usual, ex = p.examples, col = ["Usual, Oct–Mar", "This pattern", "Usual, Apr–Sep", "This pattern", ...ex.map(e => fmt(e.start, { month: "short", year: "numeric" }))];
  heat($("pgood"), {
    cols: col.map((l, i) => ({ l, we: i % 2 === 1 && i < 4 })),
    rows: D.meta.regions.filter(r => r.id in U.winter).map(r => ({ id: r.id, l: shortName(r), v: [U.winter[r.id], p.good.winter[r.id], U.summer[r.id], p.good.summer[r.id], ...ex.map(e => e.good[r.id])] })),
    cell: (v, r, i) => {
      const u = i < 4 ? [U.winter, U.summer][i >> 1][r.id] : U[half2(ex[i - 4].start)][r.id], ref = i === 0 || i === 2;
      return { bg: ref ? diverge(0) : diverge((v - u) / .35), t: Math.round(v * 100) + "%", tip: `${r.l}: ${col[i]}\n${pct(v)} good days${ref ? "" : `, against ${pct(u)} usually`}` };
    }
  });
  drawTest();
}
const half2 = d => [9, 10, 11, 0, 1, 2].includes(dt(d).getUTCMonth()) ? "winter" : "summer";
function outcome(e) {
  const u = D.patterns.usual[half2(e.start)], a = Object.entries(e.good), m = a.reduce((s, x) => s + x[1], 0) / a.length, n = a.reduce((s, x) => s + u[x[0]], 0) / a.length;
  const best = a.slice().sort((x, y) => y[1] - x[1])[0], worst = a.slice().sort((x, y) => x[1] - y[1])[0], nm = id => shortName(region(id));
  return `Across all areas, ${pct(m)} of days were good, against ${pct(n)} usually. Best: ${nm(best[0])} (${pct(best[1])}). Worst: ${nm(worst[0])} (${pct(worst[1])}).`;
}
function drawTest() {
  const T = D.patterns.test, lab = T.lead.map(d => d + " days"), six = T.lead.indexOf(8), h = T.high[six];
  lineChart($("t1"), { labels: lab, line: T.hit.map(v => v * 100), max: 100, unit: "%", h: 190, refs: [{ v: Math.max(...D.patterns.patterns.map(p => p.freq)) * 100, l: "always guessing the commonest" }], tips: T.hit.map((v, i) => `${lab[i]} ahead: right ${pct(v)} of the time\n${T.n[i]} forecasts`) });
  $("trel").innerHTML = `<table class="hours"><thead><tr><th>Forecast chance</th>${T.reliability.map(r => `<th>${pct(r.said)}</th>`).join("")}</tr></thead><tbody><tr><td>How often it happened</td>${T.reliability.map(r => `<td>${pct(r.happened)}</td>`).join("")}</tr></tbody></table>`;
  $("ttext").innerHTML = `When at least half the runs showed a high over Britain 8 days ahead, it arrived ${pct(h.came)} of the time, and ${pct(h.good)} of hill days were good, against ${pct(h.usual)} usually (${h.n} forecasts).`;
}

// ---------- blocking: fine spells ----------
const times = (p, u) => { const r = p / Math.max(u, .01); return r >= 1.95 ? `${r.toFixed(r < 3 ? 1 : 0)}× the usual` : r >= 1.4 ? "better than usual" : r > .7 ? "about the usual" : r > .4 ? "worse than usual" : "far below the usual"; };
const trust = l => l <= 4 ? "Useful" : l <= 8 ? "Fair" : l <= 13 ? "Weak" : "None yet";
function drawSpells() {
  const P = D.spells, W = D.blocking.spells;
  if (!P || !W) { $("fwatch").hidden = $("fpattern").hidden = $("ftest").hidden = $("fexamples").hidden = true; return; }
  const keys = Object.keys(P.areas), A = P.areas[S.spell] ?? P.areas[S.spell = keys[0]];
  // 1. the next four weeks
  $("fgrid").innerHTML = `<table class="watch"><thead><tr><th></th>${W.weeks.map(w => `<th>${dm(w.start)} to ${dm(w.end)}<small>${w.lead ? `starts in ${w.lead} day${w.lead > 1 ? "s" : ""}` : "starts today"}</small></th>`).join("")}</tr></thead><tbody>
    ${keys.map(k => `<tr><th>${P.areas[k].name}</th>${W.areas[k].map(c => { const bg = ramp(c.p / .6); return `<td style="background:${bg};color:${inkOn(bg)}" class="${c.strong ? "strong" : ""}"><b>${pct(c.p)}</b><span>usually ${pct(c.usual)}</span><span>${c.strong ? "Strong signal" : times(c.p, c.usual)}</span></td>`; }).join("")}</tr>`).join("")}
    <tr class="trust"><th>Forecast skill this far ahead</th>${W.weeks.map(w => `<td>${trust(w.lead)}</td>`).join("")}</tr></tbody></table>`;
  // 2. the pattern
  seg("farea", keys.map(k => [k, P.areas[k].name]), S.spell, v => { S.spell = v; drawSpells(); });
  const st = A.strength, best = st[st.length - 1], T = A.test;
  $("fodds").innerHTML = `<table class="hours"><thead><tr><th>How closely the week matches</th><th>Sunny week</th><th>Usual odds</th><th>Good hill days</th></tr></thead><tbody>
    ${st.slice().reverse().map(r => `<tr><td>${{ "top 1%": "Closest 1% of weeks", "next 4%": "Next 4%", "next 15%": "Next 15%", "next 30%": "Next 30%", "weaker half": "Other half" }[r.share]}</td><td><b>${pct(r.happened)}</b></td><td>${pct(r.usual)}</td><td>${r.good_days} of 7</td></tr>`).join("")}</tbody></table>`;
  $("ftext").innerHTML = `In the ${A.name}, ${pct(A.rate)} of weeks are sunny and dry. They average ${A.good_in} good hill days, against ${A.good_usual} in all weeks. When the pressure map matched this pattern most closely, ${pct(best.happened)} of weeks were sunny and dry.`;
  maps.fmap?.remove(); delete maps.fmap; makeMap("fmap", [[44, -42], [66, 30]]);
  paint("fmap", P.lats, P.lons, A.anom, 10);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  barChart($("fmonth"), { labels: mon, values: A.monthly.map(v => v * 100), max: 40, tips: A.monthly.map((v, i) => `${mon[i]}: ${pct(v)} of weeks`) });
  // 3. how far ahead
  $("ftable").innerHTML = `<table class="hours"><thead><tr><th>Week starts in</th><th>After a strong signal</th><th>Usual odds</th><th>Improvement</th></tr></thead><tbody>
    ${T.map(r => `<tr><td>${r.lead ? r.lead + " days" : "0 days"}</td><td><b>${pct(r.strong.happened)}</b></td><td>${pct(r.strong.usual)}</td><td>${(r.strong.happened / r.strong.usual).toFixed(1)}×</td></tr>`).join("")}</tbody></table>`;
  lineChart($("fskill"), { labels: T.map(r => r.lead + " days"), line: T.map(r => r.strong.happened * 100), line2: T.map(r => r.strong.usual * 100), max: 100, unit: "%", h: 210, tips: T.map(r => `${r.lead} days ahead\nSunny week after a strong signal: ${pct(r.strong.happened)}\nUsual odds: ${pct(r.strong.usual)}\n${r.strong.n} signals in ${r.n} forecasts`) });
  $("frel").innerHTML = `<table class="hours"><thead><tr><th>Forecast chance</th>${A.reliability.map(r => `<th>${pct(r.said)}</th>`).join("")}</tr></thead><tbody><tr><td>How often it happened</td>${A.reliability.map(r => `<td>${pct(r.happened)}</td>`).join("")}</tr></tbody></table>`;
  drawExamples();
}
const EX = {
  best: ["The best: a fortnight of sun", "sun", "Two weeks before, it was unsettled, with low pressure over Scandinavia. The week before, a high began building west of Ireland. Then it settled right over northern Scotland and the North Sea, and stayed."],
  worst: ["The worst: storms Ciara and Dennis", "rain", "Deep lows kept passing near Iceland, with high pressure far to the south near the Azores. That squeezed the isobars over Britain into two weeks of westerly gales. Note the blue where a sunny spell would show red."]
};
function drawExamples() {
  const P = D.spells;
  $("fexbody").innerHTML = P.examples.map((e, n) => {
    const [title, , text] = EX[e.kind], f = e.forecasts;
    return `<h3 class="big">${title}, ${dm(e.start)} to ${fmt(e.end, { day: "numeric", month: "long", year: "numeric" })}</h3><p>${text}</p>
      <div class="quad">${e.maps.map((m, i) => `<figure><div id="ex${n}${i}" class="map tiny"></div><figcaption><strong>${m.label}</strong>, from ${dm(m.start)}</figcaption></figure>`).join("")}</div>
      <h4>${e.kind === "best" ? "Sunshine each day, as a share of daylight" : "Rain each day (mm)"}</h4><div id="exd${n}" class="scroll"></div>
      <h4>On the day</h4><div class="trio">${e.pictures.map(p => `<figure>${weatherPicture(p)}<figcaption>${dayLong(p.day)}</figcaption></figure>`).join("")}</div>
      <h4>Was it forecast?</h4><p class="sub">Chance of a sunny, dry Highland week from ${dm(e.start)}, from the European forecasts issued at the time.</p>
      <div class="scroll"><table class="hours"><thead><tr><th>Days ahead</th>${f.map(x => `<th>${x.lead}</th>`).join("")}</tr></thead><tbody><tr><td>Chance</td>${f.map(x => `<td>${pct(x.p)}</td>`).join("")}</tr><tr><td>Usual</td>${f.map(x => `<td>${pct(x.usual)}</td>`).join("")}</tr></tbody></table></div>`;
  }).join("");
  P.examples.forEach((e, n) => {
    e.maps.forEach((m, i) => {
      const id = `ex${n}${i}`; maps[id]?.remove(); delete maps[id]; makeMap(id, [[42, -38], [68, 26]]);
      paint(id, P.lats, P.lons, m.anom, 25);
      const c = contours(m.mslp, P.lats, P.lons, Array.from({ length: 26 }, (_, k) => 952 + 4 * k), x => x, y => y), rend = L.canvas({ padding: .3 });
      for (const l of c.lines) { const s = [...l.p.matchAll(/M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)/g)].map(q => [[+q[2], +q[1]], [+q[4], +q[3]]]); if (s.length) L.polyline(s, { renderer: rend, color: css("--ink"), weight: 1, opacity: .55, interactive: false }).addTo(layers[id]); }
      for (const k of c.marks) L.marker([k.y, k.x], { interactive: false, icon: L.divIcon({ className: "hl", html: `${k.t}<small>${k.v}</small>`, iconSize: [40, 34] }) }).addTo(layers[id]);
    });
    const sun = e.kind === "best", X = sun ? e.sun : e.rain;
    heat($("exd" + n), {
      cols: e.dates.map((d, i) => ({ l: `${dt(d).getUTCDate()}`, we: i >= 14 })), rows: D.meta.regions.filter(r => X[r.id]).map(r => ({ id: r.id, l: shortName(r), v: X[r.id] })),
      cell: (v, r, i) => ({ bg: sun ? ramp(v / .8, GOLDS) : ramp(v / 30), t: "", tip: `${r.l}, ${dayShort(e.dates[i])}\nSunshine ${pct(e.sun[r.id][i])} of daylight\nRain ${e.rain[r.id][i]} mm\nSummit gusts ${e.gust[r.id][i]} mph\n${e.good[r.id][i] ? "Good hill day" : "Not a good hill day"}` })
    });
  });
}

// ---------- blocking ----------
function drawBlocking() {
  drawSpells(); drawPatterns();
  const b = D.blocking.index, lab = b.dates.map(dayShort), peak = argmax(b.uk), ods = D.outlook.dates;
  const hi = ods.map((_, i) => D.meta.regions.reduce((s, r) => s + (D.outlook.regions[r.id].high[i] ?? 0), 0) / D.meta.regions.length), hp = argmax(hi);
  const pk = D.patterns && b.patterns ? b.patterns.map((a, k) => ({ k, v: mean(a.slice(5, 12)) })).sort((x, y) => y.v - x.v)[0] : null;
  const W = D.blocking.spells, w0 = W ? Object.entries(W.areas).flatMap(([k, a]) => a.map((c, i) => ({ ...c, k, i }))).filter(c => W.weeks[c.i].lead <= 13).sort((x, y) => (y.strong - x.strong) || y.p / y.usual - x.p / x.usual)[0] : null;
  const lead = b.uk[peak] >= .5 ? "A block near the UK is more likely than not" : b.uk[peak] >= .25 ? "Some sign of a block near the UK" : "Little sign of a block near the UK";
  const sp = w0 && D.spells ? `${w0.strong ? "A sunny spell is signalled" : w0.p / w0.usual >= 1.5 ? "There are hints of a sunny spell" : "No sign of a long sunny spell"}. The best odds are ${pct(w0.p)} in ${w0.k === "highlands" ? "the Highlands" : D.spells.areas[w0.k].name}, for the week from ${dayLong(W.weeks[w0.i].start)}, against ${pct(w0.usual)} usually.` : "";
  $("bhead").innerHTML = `${sp || `${lead}.`}<small>${lead}: the chance peaks at ${pct(b.uk[peak])} on ${dayLong(b.dates[peak])}. High pressure over the hills is most likely on ${dayLong(ods[hp])}, at ${pct(hi[hp])}. A block only helps if its high sits close enough to bring settled air.${pk ? ` From ${dm(b.dates[5])} to ${dm(b.dates[11])}, the most likely pattern is <strong>${D.patterns.patterns[pk.k].name}</strong>, at ${pct(pk.v)} on average.` : ""}</small>`;
  lineChart($("buk"), { labels: lab, line: b.uk.map(v => v == null ? null : v * 100), max: 100, unit: "%", h: 190, tips: b.uk.map((v, i) => `${lab[i]}: ${pct(v)}`) });
  lineChart($("bhigh"), { labels: ods.map(dayShort), line: hi.map(v => v * 100), max: 100, unit: "%", h: 190, tips: hi.map((v, i) => `${dayShort(ods[i])}: ${pct(v)}`) });
  const ln = x => x === 0 ? "0°" : Math.abs(x) + (x < 0 ? "°W" : "°E");
  heat($("bhov"), {
    cols: b.lons.map(x => ({ l: ln(x), we: x === 0 || x === -10, })).map((c, i) => ({ ...c, l: c.l + `<br><small>${{ "-40": "Greenland", "-20": "Iceland", "0": "Britain", "20": "Scandinavia" }[b.lons[i]] ?? ""}</small>` })), rows: b.dates.map((d, i) => ({ id: d, l: dayShort(d), v: b.prob.map(p => p[i]) })),
    cell: (v, r, i) => ({ bg: ramp(v ?? 0), t: v >= .3 ? Math.round(v * 100) : "", tip: `${r.l}, ${ln(b.lons[i])}\nBlocked in ${pct(v)} of runs` })
  });
  drawAnomaly();
}
const mean = a => { const v = a.filter(x => x != null); return v.reduce((s, x) => s + x, 0) / v.length; };
function paint(id, lats, lons, A, K) {                   // shade a pressure-anomaly grid on a map, interpolating between points
  const lay = layers[id].clearLayers(), canvas = L.canvas({ padding: .3 }), f = 4, dy = (lats[1] - lats[0]) / f, dx = (lons[1] - lons[0]) / f;
  const colour = v => { const s = v > 0 ? REDS : BLUES; return s[Math.min(s.length - 1, Math.floor(Math.min(1, Math.abs(v) / K) * s.length))]; };
  for (let i = 0; i < (lats.length - 1) * f; i++) for (let j = 0; j < (lons.length - 1) * f; j++) {
    const y = (i + .5) / f, x = (j + .5) / f, a = Math.floor(y), c = Math.floor(x), u = y - a, w = x - c;
    const v = (A[a][c] * (1 - w) + A[a][c + 1] * w) * (1 - u) + (A[a + 1][c] * (1 - w) + A[a + 1][c + 1] * w) * u;
    if (Math.abs(v) < 1) continue;
    L.rectangle([[lats[0] + dy * i, lons[0] + dx * j], [lats[0] + dy * (i + 1), lons[0] + dx * (j + 1)]], { renderer: canvas, stroke: false, fillColor: colour(v), fillOpacity: .6 })
      .bindTooltip(`${v > 0 ? "+" : ""}${v.toFixed(1)} hPa`, { sticky: true }).addTo(lay);
  }
}
function drawAnomaly() {
  const m = D.blocking.maps, K = 12;
  seg("bweeks", m.weeks.map((w, i) => [i, dm(w)]), S.week, v => { S.week = +v; drawAnomaly(); });
  makeMap("bmap", [[49, -56], [63, 36]]);
  paint("bmap", m.lats, m.lons, m.anom[S.week], K);
  $("blegend").innerHTML = `<div class="legend"><span>−${K} hPa</span><span class="ramp" style="width:200px;background:linear-gradient(90deg,${BLUES.slice().reverse().join()},${css("--card")},${REDS.join()})"></span><span>+${K} hPa against normal</span></div>`;
}

// ---------- long range forecaster ----------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const small = p => p == null ? "–" : p < .01 ? "<1" : String(Math.round(p * 100));
const chance = p => p < .01 ? "under 1%" : pct(p);
const span5 = s => `${dm(s)} to ${dm(plus(s, D.far.length - 1))}`;
function drawLongRange() {
  const F = D.far;
  if (!F || !D.farTest) { $("lhead").textContent = "The long range forecast isn't available yet."; return; }
  const uk = F.zones.uk, a = F.alert, k = a.peak, age = Math.round((Date.now() - dt(F.init)) / 864e5);
  S.lday ??= k;
  const zone = Object.entries(F.zones).filter(([z]) => z !== "uk").sort((x, y) => y[1].p[k] - x[1].p[k])[0][1];
  const what = `The best chance is for a block starting around <strong>${dayLong(F.starts[k])}</strong>: ${chance(uk.p[k])} somewhere in the UK, against ${pct(uk.usual[k])} usually at this time of year.`;
  $("lhead").innerHTML = (a.level === "alert" ? `<span class="flag alert">Alert</span> A fine block looks likely. ${what}` : a.level === "watch" ? `<span class="flag watch">Watch</span> There are real signs of a fine block. ${what}`
    : `<span class="flag">No signal</span> No fine block stands out in the next ten days. ${what}`)
    + `<small>${a.level === "none" ? "" : `Most likely in ${zone.name} (${chance(zone.p[k])}). `}From forecasts started on ${dayLong(F.init)}${age > 1 ? `, ${age} days ago` : ""}. This needs real sunshine and several fine days close together, so it's stricter than a Good rating.</small>`;

  const cols = F.starts.map(d => ({ l: fmt(d, { weekday: "short" }) + "<br>" + dm(d), we: weekend(d) }));
  heat($("lzones"), {
    cols, on: S.lday, rows: Object.entries(F.zones).map(([id, z]) => ({ id, l: z.name, v: z.p })),
    cell: (v, r, i) => ({ bg: ramp(v), t: small(v), tip: `${r.l}\nBlock ${span5(F.starts[i])}\nChance ${chance(v)}, usually ${chance(F.zones[r.id].usual[i])}` }),
    pick: (_, i) => { if (i != null) { S.lday = i; drawLongRange(); } }
  });
  const pc = v => v.map(x => x * 100), top = v => Math.min(100, Math.max(20, Math.ceil(Math.max(...v) * 5) * 20));
  lineChart($("lline"), { labels: F.starts.map(dm), line: pc(uk.p), line2: pc(uk.usual), max: top([...uk.p, ...uk.usual]), unit: "%", mark: S.lday, tips: uk.p.map((v, i) => `Block ${span5(F.starts[i])}\nChance ${chance(v)}, usually ${chance(uk.usual[i])}`) });

  makeMap("lmap", UK);
  const lay = layers.lmap.clearLayers();
  $("lmapTitle").textContent = `Block ${span5(F.starts[S.lday])}`;
  for (const r of D.meta.regions) {
    const x = F.regions[r.id], p = x.p[S.lday];
    pin(lay, r.lat, r.lon, { size: 38, bg: ramp(p), text: small(p).replace("<", "&lt;"), sel: r.id === S.region, label: r.name, z: Math.round(p * 100), tip: `${r.name}\nChance ${chance(p)}, usually ${chance(x.usual[S.lday])}` }, () => { S.region = r.id; drawLongRange(); });
  }
  $("llegend").innerHTML = rampLegend("0%", "100% chance", BLUES);
  heat($("lgrid"), {
    cols: F.starts.map(d => ({ l: fmt(d, { weekday: "narrow" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })), sel: S.region, on: S.lday,
    rows: D.meta.regions.map(r => ({ id: r.id, l: shortName(r), v: F.regions[r.id].p })),
    cell: (v, r, i) => ({ bg: ramp(v), t: v >= .1 ? small(v) : "", tip: `${r.l}\nBlock ${span5(F.starts[i])}\nChance ${chance(v)}, usually ${chance(F.regions[r.id].usual[i])}` }),
    pick: (r, i) => { S.region = r; if (i != null) S.lday = i; drawLongRange(); }
  });
  const A = F.regions[S.region], y = A.systems, sys = { ifs: "ECMWF", aifs: "ECMWF's AI model", gefs: "the US ensemble" };
  $("larea").innerHTML = `<h3>${region(S.region).name}, block ${span5(F.starts[S.lday])}</h3><p>Chance <strong>${chance(A.p[S.lday])}</strong>, against ${chance(A.usual[S.lday])} usually. Before correction, ${Object.entries(sys).map(([i, n]) => `${n} says ${chance(y[i][S.lday])}`).join(", ")}.</p>`;

  const H = (D.farHistory || []).slice(-10), every = [...new Set(H.flatMap(h => h.starts))].sort().filter(d => d >= F.init);
  if (H.length < 2) $("lhist").innerHTML = "<p>This will fill in as each day's forecast arrives. So far there is one.</p>";
  else heat($("lhist"), {
    cols: every.map(d => ({ l: fmt(d, { weekday: "narrow" }) + "<br>" + dt(d).getUTCDate(), we: weekend(d) })),
    rows: H.map(h => ({ id: h.init, l: "From " + dm(h.init), v: every.map(d => h.uk[h.starts.indexOf(d)] ?? null) })),
    cell: (v, r, i) => v == null ? { bg: css("--card"), t: "", tip: `${r.l}: too far ahead` } : { bg: ramp(v), t: small(v), tip: `${r.l}\nBlock starting ${dm(every[i])}: ${chance(v)}` }
  });
  drawLongTest();
  barChart($("lmonths"), { labels: MONTHS, values: D.farTest.monthly.map(v => v * 100), max: 80, tips: D.farTest.monthly.map((v, i) => `${MONTHS[i]}: ${pct(v)}`) });
}
function drawLongTest() {
  const T = D.farTest, r = T.rule, sp = T.spells, got = sp.filter(s => s.flag != null), lead = got.map(s => s.flag).sort((a, b) => a - b), m = lead[Math.floor((lead.length - 1) / 2)], early = got.filter(s => s.flag >= 5).length;
  $("ltestsub").textContent = `We replayed ${T.n} forecasts from ${fmt(T.from, { month: "long", year: "numeric" })} to ${fmt(T.to, { month: "long", year: "numeric" })}, ${T.winter_n} of them from October to March, each time hiding the year being tested.`;
  $("lrule").innerHTML = `<div><b>${pct(r.alert.near)}</b><span>of alerts had a fine block starting within two days of the date given (${r.alert.n} alerts, about ${r.alert.separate} separate occasions). A date picked at random: ${pct(r.random.near)}</span></div>
    <div><b>${pct(r.watch.near)}</b><span>of watches did (${r.watch.n} watches, about ${r.watch.separate} occasions)</span></div>
    <div><b>${got.length} of ${sp.length}</b><span>sizeable spells got a watch or an alert before they began</span></div><div><b>${m} days</b><span>typical notice before the spell began, and five days or more for ${early}</span></div>`;
  $("lruletext").innerHTML = `<strong>The lesson:</strong> when it speaks up it's usually right, but firm notice normally comes about ${m} days before the first day, not two weeks. Since spells often run for a week or more, that still leaves time to go. Alerts issued in November to February did as well: ${pct(r.alert.midwinter.near)} were followed by a block within two days of the date given, on about ${r.alert.midwinter.separate} occasions, against ${pct(r.random.midwinter)} for a random date.`;
  const f = k => T.skill.map(x => Math.max(0, x[k]) * 100);
  lineChart($("lskill"), { labels: T.skill.map(x => x.lead), line: f("uk_winter"), line2: f("area_winter"), max: 60, unit: "%", tips: T.skill.map(x => `Block starting ${x.lead ? `in ${x.lead} day${x.lead > 1 ? "s" : ""}` : "the same day"}\nAnywhere in the UK ${pct(x.uk_winter)}\nRight area ${pct(x.area_winter)}`) });
  const row = (n, k) => `<tr><th>${n}</th>${T.reliability.map(x => `<td>${k === "n" ? x.n : pct(x[k])}</td>`).join("")}</tr>`;
  $("lrel").innerHTML = `<table class="hours"><tbody>${row("Forecast chance", "said")}${row("It happened", "happened")}${row("Cases", "n")}</tbody></table>`;
  heat($("lspells"), {
    cols: ["9 to 10 days", "7 to 8", "5 to 6", "3 to 4", "1 to 2 days"].map(l => ({ l })),
    rows: sp.slice().reverse().map(s => ({ id: s.start, s, l: `${dm(s.start)} to ${fmt(s.end, { day: "numeric", month: "short", year: "numeric" })}`, v: s.seen })),
    cell: (v, r) => v == null ? { bg: css("--card"), t: "", tip: "No forecast replayed" } : { bg: ramp(v), t: Math.round(v * 100), tip: `${r.l}\nChance given: ${pct(v)}\nReached ${r.s.areas.map(i => shortName(region(i))).join(", ")}` }
  });
}

// ---------- seasons ----------
const CM = {                                             // label, explanation, +1 if high is good, top of chart (%)
  good: ["Good days", "Share of days with a good six-hour stretch of daylight: tops clear for at least half of it, steady wind under 30 mph and gusts under 50, with under 15 mm of rain over the day.", 1, 100],
  clear: ["Clear tops", "Share of daylight hours with the tops estimated to be out of cloud.", 1, 100],
  sun_pct: ["Sunshine", "Sunshine as a share of daylight hours, for lower ground.", 1, 100],
  wet: ["Wet days", "Share of days with 5 mm of rain or more.", -1, 60],
  windy: ["Windy days", "Share of days too windy to be Good: no six-hour stretch of daylight with steady summit wind under 30 mph and gusts under 50.", -1, 100]
};
const CS = { all: "Compare areas", own: "Compare weeks within each area" };
const weekStart = w => plus("2025-01-01", w * 7);
function drawSeasons() {
  if (!D.climate) { $("ctitle").textContent = "Seasonal data isn't available yet"; return; }
  const [name, sub, sign, max] = CM[S.cmetric], R = D.climate.regions, months = [];
  $("ctitle").textContent = `${name} through the year`; $("csub").textContent = sub;
  seg("cmetric", Object.entries(CM).map(([k, v]) => [k, v[0]]), S.cmetric, v => { S.cmetric = v; drawSeasons(); });
  seg("cscale", Object.entries(CS), S.cscale, v => { S.cscale = v; drawSeasons(); });
  const every = Object.values(R).flatMap(x => x[S.cmetric]), q = (a, p) => a.slice().sort((x, y) => x - y)[Math.round(p * (a.length - 1))];
  const scale = id => { const a = S.cscale === "own" ? R[id][S.cmetric] : every, m = q(a, .5); return { m, lo: Math.max(4, m - q(a, .03)), hi: Math.max(4, q(a, .97) - m) }; };
  for (let w = 0; w < 52; w++) {
    const l = fmt(weekStart(w), { month: "short" }), last = months[months.length - 1];
    if (last?.l === l) last.span++; else months.push({ l, span: 1 });
  }
  heat($("cgrid"), {
    cls: "weeks", cols: months, sel: S.region, rows: D.meta.regions.filter(r => R[r.id]).map(r => ({ id: r.id, l: shortName(r), v: R[r.id][S.cmetric] })),
    cell: (v, r, i) => ({ bg: (z => diverge(sign * (v - z.m) / (v < z.m ? z.lo : z.hi)))(scale(r.id)), tip: `${r.l}, week of ${dm(weekStart(i))}\n${name}: ${v}%` }), pick: r => { S.region = r; drawSeasons(); }
  });
  const z = scale(S.region), ends = [`${Math.round(z.m - z.lo)}%`, `${Math.round(z.m + z.hi)}%`];
  $("cgrid").insertAdjacentHTML("beforeend", S.cscale === "all" ? divLegend(`Worse, ${ends[sign > 0 ? 0 : 1]}`, `White is the middle week across all areas, ${z.m}%`, `Better, ${ends[sign > 0 ? 1 : 0]}`)
    : divLegend("That area's worst weeks", "Each row has its own scale, so don't compare rows", "Its best weeks"));
  const c = R[S.region], lab = c.good.map((_, i) => dm(weekStart(i))), best = argmax(c.good), v = c[S.cmetric];
  const now = Math.min(51, Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 1)) / 6048e5));
  $("cregion").innerHTML = `<h2>${region(S.region).name}</h2><div class="facts"><div><b>${lab[best]}</b><span>start of the week with the most good days, at ${c.good[best]}%</span></div><div><b>${c.good[now]}%</b><span>good days at this time of year</span></div><div><b>${c.daylight[now]} h</b><span>daylight at this time of year</span></div></div>
    <div class="charts"><div><h3>${name}</h3><div id="k1"></div></div><div><h3>Average rain (mm a week)</h3><div id="k2"></div></div></div><p class="sub">The vertical line marks this week. Based on a hill of middling height near ${c.summit}, ${D.climate.years[0]} to ${D.climate.years[1]}.</p>`;
  lineChart($("k1"), { labels: lab, line: v, max, unit: "%", mark: now, tips: v.map((x, i) => `Week of ${lab[i]}: ${x}%`) });
  lineChart($("k2"), { labels: lab, line: c.rain, max: Math.ceil(Math.max(...c.rain) / 20) * 20, mark: now, tips: c.rain.map((x, i) => `Week of ${lab[i]}: ${x} mm`) });
}

// ---------- start ----------
const VIEWS = { outlook: () => { headline(); drawOutlook(); drawExtended(); }, short: drawShort, munros: drawList, corbetts: drawList, valleys: drawValleys, uk: drawUK, longrange: drawLongRange, blocking: drawBlocking, seasons: drawSeasons };
function show(tab) {
  S.tab = tab;
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
  document.querySelectorAll("section").forEach(s => { s.hidden = s.id !== (LISTS[tab] ? "short" : tab); });
  VIEWS[tab]();
}
function pickMetric(v) {
  S.metric = v;
  seg("ometric", Object.entries(METRICS).map(([k, x]) => [k, x[0]]), v, pickMetric);
  if (maps.omap) drawOutlookMap();
}
const getData = f => fetch(`data/${f}.json`, { cache: "no-cache" }).then(r => { if (!r.ok) throw Error(f); return r.json(); });
async function start() {
  const get = getData;
  try { [D.meta, D.short, D.outlook, D.blocking, D.history] = await Promise.all(["meta", "short", "outlook", "blocking", "history"].map(get)); }
  catch { $("stale").hidden = false; $("stale").textContent = "The forecast data didn't load. Check your connection and reload the page."; return; }
  [D.climate, D.patterns, D.spells, D.far, D.farTest, D.farHistory, D.valleys, D.snow, D.uk, D.ukAreas] = await Promise.all(["climate", "patterns", "spells", "longrange", "longrange_test", "longrange_history", "valleys", "snow", "uk", "uk_areas"].map(f => get(f).catch(() => null)));
  const made = new Date(D.meta.generated), age = (Date.now() - made) / 36e5;
  $("updated").textContent = "Updated " + made.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  if (age > 30) { $("stale").hidden = false; $("stale").textContent = `This forecast is ${Math.round(age)} hours old, so the update may have stopped. Don't rely on the short-range view.`; }
  S.day = argmax(D.outlook.dates.map((_, i) => D.meta.regions.reduce((s, r) => s + (D.outlook.regions[r.id].good[i] ?? 0), 0)));   // open on the best day
  $("oday").max = D.outlook.dates.length - 1; $("oday").value = S.day;
  $("oday").oninput = e => { S.day = +e.target.value; drawOutlook(); };
  if (D.patterns && D.blocking.index.patterns) S.pattern = argmax(D.blocking.index.patterns.map(a => mean(a.slice(5, 12))));
  pickMetric("good");
  document.querySelector("nav").onclick = e => { const b = e.target.closest("button"); if (b) { history.replaceState(null, "", "#" + b.dataset.tab); show(b.dataset.tab); scrollTo(0, 0); } };
  const want = location.hash.slice(1);
  show(VIEWS[want] ? want : "outlook");
  requestAnimationFrame(() => scrollTo(0, 0));            // the hash names a tab, not a place to scroll to
  let timer;
  addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => show(S.tab), 200); });
  DARK.addEventListener("change", () => show(S.tab));
}
start();
