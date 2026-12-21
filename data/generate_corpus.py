#!/usr/bin/env python3
"""Generate 30+ incidents and 35 runbooks for RAG chunking labs. Run from repo root."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUNBOOKS = ROOT / "runbooks"

# slug -> (title, category, keywords for runbook body)
RUNBOOK_CATALOG: list[tuple[str, str, str]] = [
    ("api-gateway-5xx", "API gateway 5xx spike", "api-gateway", "gateway load balancer 5xx latency prod-west"),
    ("oomkill-worker", "Worker OOMKill loop", "kubernetes", "OOMKill memory limit checkout worker pod"),
    ("sso-timeouts", "SSO login timeouts", "identity", "SSO OIDC IdP login certificate MFA"),
    ("kafka-consumer-lag", "Kafka consumer lag", "streaming", "kafka consumer lag payments topic offset"),
    ("cdn-cache-stale", "CDN stale cache", "cdn", "CDN cache stale asset hash EU POP"),
    ("postgres-connection-pool", "Postgres pool exhaustion", "database", "postgres connection pool orders-db PgBouncer"),
    ("security-api-key-leak", "API key leak response", "security", "API key leak rotation secops credential"),
    ("billing-export-delay", "Billing export delay", "billing", "invoice export AR pipeline queued job"),
    ("redis-eviction-storm", "Redis eviction storm", "cache", "redis memory eviction cache hit rate session"),
    ("elasticsearch-cluster-red", "Elasticsearch cluster red", "search", "elasticsearch shard unassigned cluster red"),
    ("graphql-n-plus-one", "GraphQL N+1 latency", "api", "graphql N+1 resolver latency timeout"),
    ("mobile-push-delivery", "Mobile push delivery failures", "mobile", "APNs FCM push notification delivery failure"),
    ("webhook-partner-retries", "Partner webhook retry storm", "integrations", "webhook partner retry DLQ signature"),
    ("dns-resolution-slow", "DNS resolution slow", "networking", "DNS resolver latency CoreDNS NXDOMAIN"),
    ("tls-cert-expiry", "TLS certificate expiry", "networking", "TLS certificate expiry handshake alert"),
    ("waf-false-positive", "WAF false positive blocks", "security", "WAF rule false positive 403 checkout"),
    ("rate-limit-throttle", "Rate limit throttle spike", "api-gateway", "rate limit 429 throttle token bucket"),
    ("feature-flag-eval-error", "Feature flag eval errors", "platform", "feature flag launchdarkly eval error default"),
    ("snowflake-warehouse-queue", "Snowflake warehouse queue", "data-warehouse", "snowflake warehouse queue credit billing"),
    ("airflow-dag-failure", "Airflow DAG failure", "etl", "airflow DAG task failure sensor timeout"),
    ("prometheus-cardinality", "Prometheus cardinality explosion", "observability", "prometheus cardinality high churn metrics"),
    ("log-ingestion-drop", "Log ingestion drops", "observability", "log ingestion drop fluentd buffer Loki"),
    ("ml-model-serving-timeout", "ML model serving timeout", "ml", "model serving inference timeout GPU batch"),
    ("s3-upload-failures", "S3 upload failures", "storage", "S3 upload 503 multipart timeout object storage"),
    ("iam-role-assumption", "IAM role assumption failures", "security", "IAM STS assume role cross-account denied"),
    ("cicd-runner-disk-full", "CI runner disk full", "cicd", "CI runner disk full pipeline artifact"),
    ("kubernetes-image-pull", "Image pull backoff", "kubernetes", "ImagePullBackOff registry rate limit"),
    ("hpa-scaling-flap", "HPA scaling flap", "kubernetes", "HPA scale flapping cooldown metrics"),
    ("payment-processor-decline", "Payment processor decline spike", "payments", "payment processor decline rate authorization"),
    ("chargeback-webhook-miss", "Chargeback webhook miss", "payments", "chargeback webhook missed settlement"),
    ("email-bounce-spike", "Email bounce spike", "email", "SES bounce complaint suppression list"),
    ("compliance-audit-export", "Compliance audit export gap", "compliance", "audit log export retention SOC2 gap"),
    ("partner-api-sla-breach", "Partner API SLA breach", "integrations", "partner API latency SLA breach B2B"),
    ("vault-secrets-mount", "Vault secrets mount failure", "security", "vault secrets mount lease renewal"),
    ("terraform-state-lock", "Terraform state lock", "cicd", "terraform state lock DynamoDB stuck apply"),
]

SEVERITIES = ["SEV-1", "SEV-2", "SEV-3", "SEV-4"]
STATUSES = ["open", "investigating", "mitigating", "monitoring"]
ASSIGNEES = [
    "ops-oncall",
    "payments-sre",
    "identity",
    "data-platform",
    "edge-sre",
    "data-sre",
    "secops",
    "finance-eng",
    "platform-sre",
    "ml-ops",
    "net-ops",
    "compliance",
]


def runbook_body(slug: str, title: str, category: str, keywords: str) -> str:
    return f"""# Runbook: {title}

