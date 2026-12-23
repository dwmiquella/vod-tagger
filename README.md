# VOD Tagger

A browser-based gameplay review tool for creating, organizing, and revisiting timestamped notes on local video recordings.

Load a recording of your game, press **T** whenever something happens, pick a category, and keep watching. Every note is tied to the exact moment in the video, so one click takes you back to it.

![VOD Tagger reviewing a sample recording](assets/screenshots/review.png)

| Tagging a moment | Review summary |
|---|---|
| ![The tag editor open over the paused video](assets/screenshots/tag-editor.png) | ![Review summary with category and interval bars](assets/screenshots/summary.png) |

*The footage in the screenshots is synthetic, generated in the browser for this demo. It is not real gameplay.*

## Why I built this

When I review my own ranked games, I usually end up with notes like "died to gank around 14 min?" in a separate document. Going back to that moment means scrubbing through the recording to find it again, and the notes never stay connected to the video.

VOD Tagger keeps the note and the moment together. It is built around the way I review League of Legends games (vision, objectives, teamfights and so on), but the categories are just data, so the same tool should work for other games.

## Features

**Reviewing**
- Load a local video with a file picker or drag and drop. Nothing is uploaded.
- Press **T** (or click **Add Tag**) to capture the current time. The video pauses and a small editor opens.
- Pick a category (Mechanics, Macro, Vision, Positioning, Decision Making, Objectives, Laning, Teamfight, Communication, Other) and an evaluation (Mistake, Good Play, Neutral), and optionally write a note.
- **Enter** saves, **Esc** cancels, and playback resumes if it was playing. To reuse the last selections, press **T** to open the editor and **Enter** to save.
- The editor remembers the last category and evaluation you used.
- Optional tag details, collapsed by default: severity (Minor, Moderate, Major, Critical), a cause and a consequence. Cause and consequence suggest common values but accept your own text.
- Optional, collapsible match details: title, game, match date, result, match length, character, role, game mode, map, patch, session and game number, and a practice goal. Anything left blank is stored as unknown, never guessed.
- Mark a review complete. A completed review is kept even with no tags, so a clean game still counts.

**Managing tags**
- Chronological tag list with click-to-seek, edit, delete with **Undo**, and clear all.
- Optional lead-in: jump to a tag exactly, or 3 or 5 seconds before it to see what led up to it.
- Search notes, and filter by category and evaluation.
- The tag you just passed is highlighted during playback.
- A timeline under the video shows colored markers for every tag. Markers that would overlap are grouped, and hovering shows the time, category and note.

**Saving and sharing**
- Tags save automatically in your browser (localStorage), per video.
- **History → Dashboard** starts with completed reviews. Filter by game, status, search or inclusive match dates. A date range excludes undated matches and shows how many were left out. Reset filters returns to all completed reviews. If none match, **Include all statuses** brings in matching unfinished or legacy reviews. Complete or clear partial dates to enable export.
- Compare total Mistake tags with the fraction of selected reviews containing each category. A clean review still counts in the denominator. Categories can overlap. Activate a bar to inspect contributing reviews. Export always uses the full filtered selection.
- Select a category to see each contributing review’s mistake count for that category. Reviews with more mistakes appear first. Ties follow the selected history sort order. These are raw counts, so longer games can contribute more mistakes. Opening a category leaves the filtered export order unchanged.
- In History, press Enter on Dashboard. Tab to a category and press Enter or Space. Escape or Back to chart returns focus to the same bar. Escape closes an open export menu first.
- Review history: every saved review in one list, with search, filters (status, game) and sorting (last edited, match date).
- Export many reviews at once from the history: a dataset file (.json) with every field, or two linked tables, `reviews.csv` (one row per review) and `tags.csv` (one row per tag), ready for a spreadsheet or pandas.
- Export a review as JSON (to re-import later), Markdown (readable, good for sending to a coach) or CSV (for spreadsheets).
- Import a JSON review (from v1.0 or later), with a warning if it was made for a different video, and a choice to merge or replace. Import brings in tags only, not match details or completion status.

**Summary**
- Collapsible review summary: totals, most tagged category, tags per category, and mistakes per review interval (early / mid / late, with adjustable boundaries).

## Technology

