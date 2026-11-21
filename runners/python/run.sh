#!/bin/sh
# Le code source arrive sur stdin.
set -e
mkdir -p /tmp/prog
cat > /tmp/prog/main.py
cd /tmp/prog
echo "@@PHASE@@ running"
if [ "$VIZ_MODE" = "auto" ]; then
  exec python3 /opt/viz/autotrace.py /tmp/prog/main.py
else
  exec python3 /tmp/prog/main.py
fi
