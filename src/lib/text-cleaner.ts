import type { Aggressiveness, TrimConfig, TrimResult } from "./types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BOX_DRAWING_CHAR_CLASS = "[│┃╎╏┆┇┊┋╽╿￨｜]";

const KNOWN_COMMAND_PREFIXES: string[] = [
  "sudo",
  "./",
  "~/",
  "apt",
  "brew",
  "git",
  "python",
  "pip",
  "pnpm",
  "npm",
  "yarn",
  "cargo",
  "bundle",
  "rails",
  "go",
  "make",
  "xcodebuild",
  "swift",
  "kubectl",
  "docker",
  "podman",
  "aws",
  "gcloud",
  "az",
  "ls",
  "cd",
  "cat",
  "echo",
  "env",
  "export",
  "open",
  "node",
  "java",
  "ruby",
  "perl",
  "bash",
  "zsh",
  "fish",
  "pwsh",
  "sh",
];

const SCORE_THRESHOLDS: Record<Aggressiveness, number> = {
  low: 3,
  normal: 2,
  high: 1,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function splitLines(text: string): string[] {
  return text.split("\n");
}

function nonEmptyLines(lines: string[]): string[] {
  return lines.filter((l) => l.trim().length > 0);
}

// ---------------------------------------------------------------------------
// Step 1: Clean Box-Drawing Characters
// ---------------------------------------------------------------------------

export function cleanBoxDrawingCharacters(
  text: string,
  enabled: boolean,
): string | null {
  if (!enabled) return null;
  return stripBoxDrawingCharacters(text);
}

function stripBoxDrawingCharacters(text: string): string | null {
  const boxRe = new RegExp(BOX_DRAWING_CHAR_CLASS);
  if (!boxRe.test(text)) return null;

  let result = text;

  // Replace double-pipe separator
  if (result.includes("│ │")) {
    result = result.replaceAll("│ │", " ");
  }

  const lines = result.split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);

  if (nonEmpty.length > 0) {
    const leadingPattern = new RegExp(`^\\s*${BOX_DRAWING_CHAR_CLASS}+ ?`);
    const trailingPattern = new RegExp(` ?${BOX_DRAWING_CHAR_CLASS}+\\s*$`);
    const majorityThreshold = Math.floor(nonEmpty.length / 2) + 1;

    const leadingMatches = nonEmpty.filter((l) =>
      leadingPattern.test(l),
    ).length;
    const trailingMatches = nonEmpty.filter((l) =>
      trailingPattern.test(l),
    ).length;

    const stripLeading = leadingMatches >= majorityThreshold;
    const stripTrailing = trailingMatches >= majorityThreshold;

    if (stripLeading || stripTrailing) {
      const leadingGlobal = new RegExp(`^\\s*${BOX_DRAWING_CHAR_CLASS}+ ?`);
      const trailingGlobal = new RegExp(` ?${BOX_DRAWING_CHAR_CLASS}+\\s*$`);

      const rebuilt = lines.map((line) => {
        let l = line;
        if (stripLeading) {
          l = l.replace(leadingGlobal, "");
        }
        if (stripTrailing) {
          l = l.replace(trailingGlobal, "");
        }
        return l;
      });
      result = rebuilt.join("\n");
    }
  }

  // Box after pipe: `| │ ` → `| `
  const boxAfterPipeRe = new RegExp(
    `\\|\\s*${BOX_DRAWING_CHAR_CLASS}+\\s*`,
    "g",
  );
  result = result.replace(boxAfterPipeRe, "| ");

  // Box joining path components: `:/│foo` → `:/foo`
  const boxPathJoinRe = new RegExp(
    `([:/])\\s*${BOX_DRAWING_CHAR_CLASS}+\\s*([A-Za-z0-9])`,
    "g",
  );
  result = result.replace(boxPathJoinRe, "$1$2");

  // Box mid-token: `foo│bar` → `foo bar`
  const boxMidTokenRe = new RegExp(
    `(\\S)\\s*${BOX_DRAWING_CHAR_CLASS}+\\s*(\\S)`,
    "g",
  );
  result = result.replace(boxMidTokenRe, "$1 $2");

  // Remaining box chars → single space
  const boxRemainingRe = new RegExp(`\\s*${BOX_DRAWING_CHAR_CLASS}+\\s*`, "g");
  result = result.replace(boxRemainingRe, " ");

  // Collapse multiple spaces
  const collapsed = result.replace(/ {2,}/g, " ");
  const trimmed = collapsed.trim();

  return trimmed === text ? null : trimmed;
}

