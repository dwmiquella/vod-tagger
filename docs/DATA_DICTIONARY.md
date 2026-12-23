# Data dictionary

This describes how VOD Tagger stores reviews. Version 1.5 introduced schema version 2. Version 1 records (saved by v1.0) are still read and are upgraded in memory by `analytics/review-model.js`; nothing in storage is rewritten when they are read.

Current for v1.5.1. The app saves and exports version 2 records, imports both versions, has a form for every metadata field, and lets each tag carry the optional details below.

## Dashboard selection and derived values

The dashboard starts with completed reviews. **Include all statuses** also includes in-progress reviews and records with null status without changing stored data. A match-date range includes both endpoints and excludes undated reviews. Partial and reversed dates block exports until corrected or cleared.

Frequency counts Mistake tags per category. Prevalence divides the number of selected reviews with at least one such tag by all selected reviews, including clean games. Unknown evaluations do not count as mistakes. Values that would round to a false endpoint display as <0.1% or >99.9%. The exact fraction is shown alongside the percentage.

Exports use the full filtered selection even when a category is open. Derived values are display-only. The schema and CSV columns are unchanged.

## Conventions

- Times inside a video are seconds from the start of the file, stored as decimals (e.g. `872.412`).
- Durations are seconds.
- `null` means "unknown" or "not recorded". It is never used to mean zero. A count of zero is `0`.
- Text fields are trimmed. An empty string is stored as `null`.
- Unknown or invalid values are replaced with `null` when read, never guessed.
- An "ISO 8601 timestamp" is a full date and time with seconds and a UTC offset: `2026-12-18T07:17:05.513Z` or `2026-03-01T01:00:00+03:00` (the RFC 3339 form; fractional seconds are optional). A valid one is kept exactly as written. Anything else is invalid and treated as unknown, never replaced with the current time: impossible dates and times (`2026-02-31`, February 29 outside leap years, hour 24, minute or second 60, an offset past `23:59`), a date without a time, a time without an offset, other date formats, numbers and numeric text such as `"0"`.

## Storage

| Key | Contents |
|---|---|
| `vod-tagger:session:<video id>` | One review (JSON) |
| `vod-tagger:session:<video id>:backup` | Raw copy of a review that couldn't be parsed. Ignored by analytics. If the copy can't be written (e.g. storage is full), the unreadable entry is left in place and isn't replaced until a copy has been made. |
| `vod-tagger:settings` | UI settings. Ignored by analytics. |

`<video id>` is `name|size|lastModified` of the local video file. See the README for its limitations.

## Review (schema version 2)

| Field | Type | Notes |
|---|---|---|
| `schemaVersion` | number | `2` |
| `id` | string | Unique review id. Version 1 reviews use their video id. |
| `video` | object or null | Details of the local file (below). |
| `metadata` | object | Match details entered by the user (below). Every field is optional. |
| `status` | `"in_progress"`, `"completed"` or null | null when completion was never recorded (every review saved by v1.0). |
| `reviewedSeconds` | number or null | Seconds of gameplay actually reviewed. null when not tracked. This is not the same as the video's length. |
| `tags` | array | Tags (below). An empty array is valid: a completed review with no tags is a real observation. |
| `createdAt` | ISO 8601 timestamp or null | When the review was created. null when missing or invalid. |
| `updatedAt` | ISO 8601 timestamp or null | Last change to the review. null when missing or invalid. |

### video

