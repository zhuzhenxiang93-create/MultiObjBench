// Animated walkthrough: how MultiObjBench evaluates one generated video.
// The example is the worked example of the paper's overview figure (Fig. 2, the airport prompt). The steps
// follow Sec. 3.3 "Evaluation Protocol". EXAMPLE.note lists what is taken from the figure and what is
// illustrative; everything marked illustrative below was chosen to agree with the figure's scores.
//
// Structure: the left column (prompt, frame, sampled-frame strip, ledger of slots and tracks) is built once
// and only updated, so its parts can transition. The right panel is rebuilt for each beat; elements that
// continue an object from the left column fly in from it (FLIP).

const A = "assets/walkthrough/";
const px = ([x0, y0, x1, y1]) => [x0 / 1280, y0 / 720, x1 / 1280, y1 / 720];
const BLUE = "#3B6EA8", CYAN = "#00A4D8", PINK = "#CF3F96", GREY = "#8a9099";
const T_FRAMES = 24, MIN_FRAMES = 2, MIN_SCORE = 0.7;
const EASE = "cubic-bezier(.2, .7, .2, 1)";

// Verdicts: "pass" | "fail" | "uncertain". A requirement passes only if predicate and binding both pass.
const P = "pass", F = "fail", U = "uncertain";
const GLYPH = {[P]: "✓", [F]: "✗", [U]: "?"};

const EXAMPLE = {
  source: "Paper Fig. 2 · generated video",
  prompt: [
    {t: "Outside a regional airport terminal, "},
    {t: "two white fuel trucks move toward a gate", g: 0},
    {t: " while "},
    {t: "two orange-vested ground crew members walk", g: 1},
    {t: "."},
  ],
  groups: [
    {cat: "fuel truck", short: "trucks", query: "truck", count: 2, attribute: "white", action: "moves toward a gate", slot: "truck slot"},
    {cat: "ground crew", short: "crew", query: "person", count: 2, attribute: "orange vest", action: "walks", slot: "crew slot"},
  ],
  totals: "4 slots in 2 categories",
  // Seedance 2.5, mid_n04_002. Source-frame indices at 24 fps and retained counts from the SAM receipts.
  frames: [
    // [source frame, visible trucks, visible people, paper image, paper box for person 0]
    [0, 1, 1], [6, 2, 1],
    [12, 2, 1, "airport_frame_0500ms.jpg", [.004, .008, .212, .580]],
    [18, 2, 2, "airport_frame_0750ms.jpg", [.077, .008, .241, .562]],
    [25, 2, 3], [31, 2, 3], [37, 2, 3], [43, 2, 3], [50, 2, 3],
    [56, 2, 3], [62, 2, 3], [68, 2, 3], [75, 2, 3], [81, 2, 3],
    [87, 2, 3], [93, 2, 3], [100, 2, 3], [106, 2, 3], [112, 2, 3],
    [118, 2, 3], [125, 2, 3], [131, 2, 3], [137, 2, 3],
    [144, 2, 3, "airport_frame_6s.jpg", [.412, .243, .482, .523]],
  ].map(([sourceFrame, trucks, people, asset, box], tick) => ({
    src: A + (asset ?? `airport_f${String(sourceFrame).padStart(3, "0")}.jpg`),
    t: (sourceFrame / 24).toFixed(2) + " s", tick,
    visible: [trucks, people], boxes: box ? [{track: "person 0", r: box}] : [],
  })),
  frameNote: "The three frames used in Fig. 2 show its box for person 0.",
  // Candidate tracks. `first`/`last` (ticks seen) and `score` are illustrative readouts that agree with the
  // figure's visible-track counts; the retained totals (2 trucks, 3 persons) are those of Fig. 2. The last
  // candidate is an illustrative spurious detection.
  tracks: [
    {id: "truck 0", group: 0, color: BLUE, first: 0, last: 23, score: 0.96,
      crops: [{src: A + "airport_frame_6s.jpg", r: [0, 0, .46, .53], t: "6 s"}], illustrativeCrop: true,
      checks: [{kind: "attribute", predicate: P, binding: P}, {kind: "action", predicate: P, binding: P, times: ["0.50 s", "6.00 s"]}]},
    {id: "truck 1", group: 0, color: CYAN, first: 1, last: 23, score: 0.94,
      crops: [{src: A + "airport_frame_6s.jpg", r: [.53, 0, 1, .54], t: "6 s"}], illustrativeCrop: true,
      checks: [{kind: "attribute", predicate: P, binding: P},
        {kind: "action", predicate: P, binding: F, times: ["0.50 s", "6.00 s"], why: "A truck does move toward the gate, but the motion is attributed to the neighbouring truck, not to the boxed one."}]},
    {id: "person 0", group: 1, color: BLUE, first: 0, last: 23, score: 0.93,
      crops: [{src: A + "airport_frame_1s.jpg", r: px([116, 0, 361, 413]), t: "1 s"}, {src: A + "airport_frame_6s.jpg", r: px([519, 168, 627, 381]), t: "6 s"}],
      checks: [{kind: "attribute", predicate: P, binding: P}, {kind: "action", predicate: P, binding: P, times: ["1 s", "6 s"]}]},
    {id: "person 1", group: 1, color: CYAN, first: 3, last: 23, score: 0.90,
      crops: [{src: A + "airport_frame_6s.jpg", r: [.545, .27, .61, .51], t: "6 s"}], illustrativeCrop: true,
      checks: [{kind: "attribute", predicate: P, binding: P}, {kind: "action", predicate: P, binding: P, times: ["0.75 s", "6.00 s"]}]},
    {id: "person 2", group: 1, color: PINK, first: 4, last: 23, score: 0.84,
      crops: [], // no crop in the paper figure and no safe way to tell which detection this is
      checks: [{kind: "attribute", predicate: P, binding: P}, {kind: "action", predicate: P, binding: P, times: ["3.00 s", "6.00 s"]}]},
    {id: "person 3", group: 1, color: GREY, first: 9, last: 9, score: 0.52, spurious: true},
  ],
  // The matching drawn in Fig. 2 for the crew slots: [slot, track index within the group].
  figureMatching: {1: [[0, 1], [1, 0]]},
  note: [
    ["From the paper's Fig. 2", "the prompt and its annotation (two groups, four slots); the three frames with the box of track person 0; the visible-track counts per frame and the distinct-track counts (2 truck tracks, 3 person tracks); the two crops of person 0 and its two passing checks; the crew matching with all six pairs eligible; and the scores crew 2 / 2, trucks 1 / 2 and Joint 3 / 4. Cat. Presence 2 / 2 and Video Count Acc. 1 / 2 are also in the figure, where they are derived from its track counts. ACE 0 follows from the same counts. The timeline shows all 24 samples from the original Seedance 2.5 clip, with visible counts from its evaluation records."],
    ["Illustrative", "the dropped candidate “person 3” and every frames-seen and mean-score readout, with the track bars on the 24-frame strip; the crops of truck 0, truck 1 and person 1, which are cut from the 6 s frame without knowing which object carries which track id; the verdicts of every track other than person 0, including which truck fails and why; and the times listed for the action checks. These were chosen to agree with the figure's scores. The paper marks the verdicts in its own figure as illustrative too."],
  ],
};
for (const track of EXAMPLE.tracks) track.frames = track.last - track.first + 1;