// ---------------------------------------------------------------------------
// Step 2: Strip Claude Code Decoration
// ---------------------------------------------------------------------------

export function stripClaudeCodeDecoration(
  text: string,
  enabled: boolean,
): string | null {
  if (!enabled) return null;

  const lines = text.split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return null;

  const firstNonEmpty = nonEmpty[0].trim();

  // A/B: First line starts with ❯
  if (firstNonEmpty.startsWith("\u{276F}")) {
    // Check for horizontal rule line
    const ruleIndex = lines.findIndex((line) => {
      const trimmed = line.trim();
      const dashes = [...trimmed].filter(
        (c) => c === "\u{2500}" || c === "\u{2501}",
      );
      return dashes.length >= 10;
    });

    if (ruleIndex >= 0) {
      // A: Full decoration — take content after the rule
      const contentLines = lines.slice(ruleIndex + 1);
      const nonEmptyContent = contentLines.filter((l) => l.trim().length > 0);
      if (nonEmptyContent.length === 0) return null;
      const result = flattenWrappedLines(nonEmptyContent);
      return result === text ? null : result;
    }

    // B: ❯ prefix only
    const stripped = firstNonEmpty.replace(/^[❯\s]+/, "");

    if (nonEmpty.length === 1) {
      return stripped === text ? null : stripped;
    }

    // Multi-line with ❯ prefix, no rule
    const allLines = nonEmpty.map((l) => l);
    allLines[0] = stripped;
    const result = flattenWrappedLines(allLines);
    return result === text ? null : result;
  }

  // C: Slash command pattern
  if (
    /^\/[A-Za-z0-9_-]+(:[A-Za-z0-9_-]+)?($|[\s"])/.test(firstNonEmpty) &&
    nonEmpty.length >= 2
  ) {
    const result = flattenWrappedLines(nonEmpty);
    return result === text ? null : result;
  }

  // E: Outer-quoted slash command
  const trimmedText = text.trim();
  if (
    trimmedText.startsWith('"/') &&
    trimmedText.endsWith('"') &&
    trimmedText.includes('\\"')
  ) {
    const unquoted = trimmedText.slice(1, -1);
    const unescaped = unquoted.replaceAll('\\"', '"');
    return unescaped === text ? null : unescaped;
  }

  return null;
}

function flattenWrappedLines(lines: string[]): string {
  return lines
    .map((l) => l.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// Step 3: Strip Prompt Prefixes
// ---------------------------------------------------------------------------

export function stripPromptPrefixes(text: string): string | null {
  const lines = text.split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return null;

  let strippedCount = 0;
  const rebuilt: string[] = [];

  for (const line of lines) {
    const stripped = stripPrompt(line);
    if (stripped !== null) {
      strippedCount++;
      rebuilt.push(stripped);
    } else {
      rebuilt.push(line);
    }
  }

  const majorityThreshold = Math.floor(nonEmpty.length / 2) + 1;
  const shouldStrip =
    nonEmpty.length === 1
      ? strippedCount === 1
      : strippedCount >= majorityThreshold;

  if (!shouldStrip) return null;

  const result = rebuilt.join("\n");
  return result === text ? null : result;
}

function stripPrompt(line: string): string | null {
  const leadingWhitespace = line.match(/^(\s*)/)?.[1] ?? "";
  const remainder = line.slice(leadingWhitespace.length);

  if (remainder.length === 0) return null;
  const first = remainder[0];
  if (first !== "#" && first !== "$") return null;

  const afterPrompt = remainder.slice(1).replace(/^\s+/, "");
  if (!isLikelyPromptCommand(afterPrompt)) return null;

  return leadingWhitespace + afterPrompt;
}

function isLikelyPromptCommand(content: string): boolean {
  const trimmed = content.trim();
  if (trimmed.length === 0) return false;

  const last = trimmed[trimmed.length - 1];
  if (last === "." || last === "?" || last === "!") return false;

  const hasCommandPunctuation =
    /[-./~$]/.test(trimmed) || /[0-9]/.test(trimmed);
  const firstToken = (trimmed.split(/\s+/)[0] ?? "").toLowerCase();
  const startsWithKnown = KNOWN_COMMAND_PREFIXES.some((prefix) =>
    firstToken.startsWith(prefix),
  );

  if (!hasCommandPunctuation && !startsWithKnown) return false;
  return isLikelyCommandLine(trimmed);
}

// ---------------------------------------------------------------------------
// Step 4: Repair Wrapped URL
// ---------------------------------------------------------------------------

export function repairWrappedURL(text: string): string | null {
  const trimmed = text.trim();
  const lowercased = trimmed.toLowerCase();

  const httpsCount = lowercased.split("https://").length - 1;
  const httpCount = lowercased.split("http://").length - 1;
  const schemeCount = httpsCount + httpCount;
  if (schemeCount !== 1) return null;

  if (!lowercased.startsWith("http://") && !lowercased.startsWith("https://")) {
    return null;
  }

  const collapsed = trimmed.replace(/\s+/g, "");
  if (collapsed === trimmed) return null;

  const validURLPattern = /^https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;
  if (!validURLPattern.test(collapsed)) return null;

  return collapsed;
}

// ---------------------------------------------------------------------------
// Step 5: Quote Path With Spaces
// ---------------------------------------------------------------------------

export function quotePathWithSpaces(text: string): string | null {
  const trimmed = text.trim();

  // Skip empty or multi-line
  if (trimmed.length === 0 || trimmed.includes("\n")) return null;

  // Skip if already quoted
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return null;
  }

  // Skip URLs
  if (trimmed.includes("://")) return null;

  const tokens = trimmed.split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) return null;
  const firstToken = tokens[0];

  // Check if entire text is a standalone path
  const hasExplicitPathPrefix =
    firstToken.startsWith("/") ||
    firstToken.startsWith("~/") ||
    firstToken.startsWith("./") ||
    firstToken.startsWith("../");
  const looksLikeRelativePath = firstToken.includes("/");

  if (hasExplicitPathPrefix || looksLikeRelativePath) {
    if (!trimmed.includes(" ")) return null;

    // Skip slash commands
    if (/^\/[A-Za-z0-9_-]+(:[A-Za-z0-9_-]+)?\s/.test(trimmed)) return null;

    // Skip if it looks like a command with flags
    if (/\s--?[A-Za-z]/.test(trimmed)) return null;

    // Escape existing double quotes and wrap
    const escaped = trimmed.replaceAll('"', '\\"');
    return `"${escaped}"`;
  }

  // Try to find and quote unquoted path arguments within a command.
  // Look for path-like tokens (starting with /, ~/, ./, ../) that span
  // multiple whitespace-separated tokens (i.e., the path contains spaces).
  return quotePathArgumentsInCommand(trimmed);
}

/**
 * Scan a command line for unquoted path arguments that contain spaces.
 * A path argument starts with /, ~/, ./, or ../ and continues through
 * subsequent tokens that look like path continuations (contain / or
 * have a file-extension-like suffix) until we hit something that looks
 * like a new argument (another path root, a flag, or a known command).
 */
function quotePathArgumentsInCommand(text: string): string | null {
  // Match unquoted absolute/relative paths that contain spaces.
  // Strategy: find a path-start token, then greedily extend it through
  // subsequent space-separated segments until we reach another path root,
  // a flag, or end of string.
  const pathStartRe = /(?:^|\s)((?:\/|~\/|\.\/|\.\.\/)[^\s]*)/g;
  let match: RegExpExecArray | null;
  const replacements: Array<{ from: string; to: string }> = [];

  while ((match = pathStartRe.exec(text)) !== null) {
    const fullMatch = match[0];
    const pathStart = match[1];
    const matchStartInText =
      match.index + (fullMatch.length - pathStart.length);

    // Find the full extent of this path by scanning forward from after pathStart
    const afterPath = matchStartInText + pathStart.length;
    let pathEnd = afterPath;
    let rest = text.slice(afterPath);

    // Keep extending through segments that look like path continuations
    while (rest.length > 0) {
      // Must start with a space
      const spaceMatch = rest.match(/^(\s+)/);
      if (!spaceMatch) break;

      const afterSpace = rest.slice(spaceMatch[1].length);
      if (afterSpace.length === 0) break;

      // Next token
      const nextTokenMatch = afterSpace.match(/^(\S+)/);
      if (!nextTokenMatch) break;
      const nextToken = nextTokenMatch[1];

      // Stop if next token starts a new path root
      if (/^(?:\/|~\/|\.\/|\.\.\/|-)/.test(nextToken)) break;

      // Stop if next token looks like a flag
      if (nextToken.startsWith("-")) break;

      // The token is a continuation of the path if it contains / (subdir)
      // or if the previous segment didn't end with a file extension
      // We consider it a continuation if it's a plain word or has path-like chars
      const isPathContinuation =
        nextToken.includes("/") ||
        /\.[a-zA-Z0-9]{1,10}$/.test(nextToken) || // has file extension
        !/^[A-Za-z]/.test(nextToken) || // doesn't start with letter (rare)
        !nextToken.includes("."); // no extension = likely dir name

      if (!isPathContinuation) break;

      pathEnd =
        afterPath + (rest.length - afterSpace.length) + nextToken.length;
      rest = text.slice(pathEnd);
    }

    const fullPath = text.slice(matchStartInText, pathEnd);

    // Only quote if the path actually contains spaces
    if (fullPath.includes(" ") && !fullPath.startsWith('"')) {
      const escaped = fullPath.replaceAll('"', '\\"');
      replacements.push({ from: fullPath, to: `"${escaped}"` });
    }
  }

  if (replacements.length === 0) return null;

  let result = text;
  // Apply replacements in reverse order to preserve indices
  for (const { from, to } of replacements.reverse()) {
    result = result.replace(from, to);
  }

  return result === text ? null : result;
}

// ---------------------------------------------------------------------------
// Step 6: Transform If Command (scoring + flattening)
// ---------------------------------------------------------------------------

export function transformIfCommand(
  text: string,
  config: TrimConfig,
  aggressivenessOverride?: Aggressiveness,
): string | null {
  if (!text.includes("\n")) return null;

  const lines = text.split("\n");
  if (lines.length < 2) return null;

  const effectiveAggr = aggressivenessOverride ?? config.aggressiveness;

  if (aggressivenessOverride !== "high" && lines.length > 4) return null;
  if (aggressivenessOverride !== "high" && isLikelyList(lines)) return null;
  if (lines.length > 10) return null;

  const nonEmpty = nonEmptyLines(lines);

  const hasLineContinuation = text.includes("\\\n");
  const hasLineJoinerAtEOL = /(?:^|.)(\\|[|&]{1,2}|;)\s*$/m.test(text);
  const hasIndentedPipeline = /(?:^|\n)\s*[|&]{1,2}\s+\S/m.test(text);
  const hasExplicitLineJoin =
    hasLineContinuation || hasLineJoinerAtEOL || hasIndentedPipeline;

  // Bail if all lines look like independent commands (multi-command block, not one command)
  if (
    aggressivenessOverride !== "high" &&
    config.aggressiveness !== "high" &&
    !hasExplicitLineJoin &&
    commandLineCount(nonEmpty) === nonEmpty.length &&
    nonEmpty.length >= 3
  ) {
    return null;
  }

  const strongCommandSignals =
    text.includes("\\\n") ||
    /[|&]{1,2}/.test(text) ||
    /(^|\n)\s*\$/.test(text) ||
    /[A-Za-z0-9._~-]+\/[A-Za-z0-9._~-]+/.test(text);

  const hasKnownCommandPrefix = containsKnownCommandPrefix(lines);

  if (
    effectiveAggr !== "high" &&
    aggressivenessOverride !== "high" &&
    !strongCommandSignals &&
    !hasKnownCommandPrefix &&
    !hasCommandPunctuation(text)
  ) {
    return null;
  }

  if (
    effectiveAggr !== "high" &&
    aggressivenessOverride !== "high" &&
    isLikelySourceCode(text) &&
    !strongCommandSignals
  ) {
    return null;
  }

  // Scoring
  let score = 0;
  if (text.includes("\\\n")) score++;
  if (/[|&]{1,2}/.test(text)) score++;
  if (/(^|\n)\s*\$/.test(text)) score++;
  if (isSingleCommandWithIndentedContinuations(nonEmpty)) score++;
  if (lines.every((l) => isLikelyCommandLine(l))) score++;
  if (/^\s*(sudo\s+)?[A-Za-z0-9./~_-]+/m.test(text)) score++;
  if (/[A-Za-z0-9._~-]+\/[A-Za-z0-9._~-]+/.test(text)) score++;

  const threshold = SCORE_THRESHOLDS[effectiveAggr];
  if (score < threshold) return null;

  const flattened = flatten(text, config.preserveBlankLines);
  return flattened === text ? null : flattened;
}

// ---------------------------------------------------------------------------
// Step 6b: Extract Command From Prose
// ---------------------------------------------------------------------------

export function extractCommandFromProse(text: string): string | null {
  if (!text.includes("\n") && !text.includes(":")) return null;

  // Don't extract from fenced code blocks
  if (/^```/m.test(text) || /^~~~/m.test(text)) return null;

  const joined = text.replace(/\n\s*/g, " ").replace(/\s+/g, " ").trim();

  // Find the earliest known command prefix in the joined text
  let commandStart = -1;
  let matchedPrefix = "";

  for (const prefix of KNOWN_COMMAND_PREFIXES) {
    const patterns = [
      new RegExp(`(?:^|[:\\s])((sudo\\s+)?${escapeRegex(prefix)}(?:[/\\s]|$))`),
    ];
    for (const pat of patterns) {
      const m = joined.match(pat);
      if (m && m.index !== undefined) {
        const offset = m[0].startsWith(prefix) ? m.index : m.index + 1;
        if (commandStart === -1 || offset < commandStart) {
          commandStart = offset;
          matchedPrefix = prefix;
        }
      }
    }
  }

  if (commandStart === -1) return null;

  const candidate = joined.slice(commandStart);

  // Walk forward from the command start to find where the command ends.
  // A command ends when we hit prose: a comma/period/colon followed by a space
  // and text that doesn't look like a command continuation.
  const commandEnd = findCommandEnd(candidate);
  const command = candidate.slice(0, commandEnd).trim();

  // Must contain at least one shell-like token beyond the prefix
  if (command === matchedPrefix) return null;
  if (!command.includes(" ") && !command.includes("/")) return null;

  // Don't extract if the "command" is basically the entire input (no prose stripped)
  const stripped = command.replace(/\s+/g, " ").trim();
  const originalNormalized = joined.replace(/\s+/g, " ").trim();
  if (stripped.length > originalNormalized.length * 0.9) return null;

  // Flatten any path breaks: `git/\s+foo` → `git/foo`
  const flattened = stripped
    .replace(/\/\s+/g, "/")
    .replace(/\s+\//g, "/")
    .replace(/\s{2,}/g, " ")
    .trim();

  return flattened === text.trim() ? null : flattened;
}

function findCommandEnd(command: string): number {
  let i = 0;
  let depth = 0; // track parentheses/quotes

  while (i < command.length) {
    const ch = command[i];

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < command.length && command[i] !== quote) i++;
      i++;
      continue;
    }

    if (ch === "(" || ch === "{" || ch === "[") {
      depth++;
      i++;
      continue;
    }
    if ((ch === ")" || ch === "}" || ch === "]") && depth > 0) {
      depth--;
      i++;
      continue;
    }

    // Comma or period followed by space — likely end of command, start of prose
    if ((ch === "," || ch === ".") && depth === 0) {
      const rest = command.slice(i + 1).trimStart();
      // If what follows looks like prose (starts with a letter, forms words),
      // end the command here
      if (rest.length > 0 && /^[a-z]/.test(rest) && !looksLikeCommandContinuation(rest)) {
        return i;
      }
    }

    // Colon followed by space and prose
    if (ch === ":" && depth === 0 && i > 0) {
      const rest = command.slice(i + 1).trimStart();
      if (rest.length > 0 && /^[a-z]/.test(rest) && !looksLikeCommandContinuation(rest)) {
        return i;
      }
    }

    i++;
  }

  return command.length;
}

function looksLikeCommandContinuation(text: string): boolean {
  const firstToken = text.split(/\s+/)[0] ?? "";
  const lower = firstToken.toLowerCase();
  if (KNOWN_COMMAND_PREFIXES.some((p) => lower.startsWith(p))) return true;
  if (/^[|&;>]/.test(text)) return true;
  if (/^--?[a-zA-Z]/.test(text)) return true;
  if (/^[/~.]/.test(text)) return true;
  return false;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// Step 7: Dedent Paragraph Indent
// ---------------------------------------------------------------------------

export function dedentParagraphIndent(text: string): string | null {
  if (!text.includes("\n")) return null;

  const lines = splitLines(text);
  const nonEmptyIndices = lines
    .map((l, i) => (l.trim().length > 0 ? i : -1))
    .filter((i) => i >= 0);

  if (nonEmptyIndices.length < 2) return null;

  const nonEmptyLns = nonEmptyIndices.map((i) => lines[i]);

  if (
    isLikelyList(nonEmptyLns) ||
    isLikelySourceCode(text) ||
    isLikelyStructuredData(nonEmptyLns) ||
    hasCommandPunctuation(text)
  ) {
    return null;
  }

  const indentedProseLines: number[] = [];
  for (const idx of nonEmptyIndices) {
    const line = lines[idx];
    const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
    if (indent === 0) continue;
    const trimmed = line.trim();
    if (!isLikelyProseLine(trimmed)) continue;
    indentedProseLines.push(indent);
  }

  const requiredIndentedLines = Math.max(
    2,
    Math.floor(nonEmptyIndices.length / 2) + 1,
  );
  if (indentedProseLines.length < requiredIndentedLines) return null;

  const commonIndent = Math.min(...indentedProseLines);
  if (commonIndent <= 0) return null;

  const dedented = lines
    .map((line) => {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
      if (indent >= commonIndent) {
        return line.slice(commonIndent);
      }
      return line;
    })
    .join("\n");

  return dedented === text ? null : dedented;
}

// ---------------------------------------------------------------------------
// Heuristic helpers (ported from Swift)
// ---------------------------------------------------------------------------

function isLikelyCommandLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith("[[")) return true;
  if (trimmed.endsWith(".")) return false;
  return /^(sudo\s+)?[A-Za-z0-9./~_-]+(?:\s+|$)/.test(trimmed);
}

function isLikelySourceCode(text: string): boolean {
  const hasBraces =
    text.includes("{") ||
    text.includes("}") ||
    text.toLowerCase().includes("begin");
  const keywordPattern =
    /(?:^|\n)\s*(?:import|package|namespace|using|template|class|struct|enum|extension|protocol|interface|func|def|fn|let|var|public|private|internal|open|protected|if|for|while)\b/;
  const hasKeywords = keywordPattern.test(text);
  return hasBraces && hasKeywords;
}

function isSingleCommandWithIndentedContinuations(lines: string[]): boolean {
  if (lines.length < 2) return false;
  if (!isLikelyCommandLine(lines[0])) return false;

  let sawIndentedLine = false;

  for (const line of lines.slice(1)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;

    if (line[0] === " " || line[0] === "\t") {
      sawIndentedLine = true;
      continue;
    }

    if (
      trimmed.startsWith("|") ||
      trimmed.startsWith("&&") ||
      trimmed.startsWith("||") ||
      trimmed.startsWith(";") ||
      trimmed.startsWith(">") ||
      trimmed.startsWith("2>") ||
      trimmed.startsWith("<") ||
      trimmed.startsWith("--") ||
      trimmed.startsWith("-")
    ) {
      continue;
    }

    return false;
  }

  return sawIndentedLine;
}

function containsKnownCommandPrefix(lines: string[]): boolean {
  return lines.some((line) => {
    const trimmed = line.trim();
    const firstToken = trimmed.split(/\s+/)[0];
    if (!firstToken) return false;
    const lower = firstToken.toLowerCase();
    return KNOWN_COMMAND_PREFIXES.some((prefix) => lower.startsWith(prefix));
  });
}

function hasCommandPunctuation(text: string): boolean {
  if (text.includes("@")) return true;
  if (/(?:^|\s)--[A-Za-z0-9][A-Za-z0-9_-]*/m.test(text)) return true;
  if (/(?:^|\s)-[A-Za-z](?:\s|$)/m.test(text)) return true;
  if (/\b[A-Za-z_][A-Za-z0-9_]*=/m.test(text)) return true;
  if (/(?:^|\s)(?:\.\/|~\/|\/)/m.test(text)) return true;
  if (/(?:^|\s)\.[A-Za-z0-9_-]+/m.test(text)) return true;
  if (text.includes("<") || text.includes(">")) return true;
  return false;
}

function isLikelyProseLine(line: string): boolean {
  if (line.length === 0) return false;
  const first = line[0];
  if (!/[a-zA-Z"'(]/.test(first)) return false;

  if (/^[-*•]|^[0-9]+[.)]\s|^(?:\$|#|>|[|&;{}])/.test(line)) return false;
  if (/^["'][^"']+["']\s*:/.test(line)) return false;
  if (
    /^(?:sudo|git|npm|pnpm|yarn|swift|xcodebuild|docker|kubectl|cd|ls|cat|echo|make)\b/i.test(
      line,
    )
  ) {
    return false;
  }

  return /\s/.test(line) || /[,.!?;:]/.test(line);
}

function isLikelyStructuredData(lines: string[]): boolean {
  return lines.some((line) => {
    const trimmed = line.trim();
    if (["{", "}", "[", "]"].includes(trimmed)) return true;
    return /^["'][^"']+["']\s*:/.test(trimmed);
  });
}

function isLikelyList(lines: string[]): boolean {
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length < 2) return false;

  const listishCount = nonEmpty.filter((line) => {
    const trimmed = line.trim();
    const hasSpaces = /\s/.test(trimmed);

    if (/^[-*•]\s+\S/.test(trimmed)) return true;
    if (/^[0-9]+[.)]\s+\S/.test(trimmed)) return true;
    if (
      !hasSpaces &&
      /^[A-Za-z0-9]{4,}$/.test(trimmed) &&
      !/[./$]/.test(trimmed)
    ) {
      return true;
    }
    return false;
  }).length;

  return listishCount >= Math.floor(nonEmpty.length / 2) + 1;
}

function commandLineCount(lines: string[]): number {
  return lines.filter((l) => isLikelyCommandLine(l)).length;
}

function flatten(text: string, preserveBlankLines: boolean): string {
  const placeholder = "__BLANK_SEP__";
  let result = text;

  if (preserveBlankLines) {
    result = result.replace(/\n\s*\n/g, placeholder);
  }

  // Hyphenated token wraps: `some-\n  thing` → `some-thing`
  result = result.replace(
    /(?<=[A-Za-z0-9._~-])-\s*\n\s*([A-Za-z0-9._~-])/g,
    "-$1",
  );

  // Adjacent uppercase/digit tokens split by newline: `FOO\nBAR` → `FOOBAR`
  result = result.replace(
    /(?<!\n)([A-Z0-9_.-])\s*\n\s*(?!-)([A-Z0-9_.-])(?!\n)/g,
    "$1$2",
  );

  // Path continuation after slash/tilde: `/\n  foo` → `/foo`
  result = result.replace(/(?<=[/~])\s*\n\s*([A-Za-z0-9._-])/g, "$1");

  // Backslash continuations
  result = result.replace(/\\\s*\n/g, " ");

  // Remaining newlines → space
  result = result.replace(/\n+/g, " ");

  // Collapse multiple spaces
  result = result.replace(/\s+/g, " ");

  if (preserveBlankLines) {
    result = result.replaceAll(placeholder, "\n\n");
  }

  return result.trim();
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

export function trimText(input: string, config: TrimConfig): TrimResult {
  let currentText = input;
  let wasTransformed = false;

  // Step 1: Box drawing
  const boxCleaned = cleanBoxDrawingCharacters(
    currentText,
    config.removeBoxDrawing,
  );
  if (boxCleaned !== null) {
    currentText = boxCleaned;
    wasTransformed = true;
  }

  // Step 2: Claude Code decoration
  const claudeCleaned = stripClaudeCodeDecoration(
    currentText,
    config.flattenClaudeCodePrompts,
  );
  if (claudeCleaned !== null) {
    currentText = claudeCleaned;
    wasTransformed = true;
  }

  // Step 3: Prompt prefixes
  const promptCleaned = stripPromptPrefixes(currentText);
  if (promptCleaned !== null) {
    currentText = promptCleaned;
    wasTransformed = true;
  }

  // Step 4: Wrapped URL
  const urlRepaired = repairWrappedURL(currentText);
  if (urlRepaired !== null) {
    currentText = urlRepaired;
    wasTransformed = true;
  }

  // Step 5: Path quoting
  const pathQuoted = quotePathWithSpaces(currentText);
  if (pathQuoted !== null) {
    currentText = pathQuoted;
    wasTransformed = true;
  }

  // Step 6: Command flattening
  const commandFlattened = transformIfCommand(currentText, config);
  if (commandFlattened !== null) {
    currentText = commandFlattened;
    wasTransformed = true;
  }

  // Step 6b: Extract command from prose
  const extracted = extractCommandFromProse(currentText);
  if (extracted !== null) {
    currentText = extracted;
    wasTransformed = true;
  }

  // Step 7: Dedent
  const dedented = dedentParagraphIndent(currentText);
  if (dedented !== null) {
    currentText = dedented;
    wasTransformed = true;
  }

  return {
    original: input,
    trimmed: currentText,
    wasTransformed,
  };
}