## Purpose and scope

This runbook supports **{category}** incidents for Nexus production. It is indexed for RAG retrieval — chunk size and overlap in the lab change which sections appear in copilot context. Keywords: {keywords}.

Operators should cite this filename when following documented steps. Do not invent metrics or dashboards not listed here.

## When to use this runbook

- Paging alerts mention **{title.lower()}** or related `{slug.replace("-", " ")}` signals.
- Ticket category is **{category}** and customer impact is confirmed.
- Copilot retrieval should surface this doc over generic incident templates.

## Signals and thresholds

- Primary SLO burn or error-rate threshold exceeded for **15+ minutes**.
- Customer-facing symptoms correlate with **{category}** dashboards (not only synthetic probes).
- Secondary signals: elevated queue depth, retry storms, or dependency timeouts in the same window.
- Compare **canary vs stable** if a deploy occurred within the last 90 minutes.

Document baseline vs incident values in the ticket timeline before taking destructive action.

## First five minutes

1. Acknowledge the page and assign an incident commander if **SEV-1/SEV-2**.
2. Confirm **region, environment, and blast radius** (single tenant vs global).
3. Check **last deploy** and feature-flag changes tied to **{category}**.
4. Open the **service dashboard** and note the top three anomalies (latency, errors, saturation).
5. Start a **customer impact** thread if external SLAs apply.
6. If retrieval surfaced this runbook, verify citations match **{slug}.md** before executing rare steps.

## Investigation guide

### Data to collect

- Trace IDs, request IDs, or correlation IDs from the last 20 minutes.
- Logs filtered by service name and `error` level — avoid full-text dump into chat; summarize counts.
- Dependency graph: upstream callers and downstream failures for **{category}**.

### Common root causes

- Recent configuration push without canary bake.
- Capacity saturation after traffic spike or marketing event.
- Credential, certificate, or token expiry in the **{category}** path.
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

Escalate to the **{category}** on-call secondary if mitigation is not visible within **30 minutes** for SEV-2 or **15 minutes** for SEV-1. Include: impact summary, graphs, deploy IDs, and which runbook sections were executed.

## Verification and recovery

- Confirm error rate and latency returned to baseline for **30+ minutes**.
- Watch error-budget recovery and downstream queues draining.
- Schedule post-incident review; add a golden retrieval query to evals if copilot missed this runbook.

## Indexing note (Foundation lab)

Longer sections exist so **fine** chunk presets produce many vectors per file, while **coarse** presets merge multiple headings. After editing this file, run **Reindex runbooks** in the lab UI.
"""


def build_tickets() -> list[dict]:
    tickets: list[dict] = []
    base = 1042
    for i, (slug, title, category, keywords) in enumerate(RUNBOOK_CATALOG):
        inc_id = f"INC-{base + i}"
        sev = SEVERITIES[i % len(SEVERITIES)]
        if i % 11 == 0:
            sev = "SEV-1"
        tickets.append(
            {
                "id": inc_id,
                "kind": "incident",
                "category": category,
                "runbook": f"{slug}.md",
                "title": title.lower() if i % 3 else title,
                "severity": sev,
                "status": STATUSES[i % len(STATUSES)],
                "assignee": ASSIGNEES[i % len(ASSIGNEES)],
                "summary": (
                    f"{category} incident matching runbook {slug}.md — "
                    f"{keywords.split()[0]} elevated; operators should retrieve grounded steps. "
                    f"Ticket {inc_id} for RAG demo."
                ),
            }
        )
    # Three change tickets
    for j, (slug, title, category, _) in enumerate(RUNBOOK_CATALOG[:3]):
        tickets.append(
            {
                "id": f"CHG-{2001 + j}",
                "kind": "change",
                "category": category,
                "runbook": f"{slug}.md",
                "title": f"planned rollout: {title.lower()}",
                "severity": "LOW",
                "status": "scheduled",
                "assignee": ASSIGNEES[j],
                "summary": f"Scheduled change with rollback plan; monitor {category} SLO during bake.",
            }
        )
    return tickets


def main() -> None:
    RUNBOOKS.mkdir(parents=True, exist_ok=True)
    for slug, title, category, keywords in RUNBOOK_CATALOG:
        path = RUNBOOKS / f"{slug}.md"
        path.write_text(runbook_body(slug, title, category, keywords), encoding="utf-8")
        print(f"wrote {path.name}")

    tickets = build_tickets()
    (ROOT / "tickets.json").write_text(json.dumps(tickets, indent=2) + "\n", encoding="utf-8")
    print(f"wrote tickets.json ({len(tickets)} tickets, {sum(1 for t in tickets if t['kind']=='incident')} incidents)")


if __name__ == "__main__":
    main()