#!/bin/sh
set -e
mkdir -p /tmp/prog
cat > /tmp/prog/main.rs
cp /opt/viz/viz.rs /tmp/prog/viz.rs
cd /tmp/prog
# Déclare le module viz automatiquement s'il ne l'est pas.
grep -Eq '^\s*(pub\s+)?mod\s+viz\s*;' main.rs || { printf 'mod viz;\n' | cat - main.rs > main.tmp && mv main.tmp main.rs; }
rustc --edition 2021 -O -o main main.rs
echo "@@PHASE@@ running"
exec ./main
