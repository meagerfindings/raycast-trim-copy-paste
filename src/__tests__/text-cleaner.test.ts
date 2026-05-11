import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TrimConfig } from "../lib/types";
import {
  trimText,
  cleanBoxDrawingCharacters,
  stripClaudeCodeDecoration,
  stripPromptPrefixes,
  repairWrappedURL,
  quotePathWithSpaces,
  transformIfCommand,
  dedentParagraphIndent,
} from "../lib/text-cleaner";
import { textCleanerFixtures, markdownFixtures } from "./fixtures";

// ---------------------------------------------------------------------------
// Default config used for most tests
// ---------------------------------------------------------------------------
const defaultConfig: TrimConfig = {
  aggressiveness: "normal",
  preserveBlankLines: false,
  removeBoxDrawing: true,
  flattenClaudeCodePrompts: true,
};

function configFor(overrides?: Partial<TrimConfig>): TrimConfig {
  return { ...defaultConfig, ...overrides };
}

// ---------------------------------------------------------------------------
// Fixture-driven tests: text cleaner fixtures
// ---------------------------------------------------------------------------
describe("textCleanerFixtures", () => {
  for (const fixture of textCleanerFixtures) {
    it(fixture.name, () => {
      const config = configFor(fixture.config);
      const result = trimText(fixture.input, config);
      assert.equal(
        result.trimmed,
        fixture.expected,
        `${fixture.name}: ${fixture.description ?? ""}`,
      );
    });
  }
});

// ---------------------------------------------------------------------------
// Fixture-driven tests: markdown preservation fixtures
// ---------------------------------------------------------------------------
describe("markdownFixtures", () => {
  for (const fixture of markdownFixtures) {
    it(fixture.name, () => {
      const config = configFor(fixture.config);
      const result = trimText(fixture.input, config);
      assert.equal(
        result.trimmed,
        fixture.expected,
        `${fixture.name}: ${fixture.description ?? ""}`,
      );
    });
  }
});

// ---------------------------------------------------------------------------
// Individual transform unit tests
// ---------------------------------------------------------------------------

describe("cleanBoxDrawingCharacters", () => {
  it("returns null when disabled", () => {
    assert.equal(cleanBoxDrawingCharacters("│ text │", false), null);
  });

  it("strips leading and trailing box chars", () => {
    const result = cleanBoxDrawingCharacters("│ some command │", true);
    assert.equal(result, "some command");
  });

  it("returns null when no box chars present", () => {
    assert.equal(cleanBoxDrawingCharacters("plain text", true), null);
  });

  it("handles multiple lines with box chars", () => {
    const input = "│ line one │\n│ line two │";
    const result = cleanBoxDrawingCharacters(input, true);
    assert.ok(result !== null);
    assert.ok(!result.includes("│"));
  });
});

describe("stripClaudeCodeDecoration", () => {
  it("returns null when disabled", () => {
    assert.equal(stripClaudeCodeDecoration("❯ my command", false), null);
  });

  it("strips ❯ prefix from single line", () => {
    const result = stripClaudeCodeDecoration("❯ my command", true);
    assert.equal(result, "my command");
  });

  it("strips full decoration with horizontal rule", () => {
    const rule = "─".repeat(20);
    const input = `❯ prompt text\n${rule}\nactual content here`;
    const result = stripClaudeCodeDecoration(input, true);
    assert.equal(result, "actual content here");
  });

  it("flattens multi-line slash command", () => {
    const input = "/some-skill arg1\n  arg2 arg3";
    const result = stripClaudeCodeDecoration(input, true);
    assert.equal(result, "/some-skill arg1 arg2 arg3");
  });

  it("unescapes outer-quoted slash command", () => {
    const input = '"/skill:cmd \\"args here\\""';
    const result = stripClaudeCodeDecoration(input, true);
    assert.equal(result, '/skill:cmd "args here"');
  });

  it("returns null for plain text", () => {
    assert.equal(stripClaudeCodeDecoration("just plain text", true), null);
  });
});

describe("stripPromptPrefixes", () => {
  it("strips $ prompt prefix", () => {
    const result = stripPromptPrefixes("$ git status");
    assert.equal(result, "git status");
  });

  it("does NOT strip markdown heading", () => {
    const result = stripPromptPrefixes("# Markdown heading");
    assert.equal(result, null);
  });

  it("does NOT strip ## heading", () => {
    const result = stripPromptPrefixes("## Section Title");
    assert.equal(result, null);
  });

  it("returns null for plain text", () => {
    assert.equal(stripPromptPrefixes("just some text"), null);
  });

  it("strips # when it looks like a shell prompt", () => {
    const result = stripPromptPrefixes("# apt-get install nginx");
    assert.equal(result, "apt-get install nginx");
  });
});

describe("repairWrappedURL", () => {
  it("joins a soft-wrapped URL", () => {
    const result = repairWrappedURL("https://example.com/\n  path/to/thing");
    assert.equal(result, "https://example.com/path/to/thing");
  });

  it("returns null for non-URL text", () => {
    assert.equal(repairWrappedURL("not a url"), null);
  });

  it("returns null for multiple URLs", () => {
    assert.equal(repairWrappedURL("https://one.com https://two.com"), null);
  });

  it("returns null when URL has no whitespace", () => {
    assert.equal(repairWrappedURL("https://example.com/path"), null);
  });
});

