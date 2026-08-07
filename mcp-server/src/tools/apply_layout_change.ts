import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const inputSchema = z.object({
  filePath: z.string().min(1),
  oldCode: z.string().min(1),
  newCode: z.string(),
});

interface ApplyResult {
  filePath: string;
  success: true;
  message: string;
  lineNumber: number | null;
  replacements: number;
}

// TODO (V2a deepen): optional dry-run flag and backup snapshot before write

function resolveFilePath(filePath: string): string {
  return path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
}

function lineNumberAt(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

function findAllMatchIndexes(content: string, search: string): number[] {
  const indexes: number[] = [];
  let position = 0;

  while (position < content.length) {
    const matchIndex = content.indexOf(search, position);
    if (matchIndex === -1) {
      break;
    }

    indexes.push(matchIndex);
    position = matchIndex + search.length;
  }

  return indexes;
}

function applySingleReplacement(
  content: string,
  oldCode: string,
  newCode: string,
  index: number
): string {
  return content.slice(0, index) + newCode + content.slice(index + oldCode.length);
}

async function applyChange(
  filePath: string,
  oldCode: string,
  newCode: string
): Promise<ApplyResult> {
  const resolvedPath = resolveFilePath(filePath);
  const content = await readFile(resolvedPath, "utf8");

  if (oldCode === newCode) {
    return {
      filePath: resolvedPath,
      success: true,
      message: "No changes to apply.",
      lineNumber: null,
      replacements: 0,
    };
  }

  const matchIndexes = findAllMatchIndexes(content, oldCode);

  if (matchIndexes.length === 0) {
    throw new Error(`oldCode not found in ${resolvedPath}`);
  }

  if (matchIndexes.length > 1) {
    const lines = matchIndexes.map((index) => lineNumberAt(content, index));
    throw new Error(
      `Ambiguous match: oldCode appears ${matchIndexes.length} times at lines ${lines.join(", ")}`
    );
  }

  const matchIndex = matchIndexes[0];
  const updatedContent = applySingleReplacement(
    content,
    oldCode,
    newCode,
    matchIndex
  );

  await writeFile(resolvedPath, updatedContent, "utf8");

  return {
    filePath: resolvedPath,
    success: true,
    message: `Applied layout change at line ${lineNumberAt(content, matchIndex)}.`,
    lineNumber: lineNumberAt(content, matchIndex),
    replacements: 1,
  };
}

export async function applyLayoutChange(args: unknown) {
  const input = inputSchema.parse(args);
  const result = await applyChange(input.filePath, input.oldCode, input.newCode);

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}
