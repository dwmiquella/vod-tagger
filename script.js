/* ==========================================================================
   script.js
   Connects the page to the review logic in review-core.js.
   Structure:
     1. DOM references and application state
     2. Video loading
     3. Playback
     4. Rendering
     5. Event listeners
   ========================================================================== */

"use strict";

const { formatTime } = VodCore;

/* ---------- 1. DOM references and application state ---------- */

const dom = {
  picker: document.getElementById("picker"),
  player: document.getElementById("player"),
  stage: document.getElementById("stage"),
  dropZone: document.getElementById("drop-zone"),
  loading: document.getElementById("loading"),
  dragOverlay: document.getElementById("drag-overlay"),
  fileName: document.getElementById("file-name"),
  changeVideoBtn: document.getElementById("change-video-btn"),
  banner: document.getElementById("banner"),
  bannerText: document.getElementById("banner-text"),
  bannerClose: document.getElementById("banner-close"),
  playBtn: document.getElementById("play-btn"),
  playIcon: document.getElementById("play-icon"),
  backBtn: document.getElementById("back-btn"),
  forwardBtn: document.getElementById("forward-btn"),
  currentTime: document.getElementById("current-time"),
  duration: document.getElementById("duration"),
};

// All data the app works with lives here. Rendering functions read from
// this object; they never store their own copies of the data.
const state = {
  video: null,            // { name, size, lastModified, duration } of the loaded file
  objectUrl: null,        // temporary blob: URL for the current file (never saved)
  isVideoReady: false,    // true once metadata has loaded and the video can be played
  isFixingDuration: false,
};

const player = dom.player;

/* ---------- 2. Video loading ---------- */

function loadVideo(file) {
  if (!file) {
    return;
  }
  // Some formats (like .mkv) report an empty type, so only reject files
  // that clearly say they are something other than video.
  if (file.type && !file.type.startsWith("video/")) {
    showBanner(`"${file.name}" doesn't look like a video file.`);
    return;
  }

  hideBanner();
  releaseObjectUrl();

  // createObjectURL gives the <video> element a pointer to the file on disk.
  // The file is streamed by the browser, never read fully into JS memory.
  state.objectUrl = URL.createObjectURL(file);
  state.video = {
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    duration: null,
  };
  state.isVideoReady = false;

  dom.dropZone.hidden = true;
  dom.loading.hidden = false;
  player.hidden = false;
  player.src = state.objectUrl;

  renderVideoInfo();
  renderPlaybackState();
}

function releaseObjectUrl() {
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = null;
  }
}

/** Return to the "no video" state, e.g. after a file fails to load. */
function unloadVideo() {
  state.video = null;
  state.isVideoReady = false;
  state.isFixingDuration = false;
  player.removeAttribute("src");
  player.load();
  releaseObjectUrl();

  player.hidden = true;
  dom.loading.hidden = true;
  dom.dropZone.hidden = false;
  renderVideoInfo();
  renderPlaybackState();
}

function handleLoadedMetadata() {
  // Browser-recorded WebM files often report Infinity as their duration
  // until the browser scans to the end. Seeking far ahead forces that scan;
  // handleDurationChange() then rewinds to the start.
  if (!Number.isFinite(player.duration)) {
    state.isFixingDuration = true;
    player.currentTime = Number.MAX_SAFE_INTEGER;
    return;
  }
  markVideoReady();
}

function handleDurationChange() {
  if (state.isFixingDuration && Number.isFinite(player.duration)) {
    state.isFixingDuration = false;
    player.currentTime = 0;
    markVideoReady();
  }
}

function markVideoReady() {
  if (!state.video) {
    return;
  }
  state.video.duration = player.duration;
  state.isVideoReady = true;
  dom.loading.hidden = true;
  renderVideoInfo();
  renderPlaybackState();
}

function handleVideoError() {
  // An error also fires when we clear the src in unloadVideo(); ignore that.
  if (!state.video) {
    return;
  }
  const name = state.video.name;
  const code = player.error ? player.error.code : 0;
  let reason = "The file could not be loaded.";
  if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
    // Chrome also reports unreadable/corrupted files with this code.
    reason = "The format or codec isn't supported by this browser, or the file is damaged. MP4 (H.264) and WebM are the safest choices.";
  } else if (code === MediaError.MEDIA_ERR_DECODE) {
    reason = "The file appears to be damaged or incomplete.";
  }
  unloadVideo();
  showBanner(`Couldn't play "${name}". ${reason}`);
}

