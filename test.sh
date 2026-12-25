#!/usr/bin/env bash
# Requires npm ci, Rust with wasm32v1-none and Stellar CLI 30.
set -euo pipefail
cd "$(dirname "$0")"
node fixtures.cjs
stellar contract build
unset INVOICE_WASM
cargo test --locked
INVOICE_WASM=target/wasm32v1-none/release/exact_arrival.wasm cargo test --locked
