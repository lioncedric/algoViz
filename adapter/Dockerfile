# Image de l'adaptateur IA : Claude Code CLI (claude -p) qui réécrit un repo importé
# en un programme AlgoViz. Le code adapté n'est jamais exécuté ici : il part ensuite
# dans les runners isolés (runners/<langage>/, sans réseau).
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git unzip ca-certificates ripgrep \
 && rm -rf /var/lib/apt/lists/*

ARG CLAUDE_CODE_VERSION=latest
RUN HOME=/root npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" && rm -rf /root/.npm

# L'utilisateur node (uid 1000) devient "runner". Claude Code refuse
# --dangerously-skip-permissions en root.
RUN usermod -l runner -d /home/runner -m node && groupmod -n runner node \
 && mkdir -p /workspace/repo /workspace/out /workspace/algoviz \
 && chown -R runner:runner /workspace

ENV HOME=/home/runner DISABLE_AUTOUPDATER=1 CI=true
USER runner
WORKDIR /workspace/repo
CMD ["sleep", "infinity"]
