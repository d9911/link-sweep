#!/bin/sh
# Checks Node.js and runs it inside app/ with the given arguments.
set -eu
cd -- "$(dirname -- "$0")/.."
NODE_EXE=${NODE_EXE:-node}
command -v "$NODE_EXE" >/dev/null 2>&1 || { echo 'Install Node.js 22.9+ or set NODE_EXE: https://nodejs.org' >&2; exit 1; }
"$NODE_EXE" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a<22||(a===22&&b<9)?1:0)' || { echo 'Node.js 22.9+ is required.' >&2; exit 1; }
exec "$NODE_EXE" "$@"