| Field | Type | Notes |
|---|---|---|
| `name` | string | File name |
| `size` | number or null | Bytes |
| `lastModified` | number or null | Milliseconds since 1970-01-01 (from the browser's File API) |
| `duration` | number or null | Length of the video file in seconds. Can include loading screens or post-game footage, so it is not gameplay duration. |

### metadata

| Field | Type | Allowed values |
|---|---|---|
| `title` | string or null | Free text, up to 80 characters |
| `game` | string or null | e.g. `"League of Legends"` |
| `matchDate` | `"YYYY-MM-DD"` or null | Calendar date of the match. Impossible dates (e.g. `2026-02-31`) are rejected. Never filled in automatically. |
| `character` | string or null | Champion, agent, car, etc. |
| `role` | string or null | e.g. `"Mid"` |
| `result` | `"Win"`, `"Loss"`, `"Remake"` or null | |
| `gameMode` | string or null | e.g. `"Ranked Solo/Duo"` |
| `map` | string or null | |
| `sessionId` | string or null | Groups games played in one sitting |
| `sessionGameNumber` | integer ≥ 1 or null | Position of the game in its session |
| `gameplayDuration` | number ≥ 0 or null | Match length in seconds. Entered as `mm:ss`, `h:mm:ss` or whole minutes. Not the same as the video's length. |
| `patch` | string or null | Game version, e.g. `"14.24"` |
| `practiceGoal` | string or null | Up to 200 characters |

## Tag

| Field | Type | Notes |
|---|---|---|
| `id` | string | Unique within a review |
| `timestamp` | number ≥ 0 | Seconds into the video. Tags after the end of the video are kept but reported as a warning. |
| `category` | string or null | Default list in `review-core.js` (`CATEGORIES`); other values are allowed, up to 40 characters. null when not recorded (missing or blank in an imported file); shown as "Category not recorded", never as `"Other"` |
| `evaluation` | `"Mistake"`, `"Good Play"`, `"Neutral"` or null | null when missing or invalid in an imported file; shown as "Evaluation not recorded" and counted as Unknown, never as `"Neutral"` |
| `note` | string | Up to 2000 characters; may be empty |
| `createdAt` | ISO 8601 timestamp or null | null when missing or invalid in an imported file (never set to the import time) |
| `updatedAt` | optional ISO 8601 timestamp | When the tag itself was last edited (v1.0 and v1.5 both write it on edit). Different from the review's `updatedAt`. Omitted when the tag was never edited or the value is invalid; never filled in |
| `severity` | optional: `"Minor"`, `"Moderate"`, `"Major"`, `"Critical"` | Omitted when not recorded |
| `cause` | optional string | Suggested values in `CAUSES`; custom text allowed, up to 60 characters |
| `consequence` | optional string | Suggested values in `CONSEQUENCES`; custom text allowed, up to 60 characters |

The optional tag fields are omitted entirely (not set to null) when they weren't recorded, so tags from v1.0 keep exactly the same shape. Tags made in the app always have a category, an evaluation and a creation time; null only comes from imported or hand-edited files.

## Version 1 to version 2

| Version 1 | Version 2 |
|---|---|
| `version: 1` | `schemaVersion: 2` |
| no review id | `id` = video id |
| no metadata | every metadata field `null` |
| optional `status` (see below) | `status` kept if valid, otherwise null; `reviewedSeconds: null` |
| `updatedAt` | kept |
| no `createdAt` | `createdAt: null` (never guessed from `updatedAt`) |

### When version 1 records become version 2

Reading or opening a review never changes storage, even when the video's length is missing from the record or differs from the file: the detected length is kept in memory (and used by exports) and saved with the next change. A version 1 record is rewritten as version 2 the first time the review is saved again (a tag is added, edited or deleted, a match detail is changed, or the review is marked complete or reopened). It keeps the video id as its review id, every tag keeps all its fields (including its own `updatedAt`), and every value version 1 didn't record stays null.

Builds between v1.0 and the first version 2 build wrote an optional `status` into version 1 records. That field is still read.

Files exported by v1.0 (`version: 1`) and by later builds (`schemaVersion: 2`) can both be imported. An import adds or replaces tags only; the imported file's metadata and status are not applied to the open review. Dataset files (below) can't be imported yet.

When importing merges tags, an incoming tag is skipped as a duplicate when a tag with the same content is already there: same time (within 0.01 s), category, evaluation, note, severity, cause and consequence, whatever its id. A tag with the same id but different content (the same tag edited somewhere else) is not imported; the review's own version is kept and the import message says how many such conflicts there were.

### Which reviews are stored

A review is kept in storage when it has at least one tag, its status is `"completed"`, or at least one metadata field is filled in. A review that was opened but never tagged, completed or described is not stored. A completed review with no tags stays, so a clean game counts as a review with no mistakes instead of disappearing.

## Multi-review export

The review history exports the reviews it is showing (all of them, or the ones matching its filters) in three formats. Values are written as stored: nothing is filled in, rounded or calculated. A version 1 review is exported in its version 2 shape, so its unknown fields are empty.

### Dataset file (`vod-tagger-dataset-YYYY-MM-DD.json`)

| Field | Type | Meaning |
|---|---|---|
| `format` | string | always `"vod-tagger-dataset"` |
| `formatVersion` | integer | `1` |
| `schemaVersion` | integer | schema of each review record (`2`) |
| `exportedAt` | ISO timestamp | when the file was made |
| `reviews` | array | full review records, as described above |

### `vod-tagger-reviews-YYYY-MM-DD.csv`

One row per review. Columns: `review_id`, `title`, `game`, `match_date`, `result`, `gameplay_duration_seconds`, `character`, `role`, `game_mode`, `map`, `patch`, `session_id`, `session_game_number`, `practice_goal`, `status`, `reviewed_seconds`, `video_name`, `video_size_bytes`, `video_last_modified_ms`, `video_duration_seconds`, `created_at`, `updated_at`.

### `vod-tagger-tags-YYYY-MM-DD.csv`

One row per tag. `review_id` links each tag to its row in the reviews file. Columns: `review_id`, `tag_id`, `timestamp_seconds`, `time` (mm:ss), `category`, `evaluation`, `severity`, `cause`, `consequence`, `note`, `created_at`. A review with no tags has no rows here but still has its row in the reviews file. A tag's own edit time (`updatedAt`) is in the JSON exports only.

### CSV rules (both files)

- UTF-8 with a byte order mark, CRLF line breaks, a header row.
- An empty cell means unknown (`null`) or, for tag details, not given.
- Numbers are written in full (`872.412`), timestamps as ISO text.
- Text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'` so spreadsheet apps don't run it as a formula. Text with commas, quotes or line breaks is quoted.
