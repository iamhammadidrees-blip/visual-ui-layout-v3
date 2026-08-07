import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const inputSchema = z.object({
  filePath: z.string().min(1),
  elementIdentifier: z.string().min(1),
});

type MatchStrategy = "data-measure" | "className" | "description";

interface MatchResult {
  strategy: MatchStrategy;
  index: number;
  lineNumber: number;
}

interface ExtractedTag {
  tagName: string;
  className: string | null;
  dataAttributes: Record<string, string>;
  rawOpeningTag: string;
}

function resolveFilePath(filePath: string): string {
  return path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
}

function lineNumberAt(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeIdentifier(identifier: string): string {
  const dataMeasureMatch = identifier.match(
    /^data-measure\s*=\s*["'{]([^"'}]+)["'}]?$/i
  );
  if (dataMeasureMatch) {
    return dataMeasureMatch[1];
  }
  return identifier.trim();
}

function findDataMeasureMatches(
  content: string,
  identifier: string
): MatchResult[] {
  const escaped = escapeRegExp(identifier);
  const patterns = [
    new RegExp(`data-measure\\s*=\\s*"${escaped}"`, "g"),
    new RegExp(`data-measure\\s*=\\s*'${escaped}'`, "g"),
    new RegExp(`data-measure\\s*=\\s*\\{\\s*["']${escaped}["']\\s*\\}`, "g"),
  ];

  const matches: MatchResult[] = [];
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      if (match.index === undefined) continue;
      matches.push({
        strategy: "data-measure",
        index: match.index,
        lineNumber: lineNumberAt(content, match.index),
      });
    }
  }

  return dedupeMatches(matches);
}

function findClassNameMatches(
  content: string,
  identifier: string
): MatchResult[] {
  const escaped = escapeRegExp(identifier);
  const patterns = [
    new RegExp(`className\\s*=\\s*"[^"]*${escaped}[^"]*"`, "g"),
    new RegExp(`className\\s*=\\s*'[^']*${escaped}[^']*'`, "g"),
    new RegExp(
      `className\\s*=\\s*\\{\\s*["'][^"']*${escaped}[^"']*["']\\s*\\}`,
      "g"
    ),
    new RegExp(`class\\s*=\\s*"[^"]*${escaped}[^"]*"`, "g"),
    new RegExp(`class\\s*=\\s*'[^']*${escaped}[^']*'`, "g"),
  ];

  const matches: MatchResult[] = [];
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      if (match.index === undefined) continue;
      matches.push({
        strategy: "className",
        index: match.index,
        lineNumber: lineNumberAt(content, match.index),
      });
    }
  }

  return dedupeMatches(matches);
}

function findDescriptionMatches(
  content: string,
  identifier: string
): MatchResult[] {
  const escaped = escapeRegExp(identifier);
  const patterns = [
    new RegExp(`>\\s*${escaped}\\s*<`, "g"),
    new RegExp(`//\\s*${escaped}`, "g"),
    new RegExp(`/\\*[^*]*${escaped}[^*]*\\*/`, "g"),
  ];

  const matches: MatchResult[] = [];
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      if (match.index === undefined) continue;
      matches.push({
        strategy: "description",
        index: match.index,
        lineNumber: lineNumberAt(content, match.index),
      });
    }
  }

  return dedupeMatches(matches);
}

function dedupeMatches(matches: MatchResult[]): MatchResult[] {
  const seen = new Set<number>();
  return matches.filter((match) => {
    if (seen.has(match.index)) return false;
    seen.add(match.index);
    return true;
  });
}

function findElementMatch(
  content: string,
  identifier: string
): MatchResult | null {
  const normalized = normalizeIdentifier(identifier);

  const dataMeasureMatches = findDataMeasureMatches(content, normalized);
  if (dataMeasureMatches.length > 1) {
    throw new Error(
      `Ambiguous data-measure match for "${normalized}" at lines: ${dataMeasureMatches
        .map((m) => m.lineNumber)
        .join(", ")}`
    );
  }
  if (dataMeasureMatches.length === 1) {
    return dataMeasureMatches[0];
  }

  const classMatches = findClassNameMatches(content, normalized);
  if (classMatches.length > 1) {
    throw new Error(
      `Ambiguous className match for "${normalized}" at lines: ${classMatches
        .map((m) => m.lineNumber)
        .join(", ")}`
    );
  }
  if (classMatches.length === 1) {
    return classMatches[0];
  }

  const descriptionMatches = findDescriptionMatches(content, normalized);
  if (descriptionMatches.length > 1) {
    throw new Error(
      `Ambiguous description match for "${normalized}" at lines: ${descriptionMatches
        .map((m) => m.lineNumber)
        .join(", ")}`
    );
  }
  if (descriptionMatches.length === 1) {
    return descriptionMatches[0];
  }

  return null;
}

