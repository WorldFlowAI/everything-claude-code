---
name: rust-patterns
description: Idiomatic Rust workspace patterns, structured error handling with thiserror/anyhow, parking_lot concurrency, Tokio async best practices, and Clippy verification.
tags: [rust, cargo, clippy, tokio, workspace]
stack: [rust, backend]
triggers: [rust, cargo, crate, clippy, tokio, parking_lot, axum]
---

# Rust Patterns

Idiomatic Rust patterns for multi-crate workspaces, concurrent services, and strict Clippy compliance.

## When to Use

- Working in Rust repositories (`Cargo.toml`, `*.rs`)
- Designing multi-crate workspaces, async Tokio services, or performance-critical code
- Resolving compiler, borrow-checker, or Clippy pedantic/nursery warnings

## Core Patterns

### 1. Typed Domain Errors vs. Application Context
```rust
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("record {id} not found")]
    NotFound { id: String },
    #[error("storage I/O failure")]
    Io(#[from] std::io::Error),
}
```
- Use `thiserror` in libraries/crates for matchable error variants.
- Use `anyhow::Result` with `.context(...)` at binary/CLI boundaries.

### 2. Synchronization & Lock Hygiene
- Prefer `parking_lot::{Mutex, RwLock}` when non-poisoning, compact locks are used across sync state.
- Never hold a synchronous mutex guard across an `.await` point; use `tokio::sync::Mutex` only when locking across async boundaries is unavoidable.

### 3. Ownership & Borrowing
- Accept `&str` / `&[T]` in function parameters instead of `&String` / `&Vec<T>`.
- Avoid `.clone()` in hot paths unless benchmarked or required by shared ownership (`Arc<T>`).
- Keep line width concise (<= 100 chars) and avoid `unwrap()`/`expect()` in production paths.

## Verification Gates

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```
