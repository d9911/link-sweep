#!/bin/sh
# Starts the application and opens it in the browser.
exec sh "$(dirname -- "$0")/../../app/scripts/run.sh" server.mjs --open "$@"
