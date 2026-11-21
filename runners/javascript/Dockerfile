FROM node:22-alpine
ENV NODE_PATH=/opt/viz
COPY viz.js /opt/viz/viz.js
COPY run.sh /run.sh
RUN chmod +x /run.sh
USER node
WORKDIR /home/node
ENTRYPOINT ["/run.sh"]
