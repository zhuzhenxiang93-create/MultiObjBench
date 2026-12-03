const byId = (id) => document.getElementById(id);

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

function setupLeaderboard({metrics, models}) {
  const table = byId("score-table");
  const header = byId("score-columns");
  const body = byId("score-rows");
  const reset = byId("reset-sort");
  const status = byId("scores-status");
  const countingDefinitions = byId("counting-definitions");
  const fulfillmentDefinitions = byId("fulfillment-definitions");
  const openWeight = models.filter(({group}) => group === "Open-weight");
  const maxima = Object.fromEntries(metrics.map(({id}) => [id, {
    overall: Math.max(...models.map(({scores}) => Number(scores[id]))),
    open: Math.max(...openWeight.map(({scores}) => Number(scores[id]))),
  }]));
  const columns = new Map();
  const views = [...byId("metric-views").querySelectorAll("button")];
  const metricSections = table.querySelectorAll("[data-metric-section]");
  const counting = new Set(["CP", "VCA", "ACE", "FCA"]);
  let visibleMetrics = metrics;
  let sortedBy = null;
  let descending = true;

  for (const metric of metrics) {
    const {id, name, definition} = metric;
    const cell = element("th");
    cell.scope = "col";
    const button = element("button", undefined, "sort-button");
    button.type = "button";
    button.title = name;
    button.setAttribute("aria-label", `Sort by ${name}`);
    const arrow = element("span", "⇅", "sort-icon");
    arrow.setAttribute("aria-hidden", "true");
    const label = element("span", id, "metric-code");
    label.append(arrow);
    button.append(label);
    button.addEventListener("click", () => {
      descending = sortedBy === id ? !descending : true;
      sortedBy = id;
      render();
    });
    cell.append(button);
    columns.set(id, {cell, arrow});

    const item = element("div");
    const term = element("dt");
    const isCounting = counting.has(id);
    if (isCounting) term.append(element("abbr", id), document.createTextNode(" "));
    term.append(document.createTextNode(isCounting ? name : id));
    item.append(term, element("dd", definition));
    (isCounting ? countingDefinitions : fulfillmentDefinitions).append(item);
  }

  reset.addEventListener("click", () => {
    sortedBy = null;
    render();
  });

  for (const view of views) {
    view.addEventListener("click", () => setView(view.dataset.view));
  }

  function setView(view) {
    visibleMetrics = view === "all"
      ? metrics
      : metrics.filter(({id}) => counting.has(id) === (view === "counting"));
    if (!visibleMetrics.some(({id}) => id === sortedBy)) sortedBy = null;
    table.dataset.view = view;
    for (const section of metricSections) {
      section.hidden = view !== "all" && section.dataset.metricSection !== view;
    }
    for (const button of views) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
    header.replaceChildren(...visibleMetrics.map(({id}) => columns.get(id).cell));
    table.parentElement.scrollLeft = 0;
    render();
  }

  function render() {
    const rows = [...models];
    if (sortedBy) {
      const direction = descending ? -1 : 1;
      rows.sort((a, b) => direction * (Number(a.scores[sortedBy]) - Number(b.scores[sortedBy])));
    }
    for (const [id, {cell, arrow}] of columns) {
      if (id === sortedBy) {
        cell.setAttribute("aria-sort", descending ? "descending" : "ascending");
        arrow.textContent = descending ? "↓" : "↑";
      } else {
        cell.removeAttribute("aria-sort");
        arrow.textContent = "⇅";
      }
    }
    reset.disabled = !sortedBy;
    status.textContent = sortedBy
      ? `Sorted by ${sortedBy}, ${descending ? "highest" : "lowest"} first.`
      : "Models in paper order.";

    const fragment = document.createDocumentFragment();
    let lastGroup = null;
    for (const model of rows) {
      if (!sortedBy && lastGroup !== model.group) {
        const groupRow = element("tr", undefined, "group-row");
        const groupHeading = element("td");
        groupHeading.append(element("span", `${model.group} models`));
        groupHeading.colSpan = visibleMetrics.length + 1;
        groupRow.append(groupHeading);
        fragment.append(groupRow);
        lastGroup = model.group;
      }
      const row = element("tr", undefined, "model-row");
      row.dataset.model = model.id;
      const name = element("th", model.model);
      name.scope = "row";
      if (sortedBy) name.append(element("small", model.group, "model-group"));
      row.append(name);

      for (const {id} of visibleMetrics) {
        const cell = element("td");
        cell.dataset.metric = id;
        const number = Number(model.scores[id]);
        const tags = [];
        if (number === maxima[id].overall) {
          cell.classList.add("column-best");
          tags.push("column best");
        }
        if (model.group === "Open-weight" && number === maxima[id].open) {
          cell.classList.add("open-best");
          tags.push("open-weight best");
        }
        cell.append(element("span", model.scores[id], "value"));
        if (tags.length) cell.append(element("span", ` (${tags.join(", ")})`, "sr-only"));
        row.append(cell);
      }
      fragment.append(row);
    }
    body.replaceChildren(fragment);
  }

  setView("all");
  setupModelProfiles({metrics, models});
}

