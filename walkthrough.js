// Animated walkthrough: how MultiObjBench evaluates one generated video.
// The example is the worked example of the paper's overview figure (Fig. 2). Boxes, crops, counts
// and verdicts are transcribed from the figure sources; each example's note says what is illustrative.

const A = "assets/walkthrough/";
const frac = ([x0, y0, x1, y1], w, h) => [x0 / w, y0 / h, x1 / w, y1 / h];
const T = (rect) => frac(rect, 720, 405); // teaser boxes are given in a 720 x 405 frame

const BLUE = "#3B6EA8", ORANGE = "#C8742B", CYAN = "#00A4D8", PINK = "#CF3F96";

export const EXAMPLES = [
  {
    id: "airport",
    label: "Airport crew",
    focus: "all five steps",
    source: "Paper Fig. 2 · generated video",
    prompt: [
      {t: "Outside a regional airport terminal, "},
      {t: "two white fuel trucks move toward a gate", g: 0},
      {t: " while "},
      {t: "two orange-vested ground crew members walk", g: 1},
      {t: "."},
    ],
    groups: [
      {cat: "fuel truck", count: 2, attribute: "white", action: "moves toward a gate"},
      {cat: "ground crew", count: 2, attribute: "orange vest", action: "walks"},
    ],
    totals: "4 slots in 2 categories",
    tracks: {"person 0": BLUE, "person 1": CYAN, "person 2": PINK, "truck 0": BLUE, "truck 1": CYAN},
    frames: [
      {src: A + "airport_frame_0500ms.jpg", t: "0.50 s", boxes: [{track: "person 0", r: [.004, .008, .212, .580]}], visible: [2, 1]},
      {src: A + "airport_frame_0750ms.jpg", t: "0.75 s", boxes: [{track: "person 0", r: [.077, .008, .241, .562]}], visible: [2, 2]},
      {src: A + "airport_frame_6s.jpg", t: "6.00 s", boxes: [{track: "person 0", r: [.412, .243, .482, .523]}], visible: [2, 3]},
    ],
    frameNote: "Only the box of track person 0 is drawn, as in the paper figure.",
    distinct: [["truck 0", "truck 1"], ["person 0", "person 1", "person 2"]],
    count: {
      rows: [{tracks: 2, requested: 2}, {tracks: 3, requested: 2}],
      metrics: [
        {id: "CP", value: "2 / 2", text: "both categories have a track"},
        {id: "VCA", value: "1 / 2", text: "only the trucks have the exact count"},
        {id: "ACE", value: "0", text: "not every category is exact"},
        {id: "FCA", value: "per frame", text: "same check on each of 24 sampled frames"},
      ],
    },
    verify: [
      {
        track: "person 0", view: 2,
        crops: [
          {src: A + "airport_frame_1s.jpg", r: frac([116, 0, 361, 413], 1280, 720), t: "1 s"},
          {src: A + "airport_frame_6s.jpg", r: frac([519, 168, 627, 381], 1280, 720), t: "6 s"},
        ],
        checks: [{req: "orange vest", kind: "attribute", ok: true}, {req: "walks", kind: "action", ok: true}],
      },
    ],
    match: {
      slots: ["crew slot 1", "crew slot 2"],
      tracks: ["person 0", "person 1", "person 2"],
      modes: [{
        name: "Joint",
        candidates: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
        matched: [[0, 1], [1, 0]],
        ok: true,
        result: "Both crew slots get their own track: crew Joint 2 / 2.",
      }],
      summary: [["Joint · crew", "2 / 2"], ["Joint · trucks", "1 / 2"], ["Joint · video", "3 / 4"]],
    },
    note: "Prompt, frames, the box of track person 0, the visible and distinct track counts, the two crops and the crew matching are those of the paper's overview figure. The verdict marks are illustrative, as in the paper. ACE follows from the two counts shown, and no FCA value is given because only three of the 24 sampled frames are shown.",
  },
];

