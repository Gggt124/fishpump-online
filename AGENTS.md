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

## 🎨 Canvas Look Check — Mandatory per Frontend Phase

At the end of **every F frontend phase**, BEFORE final completion/handoff:

1. **Always compare against the Canvas boards** (`design/canvas/project/F-CustPhone.dc.html`, `F-CustDesk.dc.html`, and the corresponding `F-Shop*` boards) using `design/canvas/shoot.mjs` + live screenshots of the running app (`390x844` phone and `1440x900` desk, light & dark themes).
2. **Inspect rendered screenshots directly** and fix genuine visual, layout, component, and copy mismatches cleanly without breaking spec or test contracts.
3. **Re-run full verification** (typecheck, lint, build, Vitest, Playwright E2E, and look-check shots) after the final edit.

---

## 📱 Frontend App (`frontend-app/`)

When working on any file under `frontend-app/` (bugfixes, UI adjustments, features, or previews), also read and follow [frontend-app/AGENTS.md](frontend-app/AGENTS.md) before acting.
