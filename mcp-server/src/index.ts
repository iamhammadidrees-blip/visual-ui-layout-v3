#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import { getElementLayoutInfo } from "./tools/get_element_layout_info.js";
import { suggestTailwindClasses } from "./tools/suggest_tailwind_classes.js";
import { previewCodeDiff } from "./tools/preview_code_diff.js";
import { applyLayoutChange } from "./tools/apply_layout_change.js";

const server = new Server(
  {
    name: "visual-ui-layout-mcp",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "get_element_layout_info",
        description: "Get current layout information and classes for a UI element",
        inputSchema: {
          type: "object",
          properties: {
            filePath: { type: "string" },
            elementIdentifier: { type: "string", description: "class name, data-measure, or description" },
          },
          required: ["filePath", "elementIdentifier"],
        },
      },
      {
        name: "suggest_tailwind_classes",
        description: "Suggest clean Tailwind + design token classes for a layout change",
        inputSchema: {
          type: "object",
          properties: {
            currentClasses: { type: "string" },
            desiredChange: { type: "string" },
            context: { type: "string" },
          },
          required: ["currentClasses", "desiredChange"],
        },
      },
      {
        name: "preview_code_diff",
        description: "Preview the minimal code diff before applying",
        inputSchema: {
          type: "object",
          properties: {
            filePath: { type: "string" },
            oldCode: { type: "string" },
            newCode: { type: "string" },
          },
          required: ["filePath", "oldCode", "newCode"],
        },
      },
      {
        name: "apply_layout_change",
        description: "Apply the approved layout change to the source file",
        inputSchema: {
          type: "object",
          properties: {
            filePath: { type: "string" },
            oldCode: { type: "string" },
            newCode: { type: "string" },
          },
          required: ["filePath", "oldCode", "newCode"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "get_element_layout_info":
        return await getElementLayoutInfo(args);
      case "suggest_tailwind_classes":
        return await suggestTailwindClasses(args);
      case "preview_code_diff":
        return await previewCodeDiff(args);
      case "apply_layout_change":
        return await applyLayoutChange(args);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("visual-ui-layout-mcp server running on stdio");
}

main().catch(console.error);
