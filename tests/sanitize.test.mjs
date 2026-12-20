import test from "node:test";
import assert from "node:assert/strict";
import {
  parseUserAgent,
  sanitizeLang,
  sanitizeLessonSlug,
  sanitizePath,
  sanitizeSearchQuery,
} from "../src/lib/analytics/sanitize.ts";

test("sanitizes analytics paths", () => {
  assert.equal(sanitizePath("/fr/lessons/variables/?x=1#top"), "/fr/lessons/variables/");
  assert.equal(sanitizePath("//evil.example/path"), null);
  assert.equal(sanitizePath("/control/dashboard/"), null);
  assert.equal(sanitizePath("/api/analytics/"), null);
});

test("normalizes search queries", () => {
  assert.equal(sanitizeSearchQuery("  pointeur\u0000   de\n fonction  "), "pointeur de fonction");
  assert.equal(sanitizeSearchQuery("x".repeat(120)).length, 80);
  assert.equal(sanitizeSearchQuery("   "), null);
});

test("validates language and lesson slugs", () => {
  assert.equal(sanitizeLang("ar", null), "ar");
  assert.equal(sanitizeLang("xx", "/en/lessons/variables/"), "en");
  assert.equal(sanitizeLang("xx", null), null);
  assert.equal(sanitizeLessonSlug("tableaux-chaines"), "tableaux-chaines");
  assert.equal(sanitizeLessonSlug("bad slug"), null);
});

test("coarsely categorizes user agents", () => {
  assert.deepEqual(parseUserAgent("Mozilla/5.0 (iPhone) Safari/605"), {
    device: "mobile",
    browser: "Safari",
  });
  assert.deepEqual(parseUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/120"), {
    device: "desktop",
    browser: "Chrome",
  });
  assert.equal(parseUserAgent("Mozilla/5.0 (iPad) Safari/605").device, "tablet");
});
