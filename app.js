import {createComparison} from "./comparison.js?v=20261204b";
import {setupWalkthrough} from "./walkthrough.js?v=crew-crop-verdicts";

const byId = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

async function readData(file) {
  const response = await fetch(`data/${file}.json`);
  if (!response.ok) throw new Error(`Could not load ${file}`);
  return response.json();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ---------- Motion ---------- */

const motionOK = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (motionOK) document.documentElement.classList.add("anim");
function onFirstView(target, callback, threshold = 0.25) {
  if (!motionOK || !("IntersectionObserver" in window)) { callback(); return; }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); callback(); }
  }, {threshold});
  observer.observe(target);
}

/* ---------- Theme ---------- */

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
function isDark() {
  const forced = document.documentElement.dataset.theme;
  return forced ? forced === "dark" : darkQuery.matches;
}
const themeListeners = new Set();
function notifyTheme() { for (const listener of themeListeners) listener(); }
byId("theme-toggle").addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("mob-theme", next); } catch { /* storage unavailable */ }
  notifyTheme();
});
darkQuery.addEventListener("change", notifyTheme);

/* ---------- Model identity (colours follow the paper figures) ---------- */

const MODEL_STYLE = {
  cogvideox: {short: "CogVideoX", light: "#8C8C8C", dark: "#8C8C8C"},
  hunyuan: {short: "HunyuanVideo", light: "#56B4E9", dark: "#56B4E9"},
  wan: {short: "Wan2.2", light: "#009E73", dark: "#2BC79A"},
  sana: {short: "SANA-Video", light: "#CC79A7", dark: "#E39AC4"},
  ltx: {short: "LTX-2.5", light: "#0072B2", dark: "#4BA3E3"},
  minimax_h3: {short: "MiniMax-H3", light: "#E69F00", dark: "#F0B429"},
  longlive2_bf16_5b: {short: "LongLive", light: "#A6761D", dark: "#C99A4B"},
  cosmos_predict2_5_14b: {short: "Cosmos", light: "#404040", dark: "#E5E5E5"},
  lingbot_moe30b_a3b: {short: "LingBot", light: "#005353", dark: "#4DB8B8"},
  seedance25: {short: "Seedance 2.5", light: "#D55E00", dark: "#FF8A3D"},
  veo31_fast: {short: "Veo 3.1 Fast", light: "#5E3C99", dark: "#A58BE8"},
};
const colorOf = (id) => MODEL_STYLE[id]?.[isDark() ? "dark" : "light"] ?? "#888";
const shortName = (model) => MODEL_STYLE[model.id]?.short ?? model.model;
const DEFAULT_HIGHLIGHT = ["seedance25", "veo31_fast"];


/* ---------- Video players: poster first, native controls after the first play ---------- */

function enhancePlayer(video) {
  const plate = video.closest(".plate") ?? video.parentElement;
  const button = element("button", undefined, "play-button");
  button.type = "button";
  button.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 4.5v15l12.500-7.500Z" fill="currentColor"/></svg><span>Play</span>';
  button.setAttribute("aria-label", "Play video");
  video.controls = false;
  plate.classList.add("has-player");
  plate.append(button);
  const start = () => {
    button.hidden = true;
    video.controls = true;
    video.play().catch(() => {});
  };
  button.addEventListener("click", start);
  video.addEventListener("click", () => { if (!video.controls) start(); });
  video.addEventListener("play", () => { button.hidden = true; video.controls = true; });
  return () => { video.pause(); video.controls = false; button.hidden = false; };
}

/* ---------- Leaderboard ---------- */

