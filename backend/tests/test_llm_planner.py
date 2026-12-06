"""LLM planner path with a mocked model response (no network calls)."""
from __future__ import annotations

import copy
import json

from app.agents import planner as planner_module
from app.config import settings
from tests.helpers import run_agent

BREAD_ID = "prd_016"  # შოთის პური (bakery), allowed by the demo policy


def _completion(*, tool_calls=None, content=None):
    message = {"role": "assistant", "content": content}
    if tool_calls:
        message["tool_calls"] = [
            {
                "id": call_id,
                "type": "function",
                "function": {"name": name, "arguments": json.dumps(args, ensure_ascii=False)},
            }
            for call_id, name, args in tool_calls
        ]
    return {"choices": [{"message": message}]}


def test_llm_plan_is_used_when_llm_is_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "https://mock.local/v1")
    monkeypatch.setattr(settings, "llm_api_key", "test-key")
    monkeypatch.setattr(settings, "llm_model", "mock-model")
    assert settings.llm_configured

    responses = [
        _completion(
            tool_calls=[
                (
                    "call_search",
                    "search_products",
                    {"query": "შოთის პური", "limit": 3},
                )
            ]
        ),
        _completion(
            tool_calls=[
                (
                    "call_submit",
                    "submit_plan",
                    {
                        "items": [{"product_id": BREAD_ID, "quantity": 2}],
                        "one_merchant": True,
                        "explanation_ka": "ოჯახს სჭირდება პური — ავირჩიე 2 ცალი.",
                    },
                )
            ]
        ),
    ]
    received_calls: list[dict] = []

    def fake_chat_completion(messages, tools=None):
        received_calls.append({"messages": copy.deepcopy(messages), "tools": copy.deepcopy(tools)})
        return responses.pop(0)

    monkeypatch.setattr(planner_module, "chat_completion", fake_chat_completion)

    run = run_agent(client, "მინდა შოთის პური")

    # The LLM path really ran and the backend recorded which model proposed the plan.
    assert run["planner"] == "llm"
    assert run["llm_model"] == "mock-model"
    assert "LLM planner used: mock-model" in run["result"]["notes"]
    assert not responses

    # The prompt carries the facts the model must respect.
    prompt = json.loads(received_calls[0]["messages"][-1]["content"])
    assert prompt["request"] == "მინდა შოთის პური"
    assert "bakery" in prompt["allowed_categories"]
    assert isinstance(prompt["budget_state"]["week_remaining"], float)
    assert isinstance(prompt["category_limits"]["household"]["remaining"], float)
    tool_names = {spec["function"]["name"] for spec in received_calls[0]["tools"]}
    assert "submit_plan" in tool_names
    assert not tool_names & {"create_order", "cancel_order", "request_refund"}

    # The proposed product survived backend validation and reached the basket.
    basket = run["basket"]
    assert basket["items"]
    assert {item["product_id"] for item in basket["items"]} == {BREAD_ID}
    assert sum(item["quantity"] for item in basket["items"]) == 2
    assert run["status"] in {"completed", "awaiting_approval"}
    assert not run["error"]
