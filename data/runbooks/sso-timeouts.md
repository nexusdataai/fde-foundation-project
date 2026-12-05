# Runbook: SSO login timeouts

## Signals
- IdP round-trip p99 > 3s
- Login error rate > 5%

## First five minutes
1. Check certificate expiry (rotations often land overnight).
2. Bypass cache once; if still slow, the IdP is the bottleneck.
3. Identity on-call owns this ticket.

## Resolution
- Fail open only for internal tools, never for customer SSO.
- Escalate if certificates rotate in the next 6 hours.
