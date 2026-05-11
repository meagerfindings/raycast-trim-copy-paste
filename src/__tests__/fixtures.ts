import type { TrimConfig } from "../lib/types";

export interface Fixture {
  name: string;
  input: string;
  expected: string;
  description?: string;
  config?: Partial<TrimConfig>;
}

// ---------------------------------------------------------------------------
// Text-cleaning fixtures (shell flattening, prompt stripping, etc.)
// ---------------------------------------------------------------------------
export const textCleanerFixtures: Fixture[] = [
  {
    name: "backslash continuation",
    input: "docker run \\\n  --name foo \\\n  -p 8080:80 \\\n  nginx",
    expected: "docker run --name foo -p 8080:80 nginx",
    description: "Joins lines separated by trailing backslash continuations",
  },
  {
    name: "box-drawing characters",
    input: "│ some command │",
    expected: "some command",
    description:
      "Strips box-drawing pipe characters and surrounding whitespace",
    config: { removeBoxDrawing: true },
  },
  {
    name: "prompt gutter (dollar sign)",
    input: "$ git status",
    expected: "git status",
    description: "Strips leading $ prompt prefix",
  },
  {
    name: "wrapped URL",
    input: "https://example.com/\n  path/to/thing",
    expected: "https://example.com/path/to/thing",
    description: "Re-joins a URL that was soft-wrapped across lines",
  },
  {
    name: "Claude Code decoration",
    input: "❯ my command",
    expected: "my command",
    description: "Strips the ❯ prompt prefix used by Claude Code output",
    config: { flattenClaudeCodePrompts: true },
  },
  {
    name: "multi-line with pipes and backslash",
    input: "cat file.txt | \\\n  grep pattern | \\\n  sort",
    expected: "cat file.txt | grep pattern | sort",
    description:
      "Joins a piped pipeline split across lines with backslash continuations",
  },
  {
    name: "path with spaces gets quoted",
    input: "cp /Users/mat/my folder/file.txt /tmp/",
    expected: 'cp "/Users/mat/my folder/file.txt" /tmp/',
    description: "Paths containing spaces are wrapped in double quotes",
  },
  {
    name: "prompt gutter must not strip markdown heading",
    input: "# Markdown heading",
    expected: "# Markdown heading",
    description:
      "A leading # is a markdown heading, not a prompt gutter — must be preserved",
  },
  {
    name: "command embedded in prose",
    input:
      "To test locally: cd ~/git/\n  raycast-trim-copy-paste &&\n   npm run dev, then use the\n   commands from Raycast's\n  command palette.",
    expected: "cd ~/git/raycast-trim-copy-paste && npm run dev",
    description:
      "Extracts a command from surrounding prose, stripping the leading and trailing natural language",
  },
  {
    name: "command embedded in prose (run this)",
    input: "Run this command to install:\nnpm install -g typescript",
    expected: "npm install -g typescript",
    description: "Strips introductory prose before a command on the next line",
  },
  {
    name: "pure prose should not extract false command",
    input:
      "Go to the store and pick up some npm packages for the project.",
    expected:
      "Go to the store and pick up some npm packages for the project.",
    description:
      "Single-line prose mentioning a command keyword should not be treated as a command",
  },
];

// ---------------------------------------------------------------------------
// Markdown-preservation fixtures (these should pass through unchanged)
// ---------------------------------------------------------------------------
export const markdownFixtures: Fixture[] = [
  {
    name: "fenced code block preserved",
    input: "```bash\necho hello\n```",
    expected: "```bash\necho hello\n```",
    description: "Fenced code blocks must not be flattened",
  },
  {
    name: "markdown header preserved",
    input: "## Section Title",
    expected: "## Section Title",
    description: "Markdown headers must not be stripped",
  },
  {
    name: "markdown list preserved",
    input: "- item one\n- item two\n- item three",
    expected: "- item one\n- item two\n- item three",
    description:
      "Markdown unordered lists must not be flattened into a single line",
  },
  {
    name: "numbered list preserved",
    input: "1. first\n2. second\n3. third",
    expected: "1. first\n2. second\n3. third",
    description:
      "Markdown ordered lists must not be flattened into a single line",
  },
];
