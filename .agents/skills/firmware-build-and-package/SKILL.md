---
name: firmware-build-and-package
description: Use when requested to build firmware targets (esp32 and esp32s3), package release artifacts into flash-package, or verify output binary timestamps and packaging consistency.
---

# Firmware Build & Package Skill

## Overview
Standardized workflow for building dual ESP32/ESP32-S3 targets, generating encrypted and merged binary artifacts, packaging customer release folders, and verifying timestamp metadata.

## When to Use
- User asks to build firmware, generate bin files, or package release files.
- Before preparing a customer distribution folder (`flash-package`).
- When validating firmware build freshness and binary artifact alignment.

## Core Workflow

### Step 1: Sequential Dual-Target Build
Build both supported hardware targets sequentially using `scripts\build.ps1`:

```powershell
# 1. Build ESP32 Target (Classic DevKit)
.\scripts\build.ps1 -Target esp32

# 2. Build ESP32-S3 Target (DevKitC-1 N16R8)
.\scripts\build.ps1 -Target esp32s3
```

### Step 2: Package Release Artifacts
Run `scripts\package.ps1` to aggregate firmware binaries and helper scripts into `flash-package/`, and always generate a zip archive:

```powershell
.\scripts\package.ps1 -Target all -Zip
```

> **Always use `-Target all -Zip`** — produces a complete, ready-to-distribute package in one step. Do NOT omit `-Zip`.

### Step 3: Metadata & File Freshness Verification
Verify that all generated binary files and packaged files are from the latest build timestamp.

Run the following PowerShell verification script to audit build artifacts:

```powershell
$buildStartTime = (Get-Date).AddMinutes(-15)

$targets = @("esp32", "esp32s3")
$binName = "fish_pump_relay_timer_control"

Write-Host "=== VERIFYING BUILD ARTIFACTS ===" -ForegroundColor Cyan
foreach ($t in $targets) {
    $bd = "build-$t"
    $files = @(
        "$bd\$binName.bin",
        "$bd\${binName}_${t}_encrypted.bin",
        "$bd\${binName}_${t}_merged.bin"
    )
    foreach ($f in $files) {
        if (Test-Path $f) {
            $item = Get-Item $f
            if ($item.LastWriteTime -ge $buildStartTime) {
                Write-Host "  [OK] $f (Modified: $($item.LastWriteTime), Size: $($item.Length) bytes)" -ForegroundColor Green
            } else {
                Write-Error "[STALE] $f was not updated in current build run! (Modified: $($item.LastWriteTime))"
            }
        } else {
            Write-Error "[MISSING] $f does not exist!"
        }
    }
}

Write-Host "`n=== VERIFYING FLASH-PACKAGE ARTIFACTS ===" -ForegroundColor Cyan
foreach ($t in $targets) {
    $pkgBin = "flash-package\firmware\$t\$binName.bin"
    $srcBin = "build-$t\$binName.bin"
    if (Test-Path $pkgBin) {
        $pkgItem = Get-Item $pkgBin
        $srcItem = Get-Item $srcBin
        if ($pkgItem.LastWriteTime -ge $buildStartTime -and $pkgItem.Length -eq $srcItem.Length) {
            Write-Host "  [OK] $pkgBin matches latest build ($($pkgItem.Length) bytes)" -ForegroundColor Green
        } else {
            Write-Error "[MISMATCH/STALE] $pkgBin timestamp or size does not match build artifact!"
        }
    } else {
        Write-Error "[MISSING] $pkgBin missing from flash-package!"
    }
}
```

### Step 3b: Stale Timestamp Triage (if any `[STALE]` detected above)

When a binary's timestamp is older than the build window, **do NOT immediately trigger a full clean build**.
Instead, inspect the build log first to determine the root cause:

**How to check the build log:**
- The build script (`scripts\build.ps1`) pipes its output to the terminal.
- Scroll back through the captured output (or re-read from a log file if one is written).
- Look for key phrases that indicate whether sources were recompiled:

| Phrase found in log | Meaning |
|---|---|
| `ninja: no work to do` | No source files changed → binary unchanged intentionally ✅ |
| `[X/Y] Compiling ...` or `Linking ...` | Source was compiled but link/post-step may have failed ⚠️ |
| `-- Build files have been written` (only, no compile lines) | CMake reconfigured but no compile triggered → no changes ✅ |
| Error messages / warnings about missing symbols | Real build failure ❌ |

**Decision tree:**

```
Timestamp stale?
│
├─ YES → Inspect build log output
│         │
│         ├─ Log shows "ninja: no work to do" or no compile lines
│         │     → Source code unchanged. Binary not regenerated intentionally.
│         │       ✅ Treat as PASS. Continue to packaging & report normally.
│         │       ⛔ Do NOT perform full clean build.
│         │
│         └─ Log shows compile/link activity but binary still stale
│               → Real problem: build ran but .bin was not updated.
│                 ❌ Investigate: check for post-build script errors,
│                    permission issues, or script failures.
│                    Report findings to user. Do NOT silently proceed.
│
└─ NO → All timestamps fresh → ✅ Continue normally
```

**Reporting when "no change" is the cause:**
- State clearly: *"Timestamp unchanged because source code had no modifications since last build. Binary is current."*
- Include the binary's existing timestamp and size as confirmation.
- Proceed with packaging and final report as normal.

**Reporting when "stale despite changes" is the cause:**
- State clearly which binary(ies) are stale and what the log shows.
- Include relevant log excerpts.
- Do NOT proceed to packaging. Wait for user instruction.

## Required Artifact Checklist
Each build run must verify the existence and fresh metadata of:
1. **ESP32 Binaries (`build-esp32/`)**:
   - `fish_pump_relay_timer_control.bin` (Standard binary)
   - `fish_pump_relay_timer_control_esp32_encrypted.bin` (Encrypted OTA binary)
   - `fish_pump_relay_timer_control_esp32_merged.bin` (Merged full-flash binary)
2. **ESP32-S3 Binaries (`build-esp32s3/`)**:
   - `fish_pump_relay_timer_control.bin` (Standard binary)
   - `fish_pump_relay_timer_control_esp32s3_encrypted.bin` (Encrypted OTA binary)
   - `fish_pump_relay_timer_control_esp32s3_merged.bin` (Merged full-flash binary)
3. **Packaged Output (`flash-package/`)**:
   - `flash-package/firmware/esp32/*` and `flash-package/firmware/esp32s3/*`
   - `flash-package/tools/*` (`flash_and_show.ps1`, `show_password.ps1`, `erase_flash.ps1`, `esptool.exe`)
   - Release batch scripts (`FLASH.bat`, `SHOW_PASSWORD.bat`, `ERASE_FLASH.bat`, `README_customer.txt`)

## Common Mistakes & Red Flags
- ❌ **Building single target only**: Always build both `esp32` and `esp32s3` unless explicitly instructed otherwise.
- ❌ **Skipping metadata check**: Assuming build succeeded without checking file `LastWriteTime` timestamps.
- ❌ **Stale package folder**: Not verifying that `package.ps1` successfully updated files in `flash-package/`.
- ❌ **Missing encrypted or merged binaries**: Forgetting to verify `*_encrypted.bin` and `*_merged.bin`.
- ❌ **Full clean build on stale timestamp**: Do NOT run full clean just because timestamp is old — check build log first.
- ❌ **Silent pass on stale + changed code**: If log shows compile activity but binary is stale, this is a real failure — do NOT proceed silently.
