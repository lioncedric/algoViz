FROM golang:1.23-alpine
RUN adduser -D -u 10001 runner && mkdir -p /gocache && chown runner /gocache
ENV GOCACHE=/gocache GOFLAGS=-mod=mod CGO_ENABLED=0 GOTOOLCHAIN=local
COPY viz.go /opt/viz/viz.go
COPY run.sh /run.sh
RUN chmod +x /run.sh
USER runner
# Préchauffe le cache de compilation (bibliothèque standard) pour accélérer chaque exécution.
RUN mkdir -p /tmp/warm && cd /tmp/warm && cp /opt/viz/viz.go . \
 && printf 'package main\nimport ("fmt";"math";"sort";"strings";"container/heap")\nvar _ = heap.Init\nfunc main(){viz.Var("x",1);fmt.Println(math.Pi,strings.ToUpper("a"));sort.Ints([]int{2,1})}\n' > main.go \
 && go mod init warm >/dev/null 2>&1 && go build -o /dev/null . && rm -rf /tmp/warm
WORKDIR /home/runner
ENTRYPOINT ["/run.sh"]
