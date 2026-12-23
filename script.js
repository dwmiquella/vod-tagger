/* ==========================================================================
   script.js
   Connects the page to the review logic in review-core.js.
   Structure:
     1. DOM references and application state
     2. Video loading
     3. Playback
     4. Tag editor
     5. Tag management
     6. Persistence (localStorage)
     7. Import and export
     8. Rendering
     9. Keyboard shortcuts
    10. Event listeners
   ========================================================================== */

"use strict";

const {
  CATEGORIES,
  EVALUATIONS,
  SEVERITIES,
  CAUSES,
  CONSEQUENCES,
  withTagDetails,
  getCategoryColor,
  categoryLabel,
  evaluationLabel,
  formatTime,
  clampTime,
  createTag,
  sortTags,
  findPreviousTag,
  findNextTag,
  findCurrentTag,
  filterTags,
  getMarkerPosition,
  groupMarkers,
  getVideoId,
  shouldKeepSession,
  parseDuration,
  validateReview,
  videoMatches,
  mergeTags,
  countMistakesByInterval,
  toMarkdown,
  toCsv,
  getExportFileName,
} = VodCore;

const SESSION_KEY_PREFIX = "vod-tagger:session:";
const SETTINGS_KEY = "vod-tagger:settings";

/* ---------- 1. DOM references and application state ---------- */

const dom = {
  picker: document.getElementById("picker"),
  browseBtn: document.getElementById("browse-btn"),
  player: document.getElementById("player"),
  stage: document.getElementById("stage"),
  dropZone: document.getElementById("drop-zone"),
  loading: document.getElementById("loading"),
  dragOverlay: document.getElementById("drag-overlay"),
  fileName: document.getElementById("file-name"),
  saveStatus: document.getElementById("save-status"),
  saveRetry: document.getElementById("save-retry"),
  completeBtn: document.getElementById("complete-btn"),
  recentReviews: document.getElementById("recent-reviews"),
  recentList: document.getElementById("recent-list"),
  historyBtn: document.getElementById("history-btn"),
  historyOpen: document.getElementById("history-open"),
  historyDialog: document.getElementById("history-dialog"),
  historyClose: document.getElementById("history-close"),
  dashboard: document.getElementById("dashboard"),
  dashboardToggle: document.getElementById("dashboard-toggle"),
  dashboardFilters: document.getElementById("dashboard-filters"),
  dashboardFrom: document.getElementById("dashboard-from"),
  dashboardTo: document.getElementById("dashboard-to"),
  historySearch: document.getElementById("history-search"),
  historyStatus: document.getElementById("history-status"),
  historyGame: document.getElementById("history-game"),
  historySort: document.getElementById("history-sort"),
  historyCount: document.getElementById("history-count"),
  historyProblems: document.getElementById("history-problems"),
  historyList: document.getElementById("history-list"),
  historyEmpty: document.getElementById("history-empty"),
  historyExportBtn: document.getElementById("history-export-btn"),
  historyExportMenu: document.getElementById("history-export-menu"),
  reviewOverview: document.getElementById("review-overview"),
  overviewStats: document.getElementById("overview-stats"),
  overviewList: document.getElementById("overview-list"),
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
  addTagBtn: document.getElementById("add-tag-btn"),
  speedSelect: document.getElementById("speed-select"),
  muteBtn: document.getElementById("mute-btn"),
  muteIcon: document.getElementById("mute-icon"),
  fullscreenBtn: document.getElementById("fullscreen-btn"),
  helpBtn: document.getElementById("help-btn"),
  helpDialog: document.getElementById("help-dialog"),
  helpClose: document.getElementById("help-close"),
  importBtn: document.getElementById("import-btn"),
  importInput: document.getElementById("import-input"),
  exportBtn: document.getElementById("export-btn"),
  exportMenu: document.getElementById("export-menu"),
  importDialog: document.getElementById("import-dialog"),
  importSummary: document.getElementById("import-summary"),
  importWarning: document.getElementById("import-warning"),
  importCancel: document.getElementById("import-cancel"),
  importReplace: document.getElementById("import-replace"),
  importMerge: document.getElementById("import-merge"),
  leadInSelect: document.getElementById("lead-in-select"),
  editor: document.getElementById("tag-editor"),
  editorTitle: document.getElementById("editor-title"),
  editorTime: document.getElementById("editor-time"),
  categoryOptions: document.getElementById("category-options"),
  evaluationOptions: document.getElementById("evaluation-options"),
  noteInput: document.getElementById("note-input"),
  editorDetails: document.getElementById("editor-details"),
  editorDetailsHint: document.getElementById("editor-details-hint"),
  severityOptions: document.getElementById("severity-options"),
  causeInput: document.getElementById("cause-input"),
  consequenceInput: document.getElementById("consequence-input"),
  causeSuggestions: document.getElementById("cause-suggestions"),
  consequenceSuggestions: document.getElementById("consequence-suggestions"),
  editorCancel: document.getElementById("editor-cancel"),
  tagList: document.getElementById("tags"),
  tagCount: document.getElementById("tag-count"),
  tagEmpty: document.getElementById("tag-empty"),
  tagEmptyText: document.getElementById("tag-empty-text"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  clearTagsBtn: document.getElementById("clear-tags-btn"),
  searchInput: document.getElementById("search-input"),
  categoryFilter: document.getElementById("category-filter"),
  evaluationFilter: document.getElementById("evaluation-filter"),
  toast: document.getElementById("toast"),
  toastText: document.getElementById("toast-text"),
  toastAction: document.getElementById("toast-action"),
  timeline: document.getElementById("timeline"),
  timelineTrack: document.getElementById("timeline-track"),
  timelineProgress: document.getElementById("timeline-progress"),
  timelinePlayhead: document.getElementById("timeline-playhead"),
  timelineMarkers: document.getElementById("timeline-markers"),
  timelineTooltip: document.getElementById("timeline-tooltip"),
  summaryPanel: document.getElementById("summary-panel"),
  detailsPanel: document.getElementById("details-panel"),
  detailsForm: document.getElementById("details-form"),
  detailsHint: document.getElementById("details-hint"),
  statTotal: document.getElementById("stat-total"),
  statMistakes: document.getElementById("stat-mistakes"),
  statGood: document.getElementById("stat-good"),
  statTopCategory: document.getElementById("stat-top-category"),
  categoryBars: document.getElementById("category-bars"),
  intervalBars: document.getElementById("interval-bars"),
  midStartInput: document.getElementById("mid-start"),
  lateStartInput: document.getElementById("late-start"),
};

// All data the app works with lives here. Rendering functions read from
// this object; they never store their own copies of the data.
const state = {
  video: null,            // { name, size, lastModified, duration } of the loaded file
  videoId: null,          // key for this video's saved session (see getVideoId)
  storageAvailable: true, // false if the browser blocks localStorage (it can't even be read)
  saveError: null,        // message from the last failed save, if any
  pendingBackup: null,    // unreadable saved text that couldn't be backed up yet; it must not be overwritten
  objectUrl: null,        // temporary blob: URL for the current file (never saved)
  isVideoReady: false,    // true once metadata has loaded and the video can be played
  isFixingDuration: false,
  review: null,           // the loaded review (schema version 2); its tags and status live in state.tags and state.status
  tags: [],               // always kept sorted by timestamp
  status: null,           // "in_progress", "completed", or null for older reviews where it was never recorded
  filters: { search: "", category: "all", evaluation: "all" },
  editor: null,           // { mode, tagId, timestamp, wasPlaying, returnFocus } while the editor is open
  lastDeleted: null,      // the most recently deleted tag, kept briefly for Undo
  lastJump: null,         // { tagTime, seekTime } from the most recent jump to a tag
  pendingImport: null,    // validated tags waiting for the user to choose merge or replace
  history: { reviews: [], problems: [], shown: [] }, // saved reviews while the history dialog is open
  currentTagId: null,     // tag highlighted during playback
  settings: {
    leadIn: 0,            // seconds to start before a tag when jumping to it
    speed: 1,
    midStartMinutes: 15,  // review intervals for the summary (League defaults)
    lateStartMinutes: 25,
    summaryOpen: false,
    detailsOpen: false,
    lastCategory: "Other",
    lastEvaluation: "Neutral",
  },
};

let toastTimer = null;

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
  closeEditor({ restorePlayback: false });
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
  state.videoId = getVideoId(file);
  state.isVideoReady = false;
  state.lastJump = null;
  state.lastDeleted = null;
  // Replace (never merge) the tag list, so tags from different videos can't mix.
  state.pendingBackup = null;
  state.review = loadSession(state.videoId, state.video);
  state.tags = sortTags(state.review.tags);
  state.status = state.review.status;
  state.saveError = state.pendingBackup === null ? null : "The unreadable saved review for this video couldn't be backed up, so nothing is saved until it can be.";

  dom.dropZone.hidden = true;
  dom.loading.hidden = false;
  player.hidden = false;
  player.src = state.objectUrl;

  renderVideoInfo();
  renderPlaybackState();
  renderTags();
  renderSaveStatus();
  renderReviewStatus();
  renderReviewDetails();
  if (state.tags.length > 0) {
    showToast(`Restored ${state.tags.length} saved ${state.tags.length === 1 ? "tag" : "tags"} for this video.`);
  } else if (state.status === "completed") {
    showToast("This review is marked complete with no tags.");
  }
}

function releaseObjectUrl() {
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = null;
  }
}

