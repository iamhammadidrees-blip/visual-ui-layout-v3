import { z } from "zod";

const inputSchema = z.object({
  filePath: z.string().min(1),
  oldCode: z.string(),
  newCode: z.string(),
});

interface PreviewResult {
  filePath: string;
  diff: string;
  summary: string;
  unchanged: boolean;
}

// TODO (V2a deepen): use a proper diff library for multi-hunk edits across large files

function normalizeLines(code: string): string[] {
  if (code.length === 0) {
    return [];
  }

  return code.split("\n");
}

function countChangedLines(oldLines: string[], newLines: string[]): number {
  const maxLength = Math.max(oldLines.length, newLines.length);
  let changed = 0;

  for (let i = 0; i < maxLength; i += 1) {
    if ((oldLines[i] ?? "") !== (newLines[i] ?? "")) {
      changed += 1;
    }
  }

  return changed;
}

function summarizeDiff(oldLines: string[], newLines: string[]): string {
  const changedLines = countChangedLines(oldLines, newLines);

  if (changedLines === 0) {
    return "No changes";
  }

  if (changedLines === 1) {
    return "1 line changed";
  }

  return `${changedLines} lines changed`;
}

function buildUnifiedDiff(
  filePath: string,
  oldLines: string[],
  newLines: string[]
): string {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const header = [`--- a/${normalizedPath}`, `+++ b/${normalizedPath}`];

  if (oldLines.length === 0 && newLines.length === 0) {
    return header.join("\n");
  }

  if (oldLines.length === 0) {
    const hunkHeader = `@@ -0,0 +1,${newLines.length} @@`;
    const added = newLines.map((line) => `+ ${line}`);
    return [...header, hunkHeader, ...added].join("\n");
  }

  if (newLines.length === 0) {
    const hunkHeader = `@@ -1,${oldLines.length} +0,0 @@`;
    const removed = oldLines.map((line) => `- ${line}`);
    return [...header, hunkHeader, ...removed].join("\n");
  }

  const sameLineCount = oldLines.length === newLines.length;
  const singleLineChange =
    oldLines.length === 1 &&
    newLines.length === 1 &&
    oldLines[0] !== newLines[0];

  if (singleLineChange) {
    const hunkHeader = "@@ -1,1 +1,1 @@";
    return [...header, hunkHeader, `- ${oldLines[0]}`, `+ ${newLines[0]}`].join(
      "\n"
    );
  }

  if (sameLineCount) {
    const diffLines: string[] = [];
    let hunkStart = -1;
    let oldCount = 0;
    let newCount = 0;

    const flushHunk = () => {
      if (hunkStart === -1) return;
      diffLines.push(
        `@@ -${hunkStart + 1},${oldCount} +${hunkStart + 1},${newCount} @@`
      );
      hunkStart = -1;
      oldCount = 0;
      newCount = 0;
    };

    for (let i = 0; i < oldLines.length; i += 1) {
      if (oldLines[i] === newLines[i]) {
        flushHunk();
        continue;
      }

      if (hunkStart === -1) {
        hunkStart = i;
      }

      diffLines.push(`- ${oldLines[i]}`);
      diffLines.push(`+ ${newLines[i]}`);
      oldCount += 1;
      newCount += 1;
    }

    flushHunk();

    if (diffLines.length > 0) {
      return [...header, ...diffLines].join("\n");
    }
  }

  const hunkHeader = `@@ -1,${oldLines.length} +1,${newLines.length} @@`;
  const body = [
    ...oldLines.map((line) => `- ${line}`),
    ...newLines.map((line) => `+ ${line}`),
  ];

  return [...header, hunkHeader, ...body].join("\n");
}

function previewDiff(
  filePath: string,
  oldCode: string,
  newCode: string
): PreviewResult {
  if (oldCode === newCode) {
    return {
      filePath,
      diff: "",
      summary: "No changes",
      unchanged: true,
    };
  }

  const oldLines = normalizeLines(oldCode);
  const newLines = normalizeLines(newCode);

  return {
    filePath,
    diff: buildUnifiedDiff(filePath, oldLines, newLines),
    summary: summarizeDiff(oldLines, newLines),
    unchanged: false,
  };
}

export async function previewCodeDiff(args: unknown) {
  const input = inputSchema.parse(args);
  const result = previewDiff(input.filePath, input.oldCode, input.newCode);

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}
