#!/usr/bin/env bash
set -e
cd "$(git rev-parse --show-toplevel)"
git add -A
git commit -q -F - <<MSG
$1

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01B4E1g4N21oLuMTvA9SXLA8
MSG
git log --oneline -1