/** Return to the "no video" state, e.g. after a file fails to load. */
function unloadVideo() {
  closeEditor({ restorePlayback: false });
  state.video = null;
  state.videoId = null;
  state.isVideoReady = false;
  state.isFixingDuration = false;
  state.pendingBackup = null;
  state.saveError = null;
  state.review = null;
  state.tags = [];
  state.status = null;
  player.removeAttribute("src");
  player.load();
  releaseObjectUrl();

  player.hidden = true;
  dom.loading.hidden = true;
  dom.dropZone.hidden = false;
  renderVideoInfo();
  renderPlaybackState();
  renderTags();
  renderSaveStatus();
  renderReviewStatus();
  renderReviewDetails();
  renderRecentReviews();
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
  // The detected length is kept in memory only. Opening a review never
  // writes to storage (a v1.0 record stays exactly as it was); the length is
  // saved with the next real change, and exports already use it.
  state.video.duration = player.duration;
  state.isVideoReady = true;
  dom.loading.hidden = true;
  renderVideoInfo();
  renderPlaybackState();
  renderTimeline();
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
  player.currentTime = clampTime(player.currentTime + seconds, player.duration);
}

function setPlaybackSpeed(rate) {
  // defaultPlaybackRate carries the speed over when another video is loaded.
  player.defaultPlaybackRate = rate;
  player.playbackRate = rate;
}

function toggleMute() {
  if (hasPlayableVideo()) {
    player.muted = !player.muted;
  }
}

/**
 * Fullscreen the whole stage rather than the <video> element, so the tag
 * editor (which sits on top of the video) is still visible.
 */
