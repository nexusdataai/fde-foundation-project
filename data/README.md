# Lab corpus (tickets + runbooks)

| Asset | Count | Regenerate |
|-------|------:|------------|
| Runbooks (`runbooks/*.md`) | 35 | `python data/generate_corpus.py` |
| Tickets (`tickets.json`) | 38 (35 incidents, 3 changes) | same script |

The API loads tickets from `tickets.json` at startup. Runbooks are indexed on API startup and via **Reindex** in the UI.

Each runbook includes purpose, signals, first-five-minutes, investigation, resolution, escalation, and an **indexing note** so chunk-size labs have enough text to split.

After editing the corpus, re-run the generator or edit files manually, then **Reindex runbooks** in Chapter 2+.