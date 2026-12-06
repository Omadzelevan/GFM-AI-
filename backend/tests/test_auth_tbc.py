"""Auth, TBC sandbox hub and subscription-plan coverage."""
from __future__ import annotations

import json

from fastapi.testclient import TestClient


def _register(client: TestClient) -> dict:
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "თეო ტესტაძე",
            "email": "teo@example.ge",
            "password": "secret123",
            "family_name": "ტესტაძეების ოჯახი",
            "city": "ქუთაისი",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_register_creates_family_and_session(client: TestClient) -> None:
    client.headers.pop("X-User-Id", None)
    data = _register(client)
    assert data["token"]
    assert data["family"]["role"] == "owner"
    assert data["family"]["name"] == "ტესტაძეების ოჯახი"

    auth = {"Authorization": f"Bearer {data['token']}"}
    me = client.get("/api/auth/me", headers=auth)
    assert me.status_code == 200, me.text
    assert me.json()["user"]["email"] == "teo@example.ge"

    dashboard = client.get("/api/dashboard", headers=auth)
    assert dashboard.status_code == 200
    assert dashboard.json()["family"]["name"] == "ტესტაძეების ოჯახი"

    duplicate = client.post(
        "/api/auth/register",
        json={"full_name": "სხვა", "email": "teo@example.ge", "password": "secret123"},
    )
    assert duplicate.status_code == 409


def test_login_and_logout(client: TestClient) -> None:
    client.headers.pop("X-User-Id", None)
    ok = client.post("/api/auth/login", json={"email": "nino@family.ge", "password": "demo1234"})
    assert ok.status_code == 200, ok.text
    token = ok.json()["token"]

    bad = client.post("/api/auth/login", json={"email": "nino@family.ge", "password": "wrong-password"})
    assert bad.status_code == 401

    auth = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/auth/me", headers=auth).status_code == 200
    assert client.post("/api/auth/logout", headers=auth).status_code == 200
    assert client.get("/api/auth/me", headers=auth).status_code == 401
    # A revoked token must not fall back to the demo user.
    assert client.get("/api/bootstrap", headers=auth).status_code == 401


def test_tbc_card_is_sandbox_and_masked(client: TestClient) -> None:
    overview = client.get("/api/tbc/overview")
    assert overview.status_code == 200, overview.text
    body = overview.json()
    assert body["tbc"]["mode"] == "sandbox"
    assert body["cards"]
    assert body["history"]["transactions"]

    added = client.post(
        "/api/tbc/cards",
        json={
            "holder_name": "Test Holder",
            "pan": "4242 4242 4242 4242",
            "expiry_month": 12,
            "expiry_year": 2030,
        },
    )
    assert added.status_code == 200, added.text
    card = added.json()["card"]
    assert card["last4"] == "4242"
    assert "4242 4242 4242 4242" not in str(added.json())
    assert card["sandbox"] is True

    bad = client.post(
        "/api/tbc/cards",
        json={"holder_name": "Bad", "pan": "abcd-efgh-ijkl", "expiry_month": 1, "expiry_year": 2030},
    )
    assert bad.status_code == 400


def test_tbc_requires_approver_for_cards(client: TestClient, as_user) -> None:
    as_user("usr_mariam")
    response = client.post(
        "/api/tbc/cards",
        json={"holder_name": "Mariam", "pan": "4242424242424242", "expiry_month": 12, "expiry_year": 2030},
    )
    assert response.status_code == 403


def test_shortfall_split(client: TestClient) -> None:
    response = client.get("/api/tbc/shortfall", params={"amount": 1600})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["shortfall"] == 100.0
    assert len(body["suggested_split"]) == 2
    assert body["sandbox"] is True


def test_plans_owner_only(client: TestClient, as_user) -> None:
    listing = client.get("/api/plans")
    assert listing.status_code == 200
    assert {p["id"] for p in listing.json()["plans"]} == {"free", "family", "family_plus"}

    changed = client.post("/api/plans/family_plus/subscribe")
    assert changed.status_code == 200, changed.text
    assert changed.json()["charged"] is False
    assert changed.json()["subscription"]["plan_id"] == "family_plus"

    as_user("usr_mariam")
    denied = client.post("/api/plans/free/subscribe")
    assert denied.status_code == 403


def test_agent_stream_result_has_flat_run_payload(client: TestClient) -> None:
    events: list[dict] = []
    with client.stream(
        "POST",
        "/api/agent/runs/stream",
        json={"message": "ოჯახის ყოველკვირეული შესყიდვა 250 ლარამდე"},
    ) as response:
        assert response.status_code == 200
        for line in response.iter_lines():
            if line.startswith("data: "):
                events.append(json.loads(line[len("data: "):]))

    assert any(event["type"] == "step" for event in events)
    results = [event for event in events if event["type"] == "result"]
    assert results, events
    run = results[0]["run"]
    assert run["id"].startswith("run_")
    assert run["status"] in {"awaiting_approval", "completed", "failed"}
    # The frontend renders run.status directly, so the result must not be double-nested.
    assert "run" not in run


def test_payment_provider_selection_is_wired_and_fails_closed(client: TestClient) -> None:
    from tests.helpers import approve, run_agent, WEEKLY_MESSAGE

    run = run_agent(client, WEEKLY_MESSAGE)
    basket = run["basket"]

    # TBC is not configured in tests, so selecting it must fail closed and be
    # recorded as a TBC transaction attempt rather than silently using mock.
    approved = client.post(
        f"/api/orders/{run['order_id']}/approve",
        json={"expected_total": basket["total"], "basket_id": basket["id"], "provider": "tbc"},
    )
    assert approved.status_code == 200, approved.text
    execution = approved.json()["execution"]
    assert execution["ok"] is False
    assert execution["error"] == "provider_not_configured"

    order = client.get(f"/api/orders/{run['order_id']}").json()
    assert order["status"] == "failed"
    assert order["transactions"][0]["provider"] == "tbc"