const STEPS = [
  {id: "parse", name: "Parse", title: "Parse the prompt into requested instances"},
  {id: "track", name: "Track", title: "Track each requested category"},
  {id: "count", name: "Count", title: "Count distinct tracks per category"},
  {id: "verify", name: "Verify", title: "Verify each track on its own"},
  {id: "match", name: "Match", title: "Match slots to tracks one to one"},
];
const BEAT_MS = 1900;

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const SVG_NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}
const mark = (ok) => {
  const node = h("span", `wk-mark ${ok ? "ok" : "no"}`, ok ? "✓" : "✗");
  node.setAttribute("aria-label", ok ? "pass" : "fail");
  return node;
};
const categories = (ex) => [...new Set(ex.groups.map((g) => g.cat))];

function beatCounts(ex) {
  return {
    parse: ex.groups.length,
    track: ex.frames.length + 1,
    count: ex.count ? ex.count.rows.length + 1 : 0,
    verify: ex.verify ? ex.verify.reduce((n, v) => n + v.checks.length, 0) : 0,
    match: ex.match ? ex.match.modes.length * 2 + (ex.match.summary ? 1 : 0) : 0,
  };
}

export function setupWalkthrough(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const q = (selector) => root.querySelector(selector);
  const exHost = q("#walk-ex"), stepsHost = q("#walk-steps"), playButton = q("#walk-play"), replayButton = q("#walk-replay");
  const promptHost = q("#walk-prompt"), metaHost = q("#walk-meta"), frameHost = q("#walk-frame"), timesHost = q("#walk-times");
  const frameNote = q("#walk-frame-note"), badge = q("#walk-badge"), title = q("#walk-title"), status = q("#walk-status");
  const panel = q("#walk-panel"), note = q("#walk-note"), live = q("#walk-live");

  let ex = EXAMPLES[0];
  let beats = [];
  let beat = 0;
  let playing = false;
  let timer = 0;
  let autoPaused = false;
  let started = false;

  const exButtons = EXAMPLES.map((example) => {
    const button = h("button");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.append(h("b", undefined, example.label), h("span", undefined, example.focus));
    button.addEventListener("click", () => { select(example); if (!reduced) setPlaying(true); });
    exHost.append(button);
    return button;
  });

  if (EXAMPLES.length < 2) exHost.style.display = "none";

  const stepButtons = STEPS.map((step, index) => {
    const item = h("li");
    const button = h("button");
    button.type = "button";
    button.append(h("i", undefined, String(index + 1)), h("span", undefined, step.name), h("em"));
    button.addEventListener("click", () => {
      const first = beats.findIndex((b) => b.step === step.id);
      if (first < 0) return;
      const last = beats.map((b) => b.step).lastIndexOf(step.id);
      go(playing ? first : last);
    });
    item.append(button);
    stepsHost.append(item);
    return button;
  });

  const image = h("img");
  image.alt = "";
  image.decoding = "async";
  const boxLayer = h("div", "wk-boxes");
  const timeChip = h("span", "wk-time");
  frameHost.append(image, boxLayer, timeChip);

  function select(example) {
    ex = example;
    const counts = beatCounts(ex);
    beats = [];
    for (const step of STEPS) for (let i = 0; i < counts[step.id]; i++) beats.push({step: step.id, local: i, of: counts[step.id]});
    exButtons.forEach((button, i) => button.setAttribute("aria-checked", String(EXAMPLES[i] === ex)));
    metaHost.textContent = ex.source;
    note.textContent = ex.note;
    frameNote.textContent = ex.frameNote ?? "";
    timesHost.replaceChildren(...ex.frames.map((frame) => h("span", undefined, frame.t)));
    for (const frame of ex.frames) { const preload = new Image(); preload.src = frame.src; }
    beat = 0;
    render();
  }

  function setPlaying(on) {
    playing = on;
    autoPaused = false;
    clearTimeout(timer);
    if (on && beat >= beats.length - 1) beat = 0;
    if (on) { render(); schedule(); }
    updateControls();
  }
  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    timer = setTimeout(() => {
      if (beat >= beats.length - 1) { playing = false; updateControls(); return; }
      beat += 1;
      render();
      schedule();
    }, BEAT_MS);
  }
  function go(index) {
    beat = Math.max(0, Math.min(beats.length - 1, index));
    render();
    if (playing) schedule();
  }
  function updateControls() {
    const atEnd = beat >= beats.length - 1;
    playButton.textContent = playing ? "Pause" : atEnd ? "Play again" : "Play";
    playButton.setAttribute("aria-pressed", String(playing));
    root.classList.toggle("is-playing", playing);
  }
  playButton.addEventListener("click", () => setPlaying(!playing));
  replayButton.addEventListener("click", () => { beat = 0; setPlaying(true); });
  root.addEventListener("keydown", (event) => {
    if (event.target.closest("#walk-ex")) return;
    if (event.key === "ArrowRight") { event.preventDefault(); go(beat + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); go(beat - 1); }
  });

  /* ----- left column ----- */

  function renderPrompt(activeGroup, parsedUpTo) {
    promptHost.replaceChildren(...ex.prompt.map((part) => {
      if (part.g === undefined) return document.createTextNode(part.t);
      const span = h("mark", undefined, part.t);
      if (part.g <= parsedUpTo) span.classList.add("on");
      if (part.g === activeGroup) span.classList.add("now");
      return span;
    }));
  }

  function renderFrame(index, {boxes = true, focus = null, fresh = false} = {}) {
    const frame = ex.frames[index];
    if (image.getAttribute("src") !== frame.src) image.src = frame.src;
    timeChip.textContent = frame.t;
    [...timesHost.children].forEach((chip, i) => chip.classList.toggle("on", i === index));
    boxLayer.replaceChildren();
    if (!boxes) return;
    for (const [i, box] of frame.boxes.entries()) {
      const [x0, y0, x1, y1] = box.r;
      const node = h("div", "wk-box");
      node.style.cssText = `left:${x0 * 100}%;top:${y0 * 100}%;width:${(x1 - x0) * 100}%;height:${(y1 - y0) * 100}%;--c:${ex.tracks[box.track]};--d:${i * 110}ms`;
      if (fresh) node.classList.add("is-new");
      if (focus && focus !== box.track) node.classList.add("dim");
      node.append(h("b", undefined, box.track));
      boxLayer.append(node);
    }
  }

  /* ----- step panels: each returns the status sentence ----- */

  const chip = (track) => {
    const node = h("span", "wk-track");
    node.style.setProperty("--c", ex.tracks[track]);
    node.append(h("i"), document.createTextNode(track));
    return node;
  };

  function panelParse(local) {
    const list = h("div", "wk-groups");
    ex.groups.forEach((group, i) => {
      if (i > local) return;
      const card = h("div", `wk-group${i === local ? " is-new" : ""}`);
      const head = h("div", "wk-group-head");
      head.append(h("strong", undefined, group.cat), h("span", "wk-count", `count ${group.count}`));
      const slots = h("span", "wk-slots");
      for (let k = 0; k < group.count; k++) slots.append(h("i"));
      slots.append(document.createTextNode(`${group.count} ${group.count === 1 ? "slot" : "slots"}`));
      head.append(slots);
      const body = h("dl");
      body.append(h("dt", undefined, "attribute"), h("dd", undefined, group.attribute), h("dt", undefined, "action"), h("dd", undefined, group.action));
      card.append(head, body);
      list.append(card);
    });
    panel.append(list);
    if (local === ex.groups.length - 1 && ex.totals) panel.append(h("p", "wk-foot is-new", ex.totals));
    const group = ex.groups[local];
    return `“${ex.prompt.find((part) => part.g === local).t}” becomes ${group.count} ${group.count === 1 ? "slot" : "slots"} of category ${group.cat}, each with its own attribute and action.`;
  }

  function panelTrack(local) {
    const cats = categories(ex);
    const shown = Math.min(local, ex.frames.length - 1);
    const table = h("table", "wk-table");
    const head = h("tr");
    head.append(h("th", undefined, "frame"), ...cats.map((cat) => h("th", undefined, `${cat} tracks visible`)));
    table.append(head);
    ex.frames.forEach((frame, i) => {
      if (i > shown) return;
      const row = h("tr", i === local ? "is-new" : "");
      const visible = frame.visible ?? [frame.boxes.length];
      row.append(h("td", undefined, frame.t), ...visible.map((n) => h("td", "num", `× ${n}`)));
      table.append(row);
    });
    panel.append(table);
    if (local >= ex.frames.length) {
      const wrap = h("div", "wk-distinct is-new");
      wrap.append(h("h5", undefined, "Distinct tracks over the clip"));
      ex.distinct.forEach((ids, i) => {
        const row = h("div", "wk-distinct-row");
        row.append(h("span", "wk-cat", ex.distinctLabel ?? cats[i]));
        if (ex.spans) {
          const bars = h("div", "wk-spans");
          for (const id of ids) {
            const [a, b] = ex.spans.bars[id];
            const line = h("div", "wk-span");
            line.style.setProperty("--c", ex.tracks[id]);
            line.style.setProperty("--a", `${a / ex.spans.clip * 100}%`);
            line.style.setProperty("--w", `${(b - a) / ex.spans.clip * 100}%`);
            line.append(h("b", undefined, id), h("span"));
            bars.append(line);
          }
          const axis = h("div", "wk-axis");
          axis.append(h("span", undefined, "0"), h("span", undefined, `${ex.spans.clip} s`));
          bars.append(axis);
          row.append(bars);
        } else {
          const chips = h("div", "wk-chips");
          chips.append(...ids.map(chip), h("span", "wk-eq", `${ids.length} ${ids.length === 1 ? "track" : "tracks"}`));
          row.append(chips);
        }
        wrap.append(row);
      });
      panel.append(wrap);
      const total = ex.distinct.map((ids, i) => `${ids.length} ${ex.distinctLabel ?? cats[i]}`).join(" and ");
      return `Over the whole clip, SAM 3.1 retains ${total} ${ex.distinct.flat().length === 1 ? "track" : "tracks"}. A track is one distinct instance, however many frames it appears in.`;
    }
    return `Frame at ${ex.frames[local].t}: SAM 3.1 is queried with each category name and follows every instance it finds across the 24 sampled frames.`;
  }

  function panelCount(local) {
    const cats = categories(ex);
    const table = h("table", "wk-table wk-counts");
    const head = h("tr");
    head.append(h("th", undefined, "category"), h("th", undefined, "tracks"), h("th", undefined, "requested"), h("th", undefined, "present"), h("th", undefined, "exact"));
    table.append(head);
    ex.count.rows.forEach((row, i) => {
      if (i > local) return;
      const tr = h("tr", i === local ? "is-new" : "");
      const exact = row.tracks === row.requested;
      const present = h("td"), same = h("td");
      present.append(mark(row.tracks >= 1));
      same.append(mark(exact));
      tr.append(h("td", undefined, cats[i]), h("td", "num found", String(row.tracks)), h("td", "num req", String(row.requested)), present, same);
      table.append(tr);
    });
    panel.append(table);
    if (local >= ex.count.rows.length) {
      const pills = h("div", "wk-metrics");
      ex.count.metrics.forEach((metric, i) => {
        const pill = h("div", "wk-metric is-new");
        pill.style.setProperty("--d", `${i * 160}ms`);
        const value = h("strong", undefined, metric.value);
        if (metric.ok !== undefined) value.append(mark(metric.ok));
        pill.append(h("span", undefined, metric.id), value, h("small", undefined, metric.text));
        pills.append(pill);
      });
      panel.append(pills);
      return ex.id === "snowmobile"
        ? "Each frame shown contains three snowmobiles, so a per-frame count matches the request. Counting distinct tracks finds four."
        : "Category Presence asks whether each category has a track. Video Count Accuracy asks whether the number of distinct tracks equals the request.";
    }
    const row = ex.count.rows[local];
    return `${cats[local]}: ${row.tracks} distinct ${row.tracks === 1 ? "track" : "tracks"}, ${row.requested} requested. ${row.tracks === row.requested ? "The count is exact." : "The category is present, but the count is wrong."}`;
  }

  function cropNode(crop, color) {
    const [x0, y0, x1, y1] = crop.r;
    const figure = h("figure", "wk-crop");
    const box = h("div");
    box.style.setProperty("--c", color);
    const img = h("img");
    img.alt = "";
    img.src = crop.src;
    box.style.aspectRatio = String(((x1 - x0) * 16 / 9) / (y1 - y0)); // every example frame is 16:9
    img.style.cssText = `width:${100 / (x1 - x0)}%;left:${-x0 / (x1 - x0) * 100}%;top:${-y0 / (y1 - y0) * 100}%`;
    box.append(img);
    figure.append(box, h("figcaption", undefined, crop.t));
    return figure;
  }

  function panelVerify(local) {
    let seen = 0;
    let sentence = "";
    let focus = null;
    for (const item of ex.verify) {
      if (seen > local) break;
      const card = h("div", `wk-verify${seen === local ? " is-new" : ""}`);
      const crops = h("div", "wk-crops");
      crops.append(...item.crops.map((crop) => cropNode(crop, ex.tracks[item.track])));
      const body = h("div", "wk-verify-body");
      const head = h("p", "wk-verify-head");
      head.append(chip(item.track));
      if (item.title) head.append(document.createTextNode(` ${item.title}`));
      body.append(head);
      item.checks.forEach((check, k) => {
        const index = seen + k;
        const row = h("div", `wk-check${index === local ? " is-new" : ""}${index > local ? " pending" : ""}`);
        row.append(h("span", "wk-kind", check.kind), h("span", "wk-req", check.req));
        if (index <= local) {
          const verdict = h("span", `wk-verdict ${check.ok ? "ok" : "no"}`);
          verdict.append(mark(check.ok), document.createTextNode(check.ok ? " pass" : " fail"));
          row.append(verdict);
        } else {
          row.append(h("span", "wk-verdict wait", "…"));
        }
        if (index === local) {
          focus = item;
          sentence = `Qwen3-VL sees track ${item.track} boxed and cropped over time and checks “${check.req}” on that object alone: ${check.ok ? "pass" : "fail"}.`;
        }
        body.append(row);
      });
      card.append(crops, body);
      panel.append(card);
      seen += item.checks.length;
    }
    return {sentence, focus};
  }

  function panelMatch(local) {
    const {slots, tracks, modes, summary} = ex.match;
    const modeIndex = Math.min(Math.floor(local / 2), modes.length - 1);
    const mode = modes[modeIndex];
    const matchedShown = local >= modes.length * 2 || local % 2 === 1;
    const fresh = local < modes.length * 2;

    const tabs = h("div", "wk-modes");
    modes.forEach((m, i) => {
      const done = i < modeIndex || (i === modeIndex && matchedShown);
      const tab = h("span", `wk-mode${i === modeIndex ? " on" : ""}`, m.name);
      if (done) tab.append(mark(m.ok));
      tabs.append(tab);
    });
    if (modes.length > 1) panel.append(tabs);

    const W = 340, H = 188, top = 46, bottom = 116;
    const tx = (i) => W * (i + 1) / (tracks.length + 1);
    const sx = (i) => W * (i + 1) / (slots.length + 1);
    const graph = s("svg", {viewBox: `0 0 ${W} ${H}`, class: "wk-graph", role: "img"});
    graph.setAttribute("aria-label", `${mode.name} matching between ${slots.length} requested ${slots.length === 1 ? "slot" : "slots"} and ${tracks.length} tracks`);
    graph.append(s("text", {x: 6, y: 14, class: "wk-g-cap found"}, "tracks in the video"), s("text", {x: 6, y: H - 4, class: "wk-g-cap req"}, "slots requested by the prompt"));
    const isMatched = (pair) => mode.matched.some(([a, b]) => a === pair[0] && b === pair[1]);
    for (const pair of mode.candidates) {
      if (matchedShown && isMatched(pair)) continue;
      graph.append(s("line", {x1: sx(pair[0]), y1: bottom - 15, x2: tx(pair[1]), y2: top + 15, class: `wk-edge${fresh && !matchedShown ? " is-new" : ""}`, pathLength: 1}));
    }
    if (matchedShown) {
      for (const pair of mode.matched) {
        graph.append(s("line", {x1: sx(pair[0]), y1: bottom - 15, x2: tx(pair[1]), y2: top + 15, class: `wk-edge on${fresh ? " is-new" : ""}`, pathLength: 1}));
      }
    }
    tracks.forEach((id, i) => {
      const used = matchedShown && mode.matched.some(([, b]) => b === i);
      const g = s("g", {class: `wk-node${used ? " used" : ""}`, style: `--c:${ex.tracks[id]}`});
      g.append(s("circle", {cx: tx(i), cy: top, r: 14}), s("text", {x: tx(i), y: top + 4, "text-anchor": "middle"}, id.replace(/^\D+\s/, "")));
      graph.append(g);
    });
    slots.forEach((label, i) => {
      const filled = matchedShown && mode.matched.some(([a]) => a === i);
      const g = s("g", {class: `wk-slot${filled ? " filled" : ""}${matchedShown && !filled ? " empty" : ""}`});
      g.append(s("rect", {x: sx(i) - 15, y: bottom - 14, width: 30, height: 28, rx: 8}), s("text", {x: sx(i), y: bottom + 30, "text-anchor": "middle"}, label));
      if (matchedShown) g.append(s("text", {x: sx(i), y: bottom + 5, "text-anchor": "middle", class: "wk-slot-mark"}, filled ? "✓" : "✗"));
      graph.append(g);
    });
    panel.append(graph);

    const legend = h("p", "wk-legend");
    legend.append(h("i", "cand"), document.createTextNode("eligible pair"), h("i", "match"), document.createTextNode("matched 1:1"));
    panel.append(legend);

    if (summary && local >= modes.length * 2) {
      const pills = h("div", "wk-metrics");
      summary.forEach(([name, value], i) => {
        const pill = h("div", "wk-metric is-new");
        pill.style.setProperty("--d", `${i * 160}ms`);
        pill.append(h("span", undefined, name), h("strong", undefined, value));
        pills.append(pill);
      });
      panel.append(pills);
      return "Joint fulfillment is the share of slots matched to a track that passes both the attribute and the action. Here 3 of the 4 slots are fulfilled.";
    }
    if (!matchedShown) {
      return mode.candidates.length
        ? `${mode.name}: a slot and a track are an eligible pair when the track passes the slot's ${mode.name === "Joint" ? "attribute and action" : mode.name.toLowerCase()} checks.`
        : `${mode.name}: a pair is eligible only if one track passes both the attribute and the action check. No track does.`;
    }
    return `${mode.name}: ${mode.result}${mode.candidates.length ? " Each track can fill at most one slot." : ""}`;
  }

  /* ----- render one beat ----- */

  function render() {
    const current = beats[beat];
    const step = STEPS.find((item) => item.id === current.step);
    const stepIndex = STEPS.indexOf(step);
    stepButtons.forEach((button, i) => {
      const id = STEPS[i].id;
      const total = beats.filter((b) => b.step === id).length;
      const done = beats.slice(0, beat + 1).filter((b) => b.step === id).length;
      button.disabled = total === 0;
      button.classList.toggle("on", i === stepIndex);
      button.classList.toggle("done", total > 0 && done === total && i !== stepIndex);
      button.title = total === 0 ? "The paper figure for this example does not cover this step" : STEPS[i].title;
      button.querySelector("em").style.setProperty("--p", total ? `${done / total * 100}%` : "0%");
      if (i === stepIndex) button.setAttribute("aria-current", "step"); else button.removeAttribute("aria-current");
    });
    badge.textContent = `Step ${stepIndex + 1} of ${STEPS.length} · ${step.name}`;
    title.textContent = step.title;
    panel.replaceChildren();
    panel.dataset.step = step.id;

    const last = ex.frames.length - 1;
    let sentence = "";
    if (step.id === "parse") {
      renderPrompt(current.local, current.local);
      renderFrame(0, {boxes: false});
      sentence = panelParse(current.local);
    } else {
      renderPrompt(-1, Infinity);
      if (step.id === "track") {
        const index = Math.min(current.local, last);
        renderFrame(index, {fresh: current.local <= last});
        sentence = panelTrack(current.local);
      } else if (step.id === "count") {
        renderFrame(last);
        sentence = panelCount(current.local);
      } else if (step.id === "verify") {
        const result = panelVerify(current.local);
        sentence = result.sentence;
        renderFrame(result.focus?.view ?? last, {focus: result.focus?.track});
      } else {
        renderFrame(last);
        sentence = panelMatch(current.local);
      }
    }
    status.textContent = sentence;
    live.textContent = `${step.name}. ${sentence}`;
    updateControls();
  }

  select(EXAMPLES[0]);
  if (reduced) {
    go(beats.map((b) => b.step).lastIndexOf("parse"));
  } else {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started) { started = true; setPlaying(true); }
      else if (!entry.isIntersecting && playing) { setPlaying(false); autoPaused = true; }
      else if (entry.isIntersecting && autoPaused) { playing = true; autoPaused = false; schedule(); updateControls(); }
    }, {threshold: 0.35}).observe(root);
  }
}
