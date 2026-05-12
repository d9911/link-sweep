#!/bin/sh
# Checks a finished site: sh commands/linux/check.sh <folder> [options]
set -eu
[ $# -gt 0 ] || { echo 'Usage: check.sh <folder of the finished site> [--pages] [--site <url>] [--git]' >&2; exit 2; }
folder=$(CDPATH='' cd -- "$1" && pwd) || exit 2
shift
exec sh "$(dirname -- "$0")/../../app/scripts/run.sh" cli.mjs "$folder" "$@"
