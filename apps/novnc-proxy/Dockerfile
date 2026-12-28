# syntax=docker/dockerfile:1

# Built from the repository root, because the proxy imports workspace packages:
#
#   docker build -f apps/novnc-proxy/Dockerfile .
#
# The result is the proxy compiled into one executable (`bun build --compile`)
# on distroless/base: glibc, CA certificates and a non-root user, no shell and
# no package manager. The executable needs nothing from the image but libc.
#
# Bun is held at 1.4.3. From 1.4.4 on, the proxy no longer cuts off a node that
# has stopped reading ("then terminates it" in `proxy.test.ts` fails), and the
# executable embeds the Bun that builds it.

FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS pruner
WORKDIR /app
COPY . .
RUN bunx turbo@2.11.7 prune @virtbase/novnc-proxy --docker

FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS builder
WORKDIR /app
COPY --from=pruner /app/out/json/ .
RUN bun install --frozen-lockfile --ignore-scripts
COPY --from=pruner /app/out/full/ .
WORKDIR /app/apps/novnc-proxy
# The package's own `compile` script, so the image and a local build cannot
# drift apart.
RUN bun run compile && cp dist/novnc-proxy /novnc-proxy

# Just the executable, for `docker build --target binary --output type=local,dest=.`
# - which is how the release workflow attaches it to a GitHub release.
FROM scratch AS binary
COPY --from=builder /novnc-proxy /novnc-proxy

FROM gcr.io/distroless/base-debian13:nonroot@sha256:7088bf1cdc94a65af4e0d5ad94518ed489a372dec1ece38ff4411c6c15fb5864
COPY --from=builder /novnc-proxy /usr/local/bin/novnc-proxy
ENV PORT=8443
EXPOSE 8443
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["/usr/local/bin/novnc-proxy", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/novnc-proxy"]