function toggleFullscreen() {
  if (!hasPlayableVideo()) {
    return;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else {
    dom.stage.requestFullscreen().catch(() => showToast("Fullscreen isn't available here."));
  }
}

/* ---------- 4. Tag editor ---------- */

/**
 * Called by the T key and the Add Tag button. The time is read first,
 * before anything else happens, so the tag marks the exact moment the
 * key was pressed.
 */
function requestNewTag() {
  if (!hasPlayableVideo()) {
    showToast("Load a video before adding tags.");
    return;
  }
  const timestamp = player.currentTime;
  openEditor({
    mode: "create",
    timestamp,
    category: state.settings.lastCategory,
    evaluation: state.settings.lastEvaluation,
    note: "",
  });
}

function editTag(tagId) {
  const tag = state.tags.find((t) => t.id === tagId);
  if (!tag) {
    return;
  }
  openEditor({ mode: "edit", tagId: tag.id, ...tag });
}

function openEditor({ mode, tagId = null, timestamp, category, evaluation, note, severity = "", cause = "", consequence = "" }) {
  // If the editor is already open (e.g. editing another tag), discard that first.
  if (state.editor) {
    closeEditor({ restorePlayback: false });
  }
  const wasPlaying = !player.paused;
  player.pause();

  state.editor = {
    mode,
    tagId,
    timestamp,
    wasPlaying,
    returnFocus: document.activeElement,
  };

  dom.editorTitle.textContent = mode === "create" ? "New tag" : "Edit tag";
  dom.editorTime.textContent = formatTime(timestamp);
  setCheckedRadio("category", category);
  setCheckedRadio("evaluation", evaluation);
  dom.noteInput.value = note;
  setCheckedRadio("severity", severity);
  dom.causeInput.value = cause;
  dom.consequenceInput.value = consequence;
  // Collapsed for quick tagging; open when the tag already has details to show.
  dom.editorDetails.open = Boolean(severity || cause || consequence);
  renderEditorDetailsHint();
  dom.editor.hidden = false;
  dom.noteInput.focus();
}

/** Save whatever is in the editor, then close it. */
function saveEditor() {
  const editor = state.editor;
  if (!editor) {
    return;
  }
  // A tag being edited keeps an unknown (null) category or evaluation unless
  // the user picks one; only a new tag falls back to Other / Neutral.
  const existing = editor.mode === "edit" ? state.tags.find((t) => t.id === editor.tagId) : null;
  const values = {
    category: getCheckedRadio("category") || (existing ? existing.category : "Other"),
    evaluation: getCheckedRadio("evaluation") || (existing ? existing.evaluation : "Neutral"),
    note: dom.noteInput.value,
  };
  const details = readEditorDetails();
  // Remember the choices so the next quick tag starts with them.
  if (values.category !== null) state.settings.lastCategory = values.category;
  if (values.evaluation !== null) state.settings.lastEvaluation = values.evaluation;
  saveSettings();

  if (editor.mode === "create") {
    addTag(withTagDetails(createTag({ timestamp: editor.timestamp, ...values }), details));
  } else {
    updateTag(editor.tagId, values, details);
  }
  closeEditor({ restorePlayback: true });
}

function closeEditor({ restorePlayback }) {
  const editor = state.editor;
  if (!editor) {
    return;
  }
  state.editor = null;
  dom.editor.hidden = true;

  if (restorePlayback && editor.wasPlaying && hasPlayableVideo()) {
    player.play().catch(() => {
      // Autoplay can be blocked; the user can press play themselves.
    });
  }
  // Return focus to where the user was (e.g. the tag's edit button), or to
  // the video stage so keyboard shortcuts keep working.
  const target = editor.returnFocus;
  if (target && target !== document.body && document.contains(target) && !dom.editor.contains(target)) {
    target.focus({ preventScroll: true });
  } else {
    dom.stage.focus({ preventScroll: true });
  }
}

function readEditorDetails() {
  return {
    severity: getCheckedRadio("severity") || "",
    cause: dom.causeInput.value,
    consequence: dom.consequenceInput.value,
  };
}

/** Show what's set on the closed Details section, so nothing filled in is hidden. */
function renderEditorDetailsHint() {
  const { severity, cause, consequence } = readEditorDetails();
  const parts = [severity, cause.trim(), consequence.trim()].filter((part) => part);
  dom.editorDetailsHint.textContent = parts.length > 0 ? parts.join(" · ") : "optional";
}

/** Check the chip with this value. With null (not recorded), no chip is checked. */
function setCheckedRadio(name, value) {
  if (value === null) {
    for (const radio of dom.editor.querySelectorAll(`input[name="${name}"]`)) {
      radio.checked = false;
    }
    return;
  }
  const radio = dom.editor.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`);
  if (radio) {
    radio.checked = true;
  }
}

function getCheckedRadio(name) {
  const radio = dom.editor.querySelector(`input[name="${name}"]:checked`);
  return radio ? radio.value : null;
}

/** Build the category and evaluation chips from the data lists. */
function buildEditorOptions() {
  for (const category of CATEGORIES) {
    dom.categoryOptions.append(createChip("category", category.name, category.color));
  }
  for (const evaluation of EVALUATIONS) {
    dom.evaluationOptions.append(createChip("evaluation", evaluation, null));
  }
  // "None" has an empty value, so a severity can be cleared again.
  dom.severityOptions.append(createChip("severity", "", null, "None"));
  for (const severity of SEVERITIES) {
    dom.severityOptions.append(createChip("severity", severity, null));
  }
  dom.causeSuggestions.append(...CAUSES.map(createSuggestion));
  dom.consequenceSuggestions.append(...CONSEQUENCES.map(createSuggestion));
}

function createSuggestion(value) {
  const option = document.createElement("option");
  option.value = value;
  return option;
}

function createChip(name, value, color, text = value) {
  const label = document.createElement("label");
  label.className = "chip";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = name;
  input.value = value;
  label.append(input);
  if (color) {
    label.style.setProperty("--chip-color", color);
    label.append(createCategoryDot(color));
  }
  label.append(text);
  return label;
}

/* ---------- 5. Tag management ---------- */

/**
 * Every change to the tag list goes through here, so sorting and
 * re-rendering (and later, saving) happen in exactly one place.
 */
function setTags(newTags) {
  state.tags = sortTags(newTags);
  saveSession();
  renderTags();
}

function addTag(tag) {
  setTags([...state.tags, tag]);
}

function updateTag(tagId, changes, details) {
  setTags(
    state.tags.map((tag) =>
      tag.id === tagId
        ? withTagDetails({ ...tag, ...changes, note: changes.note.trim(), updatedAt: new Date().toISOString() }, details)
        : tag
    )
  );
}

function deleteTag(tagId) {
  const tag = state.tags.find((t) => t.id === tagId);
  if (!tag) {
    return;
  }
  state.lastDeleted = tag;
  setTags(state.tags.filter((t) => t.id !== tagId));
  showToast(`Deleted tag at ${formatTime(tag.timestamp)}.`, {
    actionLabel: "Undo",
    onAction: undoDelete,
  });
}

function undoDelete() {
  if (!state.lastDeleted) {
    return;
  }
  addTag(state.lastDeleted);
  state.lastDeleted = null;
  hideToast();
}

function clearAllTags() {
  if (state.tags.length === 0) {
    return;
  }
  const confirmed = window.confirm(`Delete all ${state.tags.length} tags for this video? This can't be undone.`);
  if (confirmed) {
    state.lastDeleted = null;
    setTags([]);
  }
}

/**
 * Mark the review as finished, or reopen it. Completing a review with no
 * tags is how a clean game gets recorded instead of disappearing.
 */
function toggleReviewStatus() {
  if (!state.video) {
    return;
  }
  state.status = state.status === "completed" ? "in_progress" : "completed";
  const saved = saveSession();
  renderReviewStatus();
  if (!saved) {
    // Never claim a save that didn't happen. The change is kept in this tab.
    const action = state.status === "completed" ? "Marked complete" : "Reopened";
    showToast(`${action}, but not saved: ${describeSaveProblem()} Export the review (.json) to keep it.`, { duration: 10000 });
  } else if (state.status === "completed") {
    showToast(state.tags.length === 0 ? "Marked complete: saved as a review with nothing tagged." : "Review marked complete.");
  } else {
    showToast(shouldKeepCurrentReview() ? "Review reopened." : "Reopened. A review with no tags or match details is only kept once it's completed.");
  }
}

/**
 * Jump to a tag. With a lead-in setting, start a few seconds earlier to
 * see what led up to the moment. Playing/paused state is left unchanged.
 */
function seekToTag(tag) {
  if (!hasPlayableVideo()) {
    return;
  }
  const seekTime = clampTime(tag.timestamp - state.settings.leadIn, player.duration);
  state.lastJump = { tagTime: tag.timestamp, seekTime };
  player.currentTime = seekTime;
  renderCurrentTag();
}

/**
 * Position used for J/K navigation and highlighting. After jumping to a tag
 * with a lead-in, the playhead sits a few seconds before it; until playback
 * reaches the tag, treat the tag itself as "where we are".
 */
function getNavigationTime() {
  const time = player.currentTime;
  const jump = state.lastJump;
  if (jump && time >= jump.seekTime - 0.25 && time <= jump.tagTime + 0.25) {
    return jump.tagTime;
  }
  return time;
}

function jumpToAdjacentTag(direction) {
  if (!hasPlayableVideo()) {
    return;
  }
  const time = getNavigationTime();
  const tag = direction < 0 ? findPreviousTag(state.tags, time) : findNextTag(state.tags, time);
  if (tag) {
    seekToTag(tag);
  } else {
    showToast(direction < 0 ? "No earlier tags." : "No later tags.");
  }
}

/* ---------- 6. Persistence (localStorage) ---------- */

/**
 * Some browsers (or privacy settings) block localStorage entirely, and
 * even reading the property can throw. Test once at startup, by reading
 * only: storage that is full can still be read, so saved reviews must stay
 * visible. Writes are checked when they happen (see saveSession), so full
 * storage is reported by the save that fails, and Retry works as soon as
 * space is freed, without reloading.
 */
function checkStorageAvailable() {
  try {
    localStorage.getItem(SETTINGS_KEY);
    return true;
  } catch (error) {
    return false;
  }
}

function shouldKeepCurrentReview() {
  return shouldKeepSession(state.tags, state.status, ReviewModel.hasMetadata(state.review.metadata));
}

/** The loaded review as a schema version 2 record, ready to save or export. */
function buildCurrentRecord() {
  return ReviewModel.buildRecord(state.review, { video: state.video, tags: state.tags, status: state.status });
}

/**
 * Save the current video's review as a schema version 2 record. Only file
 * details, review details and tags are stored, never the video. A review
 * saved by v1.0 is rewritten as version 2 the first time it's saved again.
 * `isChange: false` is for saves the user didn't cause (retrying a failed
 * save), which must not move updatedAt, the time of the last real change.
 *
 * Returns true when storage now holds the review (or no longer holds an
 * unused one), false when it couldn't be updated; state.saveError says why.
 */
function saveSession({ isChange = true } = {}) {
  if (!state.videoId || !state.storageAvailable) {
    renderSaveStatus();
    return false;
  }
  const key = SESSION_KEY_PREFIX + state.videoId;
  const keep = shouldKeepCurrentReview();
  if (keep && isChange) {
    state.review = { ...state.review, updatedAt: new Date().toISOString() };
  }
  try {
    // Saved data that couldn't be read is replaced only once a backup copy of it exists.
    if (state.pendingBackup !== null) {
      try {
        localStorage.setItem(`${key}:backup`, state.pendingBackup);
      } catch (error) {
        throw new Error(`The unreadable saved review for this video couldn't be backed up (${describeStorageError(error)}), so it hasn't been replaced.`);
      }
      state.pendingBackup = null;
    }
    if (!keep) {
      localStorage.removeItem(key); // opened but never used; don't leave empty sessions around
    } else {
      const record = buildCurrentRecord();
      localStorage.setItem(key, JSON.stringify(record));
      state.review = { ...state.review, video: record.video };
    }
    state.saveError = null;
  } catch (error) {
    // Most likely QuotaExceededError (storage full). The app keeps working;
    // the review lives in memory until a retry succeeds or it's exported.
    state.saveError = describeStorageError(error);
  }
  renderSaveStatus();
  return state.saveError === null;
}

function describeStorageError(error) {
  return error.name === "QuotaExceededError" ? "Browser storage is full." : error.message;
}

/** Why the review isn't in storage right now, for messages. */
function describeSaveProblem() {
  return state.storageAvailable ? state.saveError : "This browser is blocking local storage.";
}

/** The header's Retry button: try the failed save again without changing anything. */
function retrySave() {
  if (saveSession({ isChange: false })) {
    showToast("Saved in browser.");
  } else {
    showToast(`Still not saved: ${describeSaveProblem()} Export the review (.json) to keep it.`, { duration: 10000 });
  }
}

/**
 * Read the saved review for a video, upgraded to schema version 2 in memory.
 * Bad data is reported, never allowed to crash the app. A video with nothing
 * saved gets a new review that starts in progress; a review saved by v1.0
 * keeps a null status, because whether it was finished was never recorded.
 */
function loadSession(videoId, video) {
  const fresh = () => ReviewModel.createReview(video, new Date().toISOString());
  if (!state.storageAvailable) {
    return fresh();
  }
  const key = SESSION_KEY_PREFIX + videoId;
  let raw = null;
  try {
    raw = localStorage.getItem(key);
    if (raw === null) {
      return fresh();
    }
    // A v1.0 review has no id of its own; its video id is unique, so it becomes the review id.
    const result = ReviewModel.normalizeReview(JSON.parse(raw), videoId);
    if (!result.ok) {
      throw new Error(result.error);
    }
    const skipped = result.skippedTags;
    if (skipped > 0) {
      showBanner(`${skipped} saved ${skipped === 1 ? "tag was" : "tags were"} damaged and couldn't be restored.`, "warning");
    }
    return result.review;
  } catch (error) {
    if (raw === null) {
      // Storage itself couldn't be read: there is nothing to back up.
      showBanner("Saved tags for this video couldn't be read, so this review starts empty.", "warning");
      return fresh();
    }
    // Keep a copy of the unreadable data before it gets overwritten by new saves.
    try {
      localStorage.setItem(`${key}:backup`, raw);
      showBanner("Saved tags for this video couldn't be read, so this review starts empty. A backup copy was kept in browser storage.", "warning");
    } catch (backupError) {
      // Without a backup, the unreadable entry is the only copy: saveSession
      // won't replace it until a backup has been made.
      state.pendingBackup = raw;
      showBanner(
        "Saved tags for this video couldn't be read, so this review starts empty. A backup copy couldn't be made, so the unreadable entry is left untouched and new work isn't saved until it can be backed up. Use Retry, or export your review to keep it.",
        "warning"
      );
    }
    return fresh();
  }
}

/**
 * Every saved review in this browser, read through the review model (so v1
 * and v2 records look the same). Unreadable entries are listed in problems.
 */
function loadSavedReviews() {
  if (!state.storageAvailable) {
    return { reviews: [], problems: [] };
  }
  try {
    return ReviewModel.loadAllReviews(localStorage);
  } catch (error) {
    return { reviews: [], problems: [] };
  }
}

function saveSettings() {
  if (!state.storageAvailable) {
    return;
  }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch (error) {
    // Settings are a convenience; losing them is not worth interrupting the user.
  }
}

function loadSettings() {
  if (!state.storageAvailable) {
    return;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    // Copy each setting only if it has a sensible value.
    if ([0, 3, 5].includes(saved.leadIn)) state.settings.leadIn = saved.leadIn;
    if ([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].includes(saved.speed)) state.settings.speed = saved.speed;
    if (typeof saved.lastCategory === "string") state.settings.lastCategory = saved.lastCategory;
    if (EVALUATIONS.includes(saved.lastEvaluation)) state.settings.lastEvaluation = saved.lastEvaluation;
    if (isValidInterval(saved.midStartMinutes, saved.lateStartMinutes)) {
      state.settings.midStartMinutes = saved.midStartMinutes;
      state.settings.lateStartMinutes = saved.lateStartMinutes;
    }
    if (typeof saved.summaryOpen === "boolean") state.settings.summaryOpen = saved.summaryOpen;
    if (typeof saved.detailsOpen === "boolean") state.settings.detailsOpen = saved.detailsOpen;
  } catch (error) {
    // Malformed settings: keep the defaults.
  }
}

/* ---------- 7. Import and export ---------- */

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Create a file in memory and trigger a download. */
function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before freeing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A review can be exported when it has tags or is otherwise worth keeping
 * (completed, or with match details). That export is also the way to keep
 * a review that couldn't be saved in the browser.
 */
function canExportReview() {
  return state.video !== null && state.review !== null && (state.tags.length > 0 || shouldKeepCurrentReview());
}

function renderExportAvailability() {
  dom.exportBtn.disabled = !canExportReview();
}

function exportReview(format) {
  if (!canExportReview()) {
    return;
  }
  const review = { ...buildCurrentRecord(), exportedAt: new Date().toISOString() };
  const name = state.video.name;

  if (format === "json") {
    downloadFile(JSON.stringify(review, null, 2), getExportFileName(name, "json"), "application/json");
  } else if (format === "md") {
    downloadFile(toMarkdown(review), getExportFileName(name, "md"), "text/markdown");
  } else if (format === "csv") {
    // The BOM helps Excel recognise the file as UTF-8 (for accented names, etc.).
    downloadFile("\ufeff" + toCsv(review), getExportFileName(name, "csv"), "text/csv");
  }
}

/** Read, parse and validate a review file, then ask how to combine it. */
async function importReview(file) {
  if (!file) {
    return;
  }
  if (!state.video) {
    showBanner("Load the video this review belongs to first, then import its tags.", "warning");
    return;
  }
  if (file.size > MAX_IMPORT_BYTES) {
    showBanner(`"${file.name}" is too large to be a review file.`);
    return;
  }

  let data;
  try {
    // JSON.parse only builds plain data; unlike eval() it can never run code.
    data = JSON.parse(await file.text());
  } catch (error) {
    showBanner(`"${file.name}" isn't valid JSON, so nothing was imported.`);
    return;
  }

  if (DatasetExport.isDataset(data)) {
    showBanner(`"${file.name}" holds several reviews. Import one review file (.json) at a time, exported from that review.`, "warning");
    return;
  }
  const result = validateReview(data);
  if (!result.ok) {
    showBanner(`Couldn't import "${file.name}": ${result.error}`);
    return;
  }
  if (result.tags.length === 0) {
    showBanner(`"${file.name}" doesn't contain any usable tags.`, "warning");
    return;
  }
  hideBanner();
  openImportDialog(result);
}

function openImportDialog(result) {
  state.pendingImport = result;
  const count = result.tags.length;
  let summary = `This file has ${count} ${count === 1 ? "tag" : "tags"}`;
  if (result.skipped > 0) {
    summary += ` (${result.skipped} invalid ${result.skipped === 1 ? "entry was" : "entries were"} skipped)`;
  }
  summary += ".";
  if (state.tags.length > 0) {
    summary += ` This video already has ${state.tags.length}. Merge keeps both and skips duplicates.`;
  }
  dom.importSummary.textContent = summary;

  const matches = videoMatches(result.video, state.video);
  dom.importWarning.hidden = matches;
  if (!matches) {
    const reviewName = result.video ? `"${result.video.name}"` : "an unknown video";
    dom.importWarning.textContent = `This review was made for ${reviewName}, which doesn't match the loaded video. Timestamps may not line up.`;
  }

  // With no existing tags, merge and replace do the same thing.
  dom.importReplace.hidden = state.tags.length === 0;
  dom.importMerge.textContent = state.tags.length === 0 ? "Import" : "Merge";
  dom.importDialog.showModal();
}

function finishImport(mode) {
  const pending = state.pendingImport;
  state.pendingImport = null;
  dom.importDialog.close();
  if (!pending) {
    return;
  }

  if (mode === "replace") {
    setTags(pending.tags);
    showToast(`Replaced with ${pending.tags.length} imported tags.`);
    return;
  }
  const { tags, added, duplicates, conflicts } = mergeTags(state.tags, pending.tags);
  // Same id, different content: the same tag was edited somewhere else. The
  // version in this review is kept, and the user is told.
  const conflictText =
    conflicts > 0
      ? ` ${conflicts} ${conflicts === 1 ? "tag has the same id as a tag" : "tags have the same id as tags"} in this review but different content; this review's version was kept.`
      : "";
  if (added === 0) {
    showToast(conflicts > 0 ? `Nothing imported.${conflictText}` : "Nothing new to import: every tag is already in this review.", {
      duration: conflicts > 0 ? 10000 : 5000,
    });
    return;
  }
  setTags(tags);
  const skippedText = duplicates > 0 ? ` (${duplicates} duplicates skipped)` : "";
  showToast(`Imported ${added} ${added === 1 ? "tag" : "tags"}${skippedText}.${conflictText}`, { duration: conflicts > 0 ? 10000 : 5000 });
}

function toggleExportMenu(open) {
  dom.exportMenu.hidden = !open;
  dom.exportBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    dom.exportMenu.querySelector("button").focus();
  }
}