function setupLeaderboard({metrics, models}) {
  const head = byId("score-head");
  const body = byId("score-rows");
  const reset = byId("reset-sort");
  const status = byId("scores-status");
  const table = byId("score-table");
  const metricButtons = [...byId("metric-views").querySelectorAll("button")];
  const groupButtons = [...byId("group-views").querySelectorAll("button")];
  const counting = new Set(["CP", "VCA", "ACE", "FCA"]);
  const sectionOf = (id) => id === "CP" ? "Presence" : counting.has(id) ? "Counting" : "Fulfillment";

  const marks = {};
  for (const {id} of metrics) {
    const all = [...new Set(models.map((m) => Number(m.scores[id])))].sort((a, b) => b - a);
    const open = Math.max(...models.filter((m) => m.group === "Open-weight").map((m) => Number(m.scores[id])));
    marks[id] = {best: all[0], second: all[1], open};
  }

  const state = {view: "all", group: "all", sortedBy: null, descending: true};

  for (const metric of metrics) {
    const item = element("div");
    const term = element("dt");
    term.append(element("abbr", metric.id), document.createTextNode(metric.name));
    const detail = element("dd", `${metric.definition} Computed on ${metric.common_prompts} prompts.`);
    item.append(term, detail);
    byId(counting.has(metric.id) ? "counting-definitions" : "fulfillment-definitions").append(item);
  }

  for (const button of metricButtons) {
    button.addEventListener("click", () => {
      state.view = button.dataset.view;
      if (state.sortedBy && !visibleMetrics().some((m) => m.id === state.sortedBy)) state.sortedBy = null;
      table.parentElement.scrollLeft = 0;
      render();
    });
  }
  for (const button of groupButtons) {
    button.addEventListener("click", () => { state.group = button.dataset.group; render(); });
  }
  reset.addEventListener("click", () => { state.sortedBy = null; render(); });
  themeListeners.add(() => render());

  function visibleMetrics() {
    if (state.view === "all") return metrics;
    return metrics.filter(({id}) => counting.has(id) === (state.view === "counting"));
  }

  function renderHead(visible) {
    const groups = element("tr", undefined, "groups");
    const columns = element("tr");
    const sorted = Boolean(state.sortedBy);
    if (sorted) {
      const rank = element("th", "#", "rank-h");
      rank.rowSpan = 2;
      rank.scope = "col";
      groups.append(rank);
    }
    const modelHead = element("th", "Model", "model-h");
    modelHead.rowSpan = 2;
    modelHead.scope = "col";
    groups.append(modelHead);

    let lastSection = null;
    let groupCell = null;
    for (const metric of visible) {
      const section = sectionOf(metric.id);
      const startsSection = section !== lastSection;
      if (startsSection) {
        groupCell = element("th", section, "g gap-l");
        groupCell.scope = "colgroup";
        groupCell.colSpan = 0;
        groups.append(groupCell);
        lastSection = section;
      }
      groupCell.colSpan += 1;

      const cell = element("th", undefined, startsSection ? "gap-l" : "");
      cell.scope = "col";
      const button = element("button", undefined, "sort-button");
      button.type = "button";
      button.title = `${metric.name} (${metric.common_prompts} prompts). Click to sort.`;
      button.setAttribute("aria-label", `Sort by ${metric.name}`);
      const arrow = element("span", "↕", "arrow");
      arrow.setAttribute("aria-hidden", "true");
      if (metric.id === state.sortedBy) {
        cell.setAttribute("aria-sort", state.descending ? "descending" : "ascending");
        arrow.textContent = state.descending ? "↓" : "↑";
      }
      button.append(document.createTextNode(metric.id), arrow);
      button.addEventListener("click", () => {
        state.descending = state.sortedBy === metric.id ? !state.descending : true;
        state.sortedBy = metric.id;
        render();
        head.querySelector(`[data-sort="${metric.id}"]`)?.focus();
      });
      button.dataset.sort = metric.id;
      cell.append(button);
      columns.append(cell);
    }
    head.replaceChildren(groups, columns);
  }

  function render() {
    const visible = visibleMetrics();
    for (const button of metricButtons) button.setAttribute("aria-pressed", String(button.dataset.view === state.view));
    for (const button of groupButtons) button.setAttribute("aria-pressed", String(button.dataset.group === state.group));
    renderHead(visible);

    let rows = models.filter((m) => state.group === "all" || m.group === state.group);
    if (state.sortedBy) {
      const direction = state.descending ? -1 : 1;
      rows = [...rows].sort((a, b) => direction * (Number(a.scores[state.sortedBy]) - Number(b.scores[state.sortedBy])));
    }
    reset.disabled = !state.sortedBy;
    const metricName = metrics.find((m) => m.id === state.sortedBy)?.name;
    status.textContent = state.sortedBy
      ? `Sorted by ${metricName}, ${state.descending ? "highest" : "lowest"} first.`
      : "Models in paper order.";

    const fragment = document.createDocumentFragment();
    const sections = new Map();
    for (const {id} of visible) sections.set(id, sectionOf(id));
    let lastGroup = null;
    rows.forEach((model, index) => {
      if (!state.sortedBy && lastGroup !== model.group) {
        const groupRow = element("tr", undefined, "group-row");
        const cell = element("td", `${model.group} models`);
        cell.colSpan = visible.length + 1;
        groupRow.append(cell);
        fragment.append(groupRow);
        lastGroup = model.group;
      }
      const row = element("tr", undefined, "model-row");
      row.dataset.model = model.id;
      if (state.sortedBy) row.append(element("td", String(index + 1), "rank"));
      const name = element("th");
      name.scope = "row";
      const label = element("span", undefined, "model-name");
      const swatch = element("i", undefined, "swatch");
      swatch.style.background = colorOf(model.id);
      label.append(swatch, document.createTextNode(model.model));
      if (state.sortedBy) label.append(element("span", model.group, "tag"));
      name.append(label);
      row.append(name);

      let previousSection = null;
      for (const {id} of visible) {
        const number = Number(model.scores[id]);
        const cell = element("td", undefined, "num");
        if (sections.get(id) !== previousSection) cell.classList.add("gap-l");
        previousSection = sections.get(id);
        const notes = [];
        if (number === marks[id].best) { cell.classList.add("best"); notes.push("best in column"); }
        else if (number === marks[id].second) { cell.classList.add("second"); notes.push("second best"); }
        if (model.group === "Open-weight" && number === marks[id].open) { cell.classList.add("open-best"); notes.push("best open-weight"); }
        const meter = element("span", undefined, "meter");
        const fill = element("i");
        fill.dataset.v = `${number}%`;
        fill.style.setProperty("--v", motionOK ? "0%" : fill.dataset.v);
        fill.style.transitionDelay = `${index * 25}ms`;
        meter.append(fill);
        meter.setAttribute("aria-hidden", "true");
        cell.append(element("span", model.scores[id], "val"), meter);
        if (notes.length) cell.append(element("span", ` (${notes.join(", ")})`, "sr-only"));
        row.append(cell);
      }
      fragment.append(row);
    });
    body.replaceChildren(fragment);
    if (tableSeen) growMeters();
  }

  // Score bars grow from zero when the table first scrolls into view and after each sort or filter.
  let tableSeen = false;
  function growMeters() {
    if (!motionOK) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const fill of body.querySelectorAll(".meter i")) fill.style.setProperty("--v", fill.dataset.v);
    }));
  }

  render();
  onFirstView(table, () => { tableSeen = true; growMeters(); }, 0.15);
}

