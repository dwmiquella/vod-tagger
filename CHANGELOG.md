# Changelog

Notable changes to VOD Tagger. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.5.1] - 2026-12-22

### Added

- Category drill-downs show each review’s mistake count for the selected category, highest first. Ties preserve the selected history order.
- History now includes a keyboard-accessible dashboard. Compare mistake counts with the share of reviews affected, inspect contributing reviews and switch to a table.
- Filter completed reviews by inclusive match dates, game and search text. Export the selected reviews as JSON or linked CSVs. If only unfinished or older reviews match, use **Include all statuses**.

### Fixed

- Keep full IDs when reading legacy reviews and compare edit timestamps by instant. IDs already shortened in a saved v2 record still need recovery.
- Keep long filenames within the review list on narrow screens. Block export during incomplete or reversed date ranges, including partial dates entered into empty fields. Clearing the invalid date restores the remaining filters. Show nonzero percentages below 0.1% and non-unanimous percentages above 99.9% without rounding to either endpoint.

## [1.5.0] - 2026-12-18

Adds match details, tag details, a review history and exports across many reviews, so reviews can be analysed together instead of one at a time. Everything still runs in the browser, offline, with no account or server.

### Added

- **Match details:** an optional, collapsible form for title, game, match date, result, match length, character, role, game mode, map, patch, session and game number, and a practice goal. Blank fields are stored as unknown, never guessed.
- **Tag details:** optional severity (Minor, Moderate, Major, Critical), cause and consequence in the tag editor. They're collapsed by default, so quick tagging still takes one keystroke.
- **Mark complete:** a review can be marked complete. A completed review is kept even with no tags, so a clean game counts as a review with no mistakes.
- **Review history:** every saved review in one list, with search, filters by status and game, and sorting by last edited or match date.
- **Multi-review export:** from the history, export the reviews shown as a dataset file (.json), `reviews.csv` (one row per review) or `tags.csv` (one row per tag, linked by `review_id`).
- **Overview across reviews:** once two or more reviews are saved, the start screen shows review and mistake totals and the mistake categories that appear in the most reviews.
- `docs/DATA_DICTIONARY.md`, describing every stored and exported field.
- Unit tests for the review model, the aggregation functions and the exports (`tests/analytics-test.html`).

### Changed

- Reviews are saved and exported as schema version 2 (`schemaVersion: 2`), with a review id, match details, status and creation time. Reviews saved by v1.0 are still read, and are rewritten as version 2 the next time they change. Unknown values stay `null`.
- Import accepts files from v1.0 and v1.5. It still adds or replaces tags only.
- The review summary's counts and category bars come from the new aggregation functions. Category bars show each category's share of the review, and tied categories are listed A to Z.
- The start screen's saved-reviews list reads reviews through the review model, so v1.0 and v1.5 reviews look the same, and links to the full history.

### Fixed

- A review marked complete with no tags is no longer deleted.
- Opening a review no longer rewrites it in storage or changes its last-edited time, even when the saved video length is missing or different. A review saved by v1.0 stays byte-for-byte as it was until it's changed.
- Imported tags keep their optional details instead of losing them.
- A tag's own edit time (`updatedAt`, written by v1.0 and v1.5 when a tag is edited) is kept when a review is reloaded, upgraded, imported or exported, instead of being dropped.
- A tag's category, evaluation or creation time that is missing or invalid in an imported file stays unknown, shown as "not recorded", instead of becoming "Other", "Neutral" or the time of the import.
- Importing tags that differ only in severity, cause or consequence keeps all of them instead of dropping all but one. A tag with the same id but different content is reported, and the review's own version is kept.
- When the browser can't save (for example, storage is full), messages no longer say the review was saved, a **Retry save** button appears, and the review can be exported as JSON even with no tags. If damaged saved data can't be backed up, the message says so and the damaged entry isn't overwritten.
- When browser storage is already full as the app starts, saved reviews are still shown, opened and exported instead of the app reporting storage as blocked, and **Retry save** works once space is freed, without reloading.
- Creation and edit times must be real ISO 8601 date-times with a UTC offset. Impossible dates (such as February 31), dates without a time and other formats are treated as unknown instead of being kept.
- The start screen scrolls instead of cutting off its top when the content is taller than the video area.
- Header buttons no longer overflow on tablet widths.

### Known limitations

- Match and tag details are in JSON and multi-review exports, but not yet in the single-review Markdown and CSV exports.
- A multi-review dataset file can't be imported yet.
- The history can't reopen a review by itself; load the same video file to continue it.

## [1.0.0] - 2026-12-14

First release.

### Added

- Local video playback from a file picker or drag and drop. Nothing is uploaded.
- Timestamp tagging with a category, an evaluation (Mistake, Good Play, Neutral) and an optional note, from the keyboard (**T**) or a button.
- Tag list with click-to-seek, edit, delete with Undo, clear all, search and filters.
- Keyboard shortcuts and playback controls, including speed and an optional lead-in before a tag.
- Interactive timeline with colored tag markers.
- Automatic saving per video in localStorage.
- Export as JSON, Markdown or CSV (with formula-injection protection), and JSON import with merge or replace.
- Collapsible review summary.
- Browser-based unit tests for the review logic.

[1.5.1]: https://github.com/dwmiquella/vod-tagger/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/dwmiquella/vod-tagger/compare/366d1eb...v1.5.0
[1.0.0]: https://github.com/dwmiquella/vod-tagger/tree/366d1eb