/* ---------- 8. Rendering ---------- */

function renderSaveStatus() {
  const status = dom.saveStatus;
  status.hidden = state.video === null;
  status.classList.remove("is-error");
  status.title = "";

  if (!state.storageAvailable) {
    status.textContent = "Not saving";
    status.title = "This browser is blocking local storage. Export your review to keep it.";
    status.classList.add("is-error");
  } else if (state.saveError) {
    status.textContent = "Not saved";
    status.title = `${state.saveError} Export your review to keep it.`;
    status.classList.add("is-error");
  } else {
    status.textContent = "Saved in browser";
    status.title = "Tags are saved automatically in this browser's local storage.";
  }
  // Retrying only helps when storage works at all (e.g. after freeing space).
  dom.saveRetry.hidden = state.video === null || !state.storageAvailable || !state.saveError;
}

function renderReviewStatus() {
  const button = dom.completeBtn;
  const completed = state.status === "completed";
  button.hidden = state.video === null;
  button.setAttribute("aria-pressed", String(completed));
  button.classList.toggle("is-complete", completed);
  button.textContent = completed ? "Completed" : "Mark complete";
  button.title = completed
    ? "This review is finished. Click to reopen it."
    : "Mark this review as finished. A finished review is kept even with no tags.";
  renderExportAvailability();
}

const DETAIL_FIELDS = ["title", "game", "matchDate", "result", "gameplayDuration", "character", "role", "gameMode", "map", "patch", "sessionId", "sessionGameNumber", "practiceGoal"];

/** Fill the match details form from the review, and summarize it on the closed panel. */
function renderReviewDetails() {
  dom.detailsPanel.hidden = state.video === null;
  const metadata = state.review ? state.review.metadata : {};
  for (const field of DETAIL_FIELDS) {
    const input = dom.detailsForm.elements[field];
    const value = metadata[field] ?? null;
    input.classList.remove("is-invalid");
    input.setCustomValidity("");
    if (value === null) {
      input.value = "";
    } else if (field === "gameplayDuration") {
      input.value = formatTime(value);
    } else {
      input.value = String(value);
    }
  }
  const filled = DETAIL_FIELDS.filter((field) => (metadata[field] ?? null) !== null).length;
  const preview = [metadata.game, metadata.character, metadata.result].filter((value) => value);
  dom.detailsHint.textContent = filled === 0 ? "none yet" : preview.length > 0 ? preview.join(" · ") : `${filled} filled`;
  renderExportAvailability();
}

/**
 * Read one form field. Returns { ok: true, value } with null for blank, or
 * { ok: false, message } when the text can't be used as typed.
 */
function readDetailField(input) {
  const field = input.name;
  const text = input.value.trim();
  if (field === "gameplayDuration") {
    const seconds = parseDuration(text);
    return Number.isNaN(seconds) ? { ok: false, message: "Use minutes:seconds (32:15), hours:minutes:seconds, or whole minutes." } : { ok: true, value: seconds };
  }
  if (field === "sessionGameNumber") {
    if (input.validity.badInput) {
      return { ok: false, message: "Use a whole number, 1 or more." };
    }
    if (text === "") {
      return { ok: true, value: null };
    }
    const number = Number(text);
    return Number.isInteger(number) && number >= 1 ? { ok: true, value: number } : { ok: false, message: "Use a whole number, 1 or more." };
  }
  if (field === "matchDate") {
    if (input.validity.badInput || (text !== "" && ReviewModel.cleanDate(text) === null)) {
      return { ok: false, message: "That isn't a real date." };
    }
    return { ok: true, value: text === "" ? null : text };
  }
  // Text fields and the result: the model trims them and stores blanks as null.
  return { ok: true, value: input.value };
}

/** Save one edited match detail. Invalid input is left on screen to fix, not saved. */
function handleDetailChange(event) {
  const input = event.target;
  if (!state.review || !DETAIL_FIELDS.includes(input.name)) {
    return;
  }
  const result = readDetailField(input);
  if (!result.ok) {
    input.classList.add("is-invalid");
    input.setCustomValidity(result.message);
    input.reportValidity();
    return;
  }
  input.classList.remove("is-invalid");
  input.setCustomValidity("");
  const metadata = ReviewModel.cleanMetadata({ ...state.review.metadata, [input.name]: result.value });
  if (JSON.stringify(metadata) === JSON.stringify(state.review.metadata)) {
    renderReviewDetails(); // e.g. only spaces were added: show the cleaned value, no save
    return;
  }
  state.review = { ...state.review, metadata };
  saveSession();
  renderReviewDetails();
}

