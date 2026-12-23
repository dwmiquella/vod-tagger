// Run from the repository root with node tests/run-unit.cjs.
// The app regression page needs a real browser and is intentionally excluded.
"use strict";

const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { createContext, runInContext } = require("node:vm");

function read(file) {
  return readFileSync(resolve(__dirname, file), "utf8");
}

for (const page of ["test.html", "analytics-test.html", "regression-test.html"]) {
  // Each page has its own globals. Load its classic scripts in document order.
  const context = createContext({ console });
  const scripts = read(page).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi);
  let reported = false;
  for (const [, attributes, inline] of scripts) {
    const src = attributes.trim().match(/^src=["']([^"']+)["']$/)?.[1];
    if (attributes.trim() && !src) throw new Error(`Unsupported script in ${page}: ${attributes}`);
    runInContext(src ? read(src) : inline, context, { filename: src || page });
    if (src === "test-runner.js") {
      // Keep the shared assertions and result collection, replacing only the DOM reporter.
      context.renderResults = () => {
        const results = runInContext("results", context);
        if (!results.length) throw new Error(`No tests ran in ${page}`);
        const incomplete = results.filter((result) => result.status !== "pass");
        for (const { status, group, name, message } of incomplete) {
          console.error(`${status} · ${group} · ${name}\n${message || ""}`);
        }
        console.log(`${page}: ${results.length - incomplete.length}/${results.length} passed`);
        if (incomplete.length) process.exitCode = 1;
        reported = true;
      };
    }
  }
  if (!reported) throw new Error(`Missing test report for ${page}`);
}
