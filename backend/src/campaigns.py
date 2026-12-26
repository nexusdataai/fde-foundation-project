"""Incident campaigns — open the same incident pattern across business scopes (Foundation lab)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import store

# Where the incident is felt: product surfaces and channels (not Kubernetes clusters).
IMPACT_SCOPES = [
    {
        "scope_id": "checkout-web",
        "label": "Checkout web",
        "description": "Customer-facing checkout and cart APIs",
    },
    {
        "scope_id": "mobile-app",
        "label": "Mobile app",
        "description": "iOS / Android client traffic",
    },
    {
        "scope_id": "partner-integrations",
        "label": "Partner integrations",
        "description": "B2B webhooks and partner API SLAs",
    },
    {
        "scope_id": "admin-console",
        "label": "Admin console",
        "description": "Internal operator and support tools",
    },
    {
        "scope_id": "billing-reports",
        "label": "Billing & reports",
        "description": "Invoicing, exports, and finance dashboards",
    },
    {
        "scope_id": "global-auth",
        "label": "Global auth",
        "description": "SSO and session services across regions",
    },
]

TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "api_gateway_5xx",
        "label": "API gateway 5xx spike",
        "short_label": "API 5xx",
        "category": "api-gateway",
        "default_severity": "SEV-1",
        "runbook": "api-gateway-5xx.md",
        "assignee": "ops-oncall",
        "symptoms": "Support tickets and error budget burn; elevated 5xx on public APIs; status page may need an update.",
        "root_cause": "Bad release, upstream timeout, or capacity saturation on the edge tier.",
        "signal": "5xx rate · p99 latency · deploy timeline in ticketing summary",
        "resolution_steps": [
            "Correlate spike start with last production change.",
            "Stabilise traffic (throttle, failover) before deep RCA.",
            "Rollback or patch with change approval when correlated.",
            "Customer comms if SEV-1 duration exceeds policy.",
        ],
    },
    {
        "id": "payment_declines",
        "label": "Payment processor decline spike",
        "short_label": "Payment declines",
        "category": "payments",
        "default_severity": "SEV-1",
        "runbook": "payment-processor-decline.md",
        "assignee": "payments-sre",
        "symptoms": "Checkout success rate drops; processor decline codes climb in support queue.",
        "root_cause": "Processor outage, misconfigured merchant keys, or fraud rule mis-tuning.",
        "signal": "Decline rate · processor status · recent config change tickets",
        "resolution_steps": [
            "Verify processor health page and incident bridges.",
            "Fail over to secondary processor if available.",
            "Pause risky fraud rule rollouts.",
        ],
    },
    {
        "id": "sso_timeouts",
        "label": "SSO login timeouts",
        "short_label": "SSO timeouts",
        "category": "identity",
        "default_severity": "SEV-2",
        "runbook": "sso-timeouts.md",
        "assignee": "identity",
        "symptoms": "Users cannot sign in; helpdesk reports login loops and timeouts.",
        "root_cause": "IdP latency, certificate expiry, or session store exhaustion.",
        "signal": "Auth error codes · IdP latency · cert expiry dates",
        "resolution_steps": [
            "Check IdP status and certificate validity.",
            "Scale session store or relieve connection pressure.",
            "Post advisory on status page if widespread.",
        ],
    },
    {
        "id": "partner_sla_breach",
        "label": "Partner API SLA breach",
        "short_label": "Partner SLA",
        "category": "integrations",
        "default_severity": "SEV-2",
        "runbook": "partner-api-sla-breach.md",
        "assignee": "ops-oncall",
        "symptoms": "Partner escalation emails; webhook retry backlog; SLA timer in ticket.",
        "root_cause": "Downstream dependency slow or contract rate limits hit.",
        "signal": "Webhook failure rate · partner-visible error codes",
        "resolution_steps": [
            "Identify affected partner endpoints from ticket context.",
            "Communicate ETA to partner success.",
            "Replay or compensate failed webhooks after fix.",
        ],
    },
    {
        "id": "billing_export_delay",
        "label": "Billing export delay",
        "short_label": "Billing export",
        "category": "billing",
        "default_severity": "SEV-3",
        "runbook": "billing-export-delay.md",
        "assignee": "payments-sre",
        "symptoms": "Finance cannot close books; export jobs stuck in queued state.",
        "root_cause": "Warehouse lock, job scheduler backlog, or bad query plan.",
        "signal": "Job age · export row counts · finance bridge notes",
        "resolution_steps": [
            "Unblock scheduler or re-run export with smaller window.",
            "Notify finance of revised ETA.",
        ],
    },
    {
        "id": "kafka_consumer_lag",
        "label": "Event processing backlog",
        "short_label": "Event backlog",
        "category": "streaming",
        "default_severity": "SEV-3",
        "runbook": "kafka-consumer-lag.md",
        "assignee": "ops-oncall",
        "symptoms": "Downstream features stale; order status updates delayed in product UI.",
        "root_cause": "Consumer throughput below publish rate or poison messages.",
        "signal": "Consumer lag · error rate on event handlers",
        "resolution_steps": [
            "Scale consumers within safe limits.",
            "Quarantine poison payloads.",
            "Replay after fix with approval.",
        ],
    },
    {
        "id": "api_key_leak",
        "label": "Suspected API key leak",
        "short_label": "Key leak",
        "category": "security",
        "default_severity": "SEV-1",
        "runbook": "security-api-key-leak.md",
        "assignee": "ops-oncall",
        "symptoms": "Abnormal API usage pattern; security scanner or customer report in ticket.",
        "root_cause": "Exposed credential in repo, logs, or shared channel.",
        "signal": "Anomaly alerts · key rotation audit",
        "resolution_steps": [
            "Revoke and rotate affected keys.",
            "Scope blast radius per access logs.",
            "Mandatory approval before prod secret changes.",
        ],
    },
    {
        "id": "postgres_pool_exhausted",
        "label": "Database connection saturation",
        "short_label": "DB connections",
        "category": "database",
        "default_severity": "SEV-2",
        "runbook": "postgres-connection-pool.md",
        "assignee": "payments-sre",
        "symptoms": "API errors 'too many connections'; checkout and billing screens fail intermittently.",
        "root_cause": "Pool mis-sizing, connection leak, or traffic spike.",
        "signal": "Active connections · pool wait time in observability summary",
        "resolution_steps": [
            "Drain idle sessions safely.",
            "Temporary pool bump with DBA approval.",
            "Ship leak fix behind change request.",
        ],
    },
    {
        "id": "worker_job_failures",
        "label": "Background job failure loop",
        "short_label": "Job failures",
        "category": "platform",
        "default_severity": "SEV-2",
        "runbook": "oomkill-worker.md",
        "assignee": "ops-oncall",
        "symptoms": "Retry queue depth high; emails/invoices not sent; on-call paged for job DLQ.",
        "root_cause": "Memory pressure on workers, bad payload, or dependency timeout.",
        "signal": "DLQ depth · job failure reason in ticket summary",
        "resolution_steps": [
            "Pause toxic job types.",
            "Scale workers or raise limits with approval.",
            "Replay DLQ after root fix.",
        ],
    },
    {
        "id": "cdn_stale_assets",
        "label": "CDN serving stale assets",
        "short_label": "CDN stale",
        "category": "cdn",
        "default_severity": "SEV-3",
        "runbook": "cdn-cache-stale.md",
        "assignee": "ops-oncall",
        "symptoms": "Customers see old UI; support macros reference broken checkout button.",
        "root_cause": "Cache TTL mismatch or incomplete purge after deploy.",
        "signal": "Cache hit ratio · deploy time vs report time",
        "resolution_steps": [
            "Purge affected paths.",
            "Validate fix in incognito / mobile.",
        ],
    },
    {
        "id": "rate_limit_customer",
        "label": "Customer rate-limit storm",
        "short_label": "Rate limits",
        "category": "api",
        "default_severity": "SEV-3",
        "runbook": "rate-limit-throttle.md",
        "assignee": "ops-oncall",
        "symptoms": "429 responses in client logs; integration partners throttled.",
        "root_cause": "Aggressive client retry loop or mis-set throttle policy.",
        "signal": "429 rate · top offending client IDs",
        "resolution_steps": [
            "Adjust throttle with policy owner.",
            "Contact top integrators.",
        ],
    },
    {
        "id": "chargeback_webhook_miss",
        "label": "Chargeback webhook gaps",
        "short_label": "Chargeback webhooks",
        "category": "payments",
        "default_severity": "SEV-2",
        "runbook": "chargeback-webhook-miss.md",
        "assignee": "payments-sre",
        "symptoms": "Finance reconciliation gaps; dispute cases missing in internal tool.",
        "root_cause": "Webhook endpoint down or signature validation failures.",
        "signal": "Missed webhook count · endpoint 5xx",
        "resolution_steps": [
            "Restore endpoint and replay missed events.",
            "Reconcile with finance.",
        ],
    },
]

_SEV_MAP = {
    "SEV-1": "SEV-1",
    "SEV-2": "SEV-2",
    "SEV-3": "SEV-3",
    "SEV-4": "SEV-4",
    "sev1": "SEV-1",
    "sev2": "SEV-2",
    "sev3": "SEV-3",
    "sev4": "SEV-4",
}


def list_templates() -> list[dict[str, Any]]:
    return TEMPLATES


def list_impact_scopes() -> list[dict[str, Any]]:
    return IMPACT_SCOPES


def list_clusters() -> list[dict[str, Any]]:
    """Deprecated alias — scopes for legacy clients expecting cluster_id."""
    return [
        {
            "cluster_id": s["scope_id"],
            "scope_id": s["scope_id"],
            "label": s["label"],
            "description": s.get("description", ""),
            "region": "",
        }
        for s in IMPACT_SCOPES
    ]


def template_by_id(template_id: str) -> dict[str, Any] | None:
    return next((t for t in TEMPLATES if t["id"] == template_id), None)


def list_campaigns() -> list[dict[str, Any]]:
    return store.list_campaigns()


def get_campaign(campaign_id: str) -> dict[str, Any] | None:
    return store.get_campaign(campaign_id)


def _normalize_severity(raw: str | None, template: dict[str, Any]) -> str:
    if raw:
        return _SEV_MAP.get(raw, raw.upper())
    return str(template.get("default_severity", "SEV-3")).upper()


def _severity_needs_approval(sev: str) -> bool:
    return sev in ("SEV-1", "SEV-2")


def _scope_label(scope_id: str) -> str:
    return next((s["label"] for s in IMPACT_SCOPES if s["scope_id"] == scope_id), scope_id)


def create_campaign(
    *,
    template_id: str,
    title: str,
    scope_ids: list[str] | None = None,
    cluster_ids: list[str] | None = None,
    severity: str | None = None,
    summary: str = "",
    dry_run: bool = False,
    create_approvals: bool = True,
) -> dict[str, Any]:
    template = template_by_id(template_id)
    if not template:
        return {"error": f"unknown template {template_id}"}
    known = {s["scope_id"] for s in IMPACT_SCOPES}
    requested = scope_ids or cluster_ids or []
    scopes = [s for s in requested if s in known]
    if not scopes:
        scopes = [IMPACT_SCOPES[0]["scope_id"], IMPACT_SCOPES[1]["scope_id"]]

    sev = _normalize_severity(severity, template)
    would_create: list[dict[str, Any]] = []
    for scope_id in scopes:
        scope_name = _scope_label(scope_id)
        would_create.append(
            {
                "scope_id": scope_id,
                "cluster_id": scope_id,
                "title": f"{template['short_label']} — {scope_name}",
                "severity": sev,
                "category": template["category"],
                "runbook": template.get("runbook"),
                "assignee": template.get("assignee", "ops-oncall"),
            }
        )

    if dry_run:
        return {"dry_run": True, "would_create": would_create, "count": len(would_create)}

    now = datetime.now(timezone.utc).isoformat()
    campaign = store.add_campaign(
        {
            "title": title.strip() or f"{template['short_label']} incident campaign",
            "template_id": template_id,
            "severity": sev,
            "scope_ids": scopes,
            "cluster_ids": scopes,
            "created_at": now,
            "summary": summary.strip(),
        }
    )
    ticket_ids: list[str] = []
    approval_ids: list[str] = []
    extra = summary.strip() or template.get("symptoms", "")
    for row in would_create:
        scope_id = row["scope_id"]
        scope_name = _scope_label(scope_id)
        ticket = store.add_ticket(
            {
                "kind": "incident",
                "title": row["title"],
                "severity": row["severity"],
                "status": "open",
                "assignee": row["assignee"],
                "category": row["category"],
                "runbook": row.get("runbook"),
                "impact_scope": scope_id,
                "campaign_id": campaign["id"],
                "source": "campaign",
                "summary": (
                    f"Incident campaign {campaign['id']} · scope: {scope_name}. {extra} "
                    f"Use Copilot with runbook {row.get('runbook', 'n/a')} when indexed."
                ),
            }
        )
        ticket_ids.append(ticket["id"])
        if create_approvals and _severity_needs_approval(row["severity"]):
            ap = store.add_approval(
                {
                    "ticket_id": ticket["id"],
                    "campaign_id": campaign["id"],
                    "title": f"Approve mitigation — {template['short_label']} ({scope_name})",
                    "summary": (
                        "Campaign opened linked incidents in the ticket queue. "
                        "Approve customer-impacting mitigation (rollback, config, comms) before execution."
                    ),
                    "severity": row["severity"],
                    "status": "pending",
                    "reasoning": (
                        f"{template['label']}: {template.get('root_cause', '')} "
                        f"Watch: {template.get('signal', '')}"
                    ),
                }
            )
            approval_ids.append(ap["id"])

    store.update_campaign(campaign["id"], {"ticket_ids": ticket_ids, "approval_ids": approval_ids})
    out = store.get_campaign(campaign["id"]) or campaign
    out["ticket_ids"] = ticket_ids
    out["approval_ids"] = approval_ids
    return out