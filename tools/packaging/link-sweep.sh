#!/bin/sh
# Without arguments opens Link Sweep in the browser, with a folder checks the site in the terminal.
self=$0
while [ -h "$self" ]; do
  target=$(readlink "$self")
  case $target in /*) self=$target ;; *) self=$(dirname -- "$self")/$target ;; esac
done
home=$(CDPATH='' cd -- "$(dirname -- "$self")" && pwd) || exit 1
[ $# -gt 0 ] || exec "$home/runtime/node" "$home/app/server.mjs" --open --idle 30
exec "$home/runtime/node" "$home/app/cli.mjs" "$@"