function renderRecentReviews() {
  const { reviews } = loadSavedReviews();
  const recent = ReviewModel.sortReviews(reviews, "updated").slice(0, 5);
  dom.recentReviews.hidden = reviews.length === 0;
  dom.recentList.replaceChildren(
    ...recent.map((review) => {
      const item = document.createElement("li");
      let count = plural(review.tags.length, "tag");
      if (review.status === "completed") {
        count += " · completed";
      }
      item.append(createTextElement("span", "recent-name", getReviewName(review)), createTextElement("span", "", count));
      return item;
    })
  );
  dom.historyOpen.textContent = `All saved reviews (${reviews.length})`;
  renderReviewOverview(reviews);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** A review's name in lists: its title, else its video file name. */
function getReviewName(review) {
  if (review.metadata.title) return review.metadata.title;
  return review.video ? review.video.name : "Unnamed review";
}

/** Totals across every saved review. Hidden until there are at least two to compare. */
function renderReviewOverview(reviews) {
  dom.reviewOverview.hidden = reviews.length < 2;
  if (reviews.length < 2) {
    return;
  }

  const totals = Aggregation.aggregateReviews(reviews);
  dom.overviewStats.textContent = [
    plural(totals.reviewCount, "review"),
    plural(totals.evaluations.Mistake, "mistake"),
    `${totals.reviewsWithoutMistakes} with no mistakes tagged`,
  ].join(" · ");

  // Most common mistake areas: in how many reviews each one shows up.
  const rows = Aggregation.calculateCategoryPrevalence(reviews, "Mistake").slice(0, 3);
  dom.overviewList.replaceChildren(
    ...rows.map((row) => {
      const item = document.createElement("li");
      item.append(
        createTextElement("span", "recent-name", `${row.category} mistakes`),
        createTextElement("span", "", `in ${row.reviewsWithCategory} of ${totals.reviewCount} reviews`)
      );
      return item;
    })
  );
}

/* ---------- Review history ---------- */

function openHistory() {
  const { reviews, problems } = loadSavedReviews();
  state.history = { reviews, problems, shown: [] };

  // Keep the chosen game if it still exists; otherwise show all games.
  const chosenGame = dom.historyGame.value;
  const games = ReviewModel.listGames(reviews);
  dom.historyGame.replaceChildren(
    new Option("Any game", "all"),
    ...games.map((game) => new Option(game, "game:" + game)),
    new Option("Game not set", "none")
  );
  dom.historyGame.value = Array.from(dom.historyGame.options).some(option => option.value === chosenGame) ? chosenGame : "all";

  renderHistory();
  if (!dom.historyDialog.open) {
    dom.historyDialog.showModal();
  }
  dom.dashboardToggle.focus();
}

function toggleDashboard(active) {
  if (active) {
    state.history.previousStatus = dom.historyStatus.value;
    dom.historyStatus.value = "completed";
  } else {
    dom.historyStatus.value = state.history.previousStatus || "all";
  }
  dom.dashboard.hidden = dom.dashboardFilters.hidden = !active;
  dom.dashboardToggle.setAttribute("aria-pressed", String(active));
}

function closeDashboardDetail() {
  const detail = document.getElementById("dashboard-detail");
  const trigger = dom.dashboard.querySelector('.dashboard-bar[aria-expanded="true"]');
  detail.hidden = true;
  if (trigger) {
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus();
  }
}

function formatPrevalence(value) {
  const percent = Number((value * 100).toFixed(1));
  if (percent === 0 && value > 0) return "<0.1%";
  if (percent === 100 && value < 1) return ">99.9%";
  return percent + "%";
}

function dashboardDateError(from, to, badFrom, badTo) {
  if (badFrom || badTo) return "Complete or clear the invalid match date before exporting.";
  return from && to && from > to ? "Start date must be on or before the end date." : "";
}

function renderDashboard(reviews, undated, dateError, alternatives = []) {
  const tags = reviews.flatMap(review => review.tags);
  const counts = Aggregation.countEvaluations(tags);
  const volume = Aggregation.calculateCategoryDistribution(tags, "Mistake");
  const reach = Aggregation.calculateCategoryPrevalence(reviews, "Mistake");
  const frequency = new Map(reach.map(row => [row.category, row]));
  const fraction = row => `${row.reviewsWithCategory}/${reviews.length} (${formatPrevalence(row.prevalence)})`;
  const summary = document.getElementById("dashboard-summary");
  const charts = document.getElementById("dashboard-charts");
  const rows = document.getElementById("dashboard-rows");
  const detail = document.getElementById("dashboard-detail");
  detail.hidden = true;
  document.getElementById("dashboard-hint").hidden = !volume.length;
  const incomplete = dom.dashboardFrom.validity.badInput || dom.dashboardTo.validity.badInput;
  for (const field of [dom.dashboardFrom, dom.dashboardTo]) {
    field.setAttribute("aria-invalid", String(incomplete ? field.validity.badInput : Boolean(dateError)));
  }
  document.getElementById("dashboard-list-title").hidden = !reviews.length;
  document.getElementById("dashboard-any").hidden = !alternatives.length;
  charts.replaceChildren();
  rows.replaceChildren();
  document.getElementById("dashboard-data").hidden = !volume.length;
  if (dateError) {
    summary.textContent = dateError;
  } else if (alternatives.length) {
    const pending = alternatives.filter(review => review.status === "in_progress").length;
    const unknown = alternatives.length - pending;
    summary.textContent = "No matching reviews are marked complete. " +
      pending + " in progress, " + unknown + " with no status recorded.";
  } else {
    summary.textContent = reviews.length
      ? plural(counts.Mistake, "mistake") + " across " + plural(reviews.length, "review")
      : "No reviews selected";
    if (counts.Unknown) summary.textContent += " | Unknown evaluations: " + counts.Unknown;
  }
  if (undated) summary.textContent += " | Excluded without a match date: " + undated;

  function showMatches(category, trigger) {
    if (trigger.getAttribute("aria-expanded") === "true") {
      closeDashboardDetail();
      return;
    }
    for (const bar of charts.querySelectorAll("button")) {
      bar.setAttribute("aria-expanded", String(bar === trigger));
    }
    const matches = reviews.filter(review =>
      Aggregation.groupByCategory(review.tags.filter(tag => tag.evaluation === "Mistake")).has(category));
    const ranked = matches
      .map(review => ({ review, count: Aggregation.countCategoryMistakes(review.tags, category) }))
      .sort((a, b) => b.count - a.count);
    const heading = document.getElementById("dashboard-heading");
    heading.textContent = category + " | " + plural(matches.length, "contributing review");
    document.getElementById("dashboard-matches").replaceChildren(...ranked.map(({ review, count }) =>
      createHistoryItem(review, plural(count, `${category} mistake`))));
    detail.hidden = false;
    heading.focus();
    detail.scrollIntoView({ block: "start" });
  }

  function chart(title, data, label, width) {
    const section = document.createElement("section");
    section.append(createTextElement("h3", "", title));
    section.append(createTextElement("p", "chart-note", data === volume
      ? "Total tags marked as mistakes" : "Share of selected reviews"));
    for (const row of data) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "dashboard-bar";
      button.setAttribute("aria-controls", "dashboard-detail");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-label", title + ", " + row.category + ", " + label(row) + ". Show reviews");
      button.style.setProperty("--width", width(row) * 100 + "%");
      button.append(createTextElement("span", "", row.category), createTextElement("strong", "", label(row)));
      button.addEventListener("click", () => showMatches(row.category, button));
      section.append(button);
    }
    charts.append(section);
  }

  if (!volume.length) return;
  chart("Mistakes by category", volume, row => String(row.count), row => row.count / volume[0].count);
  chart("Reviews affected", reach, fraction, row => row.prevalence);
  for (const row of volume) {
    const tr = rows.insertRow();
    const name = createTextElement("th", "", row.category);
    name.scope = "row";
    tr.append(name);
    tr.insertCell().textContent = row.count;
    tr.insertCell().textContent = fraction(frequency.get(row.category));
  }
}

function renderHistory() {
  const { reviews, problems } = state.history;
  const game = dom.historyGame.value;
  let filtered = ReviewModel.filterReviews(reviews, {
    query: dom.historySearch.value,
    status: "all",
    game: game.startsWith("game:") ? "all" : game,
  });
  if (game.startsWith("game:")) filtered = filtered.filter(review => review.metadata.game === game.slice(5));
  const from = dom.dashboardFrom.value;
  const to = dom.dashboardTo.value;
  const status = dom.historyStatus.value;
  const dateError = dom.dashboard.hidden ? "" : dashboardDateError(
    from, to, dom.dashboardFrom.validity.badInput, dom.dashboardTo.validity.badInput
  );
  let undated = 0;
  if (dateError) {
    filtered = [];
  } else if (!dom.dashboard.hidden && (from || to)) {
    filtered = filtered.filter(review => {
      const { matchDate } = review.metadata;
      if (!matchDate) {
        if (status === "all" || (review.status ?? "unknown") === status) undated++;
        return false;
      }
      return (!from || matchDate >= from) && (!to || matchDate <= to);
    });
  }
  // Offer other statuses only when the same search, game and dates have matches.
  const selected = ReviewModel.filterReviews(filtered, { status });
  const alternatives = status === "completed" && !selected.length ? filtered : [];
  const shown = ReviewModel.sortReviews(selected, dom.historySort.value);
  state.history.shown = shown;
  if (!dom.dashboard.hidden) renderDashboard(shown, undated, dateError, alternatives);

  dom.historyList.replaceChildren(...shown.map(review => createHistoryItem(review)));
  dom.historyList.hidden = shown.length === 0;
  dom.historyCount.textContent =
    shown.length === reviews.length ? `${plural(reviews.length, "saved review")}` : `Showing ${shown.length} of ${plural(reviews.length, "saved review")}`;

  dom.historyProblems.hidden = problems.length === 0;
  dom.historyProblems.textContent =
    problems.length === 1
      ? "1 saved entry couldn't be read or was a duplicate, so it is left out."
      : `${problems.length} saved entries couldn't be read or were duplicates, so they are left out.`;

  dom.historyEmpty.hidden = shown.length > 0 || Boolean(dateError) || (!dom.dashboard.hidden && alternatives.length > 0);
  if (!state.storageAvailable) {
    dom.historyEmpty.textContent = "This browser is blocking local storage, so no reviews are saved here.";
  } else if (reviews.length === 0) {
    dom.historyEmpty.textContent = "No saved reviews yet. Tag a video, fill in match details or mark it complete, and it appears here.";
  } else {
    dom.historyEmpty.textContent = "No reviews match these filters.";
  }

  dom.historyExportBtn.disabled = shown.length === 0;
  dom.historyExportBtn.textContent = shown.length === reviews.length ? "Export all" : `Export ${shown.length} shown`;
}

function createHistoryItem(review, mistakeLabel) {
  const item = document.createElement("li");
  item.className = "history-item";

  const main = document.createElement("div");
  main.className = "history-main";
  main.append(createTextElement("span", "history-name", getReviewName(review)));

  const m = review.metadata;
  const matchDate = m.matchDate ? formatDate(`${m.matchDate}T00:00:00Z`, "UTC") : null;
  const details = [m.game, m.character, m.role, m.result, matchDate].filter((value) => value);
  main.append(createTextElement("span", "history-meta", details.length > 0 ? details.join(" · ") : "No match details"));
  if (m.title && review.video) {
    main.append(createTextElement("span", "history-file", review.video.name));
  }

  const side = document.createElement("div");
  side.className = "history-side";
  const statusText = { completed: "Completed", in_progress: "In progress" }[review.status] || "Status not recorded";
  const status = createTextElement("span", "history-status", statusText);
  status.classList.toggle("is-complete", review.status === "completed");
  const edited = review.updatedAt ? `Edited ${formatDate(review.updatedAt)}` : "Edit date unknown";
  side.append(createTextElement("span", "", plural(review.tags.length, "tag")));
  if (mistakeLabel) side.append(createTextElement("span", "", mistakeLabel));
  side.append(status, createTextElement("span", "", edited));

  item.append(main, side);
  return item;
}

/** "Dec 17, 2026" in the user's locale. */
function formatDate(isoText, timeZone) {
  const date = new Date(isoText);
  if (Number.isNaN(date.getTime())) {
    return isoText;
  }
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone });
}

