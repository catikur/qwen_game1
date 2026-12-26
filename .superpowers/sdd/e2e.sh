#!/usr/bin/env bash
# e2e.sh <sahne öneki> : ligsiz ve ligli yapım, sonra sahneler
cd /home/user/wt129b; S=/tmp/claude-0/s/136067449705/scratchpad
b() { env "$2" "$3" pnpm --filter @capital/lite2-web exec vite build --outDir $S/$1 --emptyOutDir --logLevel error; }
if [ -z "$NOBUILD" ]; then b e0 A=1 B=1 & b el VITE_LITE2_LEAGUE=/lig B=1 & b ek VITE_LITE2_SHELL=1 B=1 & wait; fi
DIST=$S/e0 LEAGUE_DIST=$S/el SHELL_DIST=$S/ek SHOTS=$S/s129b node tools/lite2-web-e2e.mjs --only=$1 2>&1 | grep -v "^$\|capital-\|Done in" | cut -c1-600