function setupExamples(examples) {
  const picker = byId("example-picker");
  const video = byId("comparison-video");
  const status = byId("video-status");
  const fullscreen = byId("fullscreen-video");
  const buttons = new Map();
  let current;

  for (const example of examples) {
    const button = element("button", String(example.count), "count-option");
    button.type = "button";
    button.setAttribute("aria-label", `${example.count} ${example.count === 1 ? "object" : "objects"}, ${example.scene}`);
    button.title = example.scene;
    button.addEventListener("click", () => selectExample(example));
    button.addEventListener("keydown", (event) => {
      const index = examples.indexOf(example);
      const next = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: examples.length - 1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = examples[(next + examples.length) % examples.length];
      selectExample(target);
      buttons.get(target.count).focus();
    });
    picker.append(button);
    buttons.set(example.count, button);
  }

  function selectExample(example) {
    if (current === example) return;
    status.textContent = "";
    current = example;
    for (const [count, button] of buttons) {
      button.setAttribute("aria-pressed", String(count === example.count));
    }
    byId("scene-prompt").textContent = example.prompt;

    video.pause();
    video.poster = example.poster;
    video.width = example.width;
    video.height = example.height;
    video.style.aspectRatio = `${example.width} / ${example.height}`;
    video.setAttribute("aria-label", `Eleven-model comparison for ${example.scene}`);
    video.src = example.file;
  }

  video.addEventListener("error", () => {
    status.textContent = "This comparison could not be loaded in the player.";
  });
  if (document.fullscreenEnabled || video.webkitEnterFullscreen) {
    fullscreen.hidden = false;
    fullscreen.addEventListener("click", async () => {
      try {
        if (document.fullscreenEnabled) {
          await video.requestFullscreen();
        } else {
          await video.play();
          video.webkitEnterFullscreen();
        }
      } catch {
        status.textContent = "Fullscreen is unavailable. Try the fullscreen control in the player.";
      }
    });
  }
  selectExample(examples[0]);
}

readData("leaderboard").then(setupLeaderboard).catch((error) => {
  const status = byId("scores-status");
  status.classList.add("error");
  status.textContent = error.message;
});
readData("examples").then(setupExamples).catch((error) => {
  byId("video-status").textContent = error.message;
});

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
    link.textContent = key === "github" ? "GitHub Code ↗" : "Hugging Face Dataset ↗";
    link.target = "_blank";
    link.rel = "noopener";
    link.removeAttribute("aria-disabled");
    link.classList.remove("resource-pending");
  }
}
setupResourceLinks().catch(console.error);

