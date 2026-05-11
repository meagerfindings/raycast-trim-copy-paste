import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  reformatMarkdown,
  isLikelyMarkdown,
} from "../lib/markdown-reformatter";
import { markdownFixtures } from "./fixtures";

// ---------------------------------------------------------------------------
// Fixture-driven tests (markdownFixtures from fixtures.ts)
// ---------------------------------------------------------------------------

describe("markdownFixtures", () => {
  for (const fixture of markdownFixtures) {
    it(fixture.name, () => {
      const result = reformatMarkdown(fixture.input);
      assert.equal(result, fixture.expected, fixture.description);
    });
  }
});

// ---------------------------------------------------------------------------
// Fenced code block preservation
// ---------------------------------------------------------------------------

describe("fenced code blocks", () => {
  it("preserves content inside backtick fences", () => {
    const input = ["```", "let a = 1", "let b = 2", "```"].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("preserves content inside tilde fences", () => {
    const input = ["~~~", "some code", "more code", "~~~"].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("preserves fenced block with language tag", () => {
    const input = ["```bash", "echo hello", "```"].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("does not join lines inside fenced blocks", () => {
    const input = [
      "Some text before.",
      "",
      "```",
      "line one",
      "line two",
      "line three",
      "```",
      "",
      "Some text after.",
    ].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("handles list item followed by fenced code block", () => {
    const input = [
      "- First item with code:",
      "```",
      "let a = 1",
      "let b = 2",
      "```",
      "- Second item",
    ].join("\n");
    const expected = [
      "- First item with code:",
      "```",
      "let a = 1",
      "let b = 2",
      "```",
      "- Second item",
    ].join("\n");
    assert.equal(reformatMarkdown(input), expected);
  });
});

// ---------------------------------------------------------------------------
// Wrapped paragraph joining
// ---------------------------------------------------------------------------

describe("wrapped paragraph joining", () => {
  it("joins soft-wrapped paragraph lines", () => {
    const input = [
      "The test process is still running, so I'll keep polling for updates",
      "  until completion and then respond with the final status.",
    ].join("\n");
    const expected =
      "The test process is still running, so I'll keep polling for updates " +
      "until completion and then respond with the final status.";
    assert.equal(reformatMarkdown(input), expected);
  });

  it("does not join paragraphs separated by blank lines", () => {
    const input = ["First paragraph.", "", "Second paragraph."].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("collapses multiple consecutive blank lines", () => {
    const input = ["First paragraph.", "", "", "", "Second paragraph."].join(
      "\n",
    );
    const expected = ["First paragraph.", "", "", "", "Second paragraph."].join(
      "\n",
    );
    assert.equal(reformatMarkdown(input), expected);
  });
});

// ---------------------------------------------------------------------------
// List normalization
// ---------------------------------------------------------------------------

describe("list normalization", () => {
  it("joins wrapped unordered list item continuations", () => {
    const input = [
      "- OpenAI Responses 400: \"Item 'rs_...' of type 'reasoning' was provided",
      '  without its required following item."',
    ].join("\n");
    const expected =
      "- OpenAI Responses 400: \"Item 'rs_...' of type 'reasoning' was provided " +
      'without its required following item."';
    assert.equal(reformatMarkdown(input), expected);
  });

  it("joins wrapped ordered list item continuations", () => {
    const input = [
      "1. This is a very long list item that",
      "   continues on the next line.",
    ].join("\n");
    const expected =
      "1. This is a very long list item that continues on the next line.";
    assert.equal(reformatMarkdown(input), expected);
  });

  it("preserves multiple list items without joining them", () => {
    const input = ["- item one", "- item two", "- item three"].join("\n");
    assert.equal(reformatMarkdown(input), input);
  });

  it("handles bullet glyph (•) list items", () => {
    const input = [
      "• Hi Peter — the CI run is still in progress. The Android",
      "  test succeeded, while Windows test remains.",
    ].join("\n");
    const expected =
      "• Hi Peter — the CI run is still in progress. The Android " +
      "test succeeded, while Windows test remains.";
    assert.equal(reformatMarkdown(input), expected);
  });
});

// ---------------------------------------------------------------------------
// Mixed markdown
// ---------------------------------------------------------------------------

describe("mixed markdown", () => {
  it("handles headings + paragraphs + code + lists together", () => {
    const input = [
      "## Summary",
      "",
      "This is a paragraph that wraps",
      "across two lines for no reason.",
      "",
      "```ts",
      "const x = 1;",
      "const y = 2;",
      "```",
      "",
      "- First item",
      "- Second item with a",
      "  continuation line",
      "- Third item",
    ].join("\n");
    const expected = [
      "## Summary",
      "",
      "This is a paragraph that wraps across two lines for no reason.",
      "",
      "```ts",
      "const x = 1;",
      "const y = 2;",
      "```",
      "",
      "- First item",
      "- Second item with a continuation line",
      "- Third item",
    ].join("\n");
    assert.equal(reformatMarkdown(input), expected);
  });

  it("matches the full Trimmy test: reflows wrapped bullets and keeps blank lines", () => {
    const input = [
      "- OpenAI Responses 400: \"Item 'rs_...' of type 'reasoning' was provided",
      '  without its required following item."',
      "- Trigger: history replay includes assistant turns with only",
      "  thinking/reasoning (often from aborted runs). pi-ai replays",
      "  thinkingSignature as a reasoning item even when the same turn has",
      "  no message or function_call.",
      "",
      "Fix summary (pi-mono)",
      "",
      "- packages/ai/src/providers/openai-responses.ts: only replay",
      "  reasoning if the assistant turn also has text or toolCall; prevents",
      "  lone reasoning items.",
      "- Regression test added: packages/ai/test/openai-responses-reasoning-",
      "  replay.test.ts.",
      "- Changelog entry under packages/ai/CHANGELOG.md.",
    ].join("\n");
    const expected = [
      "- OpenAI Responses 400: \"Item 'rs_...' of type 'reasoning' was provided without its required following item.\"",
      "- Trigger: history replay includes assistant turns with only thinking/reasoning (often from aborted runs). pi-ai replays thinkingSignature as a reasoning item even when the same turn has no message or function_call.",
      "",
      "Fix summary (pi-mono)",
      "",
      "- packages/ai/src/providers/openai-responses.ts: only replay reasoning if the assistant turn also has text or toolCall; prevents lone reasoning items.",
      "- Regression test added: packages/ai/test/openai-responses-reasoning-replay.test.ts.",
      "- Changelog entry under packages/ai/CHANGELOG.md.",
    ].join("\n");
    assert.equal(reformatMarkdown(input), expected);
  });

  it("matches the Trimmy test: reflows paragraphs and bullet glyph lists", () => {
    const input = [
      "The test process is still running, so I'll keep polling for updates",
      "  until completion and then respond with the final status.",
      "",
      "• Hi Peter — the CI run 21126984283 is still in progress. The Android",
      "  test succeeded, while Windows test, Bun test, Node test, macOS app,",
      "  macOS checks, and iOS tests remain. If you'd like me to keep",
      '  watching, just say "continue."',
    ].join("\n");
    const expected = [
      "The test process is still running, so I'll keep polling for updates until completion and then respond with the final status.",
      "",
      '• Hi Peter — the CI run 21126984283 is still in progress. The Android test succeeded, while Windows test, Bun test, Node test, macOS app, macOS checks, and iOS tests remain. If you\'d like me to keep watching, just say "continue."',
    ].join("\n");
    assert.equal(reformatMarkdown(input), expected);
  });
});

// ---------------------------------------------------------------------------
// isLikelyMarkdown
// ---------------------------------------------------------------------------

describe("isLikelyMarkdown", () => {
  it("detects markdown by headings and lists", () => {
    const input = "## Title\n- One\n- Two";
    assert.equal(isLikelyMarkdown(input), true);
  });

  it("detects markdown with multiple headings", () => {
    const input = "# Title\n\nSome text.\n\n## Section";
    assert.equal(isLikelyMarkdown(input), true);
  });

  it("detects markdown with multiple list items", () => {
    const input = "- First\n- Second\n- Third";
    assert.equal(isLikelyMarkdown(input), true);
  });

  it("ignores plain wrapped text", () => {
    const input = "This is a wrapped paragraph\nwith no markdown markers.";
    assert.equal(isLikelyMarkdown(input), false);
  });

  it("does not detect a single heading as markdown", () => {
    const input = "# Just one heading";
    assert.equal(isLikelyMarkdown(input), false);
  });

  it("does not detect a single list item as markdown", () => {
    const input = "- Just one item";
    assert.equal(isLikelyMarkdown(input), false);
  });
});

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe("edge cases", () => {
  it("handles empty string", () => {
    assert.equal(reformatMarkdown(""), "");
  });

  it("handles whitespace-only input", () => {
    assert.equal(reformatMarkdown("   \n  \n   "), "\n\n");
  });

  it("handles single line", () => {
    assert.equal(reformatMarkdown("Hello world"), "Hello world");
  });

  it("handles Windows-style line endings", () => {
    const input = "Line one\r\nLine two\r\n";
    const expected = "Line one Line two\n";
    assert.equal(reformatMarkdown(input), expected);
  });

  it("handles old Mac line endings", () => {
    const input = "Line one\rLine two\r";
    const expected = "Line one Line two\n";
    assert.equal(reformatMarkdown(input), expected);
  });

  it("preserves heading with trailing whitespace trimmed", () => {
    assert.equal(reformatMarkdown("## Title   "), "## Title");
  });
});