/* ---------- 3. Playback ---------- */

function hasPlayableVideo() {
  return state.video !== null && state.isVideoReady;
}

function togglePlayback() {
  if (!hasPlayableVideo()) {
    return;
  }
  if (player.paused) {
    // play() returns a promise that rejects if playback is blocked.
    player.play().catch((error) => showBanner(`Playback failed: ${error.message}`));
  } else {
    player.pause();
  }
}

/** Move the playhead by a number of seconds, staying inside the video. */
function skipBy(seconds) {
  if (!hasPlayableVideo()) {
    return;
  }
  player.currentTime = Math.min(Math.max(player.currentTime + seconds, 0), player.duration);
}

/* ---------- 4. Rendering ---------- */

function renderVideoInfo() {
  if (state.video) {
    dom.fileName.textContent = state.video.name;
    dom.fileName.title = state.video.name;
    dom.fileName.classList.add("has-file");
  } else {
    dom.fileName.textContent = "No video loaded";
    dom.fileName.title = "";
    dom.fileName.classList.remove("has-file");
  }
  dom.changeVideoBtn.hidden = state.video === null;
  dom.duration.textContent = formatTime(state.video ? state.video.duration : 0);
}

function renderPlaybackState() {
  const ready = hasPlayableVideo();
  dom.playBtn.disabled = !ready;
  dom.backBtn.disabled = !ready;
  dom.forwardBtn.disabled = !ready;

  const isPlaying = ready && !player.paused;
  dom.playIcon.setAttribute("href", isPlaying ? "#i-pause" : "#i-play");
  dom.playBtn.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  renderCurrentTime();
}

function renderCurrentTime() {
  dom.currentTime.textContent = formatTime(state.video ? player.currentTime : 0);
}

function showBanner(message, type = "error") {
  dom.bannerText.textContent = message;
  dom.banner.classList.toggle("is-warning", type === "warning");
  dom.banner.hidden = false;
}

function hideBanner() {
  dom.banner.hidden = true;
}

/* ---------- 5. Event listeners ---------- */

function setupFileInput() {
  dom.picker.addEventListener("change", () => {
    loadVideo(dom.picker.files[0]);
    // Reset so choosing the same file again still fires "change".
    dom.picker.value = "";
  });
  dom.changeVideoBtn.addEventListener("click", () => dom.picker.click());
}

function setupDragAndDrop() {
  // dragenter/dragleave fire for every child element, so count them to
  // know when the pointer has really left the window.
  let dragDepth = 0;
  const isFileDrag = (event) => event.dataTransfer && event.dataTransfer.types.includes("Files");

  window.addEventListener("dragenter", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepth += 1;
    dom.dragOverlay.hidden = false;
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dom.dragOverlay.hidden = true;
    }
  });
  // preventDefault on dragover and drop stops the browser from opening the file in the tab.
  window.addEventListener("dragover", (event) => {
    if (isFileDrag(event)) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepth = 0;
    dom.dragOverlay.hidden = true;
    loadVideo(event.dataTransfer.files[0]);
  });
}

function setupPlayer() {
  player.addEventListener("loadedmetadata", handleLoadedMetadata);
  player.addEventListener("durationchange", handleDurationChange);
  player.addEventListener("error", handleVideoError);
  player.addEventListener("play", renderPlaybackState);
  player.addEventListener("pause", renderPlaybackState);
  player.addEventListener("timeupdate", renderCurrentTime);
  player.addEventListener("seeked", renderCurrentTime);

  dom.playBtn.addEventListener("click", togglePlayback);
  dom.backBtn.addEventListener("click", () => skipBy(-5));
  dom.forwardBtn.addEventListener("click", () => skipBy(5));
  dom.bannerClose.addEventListener("click", hideBanner);
}

function init() {
  setupFileInput();
  setupDragAndDrop();
  setupPlayer();
  renderVideoInfo();
  renderPlaybackState();
}

init();
