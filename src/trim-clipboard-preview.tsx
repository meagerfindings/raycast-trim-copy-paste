import {
  Action,
  ActionPanel,
  Clipboard,
  Detail,
  getPreferenceValues,
} from "@raycast/api";
import { useEffect, useState } from "react";
import { trimText } from "./lib/text-cleaner";
import type { TrimConfig } from "./lib/types";

export default function Command() {
  const [clipboardText, setClipboardText] = useState<string | undefined>(
    undefined,
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Clipboard.readText().then((text) => {
      setClipboardText(text ?? undefined);
      setIsLoading(false);
    });
  }, []);

  if (isLoading) {
    return <Detail isLoading />;
  }

  if (!clipboardText) {
    return <Detail markdown="*Clipboard is empty*" />;
  }

  const config = getPreferenceValues<TrimConfig>();
  const result = trimText(clipboardText, config);

  const originalLineCount = clipboardText.split("\n").length;
  const trimmedLineCount = result.trimmed.split("\n").length;
  const linesRemoved = originalLineCount - trimmedLineCount;
  const charsSaved = clipboardText.length - result.trimmed.length;

  const markdown = result.wasTransformed
    ? `\`\`\`\n${result.trimmed}\n\`\`\``
    : `*No changes needed*\n\n\`\`\`\n${result.trimmed}\n\`\`\``;

  return (
    <Detail
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label
            title="Lines Removed"
            text={String(linesRemoved)}
          />
          <Detail.Metadata.Label
            title="Characters Saved"
            text={String(charsSaved)}
          />
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label
            title="Aggressiveness"
            text={formatAggressiveness(config.aggressiveness)}
          />
          <Detail.Metadata.Label
            title="Transformed"
            text={result.wasTransformed ? "Yes" : "No"}
          />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action
            title="Copy Trimmed Text"
            onAction={async () => {
              await Clipboard.copy(result.trimmed);
            }}
          />
          <Action
            title="Paste Trimmed Text"
            onAction={async () => {
              await Clipboard.paste(result.trimmed);
            }}
          />
          <Action
            title="Copy Original Text"
            onAction={async () => {
              await Clipboard.copy(result.original);
            }}
          />
        </ActionPanel>
      }
    />
  );
}

function formatAggressiveness(level: string): string {
  switch (level) {
    case "low":
      return "Low";
    case "normal":
      return "Normal";
    case "high":
      return "High";
    default:
      return level;
  }
}
