import { Clipboard, getPreferenceValues, showHUD } from "@raycast/api";
import { trimText } from "./lib/text-cleaner";
import type { TrimConfig } from "./lib/types";

export default async function Command() {
  const text = await Clipboard.readText();
  if (!text) {
    await showHUD("Clipboard is empty");
    return;
  }
  const config = getPreferenceValues<TrimConfig>();
  const result = trimText(text, config);
  if (!result.wasTransformed) {
    await showHUD("Nothing to trim");
    return;
  }
  await Clipboard.paste(result.trimmed);
  await showHUD("Pasted trimmed ✓");
}
