/* ==========================================================================
   review-core.js
   Pure functions with no DOM access. Keeping them separate from script.js
   means they can be unit tested in tests/test.html without a video or UI.

   Everything is exposed through one global object, VodCore, instead of
   many separate globals. (ES modules would be cleaner, but they don't load
   from file:// URLs, and this app should work by double-clicking index.html.)
   ========================================================================== */

const VodCore = (function () {
  "use strict";

  // Default categories are built around League of Legends review, but nothing
  // else in the code depends on these names, so another game could swap in
  // its own list here.
  const CATEGORIES = [
    { name: "Mechanics", color: "#e5735c" },
    { name: "Macro", color: "#5b9bd5" },
    { name: "Vision", color: "#d9b44a" },
    { name: "Positioning", color: "#4fb39a" },
    { name: "Decision Making", color: "#a682d9" },
    { name: "Objectives", color: "#e09245" },
    { name: "Laning", color: "#8fbf5a" },
    { name: "Teamfight", color: "#d96b9c" },
    { name: "Communication", color: "#52b8d1" },
    { name: "Other", color: "#8b95a5" },
  ];

  const EVALUATIONS = ["Mistake", "Good Play", "Neutral"];

  const FALLBACK_COLOR = "#8b95a5";

  function getCategoryColor(categoryName) {
    const category = CATEGORIES.find((c) => c.name === categoryName);
    return category ? category.color : FALLBACK_COLOR;
  }

  /**
   * Turn a number of seconds into a readable timestamp.
   * 75.4 -> "01:15", 3661 -> "1:01:01".
   * Only for display: the original decimal value is always kept for seeking.
   */
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
      seconds = 0;
    }
    const totalSeconds = Math.floor(seconds);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    const mm = String(minutes).padStart(2, "0");
    const ss = String(secs).padStart(2, "0");
    return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  /** Keep a time inside [0, duration]. */
  function clampTime(seconds, duration) {
    const max = Number.isFinite(duration) ? duration : 0;
    return Math.min(Math.max(seconds, 0), max);
  }

  /* ---------- Tags ---------- */

  function generateId() {
    // randomUUID is only available in secure contexts, so keep a fallback.
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `tag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  /**
   * Build a new tag object. The timestamp is stored exactly as the video
   * reported it (e.g. 872.412) so seeking later lands on the same frame.
   */
  function createTag({ timestamp, category = "Other", evaluation = "Neutral", note = "" }) {
    return {
      id: generateId(),
      timestamp,
      category,
      evaluation: EVALUATIONS.includes(evaluation) ? evaluation : "Neutral",
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
  }

  /**
   * Return a new array sorted by time. Tags at the same timestamp are allowed
   * (two notes about one moment), and they keep the order they were created.
   */
  function sortTags(tags) {
    return [...tags].sort((a, b) => {
      if (a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      return a.createdAt.localeCompare(b.createdAt);
    });
  }

  // Tags closer than this to the current time count as "here", so pressing
  // J or K right after jumping to a tag moves to a different one.
  const NAVIGATION_TOLERANCE = 0.5;

  /** The closest tag before `time`, or null. Expects sorted tags. */
  function findPreviousTag(tags, time) {
    let previous = null;
    for (const tag of tags) {
      if (tag.timestamp < time - NAVIGATION_TOLERANCE) {
        previous = tag;
      } else {
        break;
      }
    }
    return previous;
  }

  /** The closest tag after `time`, or null. Expects sorted tags. */
  function findNextTag(tags, time) {
    return tags.find((tag) => tag.timestamp > time + NAVIGATION_TOLERANCE) || null;
  }

  /**
   * The tag the viewer has most recently passed, if it was within the last
   * `windowSeconds`. Used to highlight the relevant tag during playback.
   */
  function findCurrentTag(tags, time, windowSeconds = 8) {
    let current = null;
    for (const tag of tags) {
      if (tag.timestamp <= time + 0.25) {
        current = tag;
      } else {
        break;
      }
    }
    if (current && time - current.timestamp <= windowSeconds) {
      return current;
    }
    return null;
  }

  /**
   * Apply the sidebar filters. Search is case-insensitive and also matches
   * the category name, so typing "vision" finds Vision tags without notes.
   */
  function filterTags(tags, { search = "", category = "all", evaluation = "all" } = {}) {
    const query = search.trim().toLowerCase();
    return tags.filter((tag) => {
      if (category !== "all" && tag.category !== category) return false;
      if (evaluation !== "all" && tag.evaluation !== evaluation) return false;
      if (query === "") return true;
      return tag.note.toLowerCase().includes(query) || tag.category.toLowerCase().includes(query);
    });
  }

  /* ---------- Sessions and validation ---------- */

  const REVIEW_VERSION = 1;
  const MAX_NOTE_LENGTH = 2000;
  const MAX_CATEGORY_LENGTH = 40;

  /**
   * A lightweight identifier for a local video file. Browsers don't expose
   * the file's full path, so name + size + last-modified time is the best
   * available fingerprint. Two different files could collide in theory
   * (same name, byte size and timestamp), and copying a file can change its
   * last-modified time, which makes it look like a new video.
   */
  function getVideoId(file) {
    return `${file.name}|${file.size}|${file.lastModified}`;
  }

  /** The shape used both for localStorage and for exported JSON files. */
  function buildReview(video, tags) {
    return {
      version: REVIEW_VERSION,
      video: {
        name: video.name,
        size: video.size,
        lastModified: video.lastModified,
        duration: Number.isFinite(video.duration) ? video.duration : null,
      },
      tags,
    };
  }

  /**
   * Check one tag from an untrusted source (localStorage or an imported
   * file) and return a clean copy, or null if it can't be used. Only known
   * fields are copied, so unexpected extra properties are dropped.
   */
  function sanitizeTag(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    if (typeof raw.timestamp !== "number" || !Number.isFinite(raw.timestamp) || raw.timestamp < 0) {
      return null;
    }
    const category =
      typeof raw.category === "string" && raw.category.trim() !== ""
        ? raw.category.trim().slice(0, MAX_CATEGORY_LENGTH)
        : "Other";
    const hasValidDate = typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt));
    const hasValidId = typeof raw.id === "string" && raw.id.length > 0 && raw.id.length <= 100;
    return {
      id: hasValidId ? raw.id : generateId(),
      timestamp: raw.timestamp,
      category,
      evaluation: EVALUATIONS.includes(raw.evaluation) ? raw.evaluation : "Neutral",
      note: typeof raw.note === "string" ? raw.note.slice(0, MAX_NOTE_LENGTH) : "",
      createdAt: hasValidDate ? raw.createdAt : new Date().toISOString(),
    };
  }

  /** Clean a list of tags, skipping invalid ones and repeated ids. */
  function sanitizeTags(rawTags) {
    const tags = [];
    const seenIds = new Set();
    let skipped = 0;
    for (const raw of rawTags) {
      const tag = sanitizeTag(raw);
      if (!tag || seenIds.has(tag.id)) {
        skipped += 1;
        continue;
      }
      seenIds.add(tag.id);
      tags.push(tag);
    }
    return { tags: sortTags(tags), skipped };
  }

  return {
    CATEGORIES,
    EVALUATIONS,
    REVIEW_VERSION,
    getCategoryColor,
    formatTime,
    clampTime,
    generateId,
    createTag,
    sortTags,
    findPreviousTag,
    findNextTag,
    findCurrentTag,
    filterTags,
    getVideoId,
    buildReview,
    sanitizeTag,
    sanitizeTags,
  };
})();