Plain HTML, CSS and JavaScript (ES6+). No frameworks, build step, server or dependencies.

Browser APIs used: HTML5 video, File API (`URL.createObjectURL`), Fullscreen API, `localStorage`, `Blob` downloads, `<dialog>`, `ResizeObserver`.

## Getting started

Open `index.html` in a recent version of Chrome, Edge, Firefox or Safari. That's it: there is nothing to install or build.

To serve it locally instead (useful for testing exactly like GitHub Pages):

```bash
python -m http.server 8000
# then open http://localhost:8000
```

### Deploying to GitHub Pages

The app is static, so GitHub Pages can serve the repository root directly:

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. The site will be published at `https://<username>.github.io/vod-tagger/`.

## Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `T` | Tag the current moment |
| `Space` | Play / pause |
| `←` / `→` | Back / forward 5 seconds |
| `Shift` + `←` / `→` | Back / forward 10 seconds |
| `J` / `K` | Previous / next tag |
| `M` | Mute / unmute |
| `F` | Fullscreen |
| `Enter` | Save the open tag (`Shift` + `Enter` for a new line) |
| `Esc` | Cancel the tag editor or close a dialog |
| `?` | Show the shortcut list |

Shortcuts are ignored while typing in a text field, and they don't override browser shortcuts that use Ctrl, Cmd or Alt. If you reach a button with **Tab**, Space presses that button as usual; if you clicked a button with the mouse, Space still plays and pauses.

## Project structure

```
vod-tagger/
├── index.html          Page structure, icons and dialogs
├── styles.css          All styling (design tokens at the top)
├── review-core.js      Pure logic: formatting, sorting, filtering, validation, exports
├── analytics/
│   ├── review-model.js     Reads saved reviews (v1 and v2) into one shape; history filters
│   ├── aggregation.js      Counts and distributions across tags and reviews
│   └── dataset-export.js   Multi-review exports (dataset JSON, reviews.csv, tags.csv)
├── script.js           App state, DOM rendering and event handling
├── docs/
│   └── DATA_DICTIONARY.md  Every stored and exported field
├── tests/
│   ├── test.html           Browser-based unit tests for review-core.js
│   └── analytics-test.html Unit tests for the analytics files
├── assets/screenshots/ README images
├── CHANGELOG.md        What changed in each version
└── README.md
```

I split the logic into two files on purpose. `review-core.js` has no access to the page at all: every function takes data and returns data. That makes it easy to test (the test page just loads that one file) and keeps `script.js` focused on wiring the page together.

## Data model

Each tag is a plain object:

```js
{
  id: "8b2f0c1e-…",                 // crypto.randomUUID(), with a fallback
  timestamp: 872.412,               // seconds, exactly as the video reported it
  category: "Vision",
  evaluation: "Mistake",            // "Mistake" | "Good Play" | "Neutral"
  note: "No ward before drake, facechecked river.",
  createdAt: "2026-12-14T18:30:00.000Z"
}
```

The timestamp is never rounded. `formatTime(872.412)` shows `14:32`, but seeking uses the original value, so a tag always lands on the same frame.

All app data lives in one `state` object in `script.js` (current video, tags, filters, editor state, settings). Every change to the tag list goes through one function, `setTags()`, which sorts the tags, saves them and re-renders. Rendering functions only read from `state`.

The exported JSON file wraps the tags with the video's details and the review's own fields (schema version 2):

```json
{
  "schemaVersion": 2,
  "id": "3f1c9a2e-…",
  "video": { "name": "ranked_game.mp4", "size": 123456789, "lastModified": 1797273000000, "duration": 1842.52 },
  "metadata": { "game": null, "matchDate": null, "result": null, "…": null },
  "status": "completed",
  "reviewedSeconds": null,
  "tags": [],
  "createdAt": "2026-12-14T18:02:11.000Z",
  "updatedAt": "2026-12-14T18:30:00.000Z",
  "exportedAt": "2026-12-14T18:30:05.000Z"
}
```

The same structure (without `exportedAt`) is what gets saved in localStorage. `null` means "not recorded", never zero. Files exported by v1.0 (`"version": 1`) can still be imported. Every field is described in [docs/DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md).

## How local video works

