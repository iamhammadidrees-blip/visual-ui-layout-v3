import { z } from "zod";

const inputSchema = z.object({
  currentClasses: z.string().min(1),
  desiredChange: z.string().min(1),
  context: z.string().optional(),
});

type Strategy =
  | "tailwind-scale"
  | "design-token"
  | "component-variant"
  | "minimal-arbitrary";

interface Conversion {
  from: string;
  to: string;
  strategy: Strategy;
}

interface ComponentSuggestion {
  component: string;
  suggestion: string;
  strategy: "component-variant";
}

interface SuggestionResult {
  recommendedClasses: string;
  reason: string;
  changes: Conversion[];
  componentSuggestion: ComponentSuggestion | null;
}

// TODO (V2a deepen): read host project globals.css / theme for live token awareness

const SPACING_STEPS: Array<{ px: number; step: string }> = [
  { px: 0, step: "0" },
  { px: 2, step: "0.5" },
  { px: 4, step: "1" },
  { px: 6, step: "1.5" },
  { px: 8, step: "2" },
  { px: 10, step: "2.5" },
  { px: 12, step: "3" },
  { px: 14, step: "3.5" },
  { px: 16, step: "4" },
  { px: 20, step: "5" },
  { px: 24, step: "6" },
  { px: 28, step: "7" },
  { px: 32, step: "8" },
  { px: 40, step: "10" },
  { px: 48, step: "12" },
  { px: 64, step: "16" },
];

const MAX_WIDTH_RANGES: Array<{ min: number; max: number; utility: string }> = [
  { min: 0, max: 360, utility: "max-w-sm" },
  { min: 361, max: 400, utility: "max-w-sm" },
  { min: 401, max: 480, utility: "max-w-md" },
  { min: 481, max: 544, utility: "max-w-lg" },
  { min: 545, max: 640, utility: "max-w-xl" },
];

const TOKEN_MAP: Array<{
  patterns: RegExp[];
  utility: string;
  label: string;
}> = [
  {
    patterns: [/#eff6ff/i, /\bprimary-soft\b/i, /\bbg-primary-soft\b/i],
    utility: "bg-primary-soft",
    label: "primary-soft token",
  },
  {
    patterns: [/\bbg-background\b/i],
    utility: "bg-background",
    label: "background token",
  },
  {
    patterns: [/\bborder-primary-border\b/i],
    utility: "border-primary-border",
    label: "primary border token",
  },
];

const SPACING_PREFIXES =
  /^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y|top|right|bottom|left|inset|inset-x|inset-y)-\[(\d+(?:\.\d+)?)(px|rem)\]$/;

function splitClasses(classString: string): string[] {
  return classString.trim().split(/\s+/).filter(Boolean);
}

function joinClasses(classes: string[]): string {
  return classes.join(" ");
}

function findArbitraryUtilities(classes: string[]): string[] {
  return classes.filter((cls) => /\[[^\]]+\]/.test(cls));
}

function pxToStepSuffix(px: number): string {
  const rounded = Math.round(px / 4);
  const asString = String(rounded);
  const validSteps = new Set(SPACING_STEPS.map((entry) => entry.step));

  if (validSteps.has(asString)) {
    return asString;
  }

  let closest = SPACING_STEPS[0];
  let smallestDiff = Math.abs(px - closest.px);

  for (const entry of SPACING_STEPS) {
    const diff = Math.abs(px - entry.px);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      closest = entry;
    }
  }

  return closest.step;
}

function parsePxFromUtility(util: string): number | null {
  const pxMatch = util.match(/\[(\d+(?:\.\d+)?)px\]/);
  if (pxMatch) return Number(pxMatch[1]);

  const remMatch = util.match(/\[(\d+(?:\.\d+)?)rem\]/);
  if (remMatch) return Number(remMatch[1]) * 16;

  return null;
}

function replaceUtilityPrefix(util: string, newSuffix: string): string {
  const prefix = util.split("-[")[0];
  return `${prefix}-${newSuffix}`;
}

