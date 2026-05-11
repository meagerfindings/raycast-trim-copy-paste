# Trim Copy Paste

Clipboard trimming for Raycast. Flatten multi-line shell commands, strip box-drawing characters, prompt gutters, Claude Code decoration, and more — then copy or paste the cleaned result.

Ported from [Trimmy](https://github.com/steipete/Trimmy) by Peter Steinberger (MIT license).

## Commands

| Command | Description |
|---------|-------------|
| **Trim Clipboard** | Clean the clipboard in place — the trimmed text replaces the current clipboard content. |
| **Paste Trimmed** | Clean and paste in one step — the trimmed text is typed into the frontmost app. |
| **Trim Clipboard (Preview)** | Show a before/after preview with metadata (lines removed, characters saved) before copying or pasting. |

## Preferences

| Preference | Type | Default | Description |
|------------|------|---------|-------------|
| **Aggressiveness** | Dropdown | Normal | How eagerly to flatten multi-line text. Low is conservative; High collapses more aggressively. |
| **Remove Box Drawing Characters** | Checkbox | On | Strip box-drawing characters (`│`, `┃`, etc.) commonly found in terminal UI output. |
| **Flatten Claude Code Prompts** | Checkbox | On | Strip Claude Code decoration (`❯` prefix, horizontal rules) from copied prompts. |
| **Preserve Blank Lines** | Checkbox | Off | Keep blank-line separators when flattening commands instead of collapsing everything to one line. |

## How It Works

The extension runs a seven-step transform pipeline on the clipboard text:

1. **Box drawing** — Strip box-drawing characters from terminal output
2. **Claude Code decoration** — Remove `❯` prefixes and horizontal rules
3. **Prompt prefixes** — Strip `$` and `#` shell prompt gutters
4. **Wrapped URLs** — Rejoin URLs split across lines
5. **Path quoting** — Add quotes around file paths that contain spaces
6. **Command flattening** — Join backslash continuations and multi-line pipelines into a single line
7. **Dedent** — Remove shared leading indentation from prose blocks

Each step is independent — if a step has nothing to do, it is skipped. Markdown content (headings, lists, fenced code blocks) is detected and preserved.

## Limitations

- **Plain text only** — RTF and HTML clipboard entries are not preserved; the extension reads and writes plain text.
- **Paste Trimmed** requires Raycast to have Accessibility permissions in macOS System Settings → Privacy & Security → Accessibility.

## Credits

Reference implementation: [Trimmy](https://github.com/steipete/Trimmy) by Peter Steinberger, licensed under MIT.
