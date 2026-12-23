/* ==========================================================================
   analytics/review-model.js
   Reads saved reviews into one consistent shape (schema version 2) for
   analytics. Reviews saved by v1.0 (schema version 1) are upgraded in
   memory only: nothing in localStorage is rewritten here.

   Depends on review-core.js (VodCore.sanitizeTags, VodCore.isTimestampText).
   See docs/DATA_DICTIONARY.md for every field.
   ========================================================================== */

const ReviewModel = (function () {
  "use strict";

  const SCHEMA_VERSION = VodCore.SCHEMA_VERSION;
  const SESSION_KEY_PREFIX = "vod-tagger:session:";
  const MATCH_RESULTS = ["Win", "Loss", "Remake"];
  const REVIEW_STATUSES = VodCore.REVIEW_STATUSES;
  const TEXT_FIELDS = ["title", "game", "character", "role", "gameMode", "map", "sessionId", "patch", "practiceGoal"];

  /* ---------- Field cleaners: each returns a valid value or null ---------- */

  function cleanText(value, maxLength = 80) {
    if (typeof value !== "string" || value.trim() === "") return null;
    return value.trim().slice(0, maxLength);
  }

  function cleanNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  }

  function cleanPositiveInteger(value) {
    return Number.isInteger(value) && value >= 1 ? value : null;
  }

  /** Match dates are calendar dates ("2026-12-14"), not timestamps. */
  function cleanDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    // Rejects impossible dates like 2026-02-31, which Date would roll over.
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
  }

  /** A review's creation or edit time, kept exactly when valid (see VodCore.isTimestampText). */
  function cleanIsoTimestamp(value) {
    return VodCore.isTimestampText(value) ? value : null;
  }

  function cleanEnum(value, allowed) {
    return allowed.includes(value) ? value : null;
  }

  /** Match details: every field is optional, and anything unusable becomes null. */
  function cleanMetadata(raw) {
    const m = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const metadata = {};
    for (const field of TEXT_FIELDS) {
      metadata[field] = cleanText(m[field], field === "practiceGoal" ? 200 : 80);
    }
    metadata.result = cleanEnum(m.result, MATCH_RESULTS);
    metadata.matchDate = cleanDate(m.matchDate);
    metadata.sessionGameNumber = cleanPositiveInteger(m.sessionGameNumber);
    metadata.gameplayDuration = cleanNonNegativeNumber(m.gameplayDuration); // seconds of actual match time
    return metadata;
  }

  /** Details of the local video file, or null when there's no usable name. */
  function cleanVideo(v) {
    if (!v || typeof v !== "object" || typeof v.name !== "string") return null;
    return {
      name: v.name,
      size: cleanNonNegativeNumber(v.size),
      lastModified: cleanNonNegativeNumber(v.lastModified),
      duration: cleanNonNegativeNumber(v.duration), // video file length, in seconds
    };
  }

  /* ---------- Reviews ---------- */

  /**
   * Turn a stored or imported review (v1 or v2) into a v2 review.
   * Returns { ok: true, review, skippedTags, warnings } or { ok: false, error }.
   * Unknown or invalid optional values become null rather than being guessed.
   */
  function normalizeReview(raw, fallbackId) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: "not a review object" };
    }
    // Version 2 records say schemaVersion: 2; version 1 records (v1.0) say version: 1.
    const isCurrent = raw.schemaVersion === SCHEMA_VERSION;
    if (!isCurrent && (raw.schemaVersion !== undefined || raw.version !== 1)) {
      return { ok: false, error: `unsupported schema version ${String(raw.schemaVersion ?? raw.version)}` };
    }
    if (!Array.isArray(raw.tags)) {
      return { ok: false, error: "missing tag list" };
    }

    const id = cleanText(raw.id, Infinity) || cleanText(fallbackId, Infinity);
    if (!id) {
      return { ok: false, error: "review has no id" };
    }

    const video = cleanVideo(raw.video);
    const metadata = cleanMetadata(raw.metadata);

    const { tags, skipped } = VodCore.sanitizeTags(raw.tags);

    // Flag (but keep) tags past the end of the video. Deleting user data
    // because of a metadata problem would be worse than reporting it.
    const warnings = [];
    if (video && video.duration !== null) {
      const late = tags.filter((tag) => tag.timestamp > video.duration + 1).length;
      if (late > 0) warnings.push(`${late} tag(s) are after the end of the video`);
    }

    const review = {
      schemaVersion: SCHEMA_VERSION,
      id,
      video,
      metadata,
      status: cleanEnum(raw.status, REVIEW_STATUSES), // null = unknown (all v1 reviews)
      reviewedSeconds: cleanNonNegativeNumber(raw.reviewedSeconds), // null = not tracked
      tags,
      createdAt: cleanIsoTimestamp(raw.createdAt),
      updatedAt: cleanIsoTimestamp(raw.updatedAt),
    };
    return { ok: true, review, skippedTags: skipped, warnings };
  }

  /** True when at least one match detail has been filled in. */
  function hasMetadata(metadata) {
    return Boolean(metadata) && Object.values(metadata).some((value) => value !== null);
  }

  /**
   * A new, empty review for a video that has nothing saved. `now` is an ISO
   * timestamp, passed in so tests can fix it.
   */
  function createReview(video, now) {
    return {
      schemaVersion: SCHEMA_VERSION,
      id: VodCore.generateId("review"),
      video: cleanVideo(video),
      metadata: cleanMetadata({}),
      status: "in_progress",
      reviewedSeconds: null,
      tags: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * The record that is saved and exported: the review's own fields with the
   * app's current video details, tags and status. Always a fresh object, so
   * later edits to the review can't change a record already built.
   */
  function buildRecord(review, { video, tags, status }) {
    return {
      schemaVersion: SCHEMA_VERSION,
      id: review.id,
      video: cleanVideo(video) || review.video,
      metadata: { ...review.metadata },
      status: cleanEnum(status, REVIEW_STATUSES),
      reviewedSeconds: review.reviewedSeconds,
      tags: [...tags],
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  /**
   * Read every saved review from a Storage-like object (localStorage, or a
   * fake one in tests). Settings, backups and other apps' keys are ignored.
   * Returns { reviews, problems } where problems lists unreadable entries.
   */
  function loadAllReviews(storage) {
    const byId = new Map();
    const problems = [];

    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(SESSION_KEY_PREFIX) || key.endsWith(":backup")) {
        continue;
      }
      let raw;
      try {
        raw = JSON.parse(storage.getItem(key));
      } catch (error) {
        problems.push({ key, error: "invalid JSON" });
        continue;
      }
      // v1 reviews have no id of their own; the video id in the key is unique per review.
      const result = normalizeReview(raw, key.slice(SESSION_KEY_PREFIX.length));
      if (!result.ok) {
        problems.push({ key, error: result.error });
        continue;
      }
      const review = result.review;
      const existing = byId.get(review.id);
      if (existing) {
        // Same review stored twice: keep the most recently updated copy.
        problems.push({ key, error: `duplicate review id ${review.id}` });
        if (compareUpdated(review, existing) >= 0) continue;
      }
      byId.set(review.id, review);
    }
    return { reviews: [...byId.values()], problems };
  }

  /* ---------- Review history: search, filter and sort ---------- */

  /** True when the search text appears in the review's name or any text detail. */
  function matchesQuery(review, query) {
    const needle = typeof query === "string" ? query.trim().toLowerCase() : "";
    if (needle === "") return true;
    const haystack = [...TEXT_FIELDS.map((field) => review.metadata[field]), review.video ? review.video.name : null];
    return haystack.some((value) => typeof value === "string" && value.toLowerCase().includes(needle));
  }

  /**
   * Reviews matching every filter given. status: "all", a review status, or
   * "unknown" (not recorded). game: "all", a game name, or "none" (not set).
   */
  function filterReviews(reviews, { query = "", status = "all", game = "all" } = {}) {
    return reviews.filter((review) => {
      if (status === "unknown" ? review.status !== null : status !== "all" && review.status !== status) return false;
      if (game === "none" ? review.metadata.game !== null : game !== "all" && review.metadata.game !== game) return false;
      return matchesQuery(review, query);
    });
  }

  function compareUpdated(a, b) {
    const instant = value => value == null ? null : Date.parse(value);
    return compareDesc(instant(a.updatedAt), instant(b.updatedAt));
  }

  /** Newest first; reviews without the date go last. */
  function compareDesc(a, b) {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a < b ? 1 : -1;
  }

  /**
   * A sorted copy. by: "updated" (last edited) or "matchDate" (when the match
   * was played, then last edited).
   */
  function sortReviews(reviews, by = "updated") {
    return [...reviews].sort((a, b) => {
      const byMatch = by === "matchDate" ? compareDesc(a.metadata.matchDate, b.metadata.matchDate) : 0;
      return byMatch || compareUpdated(a, b);
    });
  }

  /** Every game name used, once each, A to Z (for the history filter). */
  function listGames(reviews) {
    const games = new Set(reviews.map((review) => review.metadata.game).filter((game) => game !== null));
    return [...games].sort((a, b) => a.localeCompare(b));
  }

  return {
    SCHEMA_VERSION,
    SESSION_KEY_PREFIX,
    MATCH_RESULTS,
    REVIEW_STATUSES,
    cleanDate,
    normalizeReview,
    cleanMetadata,
    hasMetadata,
    createReview,
    buildRecord,
    loadAllReviews,
    filterReviews,
    sortReviews,
    listGames,
  };
})();
