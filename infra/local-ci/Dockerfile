ARG PLAYWRIGHT_VERSION
FROM node:22-bookworm AS node
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

# The browser image can advance Node independently of the CI workflow.
COPY --from=node /usr/local/ /usr/local/
# Node's Yarn launchers point into /opt; Corepack resolves them when enabling shims.
COPY --from=node /opt/ /opt/
RUN corepack enable \
    && node -e "if (process.versions.node.split('.')[0] !== '22') process.exit(1)" \
    && apt-get update -qq \
    && apt-get install -y --no-install-recommends socat \
    && rm -rf /var/lib/apt/lists/*