/** Download the reviews currently shown in the history list. */
function exportDataset(kind) {
  const reviews = state.history.shown;
  if (reviews.length === 0) {
    return;
  }
  const now = new Date();
  if (kind === "json") {
    const dataset = DatasetExport.buildDataset(reviews, now.toISOString());
    downloadFile(JSON.stringify(dataset, null, 2), DatasetExport.getDatasetFileName("dataset", "json", now), "application/json");
  } else if (kind === "reviews") {
    // The BOM helps Excel recognise the file as UTF-8.
    downloadFile("\ufeff" + DatasetExport.toReviewsCsv(reviews), DatasetExport.getDatasetFileName("reviews", "csv", now), "text/csv");
  } else if (kind === "tags") {
    downloadFile("\ufeff" + DatasetExport.toTagsCsv(reviews), DatasetExport.getDatasetFileName("tags", "csv", now), "text/csv");
  }
}

function toggleHistoryExportMenu(open) {
  dom.historyExportMenu.hidden = !open;
  dom.historyExportBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    dom.historyExportMenu.querySelector("button").focus();
  }
}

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
  dom.addTagBtn.disabled = !ready;
  dom.muteBtn.disabled = !ready;
  dom.fullscreenBtn.disabled = !ready;

  const isPlaying = ready && !player.paused;
  dom.playIcon.setAttribute("href", isPlaying ? "#i-pause" : "#i-play");
  dom.playBtn.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  renderMuteState();
  renderCurrentTime();
}

function renderMuteState() {
  dom.muteIcon.setAttribute("href", player.muted ? "#i-muted" : "#i-volume");
  dom.muteBtn.setAttribute("aria-label", player.muted ? "Unmute" : "Mute");
}

function renderCurrentTime() {
  dom.currentTime.textContent = formatTime(state.video ? player.currentTime : 0);
}

/**
 * Rebuild the tag list from state. Notes are user-written (or imported),
 * so they are only ever inserted with textContent, never innerHTML. That
 * way a note like "<img onerror=...>" shows up as plain text.
 */
function renderTags() {
  const visibleTags = filterTags(state.tags, state.filters);
  dom.tagList.replaceChildren(...visibleTags.map(createTagElement));

  const total = state.tags.length;
  const noun = total === 1 ? "tag" : "tags";
  dom.tagCount.textContent =
    visibleTags.length === total ? `${total} ${noun}` : `${visibleTags.length} of ${total} ${noun}`;
  dom.clearTagsBtn.disabled = total === 0;
  renderExportAvailability();
  dom.importBtn.disabled = state.video === null;

  renderEmptyState(visibleTags.length, total);
  state.currentTagId = null;
  renderCurrentTag();
  renderTimeline();
  renderSummary();
}

function renderEmptyState(visibleCount, total) {
  const filtersActive = hasActiveFilters();
  dom.tagEmpty.hidden = visibleCount > 0;
  dom.clearFiltersBtn.hidden = !(filtersActive && total > 0);

  if (!state.video) {
    dom.tagEmptyText.textContent = "Load a recording to start a review.";
  } else if (total === 0) {
    dom.tagEmptyText.textContent = "No tags yet. Press T while watching to mark a moment.";
  } else {
    dom.tagEmptyText.textContent = "No tags match your filters.";
  }
}

function createTagElement(tag) {
  const item = document.createElement("li");
  item.className = "tag-item";
  item.dataset.id = tag.id;
  item.style.setProperty("--tag-color", getCategoryColor(tag.category));

  const main = document.createElement("button");
  main.type = "button";
  main.className = "tag-main";
  main.dataset.action = "seek";
  const detailText = formatTagDetails(tag);
  const categoryText = categoryLabel(tag.category);
  const evaluationText = evaluationLabel(tag.evaluation);
  main.setAttribute(
    "aria-label",
    `Jump to ${formatTime(tag.timestamp)}, ${categoryText}, ${evaluationText}${detailText ? `, ${detailText}` : ""}${tag.note ? `: ${tag.note}` : ""}`
  );

  const line = document.createElement("span");
  line.className = "tag-line";

  const time = createTextElement("span", "tag-time mono", formatTime(tag.timestamp));
  const category = createTextElement("span", "tag-category", categoryText);
  category.classList.toggle("is-unknown", tag.category === null);
  category.prepend(createCategoryDot(getCategoryColor(tag.category)));
  const evaluation = createTextElement("span", `eval-badge ${evaluationClass(tag.evaluation)}`, evaluationText);
  line.append(time, category, evaluation);

  const note = createTextElement("span", "tag-note", tag.note || "No note");
  if (!tag.note) {
    note.classList.add("is-empty");
  }
  main.append(line);
  if (detailText) {
    main.append(createTextElement("span", "tag-details", detailText));
  }
  main.append(note);

  const actions = document.createElement("div");
  actions.className = "tag-actions";
  actions.append(
    createIconButton("edit", "i-edit", `Edit tag at ${formatTime(tag.timestamp)}`),
    createIconButton("delete", "i-trash", `Delete tag at ${formatTime(tag.timestamp)}`)
  );

  item.append(main, actions);
  return item;
}

