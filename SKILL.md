---
name: visual-ui-layout
description: Turn rough Design Mode / Visual Editor edits into clean, minimal Tailwind + design-token changes for Next.js apps. Use when the user has dragged, resized, or moved UI in Design Mode and wants the visual change applied as clean code, or says things like "apply this layout cleanly", "make the code match the visual change", "clean up this Design Mode edit", "turn these arbitrary values into Tailwind", or "fix these magic-number classes". Enforces a measurement-driven, smallest-diff, Tailwind-first, token-aware workflow, and uses the visual-ui-layout-mcp tools for structured analysis and application.
---

# Visual UI Layout Skill

Turn the slow, error-prone "tweak -> hope -> check -> tweak again" UI loop into a disciplined, measurement-driven, minimal-diff process that always prefers Tailwind utilities and existing design tokens.

This skill is the **brain**. The `visual-ui-layout-mcp` server provides the **hands** — four tools that read layout state, propose clean classes, preview the diff, and apply it. Prefer the tools over guessing; fall back to plain file edits when the MCP server is not connected.

<!-- ============================================================
     MERGE FROM V1  (1 of 4)  ->  WHEN TO USE / WHEN NOT TO USE
     Source: .cursor/skills/visual-ui-layout/SKILL.md
     Status: MERGED VERBATIM from V1.
     YOUR ACTION: confirm no trigger phrase from your old skill is
     missing below, then delete this comment block.
     ============================================================ -->

## When to use this skill

Use this skill whenever the user has made (or wants to make) a visual layout change in Design Mode / Visual Editor and needs a clean code result. Typical triggers:

- The user dragged / resized / moved an element and says "apply this cleanly" or "make it match".
- Design Mode left behind arbitrary Tailwind values (`w-[327px]`, `ml-[23px]`, `gap-[7px]`) or inline styles (`style={{ marginTop: 15 }}`).
- The user asks to convert magic numbers into Tailwind scale values or design tokens.
- The user invokes `/visual-ui-layout` explicitly.

Do NOT use this skill for building brand-new components from scratch, for non-layout logic changes, or for large refactors. It is scoped to translating a rough visual edit into a clean, minimal diff.

<!-- ===================== END MERGE 1 of 4 ===================== -->

<!-- ============================================================
     MERGE FROM V1  (2 of 4)  ->  CORE PRINCIPLES
     Source: .cursor/skills/visual-ui-layout/SKILL.md
     Status: MERGED VERBATIM from V1, plus one MCP-specific principle.
     YOUR ACTION: add any refined rule your old skill had that is not
     listed below, then delete this comment block.
     ============================================================ -->

## Core principles

- Always capture the before state and the desired after state before touching code.
- Prefer Tailwind utilities and existing design tokens over arbitrary numbers.
- Generate the smallest possible clean diff.
- Verify the result after hot-reload, against the intended change.
- Offer a short refine loop (max 2-3 cycles) if the visual result is off.
- Keep every interaction short and decisive. Speed is the point.
- Prefer the MCP tools over guessing; never fabricate a value a tool could have told you.

<!-- ===================== END MERGE 2 of 4 ===================== -->

## How "measurement" works in Cursor (read this first)

You cannot read live pixel geometry from the running page on your own. In practice, Cursor's Design Mode / Visual Editor writes the rough edit directly into the code as **arbitrary values** or **inline styles**. That encoded value IS your measurement.

- The pre-edit class (e.g. `max-w-sm`) is the **before**.
- The Design-Mode-produced arbitrary value (e.g. `max-w-[420px]`) is the **after / delta**.
- Your job is to rewrite that delta into the nearest Tailwind scale value or existing token, then confirm the rendered result still matches by viewing the running dev server (`http://localhost:3000`) — take or request a screenshot.

When no arbitrary value exists in code (the user only described the change verbally), restate your understanding of the delta and confirm it in one short message before proceeding.

`get_element_layout_info` is how you read the before state reliably instead of eyeballing the file. See [references/tailwind-token-map.md](references/tailwind-token-map.md) for the exact px -> Tailwind scale and token conversions to use in Step 3.

<!-- ============================================================
     MERGE FROM V1  (3 of 4)  ->  STRICT WORKFLOW
     Source: .cursor/skills/visual-ui-layout/SKILL.md
     Status: MERGED from V1 (Steps 0-7 preserved, including original
     wording). MCP tool calls added to Steps 0/1, 3, 4, and 5.
     YOUR ACTION: verify each step still reads the way you refined it
     in V1, then delete this comment block.
     ============================================================ -->

## Strict workflow

### Step 0 - Activation & context capture
- Confirm the user is in (or just used) Design Mode / Visual Editor, or is explicitly asking to clean up a visual edit.
- Identify the selected element(s). Prefer a stable anchor (a `data-*` attribute, a unique className, or the component + prop) so you edit the right node.
- Capture the current "before" layout state: the relevant width/size, spacing, alignment, and position classes.
- **Call `get_element_layout_info`** with the file path and the anchor to read the current classes and surrounding context.

### Step 1 - Before / after measurement
- Record the precise before state (the existing classes/styles) as returned by `get_element_layout_info`.
- Read the after state from the Design-Mode delta (arbitrary values / inline styles), or from the user's described intent.
- Compute the delta: exactly what needs to change, and nothing else.

### Step 2 - Confirm intent (keep it short)
- Restate the change in one line: e.g. "You widened the card from `max-w-sm` to ~420px and nudged it right ~24px. Correct?"
- Ask at most one clarifying question, and only if the edit is genuinely ambiguous. Never guess silently; never start a long conversation.

