/* ==========================================================================
   analytics/aggregation.js
   Counting and grouping functions for the analytics dashboard.
   Tests: tests/analytics-test.html

   Depends on review-core.js (VodCore.EVALUATIONS).
   ========================================================================== */

const Aggregation = (function () {
  "use strict";

  /** Thrown by functions that haven't been written yet. The test page shows these as "pending". */
  class NotImplementedError extends Error {
    constructor(functionName) {
      super(`${functionName}() is not implemented yet`);
      this.name = "NotImplementedError";
    }
  }

  /* ---------- Frequency counts ---------- */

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
   *  - Looks at each tag once: O(n) time.
   *
   * Example:
   *   countEvaluations([{ evaluation: "Mistake" }, { evaluation: "Neutral" }, { evaluation: "Mistake" }])
   *   -> { Mistake: 2, "Good Play": 0, Neutral: 1, Unknown: 0 }
   */
  function countEvaluations(tags) {
    if (!Array.isArray(tags)) {
      throw new TypeError("tags must be an array");
    }

    const counts = {
      Mistake: 0,
      "Good Play": 0,
      Neutral: 0,
      Unknown: 0,
    };

    for (const tag of tags) {
      const evaluation = tag && tag.evaluation;
      if (VodCore.EVALUATIONS.includes(evaluation)) {
        counts[evaluation]++;
      } else {
        counts.Unknown++;
      }
    }

    return counts;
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
    if (!Array.isArray(tags)) {
      throw new TypeError("tags must be an array");
    }

    let count = 0;
    for (const tag of tags) {
      if (tag && tag.evaluation === "Mistake") {
        if (!category || tag.category === category) {
          count++;
        }
      }
    }
    return count;
  }

  /* ---------- Grouping ---------- */

  function normalizeCategory(category) {
    if (typeof category !== "string" || category.trim() === "") {
      return "Uncategorized";
    }
    return category;
  }

    /**
   * Count the mistakes in one category, using the same category names as the dashboard.
   *
   * @param {Array<{evaluation: string, category: string}>} tags
   * @param {string} category  a category name as groupByCategory returns it
   * @returns {number}
   *
   * Rules:
   *  - Missing or blank categories count as "Uncategorized".
   *  - Categories are compared exactly. An empty array returns 0.
   *  - Throw a TypeError if `tags` is not an array. Don't modify the input.
   */
  function countCategoryMistakes(tags, category) {
    if (!Array.isArray(tags)) {
      throw new TypeError("tags must be an array");
    }
  
    let count = 0;
    for (const tag of tags) {
      if (tag && tag.evaluation === "Mistake" && normalizeCategory(tag.category) === category) {
        count++;
      }
    }
    return count;
  }

  /**
   * Group tags by their category.
   *
   * @param {Array<{category: string}>} tags
   * @returns {Map<string, Array<object>>}  category -> the tags in that category
   *
   * Rules:
   *  - Returns a Map (not a plain object). Categories are free text from
   *    imported files, and a plain object breaks on names like "__proto__".
   *  - Map keys appear in the order each category is first seen.
   *  - Within a category, tags keep their original order. The arrays hold the
   *    original tag objects (no copies needed).
   *  - Categories are compared exactly: "vision" and "Vision" are different.
   *  - A tag whose category is missing, not a string, a string of spaces, or an empty string goes
   *    under "Uncategorized".
   *  - Throw a TypeError if `tags` is not an array. Don't modify the input.
   *
   * Example:
   *   groupByCategory([{ id: "a", category: "Vision" }, { id: "b", category: "Macro" }, { id: "c", category: "Vision" }])
   *   -> Map { "Vision" => [a, c], "Macro" => [b] }
   */
  function groupByCategory(tags) {
    if (!Array.isArray(tags)) {
      throw new TypeError("tags must be an array");
    }

    const categoryMap = new Map();
    
    for (const tag of tags) {
      const category = normalizeCategory(tag && tag.category);

      if (!categoryMap.has(category)) {
        categoryMap.set(category, []);
      }
      categoryMap.get(category).push(tag);
    }
    return categoryMap;
  }

  /**
   * How tags are spread across categories.
   *
   * @param {Array<{category: string, evaluation: string}>} tags
   * @param {string} [evaluation]  if given, only tags with this evaluation are counted
   * @returns {Array<{category: string, count: number, share: number}>}
   *
   * Rules:
   *  - share = count / (number of tags counted). It is a proportion from 0 to 1,
   *    not a percentage. Don't round it; rounding is the display's job.
   *  - Only categories with count > 0 appear.
   *  - Sorted by count, highest first; ties sorted by category name (A to Z).
   *  - If nothing is counted (empty list, or no tag matches `evaluation`),
   *    return an empty array.
   *  - Missing categories count as "Uncategorized", as in groupByCategory.
   *  - Throw a TypeError if `tags` is not an array. Don't modify the input.
   *
   * Example:
   *   calculateCategoryDistribution([{ category: "Vision" }, { category: "Macro" }, { category: "Vision" }])
   *   -> [{ category: "Vision", count: 2, share: 0.6666... }, { category: "Macro", count: 1, share: 0.3333... }]
   */
  function calculateCategoryDistribution(tags, evaluation) {
    if (!Array.isArray(tags)) {
      throw new TypeError("tags must be an array");
    }

    const categoryCounts = new Map();
    let totalCount = 0;

    for (const tag of tags) {
      if (!evaluation || (tag && tag.evaluation === evaluation)) {
        const category = normalizeCategory(tag && tag.category);

        categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
        totalCount++;
      }
    }

    const distribution = [];
    for (const [category, count] of categoryCounts.entries()) {
      distribution.push({ category, count, share: count / totalCount });
    }

    distribution.sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count; // Sort by count descending
      }
      return a.category.localeCompare(b.category); // Sort by category name ascending
    });

    return distribution;
  }

  /* ---------- Across reviews ---------- */

  /**
   * Combine the tags of many reviews into one set of totals.
   *
   * @param {Array<{tags: Array<object>}>} reviews  reviews from ReviewModel.loadAllReviews
   * @returns {{
   *   reviewCount: number,
   *   tagCount: number,
   *   evaluations: {Mistake: number, "Good Play": number, Neutral: number, Unknown: number},
   *   reviewsWithoutMistakes: number
   * }}
   *
   * Rules:
   *  - evaluations follows the same rules as countEvaluations, summed over every review.
   *  - reviewsWithoutMistakes counts reviews that have no tag evaluated "Mistake".
   *    A review with zero tags counts: it is a real review, not missing data.
   *  - Which reviews to include (completed only, a date range, ...) is the caller's
   *    choice; this function uses every review it is given.
   *  - Throw a TypeError if `reviews` is not an array, or if any review's `tags`
   *    is not an array. Don't modify the input.
   *
   * Example:
   *   aggregateReviews([{ tags: [{ evaluation: "Mistake" }] }, { tags: [] }])
   *   -> { reviewCount: 2, tagCount: 1,
   *        evaluations: { Mistake: 1, "Good Play": 0, Neutral: 0, Unknown: 0 },
   *        reviewsWithoutMistakes: 1 }
   */
  function aggregateReviews(reviews) {
    if (!Array.isArray(reviews)) {
      throw new TypeError("reviews must be an array");
    }

    if (reviews.some(review => !Array.isArray(review.tags))) {
      throw new TypeError("each review's tags must be an array");
    }

    const evaluations = {
      Mistake: 0,
      "Good Play": 0,
      Neutral: 0,
      Unknown: 0,
    };

    let tagCount = 0;
    let reviewsWithoutMistakes = 0;

    for (const review of reviews) {
      const counts = countEvaluations(review.tags);
      for (const key of Object.keys(evaluations)) {
        evaluations[key] += counts[key];
      }
      tagCount += review.tags.length;
      if (counts.Mistake === 0) {
        reviewsWithoutMistakes++;
      }
    }

    return {
      reviewCount: reviews.length,
      tagCount,
      evaluations,
      reviewsWithoutMistakes,
    };
  }

  /**
   * In what fraction of reviews does each category appear?
   *
   * @param {Array<{tags: Array<object>}>} reviews
   * @param {string} [evaluation]  if given, only tags with this evaluation count
   * @returns {Array<{category: string, reviewsWithCategory: number, prevalence: number}>}
   *
   * Rules:
   *  - prevalence = (reviews with at least one matching tag in that category)
   *                 / (number of reviews given). A proportion from 0 to 1.
   *  - A category that appears several times in one review counts once for that review.
   *  - Reviews with no matching tags (including zero-tag reviews) still count in the
   *    denominator.
   *  - Only categories that appear at least once are listed.
   *  - Sorted by prevalence, highest first; ties sorted by category name (A to Z).
   *  - Missing or blank categories count as "Uncategorized", as in groupByCategory.
   *  - Return an empty array when there are no reviews.
   *  - Throw a TypeError if `reviews` is not an array, or if any review's `tags`
   *    is not an array. Don't modify the input.
   *
   * Example:
   *   calculateCategoryPrevalence([
   *     { tags: [{ category: "Vision" }, { category: "Vision" }] },
   *     { tags: [{ category: "Macro" }] },
   *   ])
   *   -> [{ category: "Macro", reviewsWithCategory: 1, prevalence: 0.5 },
   *       { category: "Vision", reviewsWithCategory: 1, prevalence: 0.5 }]
   */
  function calculateCategoryPrevalence(reviews, evaluation) {
    if (!Array.isArray(reviews)) {
      throw new TypeError("reviews must be an array");
    }

    if (reviews.some(review => !Array.isArray(review.tags))) {
      throw new TypeError("each review's tags must be an array");
    }

    const categoryReviewCounts = new Map();

    for (const review of reviews) {
      const seenCategories = new Set();
      for (const tag of review.tags) {
        if (!evaluation || (tag && tag.evaluation === evaluation)) {
          seenCategories.add(normalizeCategory(tag && tag.category));
        }
      }

      for (const category of seenCategories) {
        categoryReviewCounts.set(category, (categoryReviewCounts.get(category) || 0) + 1);
      }
    }

    const totalReviews = reviews.length;
    const prevalenceArray = [];
    for (const [category, count] of categoryReviewCounts.entries()) {
      prevalenceArray.push({
        category,
        reviewsWithCategory: count,
        prevalence: count / totalReviews,
      });
    }

    prevalenceArray.sort((a, b) => {
      if (b.prevalence !== a.prevalence) {
        return b.prevalence - a.prevalence; // Sort by prevalence descending
      }
      return a.category.localeCompare(b.category); // Sort by category name ascending
    });

    return prevalenceArray;
  }

  return {
    NotImplementedError,
    countEvaluations,
    countMistakes,
    countCategoryMistakes,
    groupByCategory,
    calculateCategoryDistribution,
    aggregateReviews,
    calculateCategoryPrevalence,
  };
})();
