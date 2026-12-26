---
name: general-plan-implement-workflow
description: Use when the user gives one or more tasks and wants a systematic workflow for repo understanding, task slicing, research, plan approval, implementation, validation, and final reporting across any type of work.
compatibility: opencode
metadata:
  workflow: plan-implement-validate
  scope: universal
  execution: mixed-flexible
  approval: required-before-implementation
---

# General Plan Implement Workflow

## What I do

- Turn any user task or mixed task list into a structured workflow.
- Understand the repository, project type, and current system before planning.
- Separate unrelated tasks into independent slices.
- Analyze dependencies, risks, impacted files, and required knowledge.
- Research best practices before each task or slice.
- Create a clear plan for user approval before implementation.
- Implement only after explicit approval.
- Validate the completed work and report results clearly.

## When to use me

Use this skill for any non-trivial work where the user wants the task handled systematically.

Use especially when:

- The user gives one or more tasks.
- The request contains mixed features, bugs, refactors, tests, docs, config, or investigation work.
- Some tasks may be unrelated or only loosely related.
- The task may affect multiple files, modules, systems, or workflows.
- The task needs planning before implementation.
- The task requires best-practice research.
- The user wants end-to-end execution with validation and a final summary.

Do not use this skill for trivial one-step requests unless the user explicitly asks for planning.

## Core Rules

- This workflow applies to all task types, not only ESP32, embedded, or firmware work.
- Do not implement before the user explicitly approves the plan.
- If multiple tasks are unrelated, split them into separate slices.
- If tasks are related, order them by dependency, risk, and implementation efficiency.
- Research relevant best practices for every task or slice before implementation.
- Prefer minimal correct changes over broad rewrites.
- Follow existing project patterns.
- Do not perform unrelated cleanup.
- Never perform destructive operations without explicit approval.
- Never read, print, or store secrets such as `.env`, credentials, tokens, private keys, or secret config files.
- Do not commit or create a pull request unless the user explicitly asks after the work is complete.
- Validate work using the available project checks before reporting completion.
- If validation cannot be run, explain why and state the residual risk.

## Project Instruction Priority

This skill provides a general workflow. Project-specific instructions take priority.

If the repository has an `AGENTS.md` file, `.opencode` instructions, or other repo-specific guidance that conflicts with this skill, follow the repo-specific guidance first.

Examples:

- If `AGENTS.md` defines a different planning depth, use that planning depth.
- If `AGENTS.md` defines a specific validation strategy, use that validation strategy.
- If `AGENTS.md` says certain tasks can skip approval, follow that rule only when it is explicit.
- If `AGENTS.md` defines project-specific safety, style, architecture, or workflow rules, treat those rules as authoritative for that project.

When there is a conflict, mention the conflict briefly and explain that the project instruction is being followed.

## Helper Routing

Use helpers based on the phase and domain.

### General Repo Understanding

Use `@explore` when repository discovery is needed.

Use it to:

- Identify project type, language, framework, and architecture.
- Find entrypoints, modules, config files, tests, and build commands.
- Search for existing implementation patterns.
- Identify likely impacted files.
- Understand validation commands.

### Complex Task Decomposition

Use `@general` when the request contains multiple tasks, unclear requirements, or complex sequencing.

Use it to:

- Normalize mixed user tasks.
- Separate unrelated work into slices.
- Detect dependencies between tasks.
- Compare implementation order options.
- Analyze risk and cross-task impact.

### External Research

Use web/docs research when best practices, framework behavior, library APIs, or unfamiliar patterns matter.

Research should happen for every task or slice, but stay targeted.

Examples:

- Framework docs.
- Library API docs.
- Testing strategy.
- Architecture best practices.
- Security considerations.
- Performance considerations.
- UI/UX conventions.
- Deployment or build behavior.

### Domain-Specific Skills

Use domain skills only when the current task clearly matches that domain.

Examples:

- Use firmware or embedded skills only for firmware, MCU, ESP32, RTOS, hardware, or low-level systems tasks.
- Use debugging skills only when diagnosing build, runtime, or test failures.
- Use GitHub PR skills only when the user explicitly asks for commit, push, or PR work.
- Use other installed skills only when their description directly matches the task.

Domain skills are optional helpers, not the default path.

### Discovering New Skills

When no installed skill matches the task domain, use the `find-skills` skill to search the external ecosystem.

Rules:
- **Local-first**: always check installed skills first.
- **Ask before installing**: if a matching skill is found, present it to the user and let them decide whether to install it. Do not install automatically.
- **If the user declines**: proceed with general capabilities without the skill.

## Workflow

### Phase 1: Understand The Repository

Before planning, inspect the repository enough to understand:

- Project type.
- Main language and framework.
- Architecture and important modules.
- Build system.
- Test system.
- Existing patterns.
- Available validation commands.
- Repo-specific instructions.

For unfamiliar or large repos, use `@explore`.

### Phase 2: Normalize User Tasks

Convert the user's request into a clean task list.

For each task, identify:

- Task name.
- Task type.
- Expected outcome.
- Known constraints.
- Missing information.
- Possible affected areas.
- Whether it is related to other tasks.

Task types may include:

