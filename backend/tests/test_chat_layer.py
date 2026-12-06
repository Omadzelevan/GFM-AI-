"""Conversational layer: small talk, clarifying questions and chat cart edits.

These tests pin the behaviour added on top of the planner: a greeting must not
create a basket, an incomplete shopping request must ask clarifying questions
instead of guessing, and cart commands typed in the chat must edit the open
basket. The valid weekly message must keep running the full shopping flow.
"""
from __future__ import annotations

from tests.helpers import WEEKLY_MESSAGE, run_agent

MILK_ID = "prd_002"


def _item(basket: dict, product_id: str) -> dict | None:
    for item in basket.get("items", []):
        if item.get("product_id") == product_id:
            return item
    return None


def test_greeting_returns_chat_without_basket(client) -> None:
    run = run_agent(client, "გამარჯობა")

    assert run["status"] == "chat"
    assert run["basket_id"] is None
    assert "basket" not in run
    chat = run["result"]["chat"]
    assert chat["kind"] == "greeting"
    assert chat["reply_ka"]
    assert chat["questions"] == []


def test_incomplete_shopping_asks_clarifying_questions(client) -> None:
    run = run_agent(client, "მინდა შოპინგი")

    assert run["status"] == "needs_info"
    assert run["basket_id"] is None
    assert "basket" not in run
    chat = run["result"]["chat"]
    assert chat["kind"] == "clarify"
    assert chat["questions"]


def test_valid_weekly_message_still_builds_basket(client) -> None:
    run = run_agent(client, WEEKLY_MESSAGE)

    assert run["basket_id"]
    assert run["basket"]["items"]
    assert run["status"] in ("awaiting_approval", "completed")


def test_chat_cart_add_and_remove_updates_active_basket(client) -> None:
    run = run_agent(client, WEEKLY_MESSAGE)
    basket_id = run["basket"]["id"]
    before_total = run["basket"]["total"]
    before_milk = _item(run["basket"], MILK_ID)
    before_qty = before_milk["quantity"] if before_milk else 0

    added = run_agent(client, "დაამატე რძე", basket_id=basket_id)
    assert added["result"]["chat"]["kind"] == "cart"
    assert added["basket"]["id"] == basket_id
    after_milk = _item(added["basket"], MILK_ID)
    assert after_milk is not None
    assert after_milk["quantity"] > before_qty
    assert added["basket"]["total"] >= before_total

    removed = run_agent(client, "წაშალე რძე", basket_id=basket_id)
    assert removed["result"]["chat"]["kind"] == "cart"
    assert removed["basket"]["id"] == basket_id
    assert _item(removed["basket"], MILK_ID) is None


def test_cart_command_without_active_basket_is_reported(client) -> None:
    run = run_agent(client, "დაამატე რძე")

    assert run["status"] == "chat"
    assert run["basket_id"] is None
    assert run["result"]["chat"]["kind"] == "cart"
    assert run["result"]["chat"]["reply_ka"]
