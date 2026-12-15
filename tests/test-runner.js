/* ==========================================================================
   test-runner.js
   A very small test runner shared by the browser test pages.

   Each test ends in one of three states:
     pass    - the function ran and every assertion held
     fail    - an assertion failed or the code threw an unexpected error
     pending - the function is an unfinished exercise (it throws a
               NotImplementedError). Pending is never counted as passing.
   ========================================================================== */

"use strict";

const results = [];
let currentGroup = "";

function group(name) {
  currentGroup = name;
}

function test(name, fn) {
  try {
    fn();
    results.push({ group: currentGroup, name, status: "pass" });
  } catch (error) {
    const status = error && error.name === "NotImplementedError" ? "pending" : "fail";
    results.push({ group: currentGroup, name, status, message: error && error.message });
  }
}

function assertEqual(actual, expected, label = "") {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${label ? label + ": " : ""}expected ${e}\n  but got ${a}`);
  }
}

/** For floating-point results: equal within `tolerance`. */
function assertClose(actual, expected, tolerance = 1e-9, label = "") {
  if (typeof actual !== "number" || Math.abs(actual - expected) > tolerance) {
    throw new Error(`${label ? label + ": " : ""}expected ${expected} (±${tolerance})\n  but got ${actual}`);
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || "assertion failed");
  }
}

/** Passes only if fn throws an error of the given type (e.g. TypeError). */
function assertThrows(fn, ErrorType, label = "") {
  try {
    fn();
  } catch (error) {
    // Unfinished exercises stay pending instead of counting as a wrong error type.
    if (error && error.name === "NotImplementedError") throw error;
    if (!(error instanceof ErrorType)) {
      throw new Error(`${label ? label + ": " : ""}expected ${ErrorType.name} but got ${error && error.name}`);
    }
    return;
  }
  throw new Error(`${label ? label + ": " : ""}expected ${ErrorType.name} to be thrown`);
}

function renderResults() {
  const container = document.getElementById("results");
  let lastGroup = null;
  let list = null;
  for (const result of results) {
    if (result.group !== lastGroup) {
      const heading = document.createElement("h2");
      heading.textContent = result.group;
      list = document.createElement("ol");
      container.append(heading, list);
      lastGroup = result.group;
    }
    const item = document.createElement("li");
    item.className = result.status;
    item.textContent = `${result.status.toUpperCase()}  ${result.name}`;
    if (result.status === "fail") {
      const pre = document.createElement("pre");
      pre.textContent = result.message;
      item.append(pre);
    }
    list.append(item);
  }

  const count = (status) => results.filter((r) => r.status === status).length;
  const passed = count("pass");
  const failed = count("fail");
  const pending = count("pending");
  const summary = document.getElementById("summary");
  summary.textContent = `${passed} passed, ${failed} failed, ${pending} pending (exercises not implemented yet), ${results.length} total`;
  summary.className = failed > 0 ? "fail" : pending > 0 ? "pending" : "pass";
  document.title = `${failed > 0 ? "FAIL" : pending > 0 ? "PENDING" : "PASS"} · ${document.title.replace(/^\w+ · /, "")}`;
  console.log(summary.textContent);
  // Exposed so automation can read the result as well as a person.
  window.testResults = { passed, failed, pending, total: results.length };
}