// Figure 1(c), clockwise from the top. Colors and axis order follow fig_teaser_radar.tex.
function setupRadarPicker(panel, {models, metrics}, selection) {
  const colors = {
    seedance25: "#D55E00", veo31_fast: "#5E3C99", cogvideox: "#8C8C8C",
    hunyuan: "#56B4E9", wan: "#009E73", sana: "#CC79A7", ltx: "#0072B2",
    minimax_h3: "#E69F00", longlive2_bf16_5b: "#A6761D", cosmos_predict2_5_14b: "#404040",
    lingbot_moe30b_a3b: "#005353"
  };
  const axes = ["CP", "VCA", "ACE", "FCA", "Joint", "Action", "Attribute"].map(id => {
    const scores = models.map(m => Number(m.scores[id]));
    return {id, name: metrics.find(m => m.id === id).name, min: Math.min(...scores), max: Math.max(...scores)};
  });
  panel.innerHTML = `<div class="rp-layout"><div class="rp-chart"><svg viewBox="0 0 450 400" role="img" aria-label="Seven-metric radar chart"></svg></div>
    <fieldset class="rp-box"><legend>Models</legend><div class="rp-actions"><button type="button" data-bulk="all">Select all</button><button type="button" data-bulk="none">Clear</button><span role="status"></span></div>
    <label class="rp-field">Show scores for <select></select></label><div class="rp-models"></div></fieldset></div>`;
  const svg = panel.querySelector("svg"), list = panel.querySelector(".rp-models"), select = panel.querySelector("select");
  for (const a of axes) select.add(new Option(a.name,a.id));
  select.value = selection.metric;
  const rows = Object.keys(colors).map(id => {
    const model = models.find(m => m.id === id);
    const row = document.createElement("label");
    row.className = "rp-row";
    row.style.setProperty("--series", colors[id]);
    const input = document.createElement("input"); input.type = "checkbox"; input.value = id;
    const name = document.createElement("span"); name.textContent = model.model;
    const score = document.createElement("span"); score.className = "rp-score";
    row.append(input,name,score); list.append(row);
    return {model,input,score};
  });
  function xy(i, r) {
    const angle = i * Math.PI * 2 / axes.length;
    return [225 + Math.sin(angle)*r, 195 - Math.cos(angle)*r];
  }
  function render() {
    const R = 132;
    const active = selection.active;
    let grid = "", fills = "", lines = "", labels = "";
    for (let i = 1; i <= 5; i++) grid += `<circle cx="225" cy="195" r="${R*i/5}" fill="none" stroke="${i === 5 ? '#b3b3b3':'#dedede'}"/>`;
    axes.forEach((a,i) => {
      const [x,y] = xy(i,R), [tx,ty] = xy(i,R+32);
      grid += `<path d="M225 195L${x} ${y}" stroke="#dedede"/>`;
      labels += `<text x="${tx}" y="${ty}" text-anchor="middle" class="rp-axis">${a.id}</text><text x="${tx}" y="${ty+15}" text-anchor="middle" class="rp-range">${a.min}%–${a.max}%</text>`;
    });
    for (const model of models.filter(m => active.has(m.id))) {
      const coords = axes.map((a,i) => {
        const t = a.max === a.min ? 0 : (Number(model.scores[a.id])-a.min)/(a.max-a.min);
        return xy(i, R*(.2+.8*t));
      });
      const pts = coords.map(p=>p.join(",")).join(" "), color = colors[model.id];
      const primary = ["seedance25","veo31_fast"].includes(model.id);
      fills += `<polygon points="${pts}" fill="${color}" fill-opacity="${primary ? .07 : .05}"/>`;
      lines += `<g data-series="${model.id}" stroke="${color}"><title>${model.model}</title><polygon points="${pts}" fill="none" stroke-linejoin="round" stroke-width="${primary ? 2.7 : 1.7}"/>`;
      if (primary || active.size <= 3) for (const [x,y] of coords) lines += `<circle cx="${x}" cy="${y}" r="3.25" fill="${color}" stroke="white" stroke-width="1"/>`;
      lines += "</g>";
    }
    svg.innerHTML = grid+fills+lines+labels;
    svg.setAttribute("aria-label","Radar chart showing "+(models.filter(m=>active.has(m.id)).map(m=>m.model).join(", ") || "no selected models"));
    for (const {model,input,score} of rows) {
      input.checked = active.has(model.id);
      score.textContent = model.scores[selection.metric]+"%";
    }
    panel.querySelector('[role="status"]').textContent = active.size+" / "+models.length;
    panel.querySelector('[data-bulk="all"]').disabled = active.size === models.length;
    panel.querySelector('[data-bulk="none"]').disabled = active.size === 0;
  }
  list.addEventListener("change", e => {
    if (e.target.checked) selection.active.add(e.target.value);
    else selection.active.delete(e.target.value);
    render();
  });
  panel.querySelector(".rp-actions").addEventListener("click", e => {
    const mode = e.target.dataset.bulk;
    if (!mode) return;
    selection.active = new Set(mode === "all" ? models.map(m=>m.id) : []);
    render();
  });
  select.addEventListener("change", () => { selection.metric = select.value; render(); });
  render();
}