/* ---------- Analysis charts ---------- */

function attachTip(host) {
  const tip = element("div", undefined, "tip");
  tip.hidden = true;
  host.append(tip);
  return {
    show(title, items, x, y) {
      tip.replaceChildren(element("h4", title));
      const list = element("ul");
      for (const {name, value, color, on} of items) {
        const row = element("li", undefined, on ? "on" : "");
        const swatch = element("i", undefined, "swatch");
        swatch.style.background = color;
        row.append(swatch, document.createTextNode(name), element("b", value));
        list.append(row);
      }
      tip.append(list);
      tip.hidden = false;
      const width = tip.offsetWidth;
      const hostWidth = host.clientWidth;
      let left = x + 14;
      if (left + width > hostWidth) left = x - width - 14;
      tip.style.left = `${Math.max(0, Math.min(left, hostWidth - width))}px`;
      tip.style.top = `${Math.max(0, y)}px`;
    },
    hide() { tip.hidden = true; },
  };
}

function lineChart(host, chart, bands, models, selection) {
  const tip = attachTip(host);
  let frame = null;
  let seen = false;
  let previous = new Set();

  function draw() {
    const fresh = new Set(seen ? [...selection.active].filter((id) => !previous.has(id)) : []);
    if (seen) previous = new Set(selection.active);
    host.querySelector("svg")?.remove();
    const width = Math.max(280, Math.round(host.clientWidth || 360));
    const height = 290;
    const margin = {top: 14, right: 92, bottom: 40, left: 34};
    const plotW = width - margin.left - margin.right;
    const plotH = height - margin.top - margin.bottom;
    const pad = 0.07 * plotW;
    const x = (i) => margin.left + pad + (plotW - 2 * pad) * i / (bands.length - 1);
    const y = (v) => margin.top + plotH * (1 - (v - chart.ymin) / (chart.ymax - chart.ymin));
    const root = svg("svg", {viewBox: `0 0 ${width} ${height}`, width, height, role: "img"});
    const active = models.filter((m) => selection.active.has(m.id));
    root.setAttribute("aria-label", `${chart.title}. Highlighted: ${active.map((m) => m.model).join(", ") || "none"}.`);

    const step = 20;
    for (let tick = Math.ceil(chart.ymin / step) * step; tick <= chart.ymax; tick += step) {
      root.append(svg("line", {x1: margin.left, x2: margin.left + plotW, y1: y(tick), y2: y(tick), class: tick === chart.ymin ? "base" : "grid"}));
      root.append(svg("text", {x: margin.left - 8, y: y(tick) + 4, "text-anchor": "end"}, String(tick)));
    }
    root.append(svg("line", {x1: margin.left, x2: margin.left + plotW, y1: margin.top + plotH, y2: margin.top + plotH, class: "base"}));
    bands.forEach((band, i) => {
      root.append(svg("text", {x: x(i), y: margin.top + plotH + 18, "text-anchor": "middle"}, band));
    });
    root.append(svg("text", {x: margin.left + plotW / 2, y: height - 4, "text-anchor": "middle"}, "Requested objects per prompt"));

    const path = (points) => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");
    for (const model of models.filter((m) => !selection.active.has(m.id))) {
      root.append(svg("path", {d: path(chart.series[model.id]), class: "ghost"}));
    }
    const cross = svg("line", {class: "cross", y1: margin.top, y2: margin.top + plotH, visibility: "hidden"});
    root.append(cross);

    const labels = [];
    for (const model of active) {
      const points = chart.series[model.id];
      const color = colorOf(model.id);
      const group = svg("g", {stroke: color, fill: color});
      for (const [i, p] of points.entries()) {
        group.append(svg("path", {d: `M${x(i)} ${y(p.lo)}V${y(p.hi)}M${x(i) - 3} ${y(p.lo)}h6M${x(i) - 3} ${y(p.hi)}h6`, fill: "none", "stroke-width": 1, opacity: 0.55}));
      }
      const isFresh = fresh.has(model.id);
      if (isFresh) group.setAttribute("class", "fresh");
      group.append(svg("path", {d: path(points), fill: "none", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", pathLength: 1, class: isFresh ? "draw" : ""}));
      for (const [i, p] of points.entries()) {
        group.append(svg("circle", {cx: x(i), cy: y(p.v), r: 4, class: "halo", style: "stroke: var(--surface); stroke-width: 2"}));
      }
      root.append(group);
      labels.push({name: shortName(model), y: y(points[points.length - 1].v), color});
    }
    if (labels.length <= 5) {
      labels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 13);
      const overflow = labels.length ? labels[labels.length - 1].y - (margin.top + plotH) : 0;
      if (overflow > 0) for (const label of labels) label.y -= overflow;
      for (const label of labels) {
        root.append(svg("circle", {cx: margin.left + plotW + 8, cy: label.y, r: 3, fill: label.color}));
        root.append(svg("text", {x: margin.left + plotW + 15, y: label.y + 4, class: "lbl"}, label.name));
      }
    }

    const hit = svg("rect", {x: margin.left, y: margin.top, width: plotW, height: plotH, fill: "transparent"});
    const move = (event) => {
      const box = root.getBoundingClientRect();
      const scale = width / box.width;
      const px = (event.clientX - box.left) * scale;
      const index = Math.max(0, Math.min(bands.length - 1, Math.round((px - margin.left - pad) / ((plotW - 2 * pad) / (bands.length - 1)))));
      cross.setAttribute("x1", x(index));
      cross.setAttribute("x2", x(index));
      cross.setAttribute("visibility", "visible");
      const items = models
        .map((m) => ({name: shortName(m), v: chart.series[m.id][index].v, color: colorOf(m.id), on: selection.active.has(m.id)}))
        .sort((a, b) => b.v - a.v)
        .map((item) => ({...item, value: `${item.v.toFixed(1)}%`}));
      tip.show(`${chart.metric} · ${bands[index]} objects`, items, x(index) / scale, 6);
    };
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); tip.hide(); });
    root.append(hit);
    host.prepend(root);
  }

  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }).observe(host);
  onFirstView(host, () => { seen = true; draw(); });
  return draw;
}

