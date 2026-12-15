/* ==========================================================================
   analytics/aggregation.js
   Counting and grouping functions for the analytics dashboard.

   STUDENT-OWNED FILE: these functions are Derek's exercises (Module 1).
   Tests: tests/analytics-test.html

   Depends on review-core.js (VodCore.EVALUATIONS).
   ========================================================================== */

const Aggregation = (function () {
  "use strict";

  /** Thrown by exercises that haven't been written yet. The test page shows these as "pending". */
  class NotImplementedError extends Error {
    constructor(functionName) {
      super(`${functionName}() is not implemented yet`);
      this.name = "NotImplementedError";
    }
  }

  /* ---------- Lesson 1: frequency counting ---------- */

  /**
   * Count how many tags have each evaluation.
   *
   * @param {Array<{evaluation: string}>} tags  tag objects (other fields are ignored)
   * @returns {{Mistake: number, "Good Play": number, Neutral: number, Unknown: number}}
   *
   * Rules:
   *  - All four keys are always present, even when their count is 0.
   *  - An evaluation that isn't exactly one of VodCore.EVALUATIONS
   *    (missing, misspelled, different capitalisation) counts as "Unknown".
   *  - Throw a TypeError if `tags` is not an array.
   *  - Don't modify the input array or its tags.
   *  - Challenge: look at each tag only once (a single pass).
   *
   * Example:
   *   countEvaluations([{ evaluation: "Mistake" }, { evaluation: "Neutral" }, { evaluation: "Mistake" }])
   *   -> { Mistake: 2, "Good Play": 0, Neutral: 1, Unknown: 0 }
   */
  function countEvaluations(tags) {
    // TODO (Derek): implement, then delete the line below.
    throw new NotImplementedError("countEvaluations");
  }

  /**
   * Count tags whose evaluation is "Mistake".
   *
   * @param {Array<{evaluation: string, category: string}>} tags
   * @param {string} [category]  if given, only count mistakes in this category
   * @returns {number}
   *
   * Rules:
   *  - With no category, count every mistake.
   *  - Throw a TypeError if `tags` is not an array.
   *
   * Example:
   *   countMistakes([{ evaluation: "Mistake", category: "Vision" },
   *                  { evaluation: "Mistake", category: "Macro" }], "Vision")  -> 1
   */
  function countMistakes(tags, category) {
    // TODO (Derek): implement, then delete the line below.
    throw new NotImplementedError("countMistakes");
  }

  return {
    NotImplementedError,
    countEvaluations,
    countMistakes,
  };
})();