/** "Major · cause: Overextension · led to: Death", or "" for a tag without details. */
function formatTagDetails(tag) {
  const parts = [];
  if (tag.severity) parts.push(tag.severity);
  if (tag.cause) parts.push(`cause: ${tag.cause}`);
  if (tag.consequence) parts.push(`led to: ${tag.consequence}`);
  return parts.join(" · ");
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

function createCategoryDot(color) {
  const dot = document.createElement("span");
  dot.className = "category-dot";
  dot.style.setProperty("--dot-color", color);
  return dot;
}

function createIconButton(action, iconId, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-ghost btn-icon";
  button.dataset.action = action;
  button.setAttribute("aria-label", label);
  button.title = label;
  // The icon markup is a fixed string written here, not user data.
  button.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${iconId}"/></svg>`;
  return button;
}

/** "Good Play" -> "eval-good-play"; not recorded (null) -> "eval-unknown" */
function evaluationClass(evaluation) {
  if (evaluation === null) {
    return "eval-unknown";
  }
  return `eval-${evaluation.toLowerCase().replace(/\s+/g, "-")}`;
}

/**
 * Highlight the tag the viewer just passed. Runs on every timeupdate, so it
 * only touches the DOM when the highlighted tag actually changes.
 */
function renderCurrentTag() {
  const time = state.video ? getNavigationTime() : 0;
  const current = state.video ? findCurrentTag(state.tags, time) : null;
  const currentId = current ? current.id : null;
  if (currentId === state.currentTagId) {
    return;
  }
  state.currentTagId = currentId;

  for (const item of dom.tagList.children) {
    const isCurrent = item.dataset.id === currentId;
    item.classList.toggle("is-current", isCurrent);
    if (isCurrent) {
      item.scrollIntoView({ block: "nearest" });
    }
  }
}

/**
 * Draw tag markers on the timeline. Markers use all tags, not just the
 * filtered ones, so the timeline always shows the whole review.
 */
function renderTimeline() {
  const ready = hasPlayableVideo();
  dom.timeline.hidden = !ready;
  hideTimelineTooltip();
  if (!ready) {
    dom.timelineMarkers.replaceChildren();
    return;
  }

  const trackWidth = dom.timelineTrack.clientWidth;
  const groups = groupMarkers(state.tags, player.duration, trackWidth);
  dom.timelineMarkers.replaceChildren(...groups.map(createMarkerElement));
  renderTimelineProgress();
}

function createMarkerElement(group) {
  const marker = document.createElement("button");
  marker.type = "button";
  marker.className = "timeline-marker";
  marker.style.left = `${group.position}%`;
  // Keep the tags on the element so the tooltip and click handler can read them.
  marker.tagGroup = group.tags;

  const first = group.tags[0];
  if (group.tags.length === 1) {
    marker.style.setProperty("--marker-color", getCategoryColor(first.category));
    marker.setAttribute("aria-label", `Jump to tag at ${formatTime(first.timestamp)}, ${categoryLabel(first.category)}`);
  } else {
    marker.classList.add("is-group");
    marker.textContent = String(group.tags.length);
    marker.setAttribute("aria-label", `${group.tags.length} tags near ${formatTime(first.timestamp)}. Jump to the first.`);
  }
  return marker;
}

function renderTimelineProgress() {
  if (!hasPlayableVideo()) {
    return;
  }
  const percent = `${getMarkerPosition(player.currentTime, player.duration)}%`;
  dom.timelineProgress.style.width = percent;
  dom.timelinePlayhead.style.left = percent;
}

/** Tooltip content is built with textContent, like the tag list. */
function showTimelineTooltip(marker) {
  const tags = marker.tagGroup;
  const maxRows = 3;
  const rows = tags.slice(0, maxRows).map((tag) => {
    const row = createTextElement("div", "tooltip-row", "");
    const head = createTextElement("span", "tooltip-head", ` · ${categoryLabel(tag.category)} · ${evaluationLabel(tag.evaluation)}`);
    head.prepend(createTextElement("span", "mono", formatTime(tag.timestamp)));
    row.append(head);
    if (tag.note) {
      const preview = tag.note.length > 90 ? `${tag.note.slice(0, 90)}…` : tag.note;
      row.append(createTextElement("span", "tooltip-note", preview));
    }
    return row;
  });
  if (tags.length > maxRows) {
    rows.push(createTextElement("div", "tooltip-row tooltip-head", `+${tags.length - maxRows} more`));
  }
  dom.timelineTooltip.replaceChildren(...rows);
  dom.timelineTooltip.hidden = false;

  // Centre the tooltip over the marker, but keep it inside the timeline.
  const timelineRect = dom.timeline.getBoundingClientRect();
  const markerRect = marker.getBoundingClientRect();
  const tooltipWidth = dom.timelineTooltip.offsetWidth;
  const center = markerRect.left + markerRect.width / 2 - timelineRect.left;
  const left = Math.min(Math.max(center - tooltipWidth / 2, 0), timelineRect.width - tooltipWidth);
  dom.timelineTooltip.style.left = `${left}px`;
}

function hideTimelineTooltip() {
  dom.timelineTooltip.hidden = true;
}

function renderSummary() {
  dom.summaryPanel.hidden = state.video === null;
  if (state.video === null) {
    return;
  }
  const counts = Aggregation.countEvaluations(state.tags);
  dom.statTotal.textContent = state.tags.length;
  dom.statMistakes.textContent = counts.Mistake;
  dom.statGood.textContent = counts["Good Play"];

  // Already sorted: largest first, ties A to Z.
  const distribution = Aggregation.calculateCategoryDistribution(state.tags);
  const isTied = distribution.length > 1 && distribution[1].count === distribution[0].count;
  dom.statTopCategory.textContent = distribution.length === 0 ? "–" : isTied ? "Tied" : distribution[0].category;

  const categoryRows = distribution.map((row) => ({
    label: row.category,
    count: row.count,
    share: row.share,
    color: getCategoryColor(row.category),
  }));
  renderBars(dom.categoryBars, categoryRows, "No tags yet.");

  const { midStartMinutes, lateStartMinutes } = state.settings;
  const midStart = midStartMinutes * 60;
  const lateStart = lateStartMinutes * 60;
  const intervals = countMistakesByInterval(state.tags, midStart, lateStart);
  const mistakeColor = "var(--danger)";
  renderBars(
    dom.intervalBars,
    [
      { label: `Early (${formatTime(0)}–${formatTime(midStart - 1)})`, count: intervals.early, color: mistakeColor },
      { label: `Mid (${formatTime(midStart)}–${formatTime(lateStart - 1)})`, count: intervals.mid, color: mistakeColor },
      { label: `Late (${formatTime(lateStart)}+)`, count: intervals.late, color: mistakeColor },
    ],
    null
  );
}

/**
 * Simple horizontal bars: each width is the count relative to the largest count.
 * Rows with a `share` (0 to 1) also show it as a percentage.
 */
function renderBars(container, rows, emptyText) {
  if (rows.length === 0 && emptyText) {
    container.replaceChildren(createTextElement("p", "bars-empty", emptyText));
    return;
  }
  const max = Math.max(1, ...rows.map((row) => row.count));
  container.replaceChildren(
    ...rows.map((row) => {
      const element = document.createElement("div");
      element.className = "bar-row";
      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = `${(row.count / max) * 100}%`;
      fill.style.setProperty("--bar-color", row.color);
      track.append(fill);
      element.append(createTextElement("span", "", row.label), track, createTextElement("span", "bar-count mono", row.count));
      if (typeof row.share === "number") {
        element.classList.add("has-share");
        element.append(createTextElement("span", "bar-share mono", `${Math.round(row.share * 100)}%`));
      }
      return element;
    })
  );
}

function isValidInterval(midMinutes, lateMinutes) {
  return Number.isInteger(midMinutes) && Number.isInteger(lateMinutes) && midMinutes >= 1 && lateMinutes > midMinutes && lateMinutes <= 300;
}

function hasActiveFilters() {
  const { search, category, evaluation } = state.filters;
  return search.trim() !== "" || category !== "all" || evaluation !== "all";
}

function buildFilterOptions() {
  for (const category of CATEGORIES) {
    dom.categoryFilter.append(new Option(category.name, category.name));
  }
  for (const evaluation of EVALUATIONS) {
    dom.evaluationFilter.append(new Option(evaluation, evaluation));
  }
}

function showBanner(message, type = "error") {
  dom.bannerText.textContent = message;
  dom.banner.classList.toggle("is-warning", type === "warning");
  dom.banner.hidden = false;
}

function hideBanner() {
  dom.banner.hidden = true;
}

/** Short message at the bottom of the screen, with an optional action like Undo. */
function showToast(message, { actionLabel = null, onAction = null, duration = 5000 } = {}) {
  clearTimeout(toastTimer);
  dom.toastText.textContent = message;
  dom.toastAction.hidden = !actionLabel;
  dom.toastAction.textContent = actionLabel || "";
  dom.toastAction.onclick = onAction; // single handler, replaced each time
  dom.toast.hidden = false;
  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  clearTimeout(toastTimer);
  dom.toast.hidden = true;
  dom.toastAction.onclick = null;
}

/* ---------- 9. Keyboard shortcuts ---------- */

/** True when the key press is meant for a text field, not for the app. */
function isTypingTarget(element) {
  if (!element) {
    return false;
  }
  if (element.isContentEditable || element.tagName === "TEXTAREA") {
    return true;
  }
  if (element.tagName === "INPUT") {
    const nonTextTypes = ["button", "checkbox", "radio", "range", "file", "submit", "reset", "color"];
    return !nonTextTypes.includes(element.type);
  }
  return false;
}

function handleGlobalKeydown(event) {
  // Leave browser and OS shortcuts (Ctrl+T, Cmd+F, Alt+Left...) alone.
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  if (state.editor) {
    // While the editor is open, only Escape is handled globally (so it works
    // even if focus moved outside the editor). Enter is handled by the form.
    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor({ restorePlayback: true });
    }
    return;
  }
  // Dialogs close themselves on Escape; ignore other keys while one is open.
  if (dom.helpDialog.open || dom.importDialog.open || dom.historyDialog.open || isTypingTarget(event.target)) {
    return;
  }

  const key = event.key;
  const target = event.target;
  const isPlaybackKey = key === " " || key === "ArrowLeft" || key === "ArrowRight";

  // A focused <video> already handles Space and arrows with its native
  // controls; handling them here too would toggle or seek twice.
  if (target === player && isPlaybackKey) {
    return;
  }
  // Keyboard users who Tab to a button (or a <summary>) expect Space to press
  // it. :focus-visible is only true for keyboard focus, so a button focused
  // by a mouse click still lets Space mean play/pause.
  const isControl = ["BUTTON", "SUMMARY", "A"].includes(target.tagName);
  if (key === " " && isControl && target.matches(":focus-visible")) {
    return;
  }
  // A focused <select> uses arrows, Space and Enter to change its value.
  if (target.tagName === "SELECT" && (isPlaybackKey || key === "ArrowUp" || key === "ArrowDown" || key === "Enter")) {
    return;
  }

  // Letters are lowercased so Caps Lock and Shift don't matter.
  const action = getShortcutAction(key.length === 1 ? key.toLowerCase() : key, event.shiftKey);
  if (!action) {
    return;
  }
  // Stops Space/arrows from scrolling the page, and Space from also
  // "clicking" whatever button currently has focus.
  event.preventDefault();
  // Holding a key fires repeated keydown events. Repeats are fine for
  // seeking, but must not create a pile of tags or flicker play/pause.
  if (event.repeat && !action.allowRepeat) {
    return;
  }
  action.run();
}

/** Map a key to the action it triggers, or null if it isn't a shortcut. */
function getShortcutAction(key, shiftKey) {
  const seekStep = shiftKey ? 10 : 5;
  switch (key) {
    case "t":
      return { run: requestNewTag };
    case " ":
      return { run: togglePlayback };
    case "ArrowLeft":
      return { run: () => skipBy(-seekStep), allowRepeat: true };
    case "ArrowRight":
      return { run: () => skipBy(seekStep), allowRepeat: true };
    case "j":
      return { run: () => jumpToAdjacentTag(-1) };
    case "k":
      return { run: () => jumpToAdjacentTag(1) };
    case "m":
      return { run: toggleMute };
    case "f":
      return { run: toggleFullscreen };
    case "?":
      return { run: openHelp };
    default:
      return null;
  }
}

function openHelp() {
  if (!dom.helpDialog.open) {
    dom.helpDialog.showModal();
  }
}

function handleEditorKeydown(event) {
  // Enter saves; Shift+Enter inserts a new line in the note.
  if (event.key === "Enter" && !event.shiftKey && event.target.tagName !== "BUTTON" && event.target.tagName !== "SUMMARY") {
    event.preventDefault();
    saveEditor();
  }
}

/* ---------- 10. Event listeners ---------- */

function setupFileInput() {
  dom.picker.addEventListener("change", () => {
    loadVideo(dom.picker.files[0]);
    // Reset so choosing the same file again still fires "change".
    dom.picker.value = "";
  });
  dom.changeVideoBtn.addEventListener("click", () => dom.picker.click());
  dom.browseBtn.addEventListener("click", () => dom.picker.click());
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
  // timeupdate fires a few times per second during playback.
  const renderPosition = () => {
    renderCurrentTime();
    renderCurrentTag();
    renderTimelineProgress();
  };
  player.addEventListener("timeupdate", renderPosition);
  player.addEventListener("seeked", renderPosition);

  dom.playBtn.addEventListener("click", togglePlayback);
  dom.backBtn.addEventListener("click", () => skipBy(-5));
  dom.forwardBtn.addEventListener("click", () => skipBy(5));
  dom.bannerClose.addEventListener("click", hideBanner);

  player.addEventListener("volumechange", renderMuteState);
  dom.muteBtn.addEventListener("click", toggleMute);
  dom.fullscreenBtn.addEventListener("click", toggleFullscreen);
  dom.speedSelect.addEventListener("change", () => {
    state.settings.speed = Number(dom.speedSelect.value);
    setPlaybackSpeed(state.settings.speed);
    saveSettings();
  });

  dom.helpBtn.addEventListener("click", openHelp);
  dom.helpClose.addEventListener("click", () => dom.helpDialog.close());
}