// Axis order follows the teaser radar in the paper, clockwise from the top.
function radarChart(host, {metrics, models}, selection) {
  const axes = ["CP", "VCA", "ACE", "FCA", "Joint", "Action", "Attribute"].map((id) => {
    const scores = models.map((m) => Number(m.scores[id]));
    return {id, name: metrics.find((m) => m.id === id).name, min: Math.min(...scores), max: Math.max(...scores)};
  });
  const W = 380, H = 300, CX = 190, CY = 150, R = 104;
  const point = (i, r) => {
    const angle = i * Math.PI * 2 / axes.length;
    return [CX + Math.sin(angle) * r, CY - Math.cos(angle) * r];
  };
  const polygon = (model) => axes.map((axis, i) => {
    const t = axis.max === axis.min ? 0 : (Number(model.scores[axis.id]) - axis.min) / (axis.max - axis.min);
    return point(i, R * (0.2 + 0.8 * t));
  });

  let seen = false;
  let previous = new Set();
  onFirstView(host, () => { seen = true; if (host.firstChild) draw(); });
  return draw;

  function draw() {
    const fresh = new Set(seen ? [...selection.active].filter((id) => !previous.has(id)) : []);
    if (seen) previous = new Set(selection.active);
    const root = svg("svg", {viewBox: `0 0 ${W} ${H}`, role: "img"});
    const active = models.filter((m) => selection.active.has(m.id));
    root.setAttribute("aria-label", `Seven-metric radar chart. Highlighted: ${active.map((m) => m.model).join(", ") || "none"}.`);
    for (let ring = 1; ring <= 5; ring++) {
      root.append(svg("circle", {cx: CX, cy: CY, r: R * ring / 5, fill: "none", class: ring === 5 ? "base" : "grid"}));
    }
    axes.forEach((axis, i) => {
      const [ex, ey] = point(i, R);
      const [tx, ty] = point(i, R + 22);
      root.append(svg("line", {x1: CX, y1: CY, x2: ex, y2: ey, class: "grid"}));
      const anchor = Math.abs(tx - CX) < 8 ? "middle" : tx > CX ? "start" : "end";
      const shift = Math.abs(tx - CX) < 8 ? 0 : tx > CX ? -6 : 6;
      const label = svg("text", {x: tx + shift, y: ty - 1, "text-anchor": anchor, class: "axis-lbl"}, axis.id);
      label.append(svg("title", {}, axis.name));
      root.append(label);
      root.append(svg("text", {x: tx + shift, y: ty + 12, "text-anchor": anchor, style: "font-size: 10px"}, `${axis.min.toFixed(1)}–${axis.max.toFixed(1)}`));
    });
    for (const model of models.filter((m) => !selection.active.has(m.id))) {
      root.append(svg("polygon", {points: polygon(model).map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" "), class: "ghost", "stroke-linejoin": "round"}));
    }
    for (const model of active) {
      const coords = polygon(model);
      const color = colorOf(model.id);
      const group = svg("g", {stroke: color});
      if (fresh.has(model.id)) group.setAttribute("class", "radar-in");
      group.append(svg("title", {}, model.model));
      group.append(svg("polygon", {points: coords.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" "), fill: color, "fill-opacity": 0.1, "stroke-width": 2, "stroke-linejoin": "round"}));
      if (active.length <= 4) {
        for (const [px, py] of coords) group.append(svg("circle", {cx: px, cy: py, r: 3.5, fill: color, style: "stroke: var(--surface); stroke-width: 1.5"}));
      }
      root.append(group);
    }
    host.replaceChildren(root);
  }
}

