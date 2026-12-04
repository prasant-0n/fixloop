# ADR-012: Socket.IO Deferred to R2 Messaging & Live Ops

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Sec 3.13 marks real-time chat as P1 while Sec 3.14 makes in-app notifications P0. Introducing Socket.IO prematurely adds sticky-session and WebSocket auth test overhead before core marketplace workflows stabilize.

## Decision

Defer **Socket.IO** to **Release 2 (P1)** for real-time customer-technician messaging and live Ops updates; R1 MVP uses authenticated REST polling + TanStack Query invalidation for in-app notifications.

## Consequences & Security Impact

- When introduced in R2, Socket.IO must authenticate handshakes via JWT, derive rooms strictly server-side from booking participation, and persist messages to PostgreSQL prior to broadcast.
