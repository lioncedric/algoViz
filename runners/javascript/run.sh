#!/bin/sh
set -e
mkdir -p /tmp/prog
cat > /tmp/prog/main.js
cd /tmp/prog
echo "@@PHASE@@ running"
exec node main.js