function findOpeningTagStart(content: string, matchIndex: number): number {
  const before = content.slice(0, matchIndex);
  const tagStart = before.lastIndexOf("<");
  if (tagStart === -1) {
    throw new Error("Could not locate opening tag for matched element");
  }
  return tagStart;
}

function extractOpeningTag(content: string, matchIndex: number): ExtractedTag {
  const tagStart = findOpeningTagStart(content, matchIndex);
  let cursor = tagStart;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inTemplate = false;
  let braceDepth = 0;

  while (cursor < content.length) {
    const char = content[cursor];
    const prev = content[cursor - 1];

    if (!inDoubleQuote && !inTemplate && char === "'" && prev !== "\\") {
      inSingleQuote = !inSingleQuote;
    } else if (!inSingleQuote && !inTemplate && char === '"' && prev !== "\\") {
      inDoubleQuote = !inDoubleQuote;
    } else if (!inSingleQuote && !inDoubleQuote && char === "`" && prev !== "\\") {
      inTemplate = !inTemplate;
    } else if (!inSingleQuote && !inDoubleQuote && !inTemplate) {
      if (char === "{") braceDepth += 1;
      if (char === "}") braceDepth -= 1;
      if (char === ">" && braceDepth === 0) {
        cursor += 1;
        break;
      }
    }

    cursor += 1;
  }

  const rawOpeningTag = content.slice(tagStart, cursor).trim();
  const tagNameMatch = rawOpeningTag.match(/^<\s*([A-Za-z][\w.-]*)/);
  const tagName = tagNameMatch?.[1] ?? "unknown";

  const className =
    extractAttributeValue(rawOpeningTag, "className") ??
    extractAttributeValue(rawOpeningTag, "class");

  const dataAttributes: Record<string, string> = {};
  for (const match of rawOpeningTag.matchAll(
    /(data-[\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*["']([^"']*)["']\s*\})/g
  )) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    dataAttributes[key] = value;
  }

  // TODO (V2a deepen): parse JSX with a proper TSX AST for nested/multiple-className cases

  return {
    tagName,
    className,
    dataAttributes,
    rawOpeningTag,
  };
}

function extractAttributeValue(
  tag: string,
  attributeName: string
): string | null {
  const patterns = [
    new RegExp(`${attributeName}\\s*=\\s*"([^"]*)"`, "i"),
    new RegExp(`${attributeName}\\s*=\\s*'([^']*)'`, "i"),
    new RegExp(`${attributeName}\\s*=\\s*\\{\\s*["']([^"']*)["']\\s*\\}`, "i"),
  ];

  for (const pattern of patterns) {
    const match = tag.match(pattern);
    if (match) return match[1];
  }

  return null;
}

function buildSurroundingContext(
  lines: string[],
  lineIndex: number,
  radius = 5
): string {
  const start = Math.max(0, lineIndex - radius);
  const end = Math.min(lines.length - 1, lineIndex + radius);
  const snippet: string[] = [];

  for (let i = start; i <= end; i += 1) {
    const prefix = i === lineIndex ? ">" : " ";
    snippet.push(`${prefix}${String(i + 1).padStart(4, " ")} | ${lines[i]}`);
  }

  return snippet.join("\n");
}

export async function getElementLayoutInfo(args: unknown) {
  const input = inputSchema.parse(args);
  const resolvedPath = resolveFilePath(input.filePath);
  const content = await readFile(resolvedPath, "utf8");
  const lines = content.split("\n");

  const match = findElementMatch(content, input.elementIdentifier);
  if (!match) {
    throw new Error(
      `Element not found for identifier "${input.elementIdentifier}" in ${resolvedPath}`
    );
  }

  const extracted = extractOpeningTag(content, match.index);
  const payload = {
    filePath: resolvedPath,
    elementIdentifier: input.elementIdentifier,
    matchStrategy: match.strategy,
    lineNumber: match.lineNumber,
    tagName: extracted.tagName,
    className: extracted.className,
    dataAttributes: extracted.dataAttributes,
    rawOpeningTag: extracted.rawOpeningTag,
    surroundingContext: buildSurroundingContext(lines, match.lineNumber - 1),
  };

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}
