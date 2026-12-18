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

  // Optional tag details (added in v1.5). Severity is a fixed scale so it can
  // be compared across reviews; causes and consequences are suggestions and
  // custom text is allowed.
  const SEVERITIES = ["Minor", "Moderate", "Major", "Critical"];
  const CAUSES = [
    "Overextension", "Poor map awareness", "Mechanical error", "Poor timing", "Lack of information",
    "Resource mismanagement", "Miscommunication", "Incorrect decision", "Other",
  ];
  const CONSEQUENCES = [
    "Death", "Lost objective", "Lost teamfight", "Resource loss", "Missed opportunity",
    "Positional disadvantage", "Other",
  ];
  const MAX_LABEL_LENGTH = 60;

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

  function generateId(prefix = "tag") {
    // randomUUID is only available in secure contexts, so keep a fallback.
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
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
   * Tags whose creation time is unknown (null) come after those with one, in
   * the order they were given.
   */
  function sortTags(tags) {
    return [...tags].sort((a, b) => {
      if (a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      const aKnown = typeof a.createdAt === "string";
      const bKnown = typeof b.createdAt === "string";
      if (!aKnown || !bKnown) {
        return Number(bKnown) - Number(aKnown);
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
      return tag.note.toLowerCase().includes(query) || (tag.category !== null && tag.category.toLowerCase().includes(query));
    });
  }

  /* ---------- Timeline ---------- */

  /** Marker position as a percentage of the timeline width. */
  function getMarkerPosition(timestamp, duration) {
    if (!Number.isFinite(duration) || duration <= 0) {
      return 0;
    }
    return Math.min(Math.max((timestamp / duration) * 100, 0), 100);
  }

  /**
   * Tags that are only a few pixels apart would draw on top of each other,
   * so group them into one marker. Depends on the timeline's pixel width,
   * which is why the timeline is re-grouped when the window resizes.
   * Returns [{ position, tags }] with position in percent.
   */
  function groupMarkers(sortedTags, duration, trackWidthPx, minGapPx = 10) {
    const groups = [];
    for (const tag of sortedTags) {
      const position = getMarkerPosition(tag.timestamp, duration);
      const px = (position / 100) * trackWidthPx;
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && px - lastGroup.px < minGapPx) {
        lastGroup.tags.push(tag);
      } else {
        groups.push({ position, px, tags: [tag] });
      }
    }
    return groups.map(({ position, tags }) => ({ position, tags }));
  }

  /* ---------- Sessions and validation ---------- */

  // Reviews saved and exported by v1.0 say `version: 1`; current ones say
  // `schemaVersion: 2` (see docs/DATA_DICTIONARY.md). Both can be imported.
  const LEGACY_REVIEW_VERSION = 1;
  const SCHEMA_VERSION = 2;
  const REVIEW_STATUSES = ["in_progress", "completed"];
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

  /**
   * Whether a review is worth keeping in storage. A completed review with no
   * tags is a real result (a game with nothing to note), and match details
   * are the user's own input, so both are kept; only a review that was
   * opened and never used is thrown away.
   */
  function shouldKeepSession(tags, status, hasDetails = false) {
    return tags.length > 0 || status === "completed" || hasDetails === true;
  }

  /**
   * Read a match length typed by the user, in seconds. Accepts "32:15"
   * (minutes:seconds), "1:02:03" (hours:minutes:seconds) or a whole number of
   * minutes ("32"). Returns null for an empty value and NaN when the text
   * can't be read, so the caller can tell "blank" from "wrong".
   */
  function parseDuration(text) {
    const value = String(text ?? "").trim();
    if (value === "") {
      return null;
    }
    if (/^\d{1,4}$/.test(value)) {
      return Number(value) * 60;
    }
    const match = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})$/.exec(value);
    if (!match) {
      return NaN;
    }
    const hours = match[1] === undefined ? 0 : Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    // With hours given, minutes must be 0-59 too ("1:75:00" is a typo, not 2:15:00).
    if (seconds > 59 || (match[1] !== undefined && minutes > 59)) {
      return NaN;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }

  // A full ISO 8601 date and time with seconds and a UTC offset (the RFC 3339
  // form), e.g. "2026-12-18T07:17:05.513Z" or "2026-03-01T01:00:00+03:00".
  const TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/;

  function daysInMonth(year, month) {
    if (month === 2) {
      const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return isLeapYear ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
  }

  /**
   * True only for a real moment written as above. Date.parse alone isn't
   * enough: it rolls impossible dates over (February 31 becomes March 3) and
   * accepts other formats and bare numbers ("0"). A date without a time, or
   * a time without an offset, isn't a definite moment either. Valid text is
   * kept exactly as written; this only decides whether it is kept at all.
   */
  function isTimestampText(value) {
    const match = typeof value === "string" ? TIMESTAMP_PATTERN.exec(value) : null;
    if (!match) {
      return false;
    }
    const [year, month, day, hours, minutes, seconds] = match.slice(1, 7).map(Number);
    const offsetHours = match[7] === undefined ? 0 : Number(match[7]);
    const offsetMinutes = match[8] === undefined ? 0 : Number(match[8]);
    return (
      month >= 1 && month <= 12 &&
      day >= 1 && day <= daysInMonth(year, month) &&
      hours <= 23 && minutes <= 59 && seconds <= 59 &&
      offsetHours <= 23 && offsetMinutes <= 59
    );
  }

  /**
   * Check one tag from an untrusted source (localStorage or an imported
   * file) and return a clean copy, or null if it can't be used. Only known
   * fields are copied, so unexpected extra properties are dropped.
   *
   * A category, evaluation or creation time that is missing or invalid is
   * unknown, so it becomes null: it is never filled in with "Other",
   * "Neutral" or the current time, which would look like the user's choice.
   * The tag's own edit time (updatedAt, written when a tag is edited) is kept
   * when valid and left out otherwise; it is never made up.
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
        : null;
    const hasValidId = typeof raw.id === "string" && raw.id.length > 0 && raw.id.length <= 100;
    const tag = {
      id: hasValidId ? raw.id : generateId(),
      timestamp: raw.timestamp,
      category,
      evaluation: EVALUATIONS.includes(raw.evaluation) ? raw.evaluation : null,
      note: typeof raw.note === "string" ? raw.note.slice(0, MAX_NOTE_LENGTH) : "",
      createdAt: isTimestampText(raw.createdAt) ? raw.createdAt : null,
    };
    if (isTimestampText(raw.updatedAt)) {
      tag.updatedAt = raw.updatedAt;
    }
    return withTagDetails(tag, raw);
  }

  /* Labels for tag facts that weren't recorded, so they never read as a real choice. */
  const UNKNOWN_CATEGORY_LABEL = "Category not recorded";
  const UNKNOWN_EVALUATION_LABEL = "Evaluation not recorded";

  function categoryLabel(category) {
    return category === null || category === undefined ? UNKNOWN_CATEGORY_LABEL : category;
  }

  function evaluationLabel(evaluation) {
    return evaluation === null || evaluation === undefined ? UNKNOWN_EVALUATION_LABEL : evaluation;
  }

  /**
   * Return a copy of a tag with its optional details (severity, cause,
   * consequence) taken from `details`. Each one is only added when present
   * and valid; a blank or invalid value removes it. Tags without details
   * therefore keep exactly the shape v1.0 used.
   */
  function withTagDetails(tag, details = {}) {
    const { severity, cause, consequence, ...rest } = tag;
    const result = { ...rest };
    if (SEVERITIES.includes(details.severity)) result.severity = details.severity;
    const cleanCause = cleanLabel(details.cause);
    if (cleanCause) result.cause = cleanCause;
    const cleanConsequence = cleanLabel(details.consequence);
    if (cleanConsequence) result.consequence = cleanConsequence;
    return result;
  }

  /** Trimmed, length-limited text, or null if empty or not a string. */
  function cleanLabel(value) {
    if (typeof value !== "string" || value.trim() === "") return null;
    return value.trim().slice(0, MAX_LABEL_LENGTH);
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

  /* ---------- Import ---------- */

  const MAX_IMPORT_TAGS = 10000;

  /**
   * Validate parsed JSON from an imported review file.
   * Returns { ok: true, video, tags, skipped } or { ok: false, error }.
   */
  function validateReview(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) || !("version" in data || "schemaVersion" in data)) {
      return { ok: false, error: "The file isn't a VOD Tagger review." };
    }
    const isCurrent = data.schemaVersion === SCHEMA_VERSION;
    if (!isCurrent && (data.schemaVersion !== undefined || data.version !== LEGACY_REVIEW_VERSION)) {
      return { ok: false, error: `Unsupported review version: ${String(data.schemaVersion ?? data.version)}.` };
    }
    if (!Array.isArray(data.tags)) {
      return { ok: false, error: "The file has no list of tags." };
    }
    if (data.tags.length > MAX_IMPORT_TAGS) {
      return { ok: false, error: `The file has more than ${MAX_IMPORT_TAGS} tags.` };
    }

    let video = null;
    const v = data.video;
    if (v && typeof v === "object" && typeof v.name === "string") {
      video = {
        name: v.name,
        size: typeof v.size === "number" ? v.size : null,
        lastModified: typeof v.lastModified === "number" ? v.lastModified : null,
        duration: typeof v.duration === "number" ? v.duration : null,
      };
    }

    const { tags, skipped } = sanitizeTags(data.tags);
    return { ok: true, video, tags, skipped };
  }

  /** True when the review's video metadata matches the loaded video. */
  function videoMatches(reviewVideo, loadedVideo) {
    if (!reviewVideo || !loadedVideo) {
      return false;
    }
    return (
      reviewVideo.name === loadedVideo.name &&
      reviewVideo.size === loadedVideo.size &&
      reviewVideo.lastModified === loadedVideo.lastModified
    );
  }

  /**
   * True when two tags say the same thing: the same moment, category,
   * evaluation and note, and the same optional details (a detail that one
   * tag has and the other doesn't counts as a difference).
   */
  function hasSameContent(a, b) {
    return (
      Math.abs(a.timestamp - b.timestamp) < 0.01 &&
      a.category === b.category &&
      a.evaluation === b.evaluation &&
      a.note.trim() === b.note.trim() &&
      a.severity === b.severity &&
      a.cause === b.cause &&
      a.consequence === b.consequence
    );
  }

  /**
   * Add incoming tags that aren't already present. An incoming tag is a
   * duplicate when a tag with the same content is already there (whatever
   * its id), which stops the same file from being imported twice and
   * doubling every tag. A tag with the same id but different content is a
   * conflict (the same tag edited in two places): the existing version is
   * kept and the conflict is counted, so the caller can report it.
   * Returns { tags, added, duplicates, conflicts }.
   */
  function mergeTags(existingTags, incomingTags) {
    const merged = [...existingTags];
    let added = 0;
    let duplicates = 0;
    let conflicts = 0;
    for (const tag of incomingTags) {
      if (merged.some((existing) => hasSameContent(existing, tag))) {
        duplicates += 1;
      } else if (merged.some((existing) => existing.id === tag.id)) {
        conflicts += 1;
      } else {
        merged.push(tag);
        added += 1;
      }
    }
    return { tags: sortTags(merged), added, duplicates, conflicts };
  }

  /* ---------- Summary and export ---------- */

  function summarizeTags(tags) {
    const byCategory = {};
    for (const tag of tags) {
      const name = categoryLabel(tag.category);
      byCategory[name] = (byCategory[name] || 0) + 1;
    }
    // If several categories share the top count, report the tie instead of
    // picking one arbitrarily.
    const topCount = Math.max(0, ...Object.values(byCategory));
    const topCategories = Object.keys(byCategory).filter((name) => byCategory[name] === topCount);
    const mostFrequentCategory = topCategories.length === 1 ? topCategories[0] : null;
    return {
      total: tags.length,
      mistakes: tags.filter((t) => t.evaluation === "Mistake").length,
      goodPlays: tags.filter((t) => t.evaluation === "Good Play").length,
      neutral: tags.filter((t) => t.evaluation === "Neutral").length,
      unknownEvaluation: tags.filter((t) => !EVALUATIONS.includes(t.evaluation)).length,
      byCategory,
      mostFrequentCategory,
      isTopCategoryTied: topCategories.length > 1,
    };
  }

  /**
   * Count mistakes in three review intervals. The boundaries are passed in
   * (in seconds) because they are a user setting, not fixed game phases.
   */
  function countMistakesByInterval(tags, midStart, lateStart) {
    const counts = { early: 0, mid: 0, late: 0 };
    for (const tag of tags) {
      if (tag.evaluation !== "Mistake") continue;
      if (tag.timestamp < midStart) counts.early += 1;
      else if (tag.timestamp < lateStart) counts.mid += 1;
      else counts.late += 1;
    }
    return counts;
  }

  function toMarkdown(review) {
    const summary = summarizeTags(review.tags);
    const lines = [
      `# VOD Review — ${review.video.name}`,
      "",
      `- Total Tags: ${summary.total}`,
      `- Mistakes: ${summary.mistakes}`,
      `- Good Plays: ${summary.goodPlays}`,
      `- Neutral: ${summary.neutral}`,
    ];
    if (summary.unknownEvaluation > 0) {
      lines.push(`- ${UNKNOWN_EVALUATION_LABEL}: ${summary.unknownEvaluation}`);
    }
    for (const tag of review.tags) {
      lines.push("", `## ${formatTime(tag.timestamp)} — ${categoryLabel(tag.category)} [${evaluationLabel(tag.evaluation)}]`, "");
      lines.push(tag.note.trim() !== "" ? tag.note.trim() : "_No note._");
    }
    return lines.join("\n") + "\n";
  }

  /**
   * Quote a CSV field when needed. Text starting with = + - or @ is prefixed
   * with ' so spreadsheet apps don't run it as a formula (CSV injection).
   */
  function escapeCsvField(value) {
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) {
      text = `'${text}`;
    }
    if (/[",\n\r]/.test(text)) {
      text = `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  /** Like escapeCsvField, but an unknown (null) value is an empty cell. */
  function csvCell(value) {
    return value === null || value === undefined ? "" : escapeCsvField(value);
  }

  function toCsv(review) {
    const header = ["time", "seconds", "category", "evaluation", "note", "created_at"];
    const rows = review.tags.map((tag) => [
      escapeCsvField(formatTime(tag.timestamp)),
      tag.timestamp.toFixed(3),
      csvCell(tag.category),
      csvCell(tag.evaluation),
      escapeCsvField(tag.note),
      csvCell(tag.createdAt),
    ]);
    return [header, ...rows].map((row) => row.join(",")).join("\r\n") + "\r\n";
  }

  /** "ranked game.mp4" -> "ranked_game-review.json" */
  function getExportFileName(videoName, extension) {
    const base = videoName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 80) || "vod";
    return `${base}-review.${extension}`;
  }

  return {
    CATEGORIES,
    EVALUATIONS,
    SEVERITIES,
    CAUSES,
    CONSEQUENCES,
    LEGACY_REVIEW_VERSION,
    SCHEMA_VERSION,
    REVIEW_STATUSES,
    validateReview,
    videoMatches,
    mergeTags,
    summarizeTags,
    countMistakesByInterval,
    toMarkdown,
    toCsv,
    escapeCsvField,
    getExportFileName,
    getCategoryColor,
    categoryLabel,
    evaluationLabel,
    formatTime,
    clampTime,
    generateId,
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
    isTimestampText,
    sanitizeTag,
    withTagDetails,
    sanitizeTags,
  };
})();