function snapSpacingUtility(util: string): Conversion | null {
  const match = util.match(SPACING_PREFIXES);
  if (!match) return null;

  const px = parsePxFromUtility(util);
  if (px === null) return null;

  const step = pxToStepSuffix(px);
  return {
    from: util,
    to: replaceUtilityPrefix(util, step),
    strategy: "tailwind-scale",
  };
}

function snapMaxWidthUtility(util: string): Conversion | null {
  const match = util.match(/^max-w-\[(\d+(?:\.\d+)?)(px|rem)\]$/);
  if (!match) return null;

  const px = parsePxFromUtility(util);
  if (px === null) return null;

  const range = MAX_WIDTH_RANGES.find((entry) => px >= entry.min && px <= entry.max);
  if (!range) {
    return {
      from: util,
      to: util,
      strategy: "minimal-arbitrary",
    };
  }

  return {
    from: util,
    to: range.utility,
    strategy: "tailwind-scale",
  };
}

function snapWidthUtility(util: string): Conversion | null {
  const match = util.match(/^w-\[(\d+(?:\.\d+)?)(px|rem)\]$/);
  if (!match) return null;

  const px = parsePxFromUtility(util);
  if (px === null) return null;

  const step = pxToStepSuffix(px);
  const tailwindWidth = step.includes(".") ? `w-[${px}px]` : `w-${step === "0" ? "0" : step}`;

  if (tailwindWidth === util) {
    return {
      from: util,
      to: util,
      strategy: "minimal-arbitrary",
    };
  }

  if (/^w-\d/.test(tailwindWidth) || tailwindWidth === "w-0") {
    return {
      from: util,
      to: tailwindWidth,
      strategy: "tailwind-scale",
    };
  }

  return {
    from: util,
    to: util,
    strategy: "minimal-arbitrary",
  };
}

function extractExplicitTargetUtility(desiredChange: string): string | null {
  const patterns = [
    /\b(max-w-(?:xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|full|screen-sm|screen-md|screen-lg|screen-xl|screen-2xl|\[[^\]]+\]))\b/,
    /\b(gap-(?:x|y)?-[\w.[\]/]+)\b/,
    /\b(m[trblxy]?-[\w.[\]/]+)\b/,
    /\b(p[trblxyx]?-[\w.[\]/]+)\b/,
    /\b(justify-(?:start|end|center|between|around|evenly))\b/,
    /\b(bg-[a-z0-9-[\]/]+)\b/,
  ];

  for (const pattern of patterns) {
    const match = desiredChange.match(pattern);
    if (match) return match[1];
  }

  return null;
}

function matchTokenFromDesiredChange(
  desiredChange: string,
  context?: string
): Conversion | null {
  const haystack = `${desiredChange} ${context ?? ""}`;

  for (const token of TOKEN_MAP) {
    if (token.patterns.some((pattern) => pattern.test(haystack))) {
      return {
        from: "inline-style-or-raw-color",
        to: token.utility,
        strategy: "design-token",
      };
    }
  }

  return null;
}

function matchComponentVariantHint(
  desiredChange: string,
  context?: string
): ComponentSuggestion | null {
  const haystack = `${desiredChange} ${context ?? ""}`.toLowerCase();

  if (/\bbutton\b/.test(haystack) && /\bbrand\b/.test(haystack)) {
    return {
      component: "Button",
      suggestion: 'variant="brand"',
      strategy: "component-variant",
    };
  }

  if (/\bbutton\b/.test(haystack) && /\b(outline|secondary|ghost|destructive|link)\b/.test(haystack)) {
    const variant = haystack.match(/\b(outline|secondary|ghost|destructive|link)\b/)?.[1];
    if (variant) {
      return {
        component: "Button",
        suggestion: `variant="${variant}"`,
        strategy: "component-variant",
      };
    }
  }

  return null;
}

