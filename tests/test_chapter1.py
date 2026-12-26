"""Chapter 1 acceptance — run on tag chapter-1."""

from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_health_chapter_one(as_chapter):
    as_chapter(1)
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["chapter"] == 1
    assert body["orchestration"] == "direct-llm"


def test_chat_stream_no_citations(as_chapter):
    as_chapter(1)
    r = client.post(
        "/v1/chat",
        json={"ticket_id": "INC-1042", "message": "hello", "model": "claude", "compare": False, "use_agent": False},
    )
    assert r.status_code == 200
    assert "delta" in r.text or "[DONE]" in r.text


def test_ch1_prompt_template(as_chapter):
    as_chapter(1)
    r = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042"})
    body = r.json()
    assert r.status_code == 200
    keys = [s["key"] for s in body["structure"]]
    assert keys == ["role", "context", "domain_knowledge", "few_shot_examples", "behavior"]
    assert "SEV" in body["system"]
    assert "INC-1042" in body["user"]
    assert "defaults" in body
    assert "blocks" in body
    assert "INC-1042" in body["blocks"]["context"]
    assert body["sources"]["role"] == "repo"


def test_ch1_prompt_settings_includes_context(as_chapter):
    as_chapter(1)
    r = client.get("/v1/prompt/settings", params={"ticket_id": "INC-1042"})
    assert r.status_code == 200
    body = r.json()
    assert "SEV" in body["effective"]["context"]
    assert body["sources"]["context"] == "ticket"
    assert body["context_from_ticket"] == body["effective"]["context"]


def test_ch1_context_override(as_chapter, monkeypatch, tmp_path):
    as_chapter(1)
    monkeypatch.setenv("CH1_PROMPT_SETTINGS_PATH", str(tmp_path / "ch1-prompt.json"))
    custom = "Ticket: INC-9999\nSummary: Thin context for teaching."
    client.put("/v1/prompt/settings", json={"context": custom})
    tpl = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042"})
    assert custom in tpl.json()["user"]
    assert tpl.json()["sources"]["context"] == "override"


def test_ch1_save_keeps_ticket_context_on_put(as_chapter, monkeypatch, tmp_path):
    as_chapter(1)
    monkeypatch.setenv("CH1_PROMPT_SETTINGS_PATH", str(tmp_path / "ch1-prompt.json"))
    r = client.put(
        "/v1/prompt/settings",
        params={"ticket_id": "INC-1042"},
        json={"behavior": "Keep three checks."},
    )
    assert r.status_code == 200
    body = r.json()
    assert "INC-1042" in body["effective"]["context"]
    assert "Task context instruction" in body["effective"]["context"]


def test_ch1_prompt_settings_round_trip(as_chapter, monkeypatch, tmp_path):
    as_chapter(1)
    monkeypatch.setenv("CH1_PROMPT_SETTINGS_PATH", str(tmp_path / "ch1-prompt.json"))
    marker = "Always answer with exactly one word: pineapple."
    r = client.put("/v1/prompt/settings", json={"behavior": marker})
    assert r.status_code == 200
    assert r.json()["overrides"]["behavior"] == marker
    assert r.json()["sources"]["behavior"] == "override"

    tpl = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042"})
    assert marker in tpl.json()["system"]

    reset = client.post("/v1/prompt/settings/reset", json={})
    assert reset.status_code == 200
    assert reset.json()["sources"]["behavior"] == "repo"
    tpl2 = client.get("/v1/prompt/template", params={"ticket_id": "INC-1042"})
    assert marker not in tpl2.json()["system"]


def test_llm_settings_round_trip(as_chapter, monkeypatch, tmp_path):
    as_chapter(1)
    monkeypatch.setenv("LLM_SETTINGS_PATH", str(tmp_path / "llm-settings.json"))
    put = client.put(
        "/v1/llm/settings",
        json={
            "anthropic_api_key": "sk-ant-test-key-abcdef",
            "anthropic_model": "claude-3-5-sonnet-latest",
        },
    )
    assert put.status_code == 200
    body = put.json()
    assert body["anthropic"]["configured"] is True
    assert body["models"][0]["live"] is True
    get = client.get("/v1/llm/settings")
    assert "sk-…" in get.json()["anthropic"]["masked_key"] or get.json()["anthropic"]["masked_key"]

    reset = client.post("/v1/llm/settings/reset")
    assert reset.status_code == 200
    assert reset.json()["anthropic"]["configured"] is False


def test_ch1_chat_uses_saved_system_prompt(as_chapter, monkeypatch, tmp_path):
    as_chapter(1)
    monkeypatch.setenv("CH1_PROMPT_SETTINGS_PATH", str(tmp_path / "ch1-prompt.json"))
    marker = "SYSTEM_MARKER_FOR_TEST_XYZZY"
    client.put("/v1/prompt/settings", json={"behavior": marker})
    seen: list[str] = []

    def fake_stream(model: str, prompt: str, system: str):
        seen.append(system)
        yield "chunk"

    monkeypatch.setattr("llm.stream_complete", fake_stream)
    r = client.post(
        "/v1/chat",
        json={"ticket_id": "INC-1042", "message": "hi", "model": "claude", "compare": False, "use_agent": False},
    )
    assert r.status_code == 200
    assert seen and marker in seen[0]


def test_workspace_search_incidents(as_chapter):
    as_chapter(1)
    r = client.get("/v1/search", params={"q": "INC-1042"})
    assert r.status_code == 200
    body = r.json()
    assert body["count"] > 0
    ids = [h["id"] for h in body["hits"]]
    assert "INC-1042" in ids