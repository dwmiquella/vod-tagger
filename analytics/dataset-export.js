/* ==========================================================================
   analytics/dataset-export.js
   Exports many saved reviews at once, for analysis in a spreadsheet,
   pandas or similar:
   - a dataset file (.json) with every review record in full
   - reviews.csv: one row per review (video and match details)
   - tags.csv: one row per tag, linked to its review by review_id

   Values are written as stored. Unknown values stay empty (CSV) or null
   (JSON); nothing is filled in or calculated here.

   Depends on review-core.js (VodCore.escapeCsvField, formatTime).
   See docs/DATA_DICTIONARY.md for every field.
   ========================================================================== */

const DatasetExport = (function () {
  "use strict";

  const FORMAT = "vod-tagger-dataset";
  const FORMAT_VERSION = 1;

  const REVIEW_COLUMNS = [
    ["review_id", (r) => r.id],
    ["title", (r) => r.metadata.title],
    ["game", (r) => r.metadata.game],
    ["match_date", (r) => r.metadata.matchDate],
    ["result", (r) => r.metadata.result],
    ["gameplay_duration_seconds", (r) => r.metadata.gameplayDuration],
    ["character", (r) => r.metadata.character],
    ["role", (r) => r.metadata.role],
    ["game_mode", (r) => r.metadata.gameMode],
    ["map", (r) => r.metadata.map],
    ["patch", (r) => r.metadata.patch],
    ["session_id", (r) => r.metadata.sessionId],
    ["session_game_number", (r) => r.metadata.sessionGameNumber],
    ["practice_goal", (r) => r.metadata.practiceGoal],
    ["status", (r) => r.status],
    ["reviewed_seconds", (r) => r.reviewedSeconds],
    ["video_name", (r) => (r.video ? r.video.name : null)],
    ["video_size_bytes", (r) => (r.video ? r.video.size : null)],
    ["video_last_modified_ms", (r) => (r.video ? r.video.lastModified : null)],
    ["video_duration_seconds", (r) => (r.video ? r.video.duration : null)],
    ["created_at", (r) => r.createdAt],
    ["updated_at", (r) => r.updatedAt],
  ];

  const TAG_COLUMNS = [
    ["review_id", (tag, r) => r.id],
    ["tag_id", (tag) => tag.id],
    ["timestamp_seconds", (tag) => tag.timestamp],
    ["time", (tag) => VodCore.formatTime(tag.timestamp)],
    ["category", (tag) => tag.category],
    ["evaluation", (tag) => tag.evaluation],
    ["severity", (tag) => tag.severity],
    ["cause", (tag) => tag.cause],
    ["consequence", (tag) => tag.consequence],
    ["note", (tag) => tag.note],
    ["created_at", (tag) => tag.createdAt],
  ];

  /** One CSV cell. Missing values are empty; text is protected against formulas. */
  function toCell(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
    return VodCore.escapeCsvField(value);
  }

  function toCsvText(columns, rows) {
    const lines = [columns.map(([name]) => name).join(","), ...rows];
    return lines.join("\r\n") + "\r\n";
  }

  /** reviews.csv: one row per review. */
  function toReviewsCsv(reviews) {
    const rows = reviews.map((review) => REVIEW_COLUMNS.map(([, read]) => toCell(read(review))).join(","));
    return toCsvText(REVIEW_COLUMNS, rows);
  }

  /** tags.csv: one row per tag, in each review's tag order. */
  function toTagsCsv(reviews) {
    const rows = reviews.flatMap((review) =>
      review.tags.map((tag) => TAG_COLUMNS.map(([, read]) => toCell(read(tag, review))).join(","))
    );
    return toCsvText(TAG_COLUMNS, rows);
  }

  /** The dataset file: every review record in full, with when it was exported. */
  function buildDataset(reviews, exportedAt) {
    return {
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      schemaVersion: VodCore.SCHEMA_VERSION,
      exportedAt,
      reviews,
    };
  }

  /** True for a file made by buildDataset (so single-review import can explain itself). */
  function isDataset(data) {
    return Boolean(data) && typeof data === "object" && data.format === FORMAT;
  }

  /** ("tags", "csv", date) -> "vod-tagger-tags-2026-12-17.csv", using the local date. */
  function getDatasetFileName(kind, extension, date) {
    const pad = (n) => String(n).padStart(2, "0");
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `vod-tagger-${kind}-${day}.${extension}`;
  }

  return {
    FORMAT,
    FORMAT_VERSION,
    toReviewsCsv,
    toTagsCsv,
    buildDataset,
    isDataset,
    getDatasetFileName,
  };
})();