describe("quotePathWithSpaces", () => {
  it("quotes a path containing spaces", () => {
    const result = quotePathWithSpaces("/Users/mat/my folder/file.txt");
    assert.equal(result, '"/Users/mat/my folder/file.txt"');
  });

  it("returns null for paths without spaces", () => {
    assert.equal(quotePathWithSpaces("/Users/mat/folder/file.txt"), null);
  });

  it("returns null for already-quoted paths", () => {
    assert.equal(quotePathWithSpaces('"/Users/mat/my folder/file.txt"'), null);
  });

  it("returns null for multi-line input", () => {
    assert.equal(
      quotePathWithSpaces("/Users/mat/my folder\n/second/path"),
      null,
    );
  });

  it("returns null for URLs", () => {
    assert.equal(quotePathWithSpaces("https://example.com/my path"), null);
  });

  it("returns null for text with flags", () => {
    assert.equal(quotePathWithSpaces("/usr/bin/ls -la /some path"), null);
  });
});

describe("transformIfCommand", () => {
  it("flattens backslash continuation", () => {
    const input = "docker run \\\n  --name foo \\\n  -p 8080:80 \\\n  nginx";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, "docker run --name foo -p 8080:80 nginx");
  });

  it("flattens piped pipeline with continuations", () => {
    const input = "cat file.txt | \\\n  grep pattern | \\\n  sort";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, "cat file.txt | grep pattern | sort");
  });

  it("returns null for single-line input", () => {
    assert.equal(transformIfCommand("ls -la", defaultConfig), null);
  });

  it("returns null for source code", () => {
    const input = "import os\ndef main():\n  if True {\n    pass\n  }";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, null);
  });

  it("returns null for bullet list", () => {
    const input = "- item one\n- item two\n- item three";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, null);
  });

  it("returns null for numbered list", () => {
    const input = "1. first\n2. second\n3. third";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, null);
  });

  it("returns null for >10 line input", () => {
    const lines = Array.from({ length: 11 }, (_, i) => `command-${i}`);
    const result = transformIfCommand(lines.join("\n"), defaultConfig);
    assert.equal(result, null);
  });

  it("returns null for >4 lines at non-high aggressiveness", () => {
    const input = "line1\nline2\nline3\nline4\nline5";
    const result = transformIfCommand(input, defaultConfig);
    assert.equal(result, null);
  });
});

describe("dedentParagraphIndent", () => {
  it("removes shared leading indent", () => {
    const input =
      "  Hello world.\n  Another line here.\n  Third line of prose.";
    const result = dedentParagraphIndent(input);
    assert.equal(
      result,
      "Hello world.\nAnother line here.\nThird line of prose.",
    );
  });

  it("returns null for single-line text", () => {
    assert.equal(dedentParagraphIndent("just one line"), null);
  });

  it("returns null for lists", () => {
    assert.equal(
      dedentParagraphIndent("  - item one\n  - item two\n  - item three"),
      null,
    );
  });

  it("returns null for text without shared indent", () => {
    assert.equal(dedentParagraphIndent("no indent\nhere either"), null);
  });
});

// ---------------------------------------------------------------------------
// Full pipeline edge cases
// ---------------------------------------------------------------------------
describe("trimText edge cases", () => {
  it("returns empty string unchanged", () => {
    const result = trimText("", defaultConfig);
    assert.equal(result.trimmed, "");
    assert.equal(result.wasTransformed, false);
  });

  it("returns whitespace-only unchanged", () => {
    const result = trimText("   ", defaultConfig);
    assert.equal(result.trimmed, "   ");
    assert.equal(result.wasTransformed, false);
  });

  it("returns single character unchanged", () => {
    const result = trimText("x", defaultConfig);
    assert.equal(result.trimmed, "x");
    assert.equal(result.wasTransformed, false);
  });

  it("does NOT flatten fenced code block", () => {
    const input = "```bash\necho hello\n```";
    const result = trimText(input, defaultConfig);
    assert.equal(result.trimmed, input);
  });

  it("does NOT flatten markdown list", () => {
    const input = "- item one\n- item two\n- item three";
    const result = trimText(input, defaultConfig);
    assert.equal(result.trimmed, input);
  });

  it("does NOT flatten numbered list", () => {
    const input = "1. first\n2. second\n3. third";
    const result = trimText(input, defaultConfig);
    assert.equal(result.trimmed, input);
  });

  it("preserves markdown headers", () => {
    const result = trimText("## Section Title", defaultConfig);
    assert.equal(result.trimmed, "## Section Title");
  });

  it("reports wasTransformed correctly for no-op", () => {
    const result = trimText("plain text", defaultConfig);
    assert.equal(result.wasTransformed, false);
  });

  it("reports wasTransformed correctly for transform", () => {
    const result = trimText("$ git status", defaultConfig);
    assert.equal(result.wasTransformed, true);
    assert.equal(result.trimmed, "git status");
  });

  it("preserves original in result", () => {
    const input = "$ git status";
    const result = trimText(input, defaultConfig);
    assert.equal(result.original, input);
  });

  it("handles path with spaces through full pipeline", () => {
    const input = "cp /Users/mat/my folder/file.txt /tmp/";
    const result = trimText(input, defaultConfig);
    assert.equal(result.trimmed, 'cp "/Users/mat/my folder/file.txt" /tmp/');
  });
});
