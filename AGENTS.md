# Agent Instructions

## ⚡ Superpowers — Mandatory Skill System

**You MUST invoke the `using-superpowers` skill at the start of every conversation involving coding, debugging, or agentic development work, before any other action.**

- **Slash Command / Skill:** Always invoke `/using-superpowers` at the beginning of tasks.
- **Skill Path:** [`.agents/skills/using-superpowers/SKILL.md`](.agents/skills/using-superpowers/SKILL.md) (or [`.claude/skills/using-superpowers/SKILL.md`](.claude/skills/using-superpowers/SKILL.md) for Claude Code; machine-local fallback: `%USERPROFILE%\.gemini\config\plugins\superpowers\skills\using-superpowers\SKILL.md`)
- **Strict Requirement:** Non-negotiable for coding, debugging, or building features. No exceptions — invoke relevant or requested skills BEFORE any response or action (including clarifying questions, exploring codebase, or checking files).

---

## 🧰 Project Skills (Multi-Harness)

All project skills are bundled at repository root in two synced directories so any harness discovers them identically:

- **`.agents/skills/`** — Canonical source (Antigravity, Freebuff, Codex CLI, OpenCode, Gemini CLI, Copilot CLI)
- **`.claude/skills/`** — Mirror for Claude Code

When adding or updating a project skill, edit `.agents/skills/<name>/` and mirror it to `.claude/skills/<name>/`. Keep `.claude/launch.json` git-ignored.

---

## 🛠️ Skill Workflow & Priority

After invoking `using-superpowers`, check for and invoke any applicable sub-skills before proceeding:

| Situation | Skill to invoke |
| :--- | :--- |
| Any creative work, new feature, or building something | `brainstorming` |
| Any bug, test failure, or unexpected behavior | `systematic-debugging` |
| Implementing a feature or bugfix | `test-driven-development` |
| Multi-step task with spec or requirements | `writing-plans` |
| Approved plan ready to execute (separate session) | `executing-plans` |
| Complex implementation with independent tasks | `subagent-driven-development` |
| Multiple independent tasks (2+) | `dispatching-parallel-agents` |
| Work complete, need to verify before claiming done | `verification-before-completion` |
| Work complete, deciding how to integrate | `finishing-a-development-branch` |

---

## 🚫 Red Flags — Stop and Check for a Skill

If you catch yourself thinking:
- "This is just a simple question / task"
- "I need more context or need to explore files first"
- "This doesn't need a formal skill"
- "The skill is overkill"

**STOP immediately and invoke the required skill first.**

---

## 🎨 Design Look Check (OpenDesign-first) — Mandatory per Frontend Phase

At the end of **every F frontend phase**, BEFORE final completion/handoff:

1. **Use the OpenDesign-first baseline** (`design/opendesign/`) with `scripts/opendesign-verify/shoot.mjs` + live screenshots of the running app (`390x844` phone and `1440x900` desk, light & dark themes). Follow skill [`.agents/skills/opendesign-look-check/SKILL.md`](.agents/skills/opendesign-look-check/SKILL.md) (mirrored in `.claude/skills/opendesign-look-check/SKILL.md`) for OpenDesign MCP vs local fallback and the exceptions ledger (`docs/frontend/history.md`, `docs/backlog/after-frontend.md`).
2. **Inspect rendered screenshots directly** and fix genuine visual, layout, component, and copy mismatches cleanly without breaking spec or test contracts. (`design/canvas/project/` is archive only.)
3. **Re-run full verification** (typecheck, lint, build, Vitest, Playwright E2E, and look-check shots) after the final edit.

---

## 📱 Frontend App (`frontend-app/`)

When working on any file under `frontend-app/` (bugfixes, UI adjustments, features, or previews), also read and follow [frontend-app/AGENTS.md](frontend-app/AGENTS.md) before acting.

---

## 🧭 Living Docs Governance (Repo-Wide Entry Sequence)

Each fact has one canonical owner. After loading these instructions, read the role relevant to your task and verify claims against current code, tests, and Git before acting:

| Role | Canonical Source(s) | Purpose |
| :--- | :--- | :--- |
| **Constitution** | `AGENTS.md` (this file) · [`frontend-app/AGENTS.md`](frontend-app/AGENTS.md) | Mandatory rules, branch scope, and verification gates |
| **Map** | [`docs/frontend/map.md`](docs/frontend/map.md) · [`docs/firmware/reference.md`](docs/firmware/reference.md) · [`docs/firmware/device-api.md`](docs/firmware/device-api.md) · [`thingsboard/README.md`](thingsboard/README.md) · [`docs/release/README.md`](docs/release/README.md) | Current module structure, APIs, pinouts, and "find X" jump tables |
| **Status & Delete-Zone** | [`docs/backlog/remaining-work.md`](docs/backlog/remaining-work.md) · [`docs/frontend/archived-features.md`](docs/frontend/archived-features.md) · [`docs/bench-test-pending.md`](docs/bench-test-pending.md) · [`docs/bench-test-firmware-0.5.md`](docs/bench-test-firmware-0.5.md) | Current blockers, deferred LAN/bench tests, Archive Flags, and permanent Delete-Zone |
| **History (ADRs)** | [`docs/frontend/history.md`](docs/frontend/history.md) · [`docs/summary.md`](docs/summary.md) | Durable decisions, approved exceptions, removals, and historical milestones (`archive/fw-v0.4.0-history` for pre-0.4.0 detail) |

Update only the affected role when structure, blockers/removals, or durable decisions change. Never commit secrets, raw tokens, or private logs into docs.

---

## 🌿 Branch & PR Hold Policy

- **Do NOT open, reopen, merge, or suggest creating a Pull Request** (especially from `feature/pre-deploy-readiness` to `main`) until the user explicitly asks to do so. Work stays on the active feature branch.
