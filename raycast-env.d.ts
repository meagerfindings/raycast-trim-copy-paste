/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Aggressiveness - How eagerly to flatten multi-line text into commands */
  "aggressiveness": "low" | "normal" | "high",
  /** Remove Box Drawing Characters - Strip box-drawing characters (│, ┃, etc.) from clipboard content */
  "removeBoxDrawing": boolean,
  /** Flatten Claude Code Prompts - Strip Claude Code decoration (❯ prefix, horizontal rules) from copied prompts */
  "flattenClaudeCodePrompts": boolean,
  /** Preserve Blank Lines - Keep blank-line separators when flattening commands */
  "preserveBlankLines": boolean
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `trim-clipboard` command */
  export type TrimClipboard = ExtensionPreferences & {}
  /** Preferences accessible in the `paste-trimmed` command */
  export type PasteTrimmed = ExtensionPreferences & {}
  /** Preferences accessible in the `trim-clipboard-preview` command */
  export type TrimClipboardPreview = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `trim-clipboard` command */
  export type TrimClipboard = {}
  /** Arguments passed to the `paste-trimmed` command */
  export type PasteTrimmed = {}
  /** Arguments passed to the `trim-clipboard-preview` command */
  export type TrimClipboardPreview = {}
}