function setupAnalysis(leaderboard, trends) {
  const {models} = leaderboard;
  const selection = {active: new Set(DEFAULT_HIGHLIGHT)};
  const chips = byId("model-chips");
  const draws = [radarChart(byId("chart-radar"), leaderboard, selection)];
  for (const chart of trends.charts) {
    const host = byId(chart.metric === "VCA" ? "chart-vca" : "chart-joint");
    draws.push(lineChart(host, chart, trends.bands, models, selection));
  }

  const buttons = new Map();
  for (const model of [...models].reverse()) {
    const button = element("button", undefined, "model-chip");
    button.type = "button";
    const swatch = element("i", undefined, "swatch");
    button.append(swatch, document.createTextNode(model.model));
    button.addEventListener("click", () => {
      if (selection.active.has(model.id)) selection.active.delete(model.id);
      else selection.active.add(model.id);
      render();
    });
    chips.append(button);
    buttons.set(model.id, button);
  }
  const bulk = (label, ids) => {
    const button = element("button", label, "model-chip util");
    button.type = "button";
    button.addEventListener("click", () => { selection.active = new Set(ids); render(); });
    chips.append(button);
  };
  bulk("Highlight all", models.map((m) => m.id));
  bulk("Reset", DEFAULT_HIGHLIGHT);

  function render() {
    for (const [id, button] of buttons) {
      button.setAttribute("aria-pressed", String(selection.active.has(id)));
      button.style.setProperty("--series", colorOf(id));
    }
    for (const draw of draws) draw();
  }
  themeListeners.add(render);
  render();
}

