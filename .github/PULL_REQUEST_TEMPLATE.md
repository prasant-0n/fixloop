## Summary

<!-- What changed and why? -->

## Linked Issue / Phase / Story

- Phase / Epic:
- Issue:

## Checklist (Definition of Done)

- [ ] Business behavior matches acceptance criteria
- [ ] Backend RBAC & ownership/organization (`organization_id`) scoping enforced
- [ ] Zod / OpenAPI contract updated (`pnpm contracts:verify` passes)
- [ ] Database migrations reviewed (no destructive changes without expand/contract)
- [ ] Automated unit and real-PostgreSQL integration tests added
- [ ] No sensitive PII, passwords, tokens, or stack traces leaked in logs or responses
- [ ] Frontend handles loading, empty, error, and success states + WCAG 2.2 AA check
- [ ] Relevant documentation in `docs/` updated
