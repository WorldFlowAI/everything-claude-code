---
name: mcp-server-setup
description: Configure MCP servers from mcp-configs/mcp-servers.json without blowing the context window — copy only needed servers, replace placeholders, keep under 10 enabled per project.
---

# MCP Server Setup

This repo ships recommended MCP server configs in `mcp-configs/mcp-servers.json`. They are templates, not a first-party MCP server. Apply them carefully.

## When to use

- Wiring GitHub, docs lookup, deploy, DB, or memory tools into Claude Code / compatible agents
- A session feels tool-heavy or the context window collapsed after enabling MCPs
- Onboarding a project to the configs documented in the README

## Hard limits (from project docs)

- Configure many servers if useful; **enable under 10 per project**
- Stay under ~80 active tools when possible
- A 200k context window can shrink toward ~70k with too many MCPs enabled

## How to apply

1. Read `mcp-configs/mcp-servers.json`.
2. Copy **only** the servers this project needs into the client MCP config (e.g. `~/.claude.json` `mcpServers`, or project settings).
3. Replace every `YOUR_*_HERE` placeholder (`GITHUB_PERSONAL_ACCESS_TOKEN`, `FIRECRAWL_API_KEY`, Supabase project ref, filesystem path, etc.).
4. Prefer project-level `disabledMcpServers` to turn off unused servers instead of deleting shared config.
5. Re-check tool count after enabling; disable before adding more.

## Sensible starter sets

| Goal | Start with |
|------|------------|
| Repo / PR work | `github` |
| Library APIs | `context7` |
| Reasoning aid | `sequential-thinking` |
| Cross-session notes | `memory` |
| Frontend UI kit | `magic` |
| Analytics SQL | `clickhouse` |
| Deploy | `vercel` / `railway` / Cloudflare HTTP MCPs as needed |

Do not enable the full Cloudflare + deploy + DB + scrape stack by default.

## Validation checklist

- [ ] No `YOUR_*_HERE` left in enabled server env/args
- [ ] Filesystem MCP path points at a real project root
- [ ] Enabled server count ≤ 10 for this project
- [ ] Secrets stay in env/config, never committed