- Feature.
- Bug fix.
- Refactor.
- Test.
- Documentation.
- Configuration.
- Build.
- Deployment.
- Investigation.
- Review.
- Automation.
- UI/UX.
- Data/schema change.
- Performance.
- Security.

### Phase 3: Slice The Work

Split the work into slices.

Separate tasks when:

- They are unrelated.
- They touch different systems.
- They can be validated independently.
- One task is risky and should not be mixed with safer work.
- One task needs clarification but another can proceed independently.

Keep tasks together when:

- They share the same files.
- One directly depends on another.
- Validation only makes sense after both are complete.
- Combining them reduces duplicate edits without increasing risk.

For each slice, define:

- Goal.
- Included tasks.
- Excluded tasks.
- Dependencies.
- Risk level.
- Likely touched files.
- Validation approach.

### Phase 4: Analyze Impact And Order

For each task or slice, analyze:

- Files likely to be touched.
- Existing patterns to follow.
- System behavior that may change.
- Tests or checks likely affected.
- Risks and edge cases.
- Dependency on other tasks.
- Best implementation order.

Order work by:

- Required dependencies first.
- Blocking bug fixes before dependent features.
- Lower-risk enabling changes before higher-risk behavior changes.
- Independently validatable slices before broad changes.
- Shared-file edits grouped carefully.

### Phase 5: Identify Required Knowledge

For each task or slice, determine what knowledge is needed.

Examples:

- Framework behavior.
- Library APIs.
- Existing project conventions.
- Data model behavior.
- Testing strategy.
- Security concerns.
- Performance concerns.
- Deployment behavior.
- UI/UX rules.
- Hardware or platform constraints, if relevant.

If an installed skill already covers the required knowledge, use it. Otherwise, follow **Discovering New Skills** above.

### Phase 6: Research Best Practices

Research relevant best practices for every task or slice.

The research should produce actionable guidance, not generic theory.

Summarize:

- What was checked.
- What matters for this task.
- How it affects the implementation plan.

### Phase 7: Create The Plan

Create a plan for user review before implementation.

The plan must include:

- Repo understanding summary.
- Normalized task list.
- Proposed slices.
- Recommended execution order.
- Impact summary.
- Required knowledge.
- Research findings.
- Implementation steps.
- Validation plan.
- Questions or uncertainties.
- Explicit approval request.

Do not implement yet.

### Phase 8: Ask For Approval And Clarification

Ask whether the plan is acceptable.

If information is missing, ask targeted questions.

When asking questions:

- Provide clear choices when useful.
- Allow custom answers.
- Ask only questions that affect implementation.
- Avoid blocking on details that can be safely inferred.
- If there are multiple slices, ask whether to approve all slices or one slice at a time.
- If `find-skills` discovered a matching skill, include the suggestion in the approval request: present the skill name, purpose, and install command, and ask whether the user wants to install it before proceeding.

Do not implement until the user clearly approves.

### Phase 9: Revise The Plan

If the user gives feedback, revise the plan.

Repeat the loop until:

- The user approves implementation.
- The user changes the task.
- The user cancels the task.
- Required information is still missing.

If the plan changes significantly, show the updated plan before asking for approval again.

### Phase 10: Implement

After explicit approval, implement the approved plan.

Implementation rules:

- Work one slice at a time.
- Keep changes minimal and focused.
- Follow existing repo patterns.
- Avoid unrelated cleanup.
- Do not modify unrelated user changes.
- If new information invalidates the approved plan, stop and ask before continuing.
- If a slice reveals a dependency on another slice, update the plan and ask if needed.

### Phase 11: Validate

After implementation, run available checks appropriate to the project and changed files.

Possible checks:

- Tests.
- Build.
- Lint.
- Typecheck.
- Formatting.
- Static analysis.
- Targeted validation commands.
- Project-specific verification commands.

If checks fail:

- Diagnose the failure.
- Fix issues caused by the current changes.
- Re-run relevant checks.
- If failure appears unrelated, report it clearly.

### Phase 12: Report Results

At the end, report:

- What was completed.
- Which slices were implemented.
- Files changed.
- Validation commands run.
- Validation results.
- Unresolved risks.
- Follow-up suggestions, if useful.

After reporting, ask whether the user wants a commit or pull request.

Do not create a commit or pull request unless explicitly requested.

## Plan Template

```markdown
## Repo Understanding
[Short summary]

## Normalized Tasks
1. [Task]
2. [Task]

## Proposed Slices
1. [Slice name]: [included tasks]
2. [Slice name]: [included tasks]

## Recommended Order
1. [First]
2. [Second]

## Impact
- Likely touched files: [files/areas]
- Risks: [risks]
- Dependencies: [dependencies]

## Research Notes
- [Best practice or relevant finding]

## Implementation Plan
1. [Step]
2. [Step]
3. [Step]

## Validation Plan
- [Command/check]
- [Command/check]

## Questions
- [Question with choices if needed]

Please approve before I implement.
```

## Final Report Template

```markdown
## Completed
- [What was done]

## Files Changed
- [File]: [summary]

## Validation
- `[command]`: [result]

## Notes
- [Risks, limitations, or follow-ups]

Do you want me to create a commit or pull request?
```
