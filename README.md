# FixLoop

Local repair-services marketplace and service operations platform built as a **modular monolith** (`pnpm` monorepo) with zero mandatory paid third-party dependencies.

## Master Specification & Plan

- [Product Requirements & Engineering Specification (v2.0)](./FixLoop_Product_Requirements_and_Engineering_Specification.md)
- [Complete Project & Engineering Execution Plan](./FixLoop_Complete_Project_Plan.md)
- [Architecture Decision Records (ADR-001 to ADR-019)](./docs/architecture/adr/README.md)

## Quick Start (Local Development)

Prerequisites: Node.js `>= 22`, `pnpm`, Docker Engine + Docker Compose.

```bash
cp .env.example .env
pnpm install
pnpm infra:up
pnpm build
pnpm contracts:generate
pnpm db:migrate
pnpm db:seed
pnpm test:all
pnpm dev
```

Local services:

- **Web App (`apps/web`):** `http://localhost:3000`
- **API (`apps/api`):** `http://localhost:4000` (`/api/v1/health/live`, `/api/v1/health/ready`)
- **Swagger UI (dev):** `http://localhost:4000/api/docs`
- **Mailpit UI:** `http://localhost:8025`

See [docs/operations/local-development.md](./docs/operations/local-development.md) for backup/restore and reset commands.
