FROM alpine:3.20
RUN apk add --no-cache g++ musl-dev && adduser -D -u 10001 runner
COPY viz.hpp /opt/viz/viz.hpp
COPY run.sh /run.sh
RUN chmod +x /run.sh
USER runner
WORKDIR /home/runner
ENTRYPOINT ["/run.sh"]