/* ---------- Gallery ---------- */

function setupExamples(examples, tiles) {
  const picker = byId("example-picker");
  const tabs = byId("band-tabs");
  const comparison = createComparison(byId("gallery-cmp"), tiles);
  const status = byId("video-status");
  const buttons = new Map();
  const bandButtons = new Map();
  const bands = ["All", ...new Set(examples.map((e) => e.band))];
  let band = "All";
  let current = null;

  for (const name of bands) {
    const button = element("button", name === "All" ? "All scenes" : `${name} objects`);
    button.type = "button";
    button.addEventListener("click", () => {
      band = name;
      const visible = visibleExamples();
      renderPicker();
      if (!visible.includes(current)) selectExample(visible[0]);
    });
    tabs.append(button);
    bandButtons.set(name, button);
  }

  for (const example of examples) {
    const button = element("button", undefined, "scene-option");
    button.type = "button";
    button.append(element("b", String(example.count)), document.createTextNode(example.scene));
    button.setAttribute("aria-label", `${example.count} ${example.count === 1 ? "object" : "objects"}, ${example.scene}`);
    button.addEventListener("click", () => selectExample(example));
    picker.append(button);
    buttons.set(example, button);
  }

  const visibleExamples = () => examples.filter((e) => band === "All" || e.band === band);

  function renderPicker() {
    for (const [name, button] of bandButtons) button.setAttribute("aria-pressed", String(name === band));
    for (const [example, button] of buttons) button.hidden = band !== "All" && example.band !== band;
  }

  function selectExample(example, {scroll = true} = {}) {
    if (!example || current === example) return;
    status.textContent = "";
    current = example;
    for (const [item, button] of buttons) button.setAttribute("aria-pressed", String(item === example));
    if (scroll) {
      const button = buttons.get(example);
      picker.scrollTo({left: button.offsetLeft - picker.clientWidth / 2 + button.offsetWidth / 2, behavior: "smooth"});
    }
    byId("scene-count").textContent = String(example.count);
    byId("scene-name").textContent = example.scene;
    const details = [`${example.count} requested ${example.count === 1 ? "object" : "objects"}`, `band ${example.band}`];
    if (example.figure) details.push(`paper ${example.figure}`);
    byId("scene-sub").textContent = details.join(" · ");
    byId("scene-prompt").textContent = example.prompt;

    comparison.load({file: example.file, poster: example.poster, layoutId: tiles.scenes[example.count], label: `Eleven-model comparison for ${example.scene}`});
  }

  const step = (delta) => {
    const visible = visibleExamples();
    const index = visible.indexOf(current);
    selectExample(visible[(index + delta + visible.length) % visible.length]);
  };
  byId("example-prev").addEventListener("click", () => step(-1));
  byId("example-next").addEventListener("click", () => step(1));

  renderPicker();
  selectExample(examples[0], {scroll: false});
}

/* ---------- Scored examples ---------- */

