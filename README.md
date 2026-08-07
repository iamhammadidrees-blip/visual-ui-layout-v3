# visual-ui-layout-mcp

Cursor Skill + MCP server that turns rough Design Mode / Visual Editor layout edits into clean, minimal Tailwind + design-token changes for Next.js apps.

Instead of leaving magic numbers like `max-w-[420px]` or `ml-[23px]` in your code, this package enforces a measurement-driven, smallest-diff workflow that prefers Tailwind scale utilities and existing design tokens.

## V1 Skill vs V2a MCP

| Layer | Role | Location |
| --- | --- | --- |
| **Skill (brain)** | When to activate, strict workflow, strategy order, refine loop | [`SKILL.md`](SKILL.md) |
| **MCP (hands)** | Structured tools to read layout, suggest classes, preview diffs, apply changes | [`mcp-server/`](mcp-server/) |

Workflow the Skill drives through the MCP tools:

1. `get_element_layout_info` — read the element's current classes and context
2. `suggest_tailwind_classes` — propose clean Tailwind / token classes
3. `preview_code_diff` — show the minimal unified diff
4. `apply_layout_change` — apply the approved change (after confirmation)

If the MCP server is not connected, the Skill falls back to direct file reads and edits using the same workflow.

## Install Skill

Copy the skill assets into a host Next.js + Tailwind project. The folder name must match the frontmatter `name` (`visual-ui-layout`):

```bash
# From this repo root, into your host project
mkdir -p /path/to/your-project/.cursor/skills/visual-ui-layout
cp SKILL.md /path/to/your-project/.cursor/skills/visual-ui-layout/
cp -r references /path/to/your-project/.cursor/skills/visual-ui-layout/
cp -r examples /path/to/your-project/.cursor/skills/visual-ui-layout/
```

On Windows (PowerShell):

```powershell
$dest = "C:\path\to\your-project\.cursor\skills\visual-ui-layout"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item SKILL.md $dest
Copy-Item -Recurse references, examples $dest
```

Invoke with `/visual-ui-layout` in Cursor chat, or naturally (“clean up this Design Mode edit”, “turn these arbitrary values into Tailwind”).

## Install MCP

```bash
cd mcp-server
npm install
npm run build
```

Add the server to Cursor via **Settings → MCP**, or a project [`.cursor/mcp.json`](.cursor/mcp.json):

```json
{
  "mcpServers": {
    "visual-ui-layout": {
      "command": "node",
      "args": ["E:/Development  - repo/visual-ui-layout-mcp/mcp-server/dist/index.js"]
    }
  }
}
```

Replace the absolute path in `args` with the path to `mcp-server/dist/index.js` on your machine.

See [`mcp-server/README.md`](mcp-server/README.md) for build/dev/start commands and tool input schemas.

## Tool reference

| Tool | Purpose |
| --- | --- |
| `get_element_layout_info` | Read classes / data attrs / context for an element |
| `suggest_tailwind_classes` | Snap magic numbers to clean Tailwind / tokens |
| `preview_code_diff` | Show unified diff before write |
| `apply_layout_change` | Exact single-match replace in the source file |

## Quick example

Design Mode left a magic width; the clean result snaps to the Tailwind container scale:

```diff
- className="w-full max-w-[420px] border-primary-border/60"
+ className="w-full max-w-md border-primary-border/60"
```

Full walkthrough: [`examples/README.md`](examples/README.md).

## Future (not built)

These phases are intentionally out of scope for V1 + V2a:

- **V2b — Browser Extension** — hover handles, physical drag, live popup with proposed code
- **V3 — Mature Product** — deeper token awareness, one-click install, marketplace packaging

## License

[MIT](LICENSE)
