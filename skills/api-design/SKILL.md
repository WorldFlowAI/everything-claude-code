---
name: api-design
description: REST and service API design standards covering resource modeling, pagination, idempotency, rate limiting, versioning, and structured error contracts.
tags: [api, rest, contracts, backend, pagination]
stack: [backend, typescript, javascript, python, rust]
triggers: [api, endpoint, rest, graphql, pagination, idempotency, rate limit]
---

# API Design Patterns

Standards for consistent, predictable, and backward-compatible HTTP and service APIs.

## When to Use

- Designing new REST/RPC endpoints or refactoring existing API contracts
- Adding pagination, filtering, validation, or idempotent mutations
- Standardizing error payloads and HTTP status codes

## Core Standards

### 1. Consistent Response & Error Envelope
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request parameters",
    "details": [{ "field": "email", "reason": "must be a valid email address" }],
    "requestId": "req_01J..."
  }
}
```
- `200 OK` / `201 Created` / `204 No Content` for success
- `400` / `422` for validation errors, `401` unauthenticated, `403` forbidden, `404` missing resource, `409` conflict, `429` rate-limited

### 2. Cursor-Based Pagination for Growing Datasets
Prefer opaque cursor pagination (`?cursor=...&limit=50`) over large `OFFSET` scans, and clamp `limit` server-side (e.g., default 20, max 100).

### 3. Idempotency & Retries
- Accept an `Idempotency-Key` header on state-changing `POST` operations (payments, webhooks, job creation).
- Validate request bodies strictly at the boundary (Zod / Pydantic / Serde) and strip unknown fields.
- Return `Retry-After` headers on `429` and `503` responses.