function setupScoredExamples(examples) {
  const tabs = byId("scored-tabs");
  const panel = byId("scored-case");
  const grid = byId("scored-pair");
  const buttons = [];

  function show(example) {
    for (const old of grid.querySelectorAll("video")) {
      old.pause();
      old.removeAttribute("src");
      old.load();
    }
    buttons.forEach((button, i) => {
      const selected = examples[i] === example;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    const head = element("div", undefined, "scored-head");
    head.append(element("h3", example.name));
    const intro = [head, element("p", example.definition, "scored-def"), element("blockquote", example.prompt, "prompt")];
    byId("scored-intro").replaceChildren(...intro);

    grid.replaceChildren();
    for (const clip of example.clips) {
      const card = element("figure", undefined, "scored-clip");
      card.dataset.role = clip.role;
      const video = element("video");
      video.playsInline = true;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.preload = "none";
      video.poster = clip.poster;
      video.src = clip.file;
      video.setAttribute("aria-label", `${example.name}: ${clip.model}, ${clip.score.toFixed(2)}%`);
      const caption = element("figcaption");
      const top = element("div", undefined, "clip-top");
      top.append(
        element("h4", clip.model),
        element("span", clip.role === "higher" ? "Higher score" : "Lower score", "clip-role"),
        element("strong", `${clip.score.toFixed(2)}%`, "clip-score"),
      );
      const meter = element("div", undefined, "clip-meter");
      const fill = element("i");
      fill.style.setProperty("--v", `${clip.score}%`);
      meter.append(fill);
      meter.setAttribute("aria-hidden", "true");
      caption.append(top, meter);
      if (clip.basis) caption.append(element("p", clip.basis, "clip-basis"));
      const stage = element("div", undefined, "plate clip-stage");
      stage.append(video);
      card.append(stage, caption);
      grid.append(card);
      enhancePlayer(video);
    }
    panel.setAttribute("aria-label", `${example.name} example`);
  }

  examples.forEach((example, index) => {
    const button = element("button", example.id);
    button.type = "button";
    button.setAttribute("role", "tab");
    button.title = example.name;
    button.addEventListener("click", () => show(example));
    button.addEventListener("keydown", (event) => {
      const next = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: examples.length - 1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = (next + examples.length) % examples.length;
      show(examples[target]);
      buttons[target].focus();
    });
    tabs.append(button);
    buttons.push(button);
  });
  show(examples[0]);
}

/* ---------- Resource links, BibTeX, navigation ---------- */

async function setupResourceLinks() {
  const response = await fetch("data/resource-links.json", {cache: "no-store"});
  if (!response.ok) return;
  const links = await response.json();
  for (const link of document.querySelectorAll("[data-resource]")) {
    const key = link.dataset.resource;
    if (!links[key]) continue;
    const url = new URL(links[key]);
    const valid = key === "github"
      ? url.hostname === "github.com" && /^\/[^/]+\/[^/]+\/?$/.test(url.pathname)
      : url.hostname === "huggingface.co" && /^\/datasets\/[^/]+\/[^/]+\/?$/.test(url.pathname);
    if (url.protocol !== "https:" || !valid) continue;
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener";
    link.removeAttribute("aria-disabled");
    link.classList.remove("is-pending");
    link.querySelector("small")?.remove();
  }
}

function setupCopy() {
  const button = byId("copy-bibtex");
  button.addEventListener("click", async () => {
    const text = byId("bibtex-code").textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(byId("bibtex-code"));
      const selected = window.getSelection();
      selected.removeAllRanges();
      selected.addRange(range);
      try { document.execCommand("copy"); } catch { /* selection stays for manual copy */ }
    }
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = "Copy"; }, 1600);
  });
}

function setupNavigation() {
  const links = new Map();
  for (const link of document.querySelectorAll(".topnav a")) {
    const target = document.querySelector(link.getAttribute("href"));
    if (target) links.set(target, link);
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const link of links.values()) link.removeAttribute("aria-current");
      links.get(entry.target).setAttribute("aria-current", "true");
    }
  }, {rootMargin: "-30% 0px -65% 0px"});
  for (const target of links.keys()) observer.observe(target);
}

/* ---------- Boot ---------- */

setupCopy();
setupNavigation();
setupWalkthrough(byId("walk"));
setupResourceLinks().catch(console.error);

const leaderboardData = readData("leaderboard");
leaderboardData.then(setupLeaderboard).catch((error) => {
  const status = byId("scores-status");
  status.classList.add("error");
  status.textContent = error.message;
});
Promise.all([leaderboardData, readData("trends")]).then(([leaderboard, trends]) => {
  setupAnalysis(leaderboard, trends);
}).catch(() => {
  byId("trends-status").textContent = "Charts could not be loaded. Reload the page to try again.";
});
Promise.all([readData("examples"), readData("tiles")]).then(([examples, tiles]) => {
  const teaser = byId("teaser-cmp");
  createComparison(teaser, tiles).load({file: teaser.dataset.file, poster: teaser.dataset.poster, layoutId: tiles.scenes[teaser.dataset.scene], label: teaser.dataset.label});
  setupExamples(examples, tiles);
}).catch((error) => {
  byId("video-status").textContent = error.message;
});
readData("scored-examples").then(setupScoredExamples).catch(() => {
  byId("scored-status").textContent = "Scored examples could not be loaded. Reload the page to try again.";
});
