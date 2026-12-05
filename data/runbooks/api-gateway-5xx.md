# Runbook: API gateway 5xx spike

## Signals
- p99 latency > 1s for 5 minutes
- 5xx rate > 2%
- error-budget burn > 10% in 30 minutes

## First five minutes
1. Confirm region (`prod-west` vs `prod-east`).
2. Check recent deploys of `api-gateway` and downstream `checkout-worker`.
3. If CPU > 70% on gateway pods, scale HPA by +2 and freeze deploys.

## Resolution
- Roll back the last gateway config if it landed in the last 30 minutes.
- Open a change request before touching production routing.
- Escalate to SRE on-call if burn continues after scale-out.