The video file never leaves your computer and is never read into JavaScript memory. `URL.createObjectURL(file)` creates a temporary `blob:` URL that points the `<video>` element at the file on disk, and the browser streams it from there. When you load a different video, the old URL is released with `URL.revokeObjectURL()`.

Because those URLs only last as long as the page, **after a refresh you need to select the video file again**. Your tags are still there: the start screen lists saved reviews, and choosing the same file restores its tags.

Videos are matched to their saved tags by a lightweight identifier: `name|size|lastModified`. Browsers don't expose a file's full path, so this is the best fingerprint available without reading the whole file. It has two known weaknesses:

- Two different files with the same name, byte size and modified time would share tags (unlikely, but possible).
- Copying or re-downloading a file can change its modified time, so the same recording may start a fresh, empty review. Exporting and re-importing the JSON fixes this.

## Privacy

- Videos are played straight from your disk and are never uploaded or copied.
- Tags and settings are stored only in this browser's localStorage. There are no accounts, servers, analytics or external requests.
- Clearing your browser's site data deletes saved tags, so export reviews you want to keep.
- The `.gitignore` excludes video files and exported reviews, so footage and personal notes don't end up in the repository by accident.

## Technical decisions

- **No framework.** The app is small enough that plain DOM code stays readable, and it made me learn how the browser actually works (events, rendering, storage) instead of a framework's abstractions.
- **Rendering with `textContent`, never `innerHTML` for user data.** Notes can come from imported files written by someone else. Building elements with `createElement` and `textContent` means a note like `<img src=x onerror=alert(1)>` is shown as text and never executed.
- **Validate everything that comes from storage or a file.** `sanitizeTag()` copies only known fields, checks their types, and drops invalid entries. A value that is missing or invalid stays unknown (`null`) instead of being filled in with a default. Damaged saved data shows a warning instead of crashing the app, and a backup copy is kept; if storage won't take the copy, the warning says so and the damaged entry isn't overwritten.
- **Event delegation.** The tag list has one click listener for every tag, so re-rendering the list doesn't need listeners to be re-attached.
- **Fullscreen the stage, not the `<video>`.** The tag editor sits on top of the video. Fullscreening the container keeps the editor visible, so you can tag without leaving fullscreen.
- **Classic scripts instead of ES modules.** Modules don't load from `file://` URLs, and I wanted the app to work by just opening `index.html`. To avoid a pile of globals, `review-core.js` exposes a single `VodCore` object.
- **CSV injection protection.** Text fields that start with `=`, `+`, `-` or `@` are prefixed with `'` in CSV exports, so spreadsheet apps don't run them as formulas.
- **Honest summary.** The summary reports ties instead of picking one category arbitrarily, labels the early/mid/late split as adjustable review intervals, and says plainly that tag counts describe the review, not the player's skill.

## Known limitations