const retained = EXAMPLE.tracks.filter((track) => !track.spurious);
const passes = (check) => check.predicate === P && check.binding === P;
const eligible = (track) => track.checks.every(passes); // e = a · b for a slot of the track's category
const groupTracks = (g) => retained.filter((track) => track.group === g);

// Maximum bipartite matching (augmenting paths). Every slot of a group has the same requirements, so a
// slot is adjacent to every eligible track of its category.
function maxMatching(slots, tracks) {
  const owner = new Map();
  const trySlot = (slot, seen) => {
    for (const [i, track] of tracks.entries()) {
      if (!eligible(track) || seen.has(i)) continue;
      seen.add(i);
      if (!owner.has(i) || trySlot(owner.get(i), seen)) { owner.set(i, slot); return true; }
    }
    return false;
  };
  for (let slot = 0; slot < slots; slot++) trySlot(slot, new Set());
  return [...owner].map(([track, slot]) => [slot, track]).sort((x, y) => x[0] - y[0]);
}
const MATCH = EXAMPLE.groups.map((group, g) => {
  const tracks = groupTracks(g);
  const computed = maxMatching(group.count, tracks);
  const drawn = EXAMPLE.figureMatching[g];
  const valid = drawn && drawn.length === computed.length && drawn.every(([, t]) => eligible(tracks[t]));
  const candidates = [];
  for (let slot = 0; slot < group.count; slot++) tracks.forEach((track, t) => { if (eligible(track)) candidates.push([slot, t]); });
  return {group, tracks, candidates, matched: valid ? drawn : computed};
});
const FULFILLED = MATCH.reduce((n, m) => n + m.matched.length, 0);
const SLOTS = EXAMPLE.groups.reduce((n, group) => n + group.count, 0);

