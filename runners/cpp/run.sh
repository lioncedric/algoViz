#!/bin/sh
set -e
mkdir -p /tmp/prog
cat > /tmp/prog/main.cpp
cd /tmp/prog
g++ -std=c++20 -O2 -I/opt/viz -o main main.cpp
echo "@@PHASE@@ running"
exec ./main
