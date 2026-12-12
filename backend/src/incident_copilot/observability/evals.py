"""Chapter 4 — golden-ticket evals."""

from __future__ import annotations

import json
from pathlib import Path

from incident_copilot.agents.incident import run_incident


def _golden_path() -> Path:
    here = Path(__file__).resolve()
    return here.parents[4] / "evals" / "golden.json"


def run_suite(model: str = "claude") -> dict:
    path = _golden_path()
    cases = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    results = []
    passed = 0
    for case in cases:
        out = run_incident(case["ticket_id"], case["question"], model)
        answer = out["answer"].lower()
        must = [s.lower() for s in case.get("must_include", [])]
        must_not = [s.lower() for s in case.get("must_not_include", [])]
        hit = all(s in answer for s in must) and not any(s in answer for s in must_not)
        judge = "pass" if hit else "fail"
        if hit:
            passed += 1
        results.append(
            {
                "id": case["id"],
                "ticket_id": case["ticket_id"],
                "judge": judge,
                "must_include": case.get("must_include", []),
                "excerpt": out["answer"][:280],
            }
        )
    total = len(cases) or 1
    return {
        "passed": passed,
        "total": len(cases),
        "percent": round(100 * passed / total),
        "results": results,
    }