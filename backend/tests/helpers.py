"""Shared test helpers (no fixtures, no app import side effects)."""
from __future__ import annotations

from fastapi.testclient import TestClient

WEEKLY_MESSAGE = "ოჯახის ყოველკვირეული შესყიდვა - ბიუჯეტი 250 ლარი"


def run_agent(
    client: TestClient,
    message: str = WEEKLY_MESSAGE,
    *,
    basket_id: str | None = None,
    history: list[dict] | None = None,
) -> dict:
    body: dict = {"message": message}
    if basket_id is not None:
        body["basket_id"] = basket_id
    if history is not None:
        body["history"] = history
    response = client.post("/api/agent/runs", json=body)
    assert response.status_code == 200, response.text
    return response.json()["run"]


def approve(client: TestClient, run: dict, basket_id: str | None = None, total: float | None = None) -> dict:
    basket = run["basket"]
    response = client.post(
        f"/api/orders/{run['order_id']}/approve",
        json={
            "expected_total": total if total is not None else basket["total"],
            "basket_id": basket_id or basket["id"],
        },
    )
    assert response.status_code == 200, response.text
    return response.json()
