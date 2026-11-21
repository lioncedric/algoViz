FROM rust:1.82-alpine
RUN apk add --no-cache musl-dev && adduser -D -u 10001 runner
COPY viz.rs /opt/viz/viz.rs
COPY run.sh /run.sh
RUN chmod +x /run.sh
USER runner
WORKDIR /home/runner
ENTRYPOINT ["/run.sh"]
