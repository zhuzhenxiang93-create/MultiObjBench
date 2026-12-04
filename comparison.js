// Side-by-side comparison player.
// Each gallery video is one composite (white canvas, 11 model tiles, baked-in labels). Instead of showing
// that file directly, one hidden <video> is the source and every tile region is drawn into its own
// <canvas>, so the tiles sit on the page background with HTML labels and stay frame-synced.

const TARGET_ASPECT = 16 / 9;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Source rectangles in video pixels for one layout, with black bars inside the tiles removed.
function tileRects(layout) {
  const rects = [];
  const [tw, th] = layout.tile;
  let index = 0;
  for (const row of layout.rows) {
    for (let k = 0; k < row.n; k++, index++) {
      const [l, t, r, b] = layout.insets[index] ?? [0, 0, 0, 0];
      const e = layout.edge ?? 0;
      let x = row.x + layout.step * k + l + e;
      let y = row.y + t + e;
      let w = tw - l - r - 2 * e;
      let h = th - t - b - 2 * e;
      // A tile that is within 4% of 16:9 is trimmed by a few pixels to exactly 16:9 so the grid is even.
      const ratio = (w / h) / TARGET_ASPECT;
      if (Math.abs(ratio - 1) < 0.04) {
        if (ratio > 1) { const nw = h * TARGET_ASPECT; x += (w - nw) / 2; w = nw; }
        else { const nh = w / TARGET_ASPECT; y += (h - nh) / 2; h = nh; }
      }
      rects.push({x, y, w, h});
    }
  }
  return rects;
}

