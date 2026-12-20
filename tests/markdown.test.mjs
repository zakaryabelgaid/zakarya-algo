import test from "node:test";
import assert from "node:assert/strict";
import { renderSimpleMarkdown } from "../src/lib/markdown/simple.ts";

test("escapes raw HTML", () => {
  assert.match(renderSimpleMarkdown("<script>alert(1)</script>"), /&lt;script&gt;/);
});

test("renders headings, lists, bold and inline code", () => {
  const html = renderSimpleMarkdown("## Title\n\n- **bold** and `code`\n- second");
  assert.match(html, /<h3 dir="auto">Title<\/h3>/);
  assert.match(html, /<ul>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
});

test("renders fenced code literally", () => {
  const html = renderSimpleMarkdown("```c\nint x = 1 < 2;\n```");
  assert.match(html, /<pre class="simple-code"><code>int x = 1 &lt; 2;<\/code><\/pre>/);
});

test("only allows http(s) links", () => {
  assert.match(renderSimpleMarkdown("[site](https://example.com)"), /href="https:\/\/example.com"/);
  assert.doesNotMatch(renderSimpleMarkdown("[bad](javascript:alert(1))"), /<a /);
});
