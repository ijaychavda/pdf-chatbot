# Project skills & MCP setup

This repository includes project-level OpenCode configuration.

## Files

- `.opencode/opencode.jsonc` — project MCP servers:
  - `apper` — Apper MCP (`https://mcp.apper.io/v1.1/connect`), OAuth-based; run `/mcps` if it asks for sign-in.
  - `ruflo` — Ruflo MCP (`npx -y ruflo@3.71.0 mcp start`) for orchestration/memory when needed.
  - `context7` is available from the global OpenCode config. If you need it project-locally on another machine, add a `context7` server with your own Context7 API key env var (never commit the key).
- `.opencode/instructions/project.md` — project rules loaded into every session.
- `.opencode/skills/pdfchat-rag/SKILL.md` — RAG pipeline map, NIM/Redis rules, change guidance.
- `.opencode/skills/pdfchat-verify/SKILL.md` — end-to-end verification checklist.

The global skills `ponytail`, `ruflo`, `ponytail-review` and `ponytail-audit` remain available and are referenced by the project instructions/skills. No secrets are stored in project configuration; use environment variables or local ignored `.env` files for keys.

## Check MCP connections

```bash
opencode mcp list
```

Expected connected servers include `apper`, `context7` and `ruflo`. If Apper or Context7 asks for auth, run `/mcps` in OpenCode and sign in.
