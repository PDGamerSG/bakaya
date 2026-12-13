# Runs Bakaya as a production Next.js server with embedded Postgres (PGlite),
# so the image starts without a database. Set DATABASE_URL or the PG* variables
# to use a real Postgres instead. See docs/CONFIGURATION.md.
#
#   docker build -t bakaya .
#   sed -E 's/[[:space:]]+#.*$//; /^[[:space:]]*#/d; /^[[:space:]]*$/d' .env.example > docker.env
#   docker run --env-file docker.env -e SESSION_SECRET="$(openssl rand -hex 32)" \
#     -e PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)" -p 3000:3000 bakaya
#
# The sed line removes the inline comments in .env.example, which docker
# --env-file would otherwise keep as part of each value.
FROM node:22-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable && chown node:node /app
USER node

COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .
RUN pnpm build

ENV NODE_ENV=production \
    PORT=3000 \
    PGLITE_DIR=/app/.data/pglite
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["pnpm", "start"]