function setupModelProfiles(data) {
  const panel = byId("profile-comparison");
  setupRadarPicker(panel, data, {active:new Set(data.models.map(model => model.id)), metric:"VCA"});
  panel.hidden = false;
}

function setupScoredExamples(examples) {
  const content = byId("scored-case");
  const previous = byId("scored-previous");
  const next = byId("scored-next");
  const toggle = byId("scored-autoplay");
  let index = 0;
  let automatic = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let inView = false;
  let videos = [];
  let start = null;

  function syncPlayback() {
    for (const video of videos) {
      if (!inView || document.hidden) video.pause();
      else if (automatic && !video.ended) video.play().catch(() => {});
    }
    toggle.textContent = automatic ? "Disable video autoplay" : "Enable video autoplay";
    toggle.setAttribute("aria-pressed", String(automatic));
  }

  function step(delta) {
    show(examples[(index + delta + examples.length) % examples.length]);
  }
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  toggle.addEventListener("click", () => {
    automatic = !automatic;
    if (!automatic) videos.forEach(video => video.pause());
    else if (videos.every(video => video.ended)) videos.forEach(video => { video.currentTime = 0; });
    syncPlayback();
  });
  content.addEventListener("keydown", event => {
    if (event.target !== content) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  content.addEventListener("touchstart", event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  content.addEventListener("touchcancel", () => { start = null; });
  content.addEventListener("touchend", event => {
    if (!start) return;
    const end = Array.from(event.changedTouches).find(touch => touch.identifier === start.identifier);
    if (end) {
      const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    }
    start = null;
  }, {passive: true});
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayback();
  }, {threshold: 0}).observe(content);
  document.addEventListener("visibilitychange", syncPlayback);
  function show(example) {
    index = examples.indexOf(example);
    for (const old of content.querySelectorAll("video")) {
      old.pause();
      old.removeAttribute("src");
      old.load();
    }
    videos = [];
    const heading = element("h3", example.name);
    const prompt = element("blockquote", example.prompt, "scored-prompt");
    const grid = byId("scored-pair");
    grid.replaceChildren();
    for (const clip of example.clips) {
      const card = element("figure", undefined, "scored-clip project-panel");
      const video = element("video");
      video.playsInline = true;
      video.muted = true;
      video.defaultMuted = true;
      videos.push(video);
      video.preload = "none";
      video.setAttribute("aria-label", example.id + " · " + clip.model + " · " + clip.score + "%");
      video.poster = clip.poster;
      video.src = clip.file;
      const caption = element("figcaption");
      const score = element("strong", clip.score.toFixed(2) + "%", "scored-number");
      caption.append(element("h4", clip.model), score);
      card.append(video, caption);
      grid.append(card);
    }
    byId("scored-intro").replaceChildren(heading, prompt);
    byId("scored-position").textContent = (index + 1) + " / " + examples.length;
    syncPlayback();
  }
  show(examples[0]);
}
readData("scored-examples").then(setupScoredExamples).catch(() => {
  byId("scored-status").textContent = "Scored examples could not be loaded. Reload the page to try again.";
});
