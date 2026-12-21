FROM rust:1-bookworm AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock build.rs ./
COPY migrations/ migrations/
COPY src/ src/
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    cargo test --locked --release && \
    cargo build --locked --release && \
    cp target/release/todo-api /todo-api

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin todo
COPY --from=build /todo-api /usr/local/bin/todo-api
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/todo-api"]