const formatTime = (seconds) => {
  if (!Number.isFinite(seconds)) return "0:00";
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function createComparison(host, tiles) {
  host.classList.add("cmp");
  host.replaceChildren();

  const video = el("video", "cmp-source");
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.loop = true;
  video.preload = "none";
  video.tabIndex = -1;
  video.setAttribute("aria-hidden", "true");

  const grid = el("div", "cmp-grid");
  const items = tiles.models.map((name, index) => {
    const figure = el("figure", "cmp-tile");
    figure.style.setProperty("--i", index);
    const frame = el("button", "cmp-frame");
    frame.type = "button";
    frame.setAttribute("aria-pressed", "false");
    frame.setAttribute("aria-label", `${name}: enlarge`);
    const canvas = el("canvas");
    canvas.width = 640;
    canvas.height = 360;
    frame.append(canvas);
    figure.append(frame, el("figcaption", undefined, name));
    grid.append(figure);
    frame.addEventListener("click", () => focusTile(index));
    return {figure, frame, canvas, context: canvas.getContext("2d", {alpha: false}), name};
  });

  const bar = el("div", "cmp-bar");
  const play = el("button", "cmp-play");
  play.type = "button";
  const scrub = el("input", "cmp-scrub");
  scrub.type = "range";
  scrub.min = "0";
  scrub.max = "1000";
  scrub.value = "0";
  scrub.step = "1";
  scrub.setAttribute("aria-label", "Seek");
  scrub.disabled = true;
  const time = el("span", "cmp-time", "0:00");
  const full = el("button", "cmp-full");
  full.type = "button";
  full.setAttribute("aria-label", "Fullscreen");
  full.title = "Fullscreen";
  full.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const status = el("span", "cmp-status");
  status.setAttribute("role", "status");
  bar.append(play, scrub, time, status, full);
  host.append(video, grid, bar);

  const canFullscreen = Boolean(host.requestFullscreen || host.webkitRequestFullscreen);
  full.hidden = !canFullscreen;

  let rects = [];
  let poster = null;
  let lastDrawn = -1;
  let frameLoop = 0;
  let scrubbing = false;
  let token = 0;

  function setPlayLabel() {
    const playing = !video.paused && !video.ended;
    play.innerHTML = playing
      ? '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor"/></svg><span>Pause</span>'
      : '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500Z" fill="currentColor"/></svg><span>Play all</span>';
    play.setAttribute("aria-label", playing ? "Pause all eleven videos" : "Play all eleven videos");
    host.classList.toggle("is-playing", playing);
  }

  function sizeTiles() {
    rects.forEach((rect, index) => {
      const {canvas} = items[index];
      const w = Math.round(rect.w), h = Math.round(rect.h);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const ratio = (rect.w / rect.h) / TARGET_ASPECT;
      canvas.style.width = ratio < 1 ? `${(ratio * 100).toFixed(2)}%` : "100%";
      canvas.style.height = ratio < 1 ? "100%" : `${(100 / ratio).toFixed(2)}%`;
    });
  }

  function draw(source, sourceWidth, sourceHeight, layout) {
    const sx = sourceWidth / layout.width;
    const sy = sourceHeight / layout.height;
    rects.forEach((rect, index) => {
      const {canvas, context} = items[index];
      context.drawImage(source, rect.x * sx, rect.y * sy, rect.w * sx, rect.h * sy, 0, 0, canvas.width, canvas.height);
    });
  }

  let layout = null;
  function drawVideo() {
    if (!layout || video.readyState < 2 || !video.videoWidth) return false;
    draw(video, video.videoWidth, video.videoHeight, layout);
    lastDrawn = video.currentTime;
    host.classList.add("has-frames");
    return true;
  }
  function drawPoster() {
    if (!layout || !poster || !poster.naturalWidth) return;
    draw(poster, poster.naturalWidth, poster.naturalHeight, layout);
    host.classList.add("has-frames");
  }

  function updateTime() {
    const duration = video.duration;
    time.textContent = Number.isFinite(duration) ? `${formatTime(video.currentTime)} / ${formatTime(duration)}` : "0:00";
    if (!scrubbing && Number.isFinite(duration) && duration > 0) {
      scrub.value = String(Math.round(video.currentTime / duration * 1000));
      scrub.style.setProperty("--p", `${video.currentTime / duration * 100}%`);
    }
  }

  // requestVideoFrameCallback draws exactly once per presented frame. The requestAnimationFrame loop is the
  // fallback and also covers browsers that do not fire the callback for an off-screen source video.
  function onVideoFrame() {
    drawVideo();
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVideoFrame);
  }
  function loop() {
    if (video.currentTime !== lastDrawn) drawVideo();
    updateTime();
    frameLoop = video.paused || video.ended ? 0 : requestAnimationFrame(loop);
  }
  function startLoop() {
    if (!frameLoop) frameLoop = requestAnimationFrame(loop);
  }

  video.addEventListener("play", () => { setPlayLabel(); startLoop(); });
  video.addEventListener("pause", setPlayLabel);
  video.addEventListener("loadedmetadata", () => { scrub.disabled = false; updateTime(); });
  video.addEventListener("loadeddata", () => { drawVideo(); });
  video.addEventListener("seeked", () => { drawVideo(); updateTime(); });
  video.addEventListener("timeupdate", updateTime);
  video.addEventListener("waiting", () => { status.textContent = "Loading…"; });
  video.addEventListener("playing", () => { status.textContent = ""; });
  video.addEventListener("canplay", () => { if (status.textContent === "Loading…") status.textContent = ""; });
  video.addEventListener("error", () => {
    if (!video.getAttribute("src")) return;
    status.textContent = "This comparison could not be loaded.";
    setPlayLabel();
  });

  play.addEventListener("click", () => {
    if (video.paused || video.ended) {
      if (video.readyState < 2) status.textContent = "Loading…";
      video.play().catch(() => { status.textContent = "Playback was blocked. Press play again."; });
    } else {
      video.pause();
    }
  });
  scrub.addEventListener("input", () => {
    scrubbing = true;
    if (!Number.isFinite(video.duration)) return;
    const target = Number(scrub.value) / 1000 * video.duration;
    scrub.style.setProperty("--p", `${Number(scrub.value) / 10}%`);
    video.currentTime = Math.min(target, Math.max(0, video.duration - 0.05));
  });
  scrub.addEventListener("change", () => { scrubbing = false; });

  full.addEventListener("click", () => {
    const current = document.fullscreenElement || document.webkitFullscreenElement;
    if (current) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (host.requestFullscreen || host.webkitRequestFullscreen).call(host);
  });

  function focusTile(index) {
    const already = items[index].figure.classList.contains("is-focus");
    for (const [i, item] of items.entries()) {
      const on = !already && i === index;
      item.figure.classList.toggle("is-focus", on);
      item.frame.setAttribute("aria-pressed", String(on));
      item.frame.setAttribute("aria-label", `${item.name}: ${on ? "back to grid" : "enlarge"}`);
    }
    grid.classList.toggle("has-focus", !already);
  }
  host.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && grid.classList.contains("has-focus")) {
      const index = items.findIndex((item) => item.figure.classList.contains("is-focus"));
      if (index >= 0) focusTile(index);
    }
  });

  function load({file, poster: posterUrl, layoutId, label}) {
    const mine = ++token;
    layout = tiles.layouts[layoutId];
    rects = tileRects(layout);
    video.pause();
    cancelAnimationFrame(frameLoop);
    frameLoop = 0;
    lastDrawn = -1;
    host.classList.remove("has-frames");
    sizeTiles();
    for (const {canvas, context} of items) context.clearRect(0, 0, canvas.width, canvas.height);
    video.preload = "none";
    video.src = file;
    scrub.disabled = true;
    scrub.value = "0";
    scrub.style.setProperty("--p", "0%");
    time.textContent = "0:00";
    status.textContent = "";
    grid.setAttribute("aria-label", label ?? "Eleven-model comparison");
    setPlayLabel();

    poster = new Image();
    poster.decoding = "async";
    poster.addEventListener("load", () => { if (mine === token && video.readyState < 2) drawPoster(); });
    poster.src = posterUrl;

    // Replay the staggered tile entrance.
    grid.classList.remove("cmp-enter");
    void grid.offsetWidth;
    grid.classList.add("cmp-enter");
  }

  grid.setAttribute("role", "group");
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVideoFrame);
  setPlayLabel();
  return {load, video, play: () => play.click()};
}
