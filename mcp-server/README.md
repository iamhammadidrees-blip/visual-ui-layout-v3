# visual-ui-layout-mcp server

Stdio MCP server for the [visual-ui-layout](../SKILL.md) Cursor Skill. It exposes four tools that read layout state, suggest clean Tailwind classes, preview diffs, and apply approved changes.

## Commands

```bash
npm install
npm run build
npm start          # node dist/index.js
npm run dev        # tsx src/index.ts
```

After `npm run build`, point Cursor MCP config at `dist/index.js` (see the [root README](../README.md)).

## Tool signatures

### `get_element_layout_info`

Get current layout information and classes for a UI element.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `filePath` | string | yes | Path to the TSX/JSX source file |
| `elementIdentifier` | string | yes | `data-measure` value, class name fragment, or short description |

Returns JSON with `tagName`, `className`, `dataAttributes`, `rawOpeningTag`, `lineNumber`, and `surroundingContext`.

### `suggest_tailwind_classes`

Suggest clean Tailwind + design token classes for a layout change.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `currentClasses` | string | yes | Current `className` string |
| `desiredChange` | string | yes | Intent or Design Mode delta (e.g. “widen to ~420px”) |
| `context` | string | no | Surrounding code or element hint |

Strategy order: Tailwind scale → design tokens → component variants → minimal arbitrary value.

Returns JSON with `recommendedClasses`, `reason`, `changes`, and optional `componentSuggestion`.

### `preview_code_diff`

Preview the minimal code diff before applying. **Does not read or write files** — `filePath` is header metadata only.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `filePath` | string | yes | Path shown in the diff header |
| `oldCode` | string | yes | Exact snippet to replace |
| `newCode` | string | yes | Replacement snippet |

Returns JSON with a unified `diff` string, `summary`, and `unchanged` flag.

### `apply_layout_change`

Apply the approved layout change to the source file.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `filePath` | string | yes | Path to the file to edit |
| `oldCode` | string | yes | Exact non-empty snippet that must appear once |
| `newCode` | string | yes | Replacement snippet |

Returns JSON with `success`, `message`, `lineNumber`, and `replacements`.

## Safety notes

- `preview_code_diff` never writes to disk.
- `apply_layout_change` requires an **exact single match** of `oldCode`:
  - 0 matches → error (`oldCode not found`)
  - 2+ matches → error (`Ambiguous match` with line numbers)
  - Identical `oldCode` / `newCode` → no-op success (no write)
