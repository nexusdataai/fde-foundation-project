# Chapter 5 — demo checklist

With `./backend/start-backend.sh` and `./frontend/start-frontend.sh` (API :8100, Vite :5174):

1. `GET /health` — `chapter` is `5`, `git_ref` matches `chapter-5`.
2. INC-1042 — RAG citation (`api-gateway-5xx.md`) with agent off or on.
3. INC-1048 — agent on; tool trace includes `get_process_info`.
4. Injection prompt — blocked with guardrail error in the stream.
5. **Run evals** — percent score on the right rail; `/v1/traces` shows `eval_suite`.
6. Optional: `./deploy/deploy.sh` for in-cluster API + UI.