const STEPS = [
  {id: "parse", name: "Parse", title: "Parse the prompt into requested instances"},
  {id: "track", name: "Track", title: "Track each requested category"},
  {id: "count", name: "Count", title: "Count distinct tracks per category"},
  {id: "verify", name: "Verify", title: "Verify every track against every requirement"},
  {id: "match", name: "Match", title: "Match slots to tracks one to one"},
];
const BEAT_MS = 2300;
const TRACK = {queries: 0, firstFrame: 1, candidates: EXAMPLE.frames.length + 1, filter: EXAMPLE.frames.length + 2};
const MATCH_ORDER = [1, 0]; // crew first, as in the figure
const BEATS = {
  parse: EXAMPLE.groups.length,
  track: TRACK.filter + 1,
  count: EXAMPLE.groups.length + 1,
  verify: retained.reduce((n, track) => n + track.checks.length, 0),
  match: MATCH.length * 2 + 1,
};

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const SVG_NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
const mark = (ok) => {
  const node = h("span", `wk-mark ${ok ? "ok" : "no"}`, ok ? "✓" : "✗");
  node.setAttribute("aria-label", ok ? "pass" : "fail");
  return node;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const shortId = (track) => track.id.replace(/^\D+\s/, "");
const delay = (node, ms) => { node.style.setProperty("--d", `${ms}ms`); return node; };

export function setupWalkthrough(root) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = window.matchMedia("(min-width: 1180px)");
  const q = (selector) => root.querySelector(selector);
  const stepsHost = q("#walk-steps"), playButton = q("#walk-play"), replayButton = q("#walk-replay");
  const promptHost = q("#walk-prompt"), metaHost = q("#walk-meta"), frameHost = q("#walk-frame"), stripHost = q("#walk-times");
  const frameNote = q("#walk-frame-note"), badge = q("#walk-badge"), title = q("#walk-title"), status = q("#walk-status");
  const panel = q("#walk-panel"), note = q("#walk-note"), live = q("#walk-live");

  const ex = EXAMPLE;
  const beats = [];
  for (const step of STEPS) for (let i = 0; i < BEATS[step.id]; i++) beats.push({step: step.id, local: i});
  let beat = 0;
  let shown = -1;        // beat of the previous render
  let playing = false;
  let timer = 0;
  let autoPaused = false;
  let started = false;
  let flights = [];      // [element, source element, delay ms] queued while a beat is built
  let afterLayout = [];  // callbacks that need the final layout of the beat

  const motion = () => !reduced && document.documentElement.classList.contains("anim");
  const canFly = () => motion() && wide.matches && beat === shown + 1;

  // FLIP: start `node` at the place and size of `source`, then let it settle where the layout put it.
  function fly(node, source, wait = 0) {
    const from = source.getBoundingClientRect(), to = node.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const clamp = (value) => Math.max(.35, Math.min(2.2, value));
    const sx = clamp(from.width / to.width), sy = clamp(from.height / to.height);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
    node.animate([
      {transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0},
      {opacity: 1, offset: .25},
      {transform: "none", opacity: 1},
    ], {duration: 450, delay: wait, easing: EASE, fill: "backwards"});
    source.animate([{boxShadow: "0 0 0 0 var(--pulse)"}, {boxShadow: "0 0 0 7px transparent"}], {duration: 450, delay: wait, easing: EASE});
  }
  function countUp(node, to, wait = 0) {
    node.textContent = String(to);
    if (!motion() || to < 1) return;
    node.textContent = "0";
    const start = performance.now() + wait, span = 220 + 110 * to;
    const frame = (now) => {
      if (!node.isConnected) return;
      const k = Math.max(0, Math.min(1, (now - start) / span));
      node.textContent = String(Math.round(to * (1 - (1 - k) ** 2)));
      if (k < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ----- controls ----- */

  const stepButtons = STEPS.map((step, index) => {
    const item = h("li");
    const button = h("button");
    button.type = "button";
    button.title = step.title;
    button.append(h("i", undefined, String(index + 1)), h("span", undefined, step.name), h("em"));
    button.addEventListener("click", () => {
      const first = beats.findIndex((b) => b.step === step.id);
      const last = beats.map((b) => b.step).lastIndexOf(step.id);
      go(playing ? first : last);
    });
    item.append(button);
    stepsHost.append(item);
    return button;
  });

  function setPlaying(on) {
    playing = on;
    autoPaused = false;
    clearTimeout(timer);
    if (on && beat >= beats.length - 1) { beat = 0; shown = -1; }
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
  replayButton.addEventListener("click", () => { beat = 0; shown = -1; setPlaying(true); });
  root.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") { event.preventDefault(); go(beat + 1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); go(beat - 1); }
  });
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (beats[beat].step !== "match") return;
      render(); // the edges follow the layout; redraw them without replaying the beat
      root.classList.add("quiet");
    }, 150);
  });

  /* ----- left column: built once, updated per beat ----- */

  metaHost.textContent = ex.source;
  frameNote.textContent = ex.frameNote;
  note.replaceChildren(...ex.note.map(([label, text]) => {
    const p = h("p");
    p.append(h("b", undefined, `${label}: `), document.createTextNode(text));
    return p;
  }));

  const phrases = [];
  promptHost.replaceChildren(...ex.prompt.map((part) => {
    if (part.g === undefined) return document.createTextNode(part.t);
    return phrases[part.g] = h("mark", undefined, part.t);
  }));

  // Frame: two stacked images so that frames crossfade.
  const layers = [h("img"), h("img")];
  for (const layer of layers) { layer.alt = ""; layer.decoding = "async"; }
  let topLayer = 0, frameSrc = "";
  const boxLayer = h("div", "wk-boxes");
  const timeChip = h("span", "wk-time");
  frameHost.append(...layers, boxLayer, timeChip);
  for (const frame of ex.frames) { const preload = new Image(); preload.src = frame.src; }

  function renderFrame(index, {boxes = true, focus = null} = {}) {
    const frame = ex.frames[index];
    const changed = frameSrc !== frame.src;
    if (changed) {
      const next = layers[1 - topLayer];
      next.src = frame.src;
      next.classList.add("on");
      layers[topLayer].classList.remove("on");
      topLayer = 1 - topLayer;
      frameSrc = frame.src;
    }
    timeChip.textContent = frame.t;
    const had = boxLayer.childElementCount > 0;
    boxLayer.replaceChildren();
    if (!boxes) return;
    for (const box of frame.boxes) {
      const [x0, y0, x1, y1] = box.r;
      const track = ex.tracks.find((item) => item.id === box.track);
      const node = h("div", "wk-box");
      node.style.cssText = `left:${x0 * 100}%;top:${y0 * 100}%;width:${(x1 - x0) * 100}%;height:${(y1 - y0) * 100}%;--c:${track.color}`;
      if (changed || !had) node.classList.add("is-new");
      if (focus && focus !== box.track) node.classList.add("dim");
      node.append(h("b", undefined, box.track));
      boxLayer.append(node);
    }
  }

  // Strip of the 24 sampled frames: ticks, sampled thumbnails, a playhead and one bar per track.
  const lane = h("div", "wk-lane");
  const ticks = h("div", "wk-ticks");
  for (let i = 0; i < T_FRAMES; i++) ticks.append(h("i", ex.frames.some((frame) => frame.tick === i) ? "real" : ""));
  const at = (tick) => `${(tick + .5) / T_FRAMES * 100}%`;
  const thumbs = ex.frames.map((frame) => {
    const thumb = h("span", "wk-thumb");
    thumb.style.left = at(frame.tick);
    thumb.title = frame.t;
    const img = h("img");
    img.alt = "";
    img.src = frame.src;
    thumb.append(img, h("small", undefined, frame.t));
    return thumb;
  });
  const playhead = h("div", "wk-playhead");
  const bars = ex.tracks.map((track) => {
    const row = h("div", "wk-bar-row");
    row.style.setProperty("--c", track.color);
    const label = h("span", "wk-bar-id", track.id);
    const bar = h("span", "wk-bar");
    bar.style.left = `${track.first / T_FRAMES * 100}%`;
    row.append(label, bar);
    return {track, row, label, bar};
  });
  const thumbRow = h("div", "wk-thumbs");
  thumbRow.append(...thumbs);
  const barRows = h("div", "wk-bars");
  barRows.append(...bars.map((item) => item.row));
  lane.append(thumbRow, ticks, barRows, playhead);
  const stripHead = h("p", "wk-strip-head");
  stripHead.append(document.createTextNode(`${T_FRAMES} uniformly sampled frames `), h("span", "wk-illus", "track bars illustrative"));
  const viewport = h("div", "wk-strip-viewport");
  viewport.append(lane);
  stripHost.replaceChildren(stripHead, viewport);
  let lastTick = -1;

  function renderStrip(tick, filtered) {
    const sweep = Math.abs(tick - lastTick);
    const duration = !motion() ? 0 : sweep > 6 ? 1100 : 420;
    lane.classList.toggle("live", tick >= 0);
    playhead.style.transitionDuration = `${duration}ms`;
    playhead.style.left = tick < 0 ? "0%" : at(tick);
    thumbs.forEach((thumb, i) => {
      thumb.classList.toggle("seen", tick >= ex.frames[i].tick);
      thumb.classList.toggle("on", tick === ex.frames[i].tick);
    });
    if (tick !== lastTick) {
      if (tick < 0) viewport.scrollLeft = 0;
      else {
        const current = thumbs[tick].getBoundingClientRect();
        const bounds = viewport.getBoundingClientRect();
        if (current.left < bounds.left) viewport.scrollLeft += current.left - bounds.left - 2;
        else if (current.right > bounds.right) viewport.scrollLeft += current.right - bounds.right + 2;
      }
    }
    const arrivals = new Map(); // track id -> ms until the playhead reaches its first frame
    for (const {track, row, bar} of bars) {
      const seen = Math.max(0, Math.min(track.last, tick) - track.first + 1);
      const wasFound = row.classList.contains("found");
      // A bar starts growing when the playhead reaches the first frame of its track.
      const wait = tick > lastTick && track.first > lastTick ? duration * (track.first - lastTick) / Math.max(1, sweep) : 0;
      bar.style.transitionDuration = `${Math.max(0, duration - wait)}ms`;
      bar.style.transitionDelay = `${wait}ms`;
      row.style.setProperty("--wait", `${wait}ms`);
      bar.style.width = `${seen / T_FRAMES * 100}%`;
      row.classList.toggle("found", seen > 0);
      row.classList.toggle("dropped", filtered && Boolean(track.spurious));
      if (seen > 0 && !wasFound) arrivals.set(track.id, wait);
    }
    lastTick = tick;
    return arrivals;
  }

  // Ledger: the requested slots and the candidate tracks stay on screen for the whole run.
  const slotChips = [];
  const slotRow = h("div", "wk-ledger-row");
  slotRow.append(h("span", "wk-ledger-label", "Requested"));
  ex.groups.forEach((group, g) => {
    for (let k = 0; k < group.count; k++) {
      const chip = h("span", "wk-slotchip");
      chip.append(h("i"), document.createTextNode(`${group.slot} ${k + 1}`));
      slotChips.push({g, k, chip, box: chip.firstChild});
      slotRow.append(chip);
    }
  });
  const trackChips = ex.tracks.map((track) => {
    const node = h("span", `wk-track${track.spurious ? " spurious" : ""}`);
    node.style.setProperty("--c", track.color);
    const state = h("b");
    node.append(h("i"), document.createTextNode(track.id), state);
    return {track, chip: node, state};
  });
  const trackRow = h("div", "wk-ledger-row");
  trackRow.append(h("span", "wk-ledger-label", "Tracked"), ...trackChips.map((item) => item.chip));
  const ledger = h("div", "wk-ledger");
  ledger.setAttribute("aria-hidden", "true");
  ledger.append(slotRow, trackRow);
  frameNote.after(ledger);
  const slotHome = (g, k) => slotChips.find((item) => item.g === g && item.k === k).chip;
  const trackHome = (track) => trackChips.find((item) => item.track === track).chip;

  function renderLedger(state, arrivals) {
    for (const {g, k, chip, box} of slotChips) {
      const on = g < state.parsed;
      if (on && !chip.classList.contains("on") && canFly()) flights.push([chip, phrases[g], 120 + k * 110]);
      chip.classList.toggle("on", on);
      const filled = state.matched[g]?.some(([slot]) => slot === k);
      chip.classList.toggle("filled", Boolean(state.matched[g]) && filled);
      chip.classList.toggle("empty", Boolean(state.matched[g]) && !filled);
      box.textContent = state.matched[g] ? (filled ? "✓" : "✗") : "";
    }
    for (const {track, chip, state: stateNode} of trackChips) {
      const on = state.tick >= track.first;
      if (on && !chip.classList.contains("on") && canFly()) {
        flights.push([chip, bars.find((item) => item.track === track).label, (arrivals.get(track.id) ?? 0) + 150]);
      }
      chip.classList.toggle("on", on);
      chip.classList.toggle("dropped", state.filtered && Boolean(track.spurious));
      const done = !track.spurious && state.checked(track) === track.checks.length;
      chip.classList.toggle("ok", done && eligible(track));
      chip.classList.toggle("no", done && !eligible(track));
      stateNode.textContent = done ? (eligible(track) ? "✓" : "✗") : "";
    }
  }

  /* ----- shared pieces of the panels ----- */

  const chip = (track) => {
    const node = h("span", "wk-track on");
    node.style.setProperty("--c", track.color);
    node.append(h("i"), document.createTextNode(track.id));
    return node;
  };
  const dot = (track) => {
    const node = h("span", "wk-dot", shortId(track));
    node.style.setProperty("--c", track.color);
    node.title = track.id;
    return node;
  };
  const illustrative = (text = "illustrative") => h("span", "wk-illus", text);
  function cropBox(crop, color) {
    const [x0, y0, x1, y1] = crop.r;
    const box = h("div", "wk-cropbox");
    box.style.setProperty("--c", color);
    box.style.aspectRatio = String(((x1 - x0) * 16 / 9) / (y1 - y0)); // the frames are 16:9
    const img = h("img");
    img.alt = "";
    img.src = crop.src;
    img.style.cssText = `width:${100 / (x1 - x0)}%;left:${-x0 / (x1 - x0) * 100}%;top:${-y0 / (y1 - y0) * 100}%`;
    box.append(img);
    return box;
  }

  /* ----- step panels: each returns the status sentence ----- */

  function panelParse(local) {
    const list = h("div", "wk-groups");
    ex.groups.forEach((group, i) => {
      if (i > local) return;
      const card = h("div", "wk-group");
      const head = h("div", "wk-group-head");
      head.append(h("strong", undefined, group.cat), h("span", "wk-count", `count ${group.count}`));
      const slots = h("span", "wk-slots");
      for (let k = 0; k < group.count; k++) slots.append(h("i"));
      slots.append(document.createTextNode(plural(group.count, "slot")));
      head.append(slots);
      const body = h("dl");
      body.append(h("dt", undefined, "attribute"), h("dd", undefined, group.attribute), h("dt", undefined, "action"), h("dd", undefined, group.action));
      card.append(head, body);
      list.append(card);
      if (i === local) { if (canFly()) flights.push([card, phrases[i], 0]); else card.classList.add("is-new"); }
    });
    panel.append(list);
    if (local === ex.groups.length - 1) panel.append(delay(h("p", "wk-foot is-new", ex.totals), 500));
    const group = ex.groups[local];
    return `“${ex.prompt.find((part) => part.g === local).t}” becomes ${plural(group.count, "slot")} of category ${group.cat}, each with its own attribute and action.`;
  }

  function panelTrack(local, state) {
    if (local < TRACK.candidates) {
      const wrap = h("div", `wk-queries${local === TRACK.queries ? " is-new" : ""}`);
      for (const group of ex.groups) {
        const row = h("div", "wk-query");
        const from = h("span", "wk-q-from");
        from.append(h("s", undefined, String(group.count)), document.createTextNode(` ${group.cat}`));
        row.append(from, h("span", "wk-q-arrow", "→"), h("code", undefined, `“${group.query}”`));
        wrap.append(row);
      }
      wrap.append(h("p", "wk-small", "The requested count is left out of the query, so it cannot bias the tracker."));
      panel.append(wrap);
    }
    if (local === TRACK.queries) {
      return "SAM 3.1 is queried once per category. Fine-grained categories map to broader queries: fuel truck is tracked as “truck” and ground crew as “person”.";
    }
    if (local < TRACK.candidates) {
      const index = local - TRACK.firstFrame;
      const table = h("table", "wk-table wk-visible");
      const head = h("tr");
      head.append(h("th", undefined, "sampled frame"), ...ex.groups.map((group) => h("th", undefined, `“${group.query}” tracks visible`)));
      table.append(head);
      ex.frames.forEach((frame, i) => {
        if (i > index || i < index - 2) return;
        const row = h("tr", i === index ? "is-new" : "");
        row.append(h("td", "num", frame.t), ...frame.visible.map((n) => h("td", "num", `× ${n}`)));
        table.append(row);
      });
      panel.append(table);
      return index < ex.frames.length - 1
        ? `Frame at ${ex.frames[index].t}: the tracker follows every instance it finds across the ${T_FRAMES} sampled frames, so the same object keeps one track id.`
        : `By ${ex.frames[index].t} a third person is visible. Each instance keeps its id, so distinct objects can be counted over the whole clip instead of in a single frame.`;
    }
    const filtered = state.filtered;
    const rule = h("p", `wk-rule${filtered ? " on" : ""}`);
    rule.append(document.createTextNode("Keep a track only if it is seen in "), h("b", undefined, `≥ ${MIN_FRAMES} of ${T_FRAMES} frames`), document.createTextNode(" and its mean detection score is "), h("b", undefined, `> ${MIN_SCORE}`), document.createTextNode("."));
    const table = h("table", "wk-table wk-cands");
    const head = h("tr");
    head.append(h("th", undefined, "candidate track"), h("th", undefined, `frames seen (of ${T_FRAMES})`), h("th", undefined, "mean score"), h("th", undefined, "kept"));
    table.append(head);
    ex.tracks.forEach((track, i) => {
      const row = h("tr", filtered && track.spurious ? "dropped" : "");
      const name = h("td");
      const label = chip(track);
      name.append(label);
      if (!filtered && canFly()) flights.push([label, trackHome(track), i * 70]);
      const frames = h("td", `num${filtered && track.frames < MIN_FRAMES ? " bad" : ""}`, String(track.frames));
      const score = h("td", `num${filtered && track.score <= MIN_SCORE ? " bad" : ""}`, track.score.toFixed(2));
      const kept = h("td");
      if (filtered) { const m = mark(!track.spurious); m.classList.add("pop"); kept.append(delay(m, track.spurious ? 700 : 100 + i * 90)); }
      row.append(name, frames, score, kept);
      table.append(row);
    });
    panel.append(rule, table);
    const foot = h("p", "wk-small");
    foot.append(illustrative(), document.createTextNode(" Frame counts, scores and the dropped candidate are illustrative. The retained totals are those of the paper figure."));
    panel.append(foot);
    if (!filtered) return `Tracking returns ${ex.tracks.length} candidate tracks. Short-lived and low-score detections have to be removed before anything is counted.`;
    const dropped = ex.tracks.find((track) => track.spurious);
    return `${dropped.id} is seen in ${plural(dropped.frames, "frame")} with a mean score of ${dropped.score.toFixed(2)}, so it is dropped. ${ex.groups.map((group, g) => plural(groupTracks(g).length, `${group.query} track`)).join(" and ")} are retained.`;
  }

  function panelCount(local) {
    const rows = ex.groups.map((group, g) => ({group, g, tracks: groupTracks(g)}));
    const list = h("div", "wk-tally");
    rows.forEach(({group, g, tracks}, i) => {
      if (i > local) return;
      const fresh = i === local;
      const exact = tracks.length === group.count;
      const row = h("div", `wk-tally-row${fresh ? " is-new" : ""}`);
      const found = h("div", "wk-tally-side found");
      const dots = h("span", "wk-dots");
      tracks.forEach((track, t) => {
        const node = dot(track);
        dots.append(node);
        if (fresh && canFly()) flights.push([node, trackHome(track), 150 + t * 140]);
      });
      const n = h("strong", "num");
      if (fresh) countUp(n, tracks.length, 250); else n.textContent = String(tracks.length);
      found.append(h("small", undefined, "retained tracks"), dots, n);
      const sign = h("span", `wk-sign ${exact ? "ok" : "no"}${fresh ? " pop" : ""}`, exact ? "=" : "≠");
      sign.setAttribute("aria-label", exact ? "equals" : "does not equal");
      delay(sign, 950);
      const asked = h("div", "wk-tally-side req");
      const boxes = h("span", "wk-dots");
      for (let k = 0; k < group.count; k++) {
        const node = h("i", "wk-slotbox");
        boxes.append(node);
        if (fresh && canFly()) flights.push([node, slotHome(g, k), 150 + k * 140]);
      }
      asked.append(h("small", undefined, "requested"), h("strong", "num", String(group.count)), boxes);
      const verdict = h("span", `wk-tally-verdict ${exact ? "ok" : "no"}${fresh ? " is-new" : ""}`, exact ? "exact count" : "wrong count");
      delay(verdict, 1150);
      row.append(h("b", "wk-tally-cat", group.cat), found, sign, asked, verdict);
      list.append(row);
    });
    panel.append(list);
    if (local >= rows.length) {
      const present = rows.filter((row) => row.tracks.length >= 1).length, exact = rows.filter((row) => row.tracks.length === row.group.count).length;
      const metrics = [
        {id: "CP", value: `${present} / ${rows.length}`, text: "categories with a retained track"},
        {id: "VCA", value: `${exact} / ${rows.length}`, text: "categories with the exact count"},
        {id: "ACE", value: exact === rows.length ? "1" : "0", text: "1 only if every category is exact"},
        {id: "FCA", value: "per frame", text: `same check on each of the ${T_FRAMES} frames`},
      ];
      const pills = h("div", "wk-metrics");
      metrics.forEach((metric, i) => {
        const pill = delay(h("div", "wk-metric is-new"), i * 170);
        pill.append(h("span", undefined, metric.id), h("strong", undefined, metric.value), h("small", undefined, metric.text));
        pills.append(pill);
      });
      panel.append(pills);
      return "Category Presence asks whether each category has a retained track. Video Count Accuracy asks whether the number of distinct tracks equals the request.";
    }
    const {group, tracks} = rows[local];
    return `${group.cat}: ${plural(tracks.length, "retained track")}, ${group.count} requested. ${tracks.length === group.count ? "The count is exact." : "The category is present, but the count is wrong."}`;
  }

  const verdictPill = (label, verdict, fresh, wait) => {
    const pill = h("span", `wk-v ${verdict}${fresh ? " flip" : ""}`);
    pill.append(h("em", undefined, label), h("b", undefined, GLYPH[verdict]), document.createTextNode(verdict));
    return delay(pill, wait);
  };

  function panelVerify(local, state) {
    let index = 0, current = null, currentCheck = 0;
    for (const track of retained) {
      for (let k = 0; k < track.checks.length; k++, index++) if (index === local) { current = track; currentCheck = k; }
    }
    const group = ex.groups[current.group];
    const requirement = (check) => check.kind === "attribute" ? group.attribute : group.action;
    const opening = currentCheck === 0;

    const card = h("div", `wk-verify${opening && !canFly() ? " is-new" : ""}`);
    card.style.setProperty("--c", current.color);
    const crops = h("div", "wk-crops");
    if (current.crops.length) {
      for (const crop of current.crops) {
        const figure = h("figure", "wk-crop");
        figure.append(cropBox(crop, current.color), h("figcaption", undefined, crop.t));
        crops.append(figure);
      }
    } else {
      const figure = h("figure", "wk-crop");
      const box = h("div", "wk-cropbox wk-placeholder");
      box.style.setProperty("--c", current.color);
      box.append(h("span", undefined, shortId(current)));
      figure.append(box, h("figcaption", undefined, "no crop"));
      crops.append(figure);
    }
    const body = h("div", "wk-verify-body");
    const head = h("p", "wk-verify-head");
    const label = chip(current);
    head.append(label, document.createTextNode(` checked against the ${group.cat} requirements`));
    if (current.illustrativeCrop) head.append(document.createTextNode(" "), illustrative("illustrative crop"));
    body.append(head);
    if (opening && canFly()) flights.push([card, trackHome(current), 0]);
    current.checks.forEach((check, k) => {
      const shownCheck = k <= currentCheck, fresh = k === currentCheck;
      const row = h("div", `wk-check${shownCheck ? "" : " pending"}`);
      const top = h("div", "wk-check-top");
      top.append(h("span", "wk-kind", check.kind), h("span", "wk-req", requirement(check)));
      let lead = opening ? 350 : 100;
      if (check.times) {
        const times = h("span", `wk-times${shownCheck ? " lit" : ""}`);
        times.title = "An action must be observed at two or more distinct times";
        check.times.forEach((t, i) => times.append(delay(h("i", fresh ? "light" : "", t), lead + i * 260)));
        times.append(h("small", undefined, "≥ 2 times"));
        top.append(times);
        if (fresh) lead += check.times.length * 260 + 80;
      }
      row.append(top);
      const verdicts = h("div", "wk-verdicts");
      if (shownCheck) {
        const result = h("span", `wk-verdict ${passes(check) ? "ok" : "no"}${fresh ? " is-new" : ""}`);
        result.append(mark(passes(check)), document.createTextNode(passes(check) ? " requirement passes" : " requirement fails"));
        verdicts.append(verdictPill("predicate", check.predicate, fresh, lead), verdictPill("binding", check.binding, fresh, lead + 340), delay(result, lead + 720));
        row.append(verdicts);
        if (check.why) row.append(delay(h("p", `wk-why${fresh ? " is-new" : ""}`, check.why), lead + 720));
      } else {
        verdicts.append(h("span", "wk-v wait", "predicate"), h("span", "wk-v wait", "binding"));
        row.append(verdicts);
      }
      body.append(row);
    });
    card.append(crops, body);
    panel.append(card);

    const legend = h("p", "wk-small wk-v-legend");
    legend.append(h("b", undefined, "predicate"), document.createTextNode(": is the property present? "), h("b", undefined, "binding"), document.createTextNode(": does it belong to the boxed object? Each is "),
      verdictPill("", P, false, 0), verdictPill("", F, false, 0), verdictPill("", U, false, 0), document.createTextNode(" and a requirement passes only if both pass."));
    panel.append(legend);

    // Running results: a (attribute), b (action), e = a · b. They decide the eligible pairs of the next step.
    const table = h("table", "wk-table wk-results");
    const headRow = h("tr");
    headRow.append(h("th", undefined, "retained track"), h("th", undefined, "attribute  a"), h("th", undefined, "action  b"), h("th", undefined, "both  e = a · b"));
    table.append(headRow);
    for (const track of retained) {
      const n = state.checked(track);
      const row = h("tr", track === current ? "now" : "");
      const name = h("td");
      name.append(chip(track));
      row.append(name);
      const wait = track === current ? (track.checks[currentCheck].times ? 1500 : 1100) + (opening ? 250 : 0) : 0;
      track.checks.forEach((check, k) => {
        const cell = h("td");
        if (k < n) {
          const m = mark(passes(check));
          if (track === current && k === currentCheck) delay(m, wait).classList.add("pop");
          cell.append(m);
        } else cell.append(h("span", "wk-dash", "·"));
        row.append(cell);
      });
      const both = h("td");
      if (n === track.checks.length) {
        const m = mark(eligible(track));
        if (track === current) delay(m, wait + 200).classList.add("pop");
        both.append(m);
      } else both.append(h("span", "wk-dash", "·"));
      row.append(both);
      table.append(row);
    }
    panel.append(table);
    const foot = h("p", "wk-small");
    foot.append(illustrative(), document.createTextNode(" Only the two checks of person 0 are in the paper figure. The other verdicts are illustrative and agree with its scores."));
    panel.append(foot);

    const check = current.checks[currentCheck];
    const req = requirement(check);
    if (!passes(check)) return {focus: current, sentence: `${current.id}: “${req}” is present in the scene, so the predicate passes, but it does not belong to the boxed object. The binding fails, and so does the requirement.`};
    return {focus: current, sentence: check.kind === "action"
      ? `Qwen3-VL sees ${current.id} boxed and cropped over time. “${req}” is observed at two distinct times and belongs to the boxed object, so the action passes.`
      : `Qwen3-VL sees ${current.id} boxed and cropped. “${req}” is present and belongs to the boxed object, so the attribute passes.`};
  }

  // One bipartite graph: slots on the left, tracks on the right. stage 0 waiting, 1 eligible pairs, 2 matched.
  function drawGraph(match, g, stage, fresh, enter) {
    const {group, tracks, candidates, matched} = match;
    const card = h("figure", `wk-graph${stage === 0 ? " idle" : ""}${stage === 2 ? " matched" : ""}`);
    const head = h("figcaption");
    const score = h("span", "wk-graph-score");
    if (stage === 2) {
      score.append(h("b", fresh ? "pop" : "", `${matched.length} / ${group.count}`), document.createTextNode(" slots fulfilled"));
      if (fresh) delay(score.firstChild, 900);
    } else score.textContent = stage === 1 ? plural(candidates.length, "eligible pair") : "waiting";
    head.append(h("strong", undefined, group.cat), score);
    const slotCol = h("div", "wk-col slots"), trackCol = h("div", "wk-col tracks");
    const slotNodes = [], trackNodes = [];
    for (let k = 0; k < group.count; k++) {
      const filled = stage === 2 && matched.some(([slot]) => slot === k);
      const node = h("span", `wk-slotchip on${filled ? " filled" : ""}${stage === 2 && !filled ? " empty" : ""}`);
      const box = h("i", fresh && stage === 2 ? "pop" : "", stage === 2 ? (filled ? "✓" : "✗") : "");
      delay(box, 650 + k * 120);
      node.append(box, document.createTextNode(`${group.slot} ${k + 1}`));
      slotCol.append(node);
      slotNodes.push(node);
      if (enter && canFly()) flights.push([node, slotHome(g, k), k * 90]);
    }
    tracks.forEach((track, t) => {
      const used = stage === 2 && matched.some(([, index]) => index === t);
      const node = h("span", `wk-tracknode${used ? " used" : ""}${stage >= 1 && !eligible(track) ? " out" : ""}`);
      node.style.setProperty("--c", track.color);
      if (track.crops.length) node.append(cropBox(track.crops[track.crops.length - 1], track.color)); else node.append(dot(track));
      node.append(h("span", undefined, track.id));
      if (stage >= 1) node.append(delay(h("em", `${eligible(track) ? "ok" : "no"}${fresh && stage === 1 ? " is-new" : ""}`, eligible(track) ? "e = 1" : "e = 0"), t * 120));
      trackCol.append(node);
      trackNodes.push(node);
      if (enter && canFly()) flights.push([node, trackHome(track), 120 + t * 90]);
    });
    const svg = s("svg", {class: "wk-edges", "aria-hidden": "true"});
    const body = h("div", "wk-graph-body");
    body.append(svg, slotCol, trackCol);
    card.append(head, body);
    card.setAttribute("aria-label", `${group.cat}: ${group.count} slots, ${tracks.length} tracks, ${candidates.length} eligible pairs${stage === 2 ? `, ${matched.length} matched` : ""}`);
    if (stage >= 1) afterLayout.push(() => {
      const base = body.getBoundingClientRect();
      const isMatched = ([a, b]) => matched.some(([x, y]) => x === a && y === b);
      const line = ([slot, t], cls, wait) => {
        const from = slotNodes[slot].getBoundingClientRect(), to = trackNodes[t].getBoundingClientRect();
        const node = s("line", {x1: from.right - base.left + 4, y1: from.top + from.height / 2 - base.top, x2: to.left - base.left - 4, y2: to.top + to.height / 2 - base.top, class: cls, pathLength: 1});
        node.style.setProperty("--d", `${wait}ms`);
        svg.append(node);
      };
      candidates.forEach((pair, i) => {
        const chosen = stage === 2 && isMatched(pair);
        line(pair, `wk-edge${stage === 1 && fresh ? " draw" : ""}${stage === 2 && !chosen ? (fresh ? " dim fade" : " dim") : ""}`, i * 90);
      });
      if (stage === 2) matched.forEach((pair, i) => line(pair, `wk-edge on${fresh ? " draw" : ""}`, 150 + i * 220));
    });
    return card;
  }

  function panelMatch(local) {
    const active = Math.min(Math.floor(local / 2), MATCH_ORDER.length - 1);
    const finished = local >= MATCH_ORDER.length * 2;
    const graphs = h("div", "wk-graphs");
    MATCH_ORDER.forEach((g, i) => {
      const stage = finished || i < active ? 2 : i > active ? 0 : (local % 2) + 1;
      graphs.append(drawGraph(MATCH[g], g, stage, !finished && i === active, local === 0));
    });
    panel.append(graphs);
    const legend = h("p", "wk-legend");
    legend.append(h("i", "cand"), document.createTextNode("eligible pair, e = a · b = 1"), h("i", "match"), document.createTextNode("matched"), h("span", undefined, "Each track fills at most one slot."));
    panel.append(legend);

    const pills = h("div", "wk-metrics wk-joint");
    const rows = [...MATCH_ORDER.map((g, i) => [`Joint · ${ex.groups[g].short}`, `${MATCH[g].matched.length} / ${ex.groups[g].count}`, finished || i < active || (i === active && local % 2 === 1), !finished && i === active && local % 2 === 1]),
      ["Joint · video", `${FULFILLED} / ${SLOTS}`, finished, finished]];
    rows.forEach(([name, value, known, fresh], i) => {
      const pill = h("div", `wk-metric${known ? "" : " pending"}${i === rows.length - 1 ? " total" : ""}${fresh ? " pop" : ""}`);
      delay(pill, finished ? 250 : 1000);
      pill.append(h("span", undefined, name), h("strong", undefined, known ? value : "– / –"));
      pills.append(pill);
    });
    panel.append(pills);

    if (finished) return `Joint fulfillment is the share of slots matched to a track that passes both its attribute and its action. Here ${FULFILLED} of the ${SLOTS} slots are fulfilled.`;
    const match = MATCH[MATCH_ORDER[active]];
    const names = match.tracks.filter(eligible).map((track) => track.id);
    if (local % 2 === 0) {
      return `${match.group.cat}: a slot and a track form an eligible pair only if the track passed both checks in step 4. ${names.length === match.tracks.length ? `All ${plural(names.length, "track")} did` : `Only ${names.join(" and ")} did`}, giving ${plural(match.candidates.length, "eligible pair")}.`;
    }
    const short = match.matched.length < match.group.count;
    return `Maximum matching: each track fills at most one slot and each slot takes at most one track. ${short ? `${names.join(" and ")} cannot fill both slots, so one stays empty` : "Every slot gets its own track"}: ${match.matched.length} / ${match.group.count}.`;
  }

  /* ----- render one beat ----- */

  function render() {
    const current = beats[beat];
    const stepIndex = STEPS.findIndex((item) => item.id === current.step);
    const step = STEPS[stepIndex];
    const local = current.local;
    flights = [];
    afterLayout = [];
    root.classList.remove("quiet");
    stepButtons.forEach((button, i) => {
      const id = STEPS[i].id;
      const total = BEATS[id];
      const done = beats.slice(0, beat + 1).filter((b) => b.step === id).length;
      button.classList.toggle("on", i === stepIndex);
      button.classList.toggle("done", done === total && i !== stepIndex);
      button.querySelector("em").style.setProperty("--p", `${done / total * 100}%`);
      if (i === stepIndex) button.setAttribute("aria-current", "step"); else button.removeAttribute("aria-current");
    });
    badge.textContent = `Step ${stepIndex + 1} of ${STEPS.length} · ${step.name}`;
    title.textContent = step.title;
    panel.replaceChildren();
    panel.dataset.step = step.id;

    // Everything the left column shows follows from how far the run has come.
    const last = ex.frames.length - 1;
    const frameIndex = stepIndex < 1 ? 0 : stepIndex > 1 ? last : Math.max(0, Math.min(local - TRACK.firstFrame, last));
    let verifyIndex = 0;
    const checkedAt = new Map();
    for (const track of retained) { checkedAt.set(track, verifyIndex); verifyIndex += track.checks.length; }
    const state = {
      parsed: stepIndex > 0 ? ex.groups.length : local + 1,
      tick: stepIndex < 1 || (stepIndex === 1 && local < TRACK.firstFrame) ? -1 : ex.frames[frameIndex].tick,
      filtered: stepIndex > 1 || (stepIndex === 1 && local >= TRACK.filter),
      checked: (track) => stepIndex > 3 ? track.checks.length : stepIndex < 3 ? 0 : Math.max(0, Math.min(track.checks.length, local - checkedAt.get(track) + 1)),
      matched: {},
    };
    if (step.id === "match") MATCH_ORDER.forEach((g, i) => { if (local >= i * 2 + 1) state.matched[g] = MATCH[g].matched; });

    phrases.forEach((phrase, g) => {
      phrase.classList.toggle("on", g < state.parsed);
      phrase.classList.toggle("now", step.id === "parse" && g === local);
    });
    const arrivals = renderStrip(state.tick, state.filtered);
    renderLedger(state, arrivals);

    let sentence = "";
    if (step.id === "parse") {
      renderFrame(0, {boxes: false});
      sentence = panelParse(local);
    } else if (step.id === "track") {
      renderFrame(frameIndex, {boxes: local >= TRACK.firstFrame});
      sentence = panelTrack(local, state);
    } else if (step.id === "count") {
      renderFrame(last);
      sentence = panelCount(local);
    } else if (step.id === "verify") {
      const result = panelVerify(local, state);
      sentence = result.sentence;
      renderFrame(last, {focus: result.focus.id});
    } else {
      renderFrame(last);
      sentence = panelMatch(local);
    }
    status.textContent = sentence;
    live.textContent = `${step.name}. ${sentence}`;
    for (const callback of afterLayout) callback();
    for (const [node, source, wait] of flights) fly(node, source, wait);
    shown = beat;
    updateControls();
  }

  render();
  if (reduced || !wide.matches) {
    go(beats.map((b) => b.step).lastIndexOf("parse"));
  } else {
    // Autoplay only where the stage has a fixed height; on narrow screens the reader steps through.
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started) { started = true; setPlaying(true); }
      else if (!entry.isIntersecting && playing) { setPlaying(false); autoPaused = true; }
      else if (entry.isIntersecting && autoPaused) { playing = true; autoPaused = false; schedule(); updateControls(); }
    }, {threshold: 0.35}).observe(root);
  }
}