function setupTimeline() {
  dom.timelineTrack.addEventListener("click", (event) => {
    if (!hasPlayableVideo()) {
      return;
    }
    const marker = event.target.closest(".timeline-marker");
    if (marker) {
      seekToTag(marker.tagGroup[0]);
      return;
    }
    // Clicking the bar itself seeks to that point.
    const rect = dom.timelineTrack.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    player.currentTime = clampTime(fraction * player.duration, player.duration);
  });

  // Tooltips on hover and on keyboard focus.
  for (const type of ["mouseover", "focusin"]) {
    dom.timelineMarkers.addEventListener(type, (event) => {
      const marker = event.target.closest(".timeline-marker");
      if (marker) showTimelineTooltip(marker);
    });
  }
  dom.timelineMarkers.addEventListener("mouseout", hideTimelineTooltip);
  dom.timelineMarkers.addEventListener("focusout", hideTimelineTooltip);

  // Marker grouping depends on the pixel width, so regroup on resize.
  new ResizeObserver(() => renderTimeline()).observe(dom.timelineTrack);
}

function setupReviewDetails() {
  dom.detailsPanel.addEventListener("toggle", () => {
    state.settings.detailsOpen = dom.detailsPanel.open;
    saveSettings();
  });
  dom.detailsForm.addEventListener("change", handleDetailChange);
  // Enter in a field saves it (via change) instead of submitting the page.
  dom.detailsForm.addEventListener("submit", (event) => event.preventDefault());
}

function setupSummary() {
  dom.summaryPanel.addEventListener("toggle", () => {
    state.settings.summaryOpen = dom.summaryPanel.open;
    saveSettings();
  });
  const handleIntervalChange = () => {
    const mid = Number(dom.midStartInput.value);
    const late = Number(dom.lateStartInput.value);
    if (!isValidInterval(mid, late)) {
      // Leave the inputs for the user to fix, but don't use invalid values.
      dom.midStartInput.setCustomValidity("Mid must start before late.");
      dom.midStartInput.reportValidity();
      return;
    }
    dom.midStartInput.setCustomValidity("");
    state.settings.midStartMinutes = mid;
    state.settings.lateStartMinutes = late;
    saveSettings();
    renderSummary();
  };
  dom.midStartInput.addEventListener("change", handleIntervalChange);
  dom.lateStartInput.addEventListener("change", handleIntervalChange);
}

function setupTagging() {
  document.addEventListener("keydown", handleGlobalKeydown);
  dom.addTagBtn.addEventListener("click", requestNewTag);

  dom.editor.addEventListener("submit", (event) => {
    event.preventDefault();
    saveEditor();
  });
  dom.editor.addEventListener("keydown", handleEditorKeydown);
  dom.editor.addEventListener("input", renderEditorDetailsHint);
  dom.editor.addEventListener("change", renderEditorDetailsHint);
  dom.editorCancel.addEventListener("click", () => closeEditor({ restorePlayback: true }));

  dom.leadInSelect.addEventListener("change", () => {
    state.settings.leadIn = Number(dom.leadInSelect.value);
    saveSettings();
  });
}

function setupTagList() {
  // One listener on the list handles every tag (event delegation), so
  // re-rendering the list doesn't require re-attaching listeners.
  dom.tagList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
      return;
    }
    const tagId = button.closest(".tag-item").dataset.id;
    const tag = state.tags.find((t) => t.id === tagId);
    if (!tag) {
      return;
    }
    if (button.dataset.action === "seek") {
      seekToTag(tag);
    } else if (button.dataset.action === "edit") {
      editTag(tagId);
    } else if (button.dataset.action === "delete") {
      deleteTag(tagId);
    }
  });

  dom.clearTagsBtn.addEventListener("click", clearAllTags);
}

function setupFilters() {
  dom.searchInput.addEventListener("input", () => {
    state.filters.search = dom.searchInput.value;
    renderTags();
  });
  dom.categoryFilter.addEventListener("change", () => {
    state.filters.category = dom.categoryFilter.value;
    renderTags();
  });
  dom.evaluationFilter.addEventListener("change", () => {
    state.filters.evaluation = dom.evaluationFilter.value;
    renderTags();
  });
  dom.clearFiltersBtn.addEventListener("click", () => {
    state.filters = { search: "", category: "all", evaluation: "all" };
    dom.searchInput.value = "";
    dom.categoryFilter.value = "all";
    dom.evaluationFilter.value = "all";
    renderTags();
  });
}

/** Show saved settings in the controls. */
function applySettings() {
  dom.leadInSelect.value = String(state.settings.leadIn);
  dom.speedSelect.value = String(state.settings.speed);
  setPlaybackSpeed(state.settings.speed);
  dom.midStartInput.value = state.settings.midStartMinutes;
  dom.lateStartInput.value = state.settings.lateStartMinutes;
  dom.summaryPanel.open = state.settings.summaryOpen;
  dom.detailsPanel.open = state.settings.detailsOpen;
}

function setupImportExport() {
  dom.completeBtn.addEventListener("click", toggleReviewStatus);
  dom.saveRetry.addEventListener("click", retrySave);
  dom.importBtn.addEventListener("click", () => dom.importInput.click());
  dom.importInput.addEventListener("change", () => {
    importReview(dom.importInput.files[0]);
    dom.importInput.value = "";
  });
  dom.importMerge.addEventListener("click", () => finishImport("merge"));
  dom.importReplace.addEventListener("click", () => finishImport("replace"));
  dom.importCancel.addEventListener("click", () => dom.importDialog.close());
  // Escape closes the dialog natively; clear the pending data either way.
  dom.importDialog.addEventListener("close", () => {
    state.pendingImport = null;
  });

  dom.exportBtn.addEventListener("click", () => toggleExportMenu(dom.exportMenu.hidden));
  dom.exportMenu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-format]");
    if (item) {
      exportReview(item.dataset.format);
      toggleExportMenu(false);
    }
  });
  // Close the menu when clicking anywhere else or pressing Escape.
  document.addEventListener("click", (event) => {
    if (!dom.exportMenu.hidden && !event.target.closest(".menu")) {
      toggleExportMenu(false);
    }
  });
  dom.exportMenu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      toggleExportMenu(false);
      dom.exportBtn.focus();
    }
  });
}

function setupHistory() {
  document.getElementById("dashboard-back").addEventListener("click", closeDashboardDetail);
  dom.historyDialog.addEventListener("cancel", event => {
    if (!dom.historyExportMenu.hidden) {
      event.preventDefault();
      toggleHistoryExportMenu(false);
      dom.historyExportBtn.focus();
    } else if (!dom.dashboard.hidden && !document.getElementById("dashboard-detail").hidden) {
      event.preventDefault();
      closeDashboardDetail();
    }
  });
  dom.historyDialog.addEventListener("focusin", event => {
    if (!event.target.closest(".menu") && !dom.historyExportMenu.hidden) toggleHistoryExportMenu(false);
  });
  dom.dashboardToggle.addEventListener("click", () => {
    toggleDashboard(dom.dashboard.hidden);
    dom.historyDialog.querySelector(".history-content").scrollTop = 0;
    renderHistory();
  });
  document.getElementById("dashboard-any").addEventListener("click", () => {
    dom.historyStatus.value = "all";
    renderHistory();
    dom.historyStatus.focus();
  });
  for (const date of [dom.dashboardFrom, dom.dashboardTo]) {
    // A partial date and a cleared date both have value "". Browsers can
    // switch between them without firing input or change. A reversed range
    // has nonempty values, so its error must remain until the dates change.
    function syncPartialDate() {
      if (date.value === "" && date.validity.badInput !== (date.getAttribute("aria-invalid") === "true")) {
        renderHistory();
      }
    }
    date.addEventListener("keyup", syncPartialDate);
    date.addEventListener("blur", syncPartialDate);
    date.addEventListener("change", renderHistory);
    date.addEventListener("input", () => {
      if (date.validity.badInput || date.getAttribute("aria-invalid") === "true") renderHistory();
    });
  }
  document.getElementById("dashboard-reset").addEventListener("click", () => {
    dom.historySearch.value = dom.dashboardFrom.value = dom.dashboardTo.value = "";
    dom.historyStatus.value = "completed";
    dom.historyGame.value = "all";
    dom.historySort.value = "updated";
    dom.historyDialog.querySelector(".history-content").scrollTop = 0;
    renderHistory();
  });
  dom.historyBtn.addEventListener("click", openHistory);
  dom.historyOpen.addEventListener("click", openHistory);
  dom.historyClose.addEventListener("click", () => dom.historyDialog.close());
  dom.historyDialog.addEventListener("close", () => {
    if (!dom.dashboard.hidden) toggleDashboard(false);
    toggleHistoryExportMenu(false);
    state.history = { reviews: [], problems: [], shown: [] };
  });
  dom.historySearch.addEventListener("input", renderHistory);
  for (const select of [dom.historyStatus, dom.historyGame, dom.historySort]) {
    select.addEventListener("change", renderHistory);
  }

  dom.historyExportBtn.addEventListener("click", () => toggleHistoryExportMenu(dom.historyExportMenu.hidden));
  dom.historyExportMenu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-dataset]");
    if (item) {
      exportDataset(item.dataset.dataset);
      toggleHistoryExportMenu(false);
      dom.historyExportBtn.focus();
    }
  });
  // Escape closes just the menu, not the whole dialog.
  dom.historyExportMenu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      toggleHistoryExportMenu(false);
      dom.historyExportBtn.focus();
    }
  });
  dom.historyDialog.addEventListener("click", (event) => {
    if (!dom.historyExportMenu.hidden && !event.target.closest(".menu")) {
      toggleHistoryExportMenu(false);
    }
  });
}

function init() {
  state.storageAvailable = checkStorageAvailable();
  if (!state.storageAvailable) {
    showBanner("This browser is blocking local storage, so tags won't be kept after you close the tab. Use Export to save your review.", "warning");
  }
  loadSettings();
  applySettings();
  buildEditorOptions();
  buildFilterOptions();
  setupFileInput();
  setupDragAndDrop();
  setupPlayer();
  setupTagging();
  setupTagList();
  setupFilters();
  setupImportExport();
  setupTimeline();
  setupSummary();
  setupReviewDetails();
  setupHistory();
  renderVideoInfo();
  renderPlaybackState();
  renderTags();
  renderRecentReviews();
}

init();
