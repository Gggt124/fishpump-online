---
name: github-pr
description: Create a GitHub Pull Request from the current branch to main. Commits changes, pushes, opens PR, and waits for merge.
---

# GitHub PR Skill

## Trigger

Use this skill when the user wants to:
- Create a PR to merge current branch into `main`
- "ทำ PR", "สร้าง PR", "pull request", "pr ขึ้น github"
- Submit work for review and merge

## Workflow

### 1. Check State

```bash
git status --short
git branch --show-current
git log --oneline origin/main..HEAD 2>/dev/null || echo "No commits ahead of origin/main"
```

- If on `main` with no feature branch → **abort**: tell user to create a feature branch first
- If no uncommitted changes and no commits ahead of `origin/main` → **abort**: nothing to PR

### 2. Commit (if uncommitted changes exist)

If `git status` shows unstaged/uncommitted changes:
```bash
git add -A
git commit -m "<concise commit message describing the change>"
```

### 3. Push

```bash
git push -u origin <current-branch>
```

### 4. Create PR

Use `gh pr create` with a structured body:

```bash
gh pr create \
  --base main \
  --head <current-branch> \
  --title "<title>" \
  --body "<body>"
```

**Title format:** `<type>: <short description>`
- `feat:` new feature
- `fix:` bug fix
- `docs:` documentation
- `refactor:` code restructuring
- `chore:` maintenance

**Body format (PowerShell here-string):**
```powershell
$body = @"
## Summary
- <1-3 bullet points describing what changed>

## Changes
- <file>: <what changed>

## Verified
- <verification steps or results>
"@

gh pr create --base main --head $branch --title $title --body $body
```

### 5. Report PR URL

After PR is created, output:
```
PR created: <URL>
Waiting for merge...
```

### 6. Wait for Merge (optional)

If the user wants to wait:
```bash
gh pr view <number> --json state --jq .state
```

Poll until state is `MERGED`. Report:
```
PR #<number> merged successfully.
```

## Constraints

- Never force-push unless explicitly requested
- Never delete the branch after merge unless user asks
- If `gh` CLI is not installed, inform user and skip PR creation
- If no commits ahead of `main`, inform user there is nothing to PR
- Always show the PR URL after creation

## Error Handling

| Error | Action |
|-------|--------|
| `gh` not found | Tell user to install GitHub CLI |
| Not authenticated | Run `gh auth login` |
| No commits ahead | Tell user nothing to PR |
| On `main` branch | Tell user to create feature branch first |
| Push rejected | Check remote, credentials, branch protection |