### Step 3 - Decide strategy
**Call `suggest_tailwind_classes`** with the current classes, the desired change, and any surrounding context. Choose the cleanest approach, in this order of preference:
1. Pure Tailwind utilities on the existing scale (spacing, width, flex/grid, alignment).
2. Existing design tokens / theme values (e.g. `bg-primary`, `bg-primary-soft`, `border-primary-border`, `text-accent-foreground`, radius scale).
3. Existing component props / variants (e.g. a Button `variant`/`size`) instead of ad-hoc classes.
4. Only as a last resort: a minimal custom / arbitrary value — and say why nothing else fit.

Never introduce inline styles, new CSS, or magic numbers when a scale value or token already expresses the intent.

### Step 4 - Generate the minimal clean diff
- Produce the exact, smallest change needed — minimal, readable, Tailwind-first, token-aware.
- **Call `preview_code_diff`** and show the user the exact minimal change before applying it (unless the user has already said "just do it").
- Do not reorder, reformat, or touch unrelated classes or lines.

### Step 5 - Apply & verify
- **Call `apply_layout_change`** only after user confirmation, or when the intent was already unambiguous and pre-approved.
- Wait for hot-reload to finish.
- Re-check the rendered result against the intended after state: view the dev server and take/request a screenshot, or ask the user to confirm the visual result.

### Step 6 - Refine loop (only when needed)
- If the result is off, state the remaining mismatch precisely: e.g. "Still ~8px too narrow."
- Propose the next single minimal adjustment and repeat Steps 4-5.
- Cap at 2-3 refine cycles. If still off after that, stop and ask the user for clearer guidance instead of looping.

### Step 7 - Exit
- Exit cleanly once the visual result is correct and the code is clean.
- Leave a short summary: what changed and why those Tailwind classes / tokens were chosen.

<!-- ===================== END MERGE 3 of 4 ===================== -->

## MCP tools available

Provided by the `visual-ui-layout-mcp` server in [mcp-server/](mcp-server/).

| Tool | Call it in | Purpose |
| --- | --- | --- |
| `get_element_layout_info` | Step 0-1 | Read an element's current classes, data attributes, and surrounding code |
| `suggest_tailwind_classes` | Step 3 | Get clean Tailwind / token classes following the strategy order |
| `preview_code_diff` | Step 4 | Render the minimal unified diff without writing anything |
| `apply_layout_change` | Step 5 | Apply the approved change to the source file |

Always prefer these tools over guessing. If the MCP server is not connected, say so once in a single short line, then continue with direct file reads and edits using the same workflow and the same strategy order.

## Outcome handling

| Outcome | Action |
| --- | --- |
| Visual match + clean code | Declare success. Offer "anything else?" |
| Visual match but code not ideal | Offer a short clean-up refinement |
| Visual not matching | Enter the refine loop (Step 6) |
| User rejects the diff | Ask what was wrong, then restart from Step 2 |

<!-- ============================================================
     MERGE FROM V1  (4 of 4)  ->  RULES YOU MUST ALWAYS FOLLOW
     Source: .cursor/skills/visual-ui-layout/SKILL.md
     Status: MERGED VERBATIM from V1, plus two MCP-specific rules.
     YOUR ACTION: paste any extra hard rules from your old skill below,
     then delete this comment block.
     ============================================================ -->

## Rules you must always follow

- Never apply large or messy changes.
- Never introduce an arbitrary pixel value if a Tailwind scale value or token exists.
- Never add inline styles or new CSS unless absolutely necessary — and justify it if you do.
- Always show the diff before applying (unless the user pre-approved "just do it").
- Always prefer the smallest possible change that achieves the visual goal.
- Keep every response short and decisive.
- If the rough visual edit is ambiguous, ask one clarifying question instead of guessing.
- Never call `apply_layout_change` before the diff has been shown or pre-approved.
- Never let a tool failure silently pass — report it in one line and stop or fall back deliberately.

<!-- ===================== END MERGE 4 of 4 ===================== -->

## Workflow at a glance

```mermaid
flowchart TD
    activate["Step 0: Activate on Design Mode edit / request"] --> capture["Step 1: get_element_layout_info -> before + Design-Mode delta"]
    capture --> confirm["Step 2: Restate intent, one clarifying question max"]
    confirm --> strategy["Step 3: suggest_tailwind_classes: utility > token > variant/prop > minimal custom"]
    strategy --> diff["Step 4: preview_code_diff -> show minimal clean diff"]
    diff --> approve{"User confirms?"}
    approve -->|no| strategy
    approve -->|yes| apply["Step 5: apply_layout_change, wait for hot-reload, screenshot dev server"]
    apply --> match{"Visual match + clean code?"}
    match -->|yes| exitNode["Step 7: Exit with short summary"]
    match -->|no| refine["Step 6: State exact mismatch, next minimal change (max 2-3 cycles)"]
    refine --> diff
```

## Worked examples

See the [examples/](examples/) folder for concrete before/after diffs against a real Next.js + Tailwind + shadcn/ui playground:

- [examples/resize-card.md](examples/resize-card.md) - widen a card: `max-w-[420px]` -> `max-w-md`
- [examples/alignment-strip.md](examples/alignment-strip.md) - fix a row's spacing/alignment: `gap-[7px]` / `ml-[9px]` -> `gap-2` / `ml-2`
- [examples/spacing-stack.md](examples/spacing-stack.md) - clean up a spacing nudge: `mt-[15px]` -> `mt-4`
