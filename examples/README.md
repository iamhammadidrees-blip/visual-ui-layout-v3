# Examples

Worked before/after scenarios for cleaning Design Mode magic numbers into Tailwind scale values and design tokens.

## Worked example: widen a card

Design Mode dragged a card wider and wrote an arbitrary max-width into the code.

**Before (what Design Mode produced):**

```tsx
<Card
  data-measure="hero-card"
  className="w-full max-w-[420px] border-primary-border/60"
>
```

**After (clean result):**

```tsx
<Card
  data-measure="hero-card"
  className="w-full max-w-md border-primary-border/60"
>
```

**Minimal diff:**

```diff
- className="w-full max-w-[420px] border-primary-border/60"
+ className="w-full max-w-md border-primary-border/60"
```

~420px snaps to `max-w-md` (448px) on the Tailwind container scale — one utility change, no magic pixels. See [../references/tailwind-token-map.md](../references/tailwind-token-map.md) for the full px → scale map.

### How the MCP tools map

1. `get_element_layout_info` — find `data-measure="hero-card"`, read current classes
2. `suggest_tailwind_classes` — snap `max-w-[420px]` → `max-w-md`
3. `preview_code_diff` — show the one-line unified diff
4. `apply_layout_change` — replace the exact `className` snippet after confirmation

Full narrative: [resize-card.md](resize-card.md).

## More examples

| Example | Rough input | Clean result |
| --- | --- | --- |
| [resize-card.md](resize-card.md) | `max-w-[420px]` | `max-w-md` |
| [alignment-strip.md](alignment-strip.md) | `gap-[7px]` / `ml-[9px]` | `gap-2` / `ml-2` |
| [spacing-stack.md](spacing-stack.md) | `mt-[15px]`, inline `#eff6ff` | `mt-4`, `bg-primary-soft` |

## Token map

Step 3 conversions (spacing, width, tokens, variants): [../references/tailwind-token-map.md](../references/tailwind-token-map.md).
