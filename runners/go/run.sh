#!/bin/sh
set -e
mkdir -p /tmp/prog
cat > /tmp/prog/main.go
cp /opt/viz/viz.go /tmp/prog/viz.go
cd /tmp/prog
go mod init prog >/dev/null 2>&1
go build -o main .
echo "@@PHASE@@ running"
exec ./main