- After a refresh, the video file has to be selected again (browsers don't allow pages to reopen local files on their own).
- The video identifier can collide or change, as described above.
- Playback support depends on the browser. MP4 (H.264) and WebM work everywhere; MKV and HEVC depend on the browser and operating system. Unsupported files show an error message.
- localStorage is limited (usually about 5 MB per site). That is thousands of tags, but if it fills up, the app keeps working: saved reviews can still be opened, listed and exported, a change that can't be saved shows **Not saved** with a **Retry save** button that works as soon as space is freed (no reload needed), and the review can still be exported as JSON (even one with no tags).
- Two tabs reviewing the same video at the same time will overwrite each other's saves.
- Match details and tag details are saved and included in JSON exports and the multi-review exports, but not yet in the single-review Markdown or CSV exports.
- A multi-review dataset file can't be imported yet; import works one review file at a time.
- The history can't reopen a review by itself: load the same video file to continue one.
- Categories are fixed in code (`CATEGORIES` in `review-core.js`); there is no UI for custom categories yet.
- Desktop-first: the phone layout works, but keyboard shortcuts are the main way to use the app.

## Testing

### Automated tests

For a quick check from the repository root, run `node tests/run-unit.cjs` with Node.js. No packages are required. This runs the core, analytics and regression suites from the HTML pages below and exits with a nonzero status for failed or pending tests. Run `tests/app-regression-test.html` separately in a browser to check the app itself.

Open `tests/test.html` in a browser (or `http://localhost:8000/tests/test.html` when serving locally). It runs the unit tests for `review-core.js` and shows a pass/fail list. The page title also shows PASS or FAIL.

`tests/analytics-test.html` works the same way for the analytics files: reading v1.0 and v1.5 reviews, the aggregation functions, review history filters and the multi-review exports.

`tests/regression-test.html` holds regression tests for bugs found in the v1.5.0 review (tag edit times, unknown tag values, import duplicates, invalid timestamps). `tests/app-regression-test.html` runs the app itself in a frame, with an in-memory storage and a short clip it records on the spot, to test opening v1.0 reviews without rewriting them, what happens when saving fails, and invalid timestamps. Run it on a disposable local origin (for example a port you don't use for real reviews) or in a fresh browser profile. Each frame receives test storage before the app starts. The dashboard checks cover focus, narrow screens, filter changes and export parity. The storage-full tests fill the origin's real browser storage before the app starts, using test keys only, and remove them afterwards; until then, other tabs on the same origin can't save. It needs `http://` (browsers don't allow it from `file://`) and takes about a minute.

Covered: time formatting (including the cases from the spec, such as `59.9 → 00:59` and `3661 → 1:01:01`), tag creation and sorting, duplicate timestamps, previous/next tag navigation, video identifiers, filtering and search, timeline marker positions and grouping, import validation, merging and duplicate detection, summary counts, and Markdown/CSV output including escaping.

### Manual testing

These were checked in Chromium using short synthetic WebM clips recorded in the browser with `MediaRecorder` (no real footage):

- Loading by file picker, switching videos, replacing a video (old object URL revoked), non-video files, and a damaged file (clear error message).
- Browser-recorded WebM files that report an `Infinity` duration (the app works around this).
- Tagging while playing and while paused, at `00:00`, and right before the end.
- Holding T (only one tag), uppercase T (Caps Lock), and typing "t" inside a note.
- Enter to save, Esc to cancel, playback resuming afterwards.
- Editing, deleting, Undo, clear all, search and filters.
- Lead-in seeking clamped at the start of the video, and J/K navigation.
- Space, arrows, Shift+arrows, M and ? with real key presses, including Space with a mouse-focused button (plays/pauses), a Tab-focused button (presses the button) and the focused native video controls (no double toggle).
- Refreshing and restoring a session, tags not leaking between videos, damaged saved data, and a simulated full storage.
- JSON import of the same file twice (no duplicates), a file for a different video (warning), malformed JSON, and a file containing HTML/script in its fields (rendered as text).
- Exported JSON, Markdown and CSV content.
- Layout at phone width (375 px) and in a narrow desktop window.

**Not verified yet:** real fullscreen (the embedded test browser didn't enter fullscreen, though the button and F key call the API correctly), videos longer than an hour (the time format is unit-tested, but I haven't played a real one), Firefox and Safari, and a full keyboard-only session with a screen reader.

## Future improvements

- Custom categories and game presets (for example Valorant or Rocket League), stored with each review.
- Adjust a tag's timestamp while editing ("set to current time").
- Compare mistake rates between games of different lengths.
- Optional notes on a time range instead of a single moment.

## AI assistance

This project was built with AI coding assistants.

**v1.0.** I wrote the product specification: the problem, features, design direction, milestones and constraints. The assistant generated most of the code, tests and documentation from that specification, milestone by milestone, and tested each milestone in a browser. I independently reviewed and tested the generated code.

**v1.5.** I set the requirements and approved every push. The assistant wrote most of the code again: the review model and storage format, the upgrade from v1.0 records, import and export, match details, tag details, review history. I wrote the analysis functions in `analytics/aggregation.js` (counting evaluations and mistakes, grouping by category, category distribution, and the cross-review totals and category prevalence), the test pages and the documentation.

Before release, a second AI assistant independently reviewed and tested v1.5.0.

**v1.5.1.** I wrote the per-review mistake counts in the dashboard's category drill-down: the counting function, the code that ranks and displays the reviews, and their tests. An AI assistant wrote the rest of the dashboard, the other fixes and their tests. I reviewed and tested the code written by the assistant. A second AI assistant independently reviewed and tested the release.
