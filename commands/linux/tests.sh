#!/bin/sh
# Runs the tests.
exec sh "$(dirname -- "$0")/../../app/scripts/run.sh" --test "$@"
