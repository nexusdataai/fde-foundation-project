# Runbook: Prometheus cardinality explosion

## Purpose and scope

This runbook supports **observability** incidents for Nexus production. It is indexed for RAG retrieval — chunk size and overlap in the lab change which sections appear in copilot context. Keywords: prometheus cardinality high churn metrics.

Operators should cite this filename when following documented steps. Do not invent metrics or dashboards not listed here.

## When to use this runbook

- Paging alerts mention **prometheus cardinality explosion** or related `prometheus cardinality` signals.
- Ticket category is **observability** and customer impact is confirmed.
- Copilot retrieval should surface this doc over generic incident templates.

## Signals and thresholds

- Primary SLO burn or error-rate threshold exceeded for **15+ minutes**.
- Customer-facing symptoms correlate with **observability** dashboards (not only synthetic probes).
- Secondary signals: elevated queue depth, retry storms, or dependency timeouts in the same window.
- Compare **canary vs stable** if a deploy occurred within the last 90 minutes.

Document baseline vs incident values in the ticket timeline before taking destructive action.

## First five minutes

1. Acknowledge the page and assign an incident commander if **SEV-1/SEV-2**.
2. Confirm **region, environment, and blast radius** (single tenant vs global).
3. Check **last deploy** and feature-flag changes tied to **observability**.
4. Open the **service dashboard** and note the top three anomalies (latency, errors, saturation).
5. Start a **customer impact** thread if external SLAs apply.
6. If retrieval surfaced this runbook, verify citations match **prometheus-cardinality.md** before executing rare steps.

## Investigation guide

### Data to collect

- Trace IDs, request IDs, or correlation IDs from the last 20 minutes.
- Logs filtered by service name and `error` level — avoid full-text dump into chat; summarize counts.
- Dependency graph: upstream callers and downstream failures for **observability**.

### Common root causes

- Recent configuration push without canary bake.
- Capacity saturation after traffic spike or marketing event.
- Credential, certificate, or token expiry in the **observability** path.
- Poison message, stuck partition, or imbalanced shard/key hotspot.
- Misconfigured timeout causing retry amplification.

### What not to do

- Do not fail open on security controls without explicit approval.
- Do not purge caches globally without narrowing to affected POP or tenant.
- Do not raise limits or scale blindly without checking leak or attack patterns.

## Mitigation and resolution

- Apply the smallest change that restores SLO: rollback, scale, throttle, or disable non-critical consumers.
- Prefer **rollback** when deploy time correlates with onset and forward fix needs validation.
- Record every manual action as a timeline comment for post-incident review.
- Open a **change request** before production routing, WAF, or schema changes.

## Escalation

Escalate to the **observability** on-call secondary if mitigation is not visible within **30 minutes** for SEV-2 or **15 minutes** for SEV-1. Include: impact summary, graphs, deploy IDs, and which runbook sections were executed.

## Verification and recovery

- Confirm error rate and latency returned to baseline for **30+ minutes**.
- Watch error-budget recovery and downstream queues draining.
- Schedule post-incident review; add a golden retrieval query to evals if copilot missed this runbook.

## Indexing note (Foundation lab)

Longer sections exist so **fine** chunk presets produce many vectors per file, while **coarse** presets merge multiple headings. After editing this file, run **Reindex runbooks** in the lab UI.
