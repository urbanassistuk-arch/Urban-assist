---
name: 21st
description: Find, inspect, customize, and compose modern React, Tailwind CSS, and Framer Motion UI components and animations from 21st.dev. Triggers whenever the user asks for 21st components, magic UI, slick animations, high-quality interactive React components, bento grids, hero sections, interactive buttons, background effects, or when searching 21st.dev.
---

# 21st.dev Component & Design Integration

[21st.dev](https://21st.dev) is the open-source community component library and design system for modern React, Tailwind CSS, and Framer Motion components (including Magic UI, Aceternity, and custom creative primitives).

## When to Use

- Discovering and installing production-ready UI components (buttons, hero sections, cards, modals, interactive effects).
- Adding high-end visual animations, gradients, canvas/WebGL effects, and micro-interactions.
- Composing Tailwind CSS + Framer Motion components matching the design system of Urban Assist.

## MCP Server Configuration

The 21st MCP server is configured in the workspace and global settings:
- Endpoint: `https://21st.dev/api/mcp`
- Authentication Header: `x-api-key: 21st_sk_...`

## Guidelines

1. **Search Before Building:** Always search 21st.dev for battle-tested interactive patterns before writing complex custom animations from scratch.
2. **Match Project Stack:** Ensure downloaded components use React, Tailwind CSS, and Lucide icons consistent with the Urban Assist monorepo structure (`packages/ui` or `apps/*`).
3. **Tailwind Compatibility:** Align imported classes with Tailwind v3/v4 theme tokens configured in the project.
