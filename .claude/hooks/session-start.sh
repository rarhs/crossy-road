#!/bin/bash
set -euo pipefail

# Only run in remote (Claude Code on the web) environments
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

# No dependencies to install — this is a vanilla HTML/CSS/JS project.
# Three.js is loaded via CDN in index.html.
# Add dependency installation commands here if a package manager is added later.
echo "Session start hook: no dependencies to install."
