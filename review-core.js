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

  return {
    formatTime,
  };
})();
