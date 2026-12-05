FROM node:22-slim AS web-builder

WORKDIR /web
COPY apps/client/package.json apps/client/package-lock.json ./
RUN npm ci

COPY apps/client ./
RUN npm run build

FROM rust:1-bookworm AS rust-builder

WORKDIR /app
RUN apt-get update && apt-get install -y pkg-config libssl-dev && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml Cargo.lock ./
COPY crates ./crates

RUN cargo build --release -p server

FROM debian:bookworm-slim

WORKDIR /app
RUN apt-get update && apt-get install -y ca-certificates libsqlite3-0 curl && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 appuser \
    && mkdir -p /app/data /app/public \
    && chown -R appuser:appuser /app

COPY --from=rust-builder /app/target/release/server /usr/local/bin/uno-mercy-server
COPY --from=web-builder --chown=appuser:appuser /web/dist /app/public

USER appuser

ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATABASE_URL=sqlite:///app/data/uno_mercy.db?mode=rwc
ENV STATIC_DIR=/app/public
ENV RUST_LOG=server=info,tower_http=info

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT:-3000}/health || exit 1

CMD ["uno-mercy-server"]
