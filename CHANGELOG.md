# Changelog

Notable changes to VOD Tagger. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.5.0] - Unreleased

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
- Opening a review no longer rewrites it in storage or changes its last-edited time.
- Imported tags keep their optional details instead of losing them.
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

[1.5.0]: https://github.com/dwmiquella/vod-tagger/compare/366d1eb...feature/v1.5-analytics
[1.0.0]: https://github.com/dwmiquella/vod-tagger/tree/366d1eb
