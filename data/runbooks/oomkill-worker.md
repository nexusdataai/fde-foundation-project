# Runbook: OOMKill loop on workers

## Signals
- Restart count climbing
- RSS approaching memory limit
- `OOMKilled` in kubectl describe

## First five minutes
1. Confirm memory limit vs RSS (example: 512Mi limit, 490Mi RSS).
2. Check if the last deploy increased batch size.
3. Do not raise the limit blindly — capture a heap profile first.

## Resolution
- Reduce worker concurrency to stop the kill loop.
- File a change request to raise the limit only after a profile.
- Payments SRE owns the service.