function convertUtility(
  util: string,
  desiredChange: string,
  context?: string
): Conversion | null {
  const explicitTarget = extractExplicitTargetUtility(desiredChange);
  if (explicitTarget && util !== explicitTarget) {
    const utilBase = util.split("-[")[0];
    const targetBase = explicitTarget.split("-[")[0];
    if (utilBase === targetBase || util.startsWith(targetBase)) {
      return {
        from: util,
        to: explicitTarget,
        strategy: "tailwind-scale",
      };
    }
  }

  return (
    snapSpacingUtility(util) ??
    snapMaxWidthUtility(util) ??
    snapWidthUtility(util) ??
    null
  );
}

function applyConversions(classes: string[], conversions: Conversion[]): string[] {
  const replacementMap = new Map(conversions.map((c) => [c.from, c.to]));
  return classes.map((cls) => replacementMap.get(cls) ?? cls);
}

function buildReason(
  changes: Conversion[],
  componentSuggestion: ComponentSuggestion | null
): string {
  const meaningfulChanges = changes.filter((c) => c.from !== c.to);

  if (meaningfulChanges.length === 0 && componentSuggestion) {
    return `Prefer ${componentSuggestion.component} ${componentSuggestion.suggestion} over ad-hoc classes.`;
  }

  if (meaningfulChanges.length === 0) {
    return "No clean Tailwind scale or token snap was found; kept existing classes.";
  }

  const parts = meaningfulChanges.map((change) => {
    if (change.strategy === "design-token") {
      return `mapped rough color intent to ${change.to}`;
    }
    return `snapped ${change.from} to ${change.to}`;
  });

  let reason = parts.join("; ") + ".";

  if (componentSuggestion) {
    reason += ` Also consider ${componentSuggestion.component} ${componentSuggestion.suggestion}.`;
  }

  return reason.charAt(0).toUpperCase() + reason.slice(1);
}

function suggestClasses(
  currentClasses: string,
  desiredChange: string,
  context?: string
): SuggestionResult {
  const classes = splitClasses(currentClasses);
  const targets = findArbitraryUtilities(classes);
  const changes: Conversion[] = [];
  const componentSuggestion = matchComponentVariantHint(desiredChange, context);

  for (const util of targets) {
    const conversion = convertUtility(util, desiredChange, context);
    if (conversion) {
      changes.push(conversion);
    } else {
      changes.push({
        from: util,
        to: util,
        strategy: "minimal-arbitrary",
      });
    }
  }

  const tokenConversion = matchTokenFromDesiredChange(desiredChange, context);
  if (tokenConversion) {
    const hasBgUtility = classes.some((cls) => cls.startsWith("bg-"));
    const hasInlineStyleHint = /background|bg-color|#/.test(
      `${desiredChange} ${context ?? ""}`
    );

    if (hasInlineStyleHint || !hasBgUtility) {
      const removable = classes.find(
        (cls) => cls.startsWith("bg-[") || cls === "bg-transparent"
      );
      if (removable) {
        changes.push({
          from: removable,
          to: tokenConversion.to,
          strategy: "design-token",
        });
      } else if (!classes.includes(tokenConversion.to)) {
        changes.push({
          from: "(add)",
          to: tokenConversion.to,
          strategy: "design-token",
        });
      }
    }
  }

  if (
    /\b(spread|justify-between|space apart)\b/i.test(desiredChange) &&
    classes.includes("justify-start")
  ) {
    changes.push({
      from: "justify-start",
      to: "justify-between",
      strategy: "tailwind-scale",
    });
  }

  let recommended = applyConversions(classes, changes.filter((c) => c.from !== "(add)"));

  for (const change of changes) {
    if (change.from === "(add)" && !recommended.includes(change.to)) {
      recommended = [...recommended, change.to];
    }
  }

  return {
    recommendedClasses: joinClasses(recommended),
    reason: buildReason(changes, componentSuggestion),
    changes,
    componentSuggestion,
  };
}

export async function suggestTailwindClasses(args: unknown) {
  const input = inputSchema.parse(args);
  const result = suggestClasses(
    input.currentClasses,
    input.desiredChange,
    input.context
  );

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}
