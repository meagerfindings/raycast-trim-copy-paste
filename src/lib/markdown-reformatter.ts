/**
 * Markdown Reformatter — TypeScript port of Trimmy's MarkdownReformatter.swift
 *
 * Joins soft-wrapped paragraph and list-continuation lines while preserving
 * fenced code blocks, headings, list structure, and blank-line separators.
 */

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface Analysis {
  headingCount: number;
  listCount: number;
}

interface FenceState {
  character: string;
  count: number;
}

interface ListMatch {
  indent: string;
  indentCount: number;
  marker: string;
  content: string;
}

interface ListItem {
  indent: string;
  indentCount: number;
  marker: string;
  parts: string[];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Reformat markdown text by joining soft-wrapped lines, normalizing list
 * continuations, and collapsing excess whitespace — while preserving fenced
 * code blocks and heading lines verbatim.
 */
export function reformatMarkdown(input: string): string {
  return reformat(input);
}

/**
 * Heuristic: does the text look like it contains markdown structure?
 * Returns true when enough headings / list items are detected.
 */
export function isLikelyMarkdown(text: string): boolean {
  const analysis = analyze(text);
  if (analysis.listCount >= 2) return true;
  if (analysis.headingCount >= 2) return true;
  if (analysis.headingCount >= 1 && analysis.listCount >= 1) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Core reformat logic — faithful port of MarkdownReformatter.reformat(_:)
// ---------------------------------------------------------------------------

function reformat(text: string): string {
  const normalized = normalizeLineEndings(text);
  const lines = splitLines(normalized);
  const output: string[] = [];
  let paragraphParts: string[] = [];
  let currentListItem: ListItem | null = null;
  let fence: FenceState | null = null;

  function flushParagraph(): void {
    if (paragraphParts.length === 0) return;
    output.push(joinParts(paragraphParts));
    paragraphParts = [];
  }

  function flushListItem(): void {
    if (currentListItem === null) return;
    const merged = joinParts(currentListItem.parts);
    output.push(`${currentListItem.indent}${currentListItem.marker} ${merged}`);
    currentListItem = null;
  }

  for (const line of lines) {
    // Inside a fenced code block — pass through verbatim
    if (fence !== null) {
      output.push(line);
      if (isFenceClose(line, fence)) {
        fence = null;
      }
      continue;
    }

    // Opening a fenced code block
    const openFence = fenceOpen(line);
    if (openFence !== null) {
      flushParagraph();
      flushListItem();
      output.push(line);
      fence = openFence;
      continue;
    }

    // Blank line
    if (line.trim().length === 0) {
      flushParagraph();
      flushListItem();
      output.push("");
      continue;
    }

    // Heading
    if (isHeadingLine(line)) {
      flushParagraph();
      flushListItem();
      output.push(trimTrailingWhitespace(line));
      continue;
    }

    // New list item
    const match = listMatchFor(line);
    if (match !== null) {
      flushParagraph();
      flushListItem();
      currentListItem = {
        indent: match.indent,
        indentCount: match.indentCount,
        marker: match.marker,
        parts: [match.content],
      };
      continue;
    }

    // Continuation of an existing list item (indented deeper)
    if (currentListItem !== null) {
      const [, indentCount] = leadingWhitespace(line);
      if (indentCount > currentListItem.indentCount) {
        currentListItem.parts.push(line.trim());
      } else {
        flushListItem();
        paragraphParts.push(line.trim());
      }
      continue;
    }

    // Regular paragraph text — accumulate for joining
    paragraphParts.push(line.trim());
  }

  flushListItem();
  flushParagraph();

  return output.join("\n");
}

// ---------------------------------------------------------------------------
// Analysis (for isLikelyMarkdown)
// ---------------------------------------------------------------------------

function analyze(text: string): Analysis {
  const normalized = normalizeLineEndings(text);
  const lines = splitLines(normalized);
  let headingCount = 0;
  let listCount = 0;
  let fence: FenceState | null = null;

  for (const line of lines) {
    if (fence !== null) {
      if (isFenceClose(line, fence)) {
        fence = null;
      }
      continue;
    }
    const openFence = fenceOpen(line);
    if (openFence !== null) {
      fence = openFence;
      continue;
    }
    if (isHeadingLine(line)) {
      headingCount++;
      continue;
    }
    if (listMatchFor(line) !== null) {
      listCount++;
    }
  }

  return { headingCount, listCount };
}

// ---------------------------------------------------------------------------
// Line-ending normalization & splitting
// ---------------------------------------------------------------------------

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Split on newlines, preserving empty subsequences (matching Swift's
 * `split(omittingEmptySubsequences: false)`).
 */
function splitLines(text: string): string[] {
  return text.split("\n");
}

// ---------------------------------------------------------------------------
// Markdown detection helpers
// ---------------------------------------------------------------------------

function fenceOpen(line: string): FenceState | null {
  const trimmed = line.replace(/^[ \t]*/, "");
  if (trimmed.length === 0) return null;
  const first = trimmed[0];
  if (first !== "`" && first !== "~") return null;
  let count = 0;
  while (count < trimmed.length && trimmed[count] === first) {
    count++;
  }
  if (count < 3) return null;
  return { character: first, count };
}

function isFenceClose(line: string, fence: FenceState): boolean {
  const trimmed = line.replace(/^[ \t]*/, "");
  if (trimmed.length === 0 || trimmed[0] !== fence.character) return false;
  let count = 0;
  while (count < trimmed.length && trimmed[count] === fence.character) {
    count++;
  }
  return count >= fence.count;
}

function isHeadingLine(line: string): boolean {
  const trimmed = line.replace(/^[ \t]*/, "");
  if (trimmed.length === 0 || trimmed[0] !== "#") return false;
  let hashCount = 0;
  while (hashCount < trimmed.length && trimmed[hashCount] === "#") {
    hashCount++;
  }
  if (hashCount < 1 || hashCount > 6) return false;
  if (hashCount >= trimmed.length) return false;
  const next = trimmed[hashCount];
  return next === " " || next === "\t";
}

function listMatchFor(line: string): ListMatch | null {
  const [indent, indentCount] = leadingWhitespace(line);
  const rest = line.slice(indent.length);
  if (rest.length === 0) return null;
  const first = rest[0];

  // Unordered list markers: - * + •
  if (first === "-" || first === "*" || first === "+" || first === "•") {
    if (rest.length < 2) return null;
    const afterMarker = rest[1];
    if (afterMarker !== " " && afterMarker !== "\t") return null;
    const content = rest.slice(1).trim();
    if (content.length === 0) return null;
    return { indent, indentCount, marker: first, content };
  }

  // Ordered list markers: 1. 1) etc.
  let idx = 0;
  let digits = "";
  while (idx < rest.length && rest[idx] >= "0" && rest[idx] <= "9") {
    digits += rest[idx];
    idx++;
  }
  if (digits.length === 0 || idx >= rest.length) return null;
  const markerChar = rest[idx];
  if (markerChar !== "." && markerChar !== ")") return null;
  let contentStart = idx + 1;
  while (
    contentStart < rest.length &&
    (rest[contentStart] === " " || rest[contentStart] === "\t")
  ) {
    contentStart++;
  }
  if (contentStart >= rest.length) return null;
  const content = rest.slice(contentStart).trim();
  if (content.length === 0) return null;
  return { indent, indentCount, marker: digits + markerChar, content };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

function leadingWhitespace(line: string): [string, number] {
  let count = 0;
  while (count < line.length && (line[count] === " " || line[count] === "\t")) {
    count++;
  }
  return [line.slice(0, count), count];
}

function trimTrailingWhitespace(text: string): string {
  return text.replace(/[ \t]+$/, "");
}

function joinParts(parts: string[]): string {
  let result = "";
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.length === 0) continue;
    if (result.length === 0) {
      result = trimmed;
      continue;
    }
    const shouldElideSpace =
      result.endsWith("-") && startsWithAlphaNumeric(trimmed);
    result += shouldElideSpace ? "" : " ";
    result += trimmed;
  }
  return collapseWhitespace(result);
}

function startsWithAlphaNumeric(text: string): boolean {
  if (text.length === 0) return false;
  return /^[a-zA-Z0-9]/.test(text);
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
