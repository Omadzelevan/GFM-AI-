"""Conversational layer for GFM AI.

This module separates a free-form message into one of:

* ``greeting`` / ``thanks`` / ``ack`` / ``help`` — small talk, answered directly;
* ``cart`` — a command like "add milk" / "remove bread" that edits the open basket;
* ``shopping`` — a shopping request; if it is complete it is handed to the
  deterministic/LLM planner, otherwise the user is asked clarifying questions;
* ``unclear`` — nothing actionable.

Classification is ALWAYS deterministic so the behaviour is predictable and the
mocked-LLM planner tests keep working. The LLM (when configured) is used only to
draft the text of a free-chat reply; it never decides whether money moves and it
never invents products or prices.
"""
from __future__ import annotations

import re
from typing import Any

from ..agents.llm import LLMError, chat_completion, message_of
from ..config import settings
from .intent import KEYWORD_PRODUCTS, parse_budget

# --------------------------------------------------------------------------- #
# vocabularies
# --------------------------------------------------------------------------- #
GREETING_WORDS = [
    "გამარჯობა", "გამარჯობათ", "სალამი", "მოგესალმებით", "მოგესალმები",
    "ჰეი", "ჰაი", "hello", "hi", "hey",
]
THANKS_WORDS = ["მადლობა", "გმადლობ", "დიდი მადლობა", "thanks", "thank you", "thx"]
ACK_WORDS = ["ok", "okay", "okey", "კარგი", "კარგია", "კი", "გასაგებია", "კეთილი", "done", "სუპერ"]
HELP_PATTERNS = [
    "როგორ მუშაობ", "ვინ ხარ", "რა შეგიძლია", "რას აკეთებ", "რა ფუნქცი",
    "დახმარებ", "help", "what can you do", "who are you", "how do you work",
    "რით შემიძლია", "რით დაგეხმარო", "რა იცი",
]

# Words that indicate "this is about buying groceries", even without a budget.
SHOPPING_SIGNALS = [
    "შესყიდ", "შოპინგ", "კალათ", "პროდუქტ", "საკვებ", "სურსათ", "ვიყიდ", "იყიდე",
    "იყიდო", "მაღაზი", "შეუკვეთ", "შემირჩიე", "შემისრულე", "გამიკეთე", "აფთიაქ",
    "ჰიგიენ", "საყოფაცხოვრებ", "ვიტამინ", "დიაბეტ", "ალერგ", "ხანდაზმ",
]
# Conditions / categories that count as "content" even if no exact product matched.
CONTENT_WORDS = [
    "დიაბეტ", "ბავშვ", "ჰიგიენ", "ვიტამინ", "ალერგ", "ხანდაზმ", "აფთიაქ",
    "საყოფაცხოვრებ", "რძის", "პურ", "კვერცხ", "ხორც", "ბოსტნეულ", "ხილი",
]
HISTORY_REF_WORDS = [
    "ისტორ", "ჩვეულ", "ყოველკვირ", "კვირეულ", "რეგულარულ", "ჩემი კალათ",
    "ჩვეული შესყიდვ", "ბოლო შესყიდვ", "ისევ იგივე",
]
MONTH_WORDS = ["თვის", "თვიურ", "თვეში"]
WEEK_WORDS = ["კვირ", "კვირის", "კვირეულ"]

CART_ADD = ["დაამატ", "დამატ", "ჩაამატ", "add"]
CART_REMOVE = ["წაშალ", "ამოიღ", "მოშორ", "remove", "delete", "წაიშალ"]
CART_QTY = ["რაოდენობ", "quantity", "შეცვალე რაოდენობ", "დაუტოვე"]
CART_CLEAR = ["გაასუფთავ", "დაცარიელე", "კალათა გაასუფთავე", "clear cart", "ყველა წაშალ", "ყველაფერი წაშალ"]
CART_CHEAPER = ["გააიაფ", "კალათა იაფ", "cheaper cart", "make it cheaper", "ფასი შეამცირე"]

GEORGIAN_NUMBERS = {
    "ერთი": 1, "ორი": 2, "სამი": 3, "ოთხი": 4, "ხუთი": 5,
    "ექვსი": 6, "შვიდი": 7, "რვა": 8, "ცხრა": 9, "ათი": 10,
}

DETERMINISTIC_REPLIES = {
    "greeting": (
        "გამარჯობა! 👋 მე ვარ GFM AI-ს შოპინგ ასისტენტი. შემიძლია დაგეხმარო "
        "ოჯახის კვირეული კალათის დაგეგმვაში, ფასების შედარებაში და კალათის შეცვლაში. "
        "სცადეთ, მაგალითად: „ოჯახის ყოველკვირეული შესყიდვა — ბიუჯეტი 250 ლარი“."
    ),
    "thanks": "სიამოვნებით! 😊 თუ კიდევ რამე გჭირდებათ, დამიწერეთ.",
    "ack": "კარგი! ✅ თუ კიდევ რამე გჭირდებათ, მომწერეთ.",
    "help": (
        "მე შემიძლია: (1) კალათის დაგეგმვა ბიუჯეტით; (2) ფასების შედარება "
        "მაღაზიებში; (3) პროდუქტის დამატება/წაშლა ჩატიდან — მაგ., „დაამატე რძე“ "
        "ან „წაშალე პური“; (4) კალათის შეცვლა. სცადეთ: „მინდა რძე, პური და "
        "კვერცხი, ბიუჯეტი 100 ლარი“."
    ),
    "unclear": (
        "ვერ მივხვდი მოთხოვნას 🤔 დაწერეთ რა პროდუქტები გსურთ და რა ბიუჯეტით — "
        "მაგ., „მინდა რძე და პური, ბიუჯეტი 50 ლარი“. ან დაწერეთ „დახმარება“ "
        "რომ ნახოთ რით შემიძლია დაგეხმაროთ."
    ),
    "clarify": "დასაზუსტებლად მჭირდება შემდეგი:",
}

LLM_SYSTEM = (
    "შენ ხარ GFM AI (Georgian Family Manager AI) — ქართული ოჯახის შოპინგ ასისტენტი. "
    "უპასუხე მოკლედ, თბილად და მხოლოდ ქართულად (2-4 წინადადება). "
    "შენ არ გაქვს გადახდის, ბიუჯეტის ან ლიმიტის შეცვლის უფლება. "
    "თუ მომხმარებელს სურს შესყიდვა, სთხოვე დაწეროს პროდუქტები/კატეგორია და ბიუჯეტი. "
    "არასოდეს გამოიგონო ფასები, პროდუქტები ან მაღაზიები."
)


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _has_any(text: str, words: list[str]) -> bool:
    return any(w in text for w in words)


def match_products(text: str) -> list[str]:
    """Deterministically map a free-text message to catalog product ids."""
    lowered = text.lower()
    found: list[str] = []
    for keyword, product_id in KEYWORD_PRODUCTS.items():
        if keyword in lowered and product_id not in found:
            found.append(product_id)
    return found


def parse_quantity(text: str) -> int | None:
    match = re.search(r"(?<!\d)(\d{1,2})(?!\d)", text)
    if match:
        value = int(match.group(1))
        if 1 <= value <= 10:
            return value
    lowered = text.lower()
    for word, value in GEORGIAN_NUMBERS.items():
        if re.search(rf"(?<!\w){word}(?!\w)", lowered):
            return value
    return None


def _detect_cart_action(text: str) -> tuple[str | None, list[str], int | None]:
    lowered = text.lower()
    products = match_products(text)
    quantity = parse_quantity(text)
    if _has_any(lowered, CART_CLEAR):
        return "clear", products, quantity
    if _has_any(lowered, CART_CHEAPER):
        return "cheaper", products, quantity
    if _has_any(lowered, CART_ADD):
        return "add", products, quantity
    if _has_any(lowered, CART_REMOVE):
        return "remove", products, quantity
    if _has_any(lowered, CART_QTY):
        return "set_qty", products, quantity
    return None, products, quantity


def classify(text: str) -> dict[str, Any]:
    """Deterministically classify a message. No LLM, no side effects."""
    raw = text.strip()
    lowered = raw.lower()

    # 1) cart commands win over everything else
    action, products, quantity = _detect_cart_action(raw)
    if action:
        return {
            "kind": "cart",
            "cart_action": action,
            "products": products,
            "quantity": quantity,
            "clear": True,
            "missing": [],
        }

    has_products = bool(products)
    has_budget = parse_budget(raw) is not None
    has_condition = _has_any(lowered, CONTENT_WORDS)
    has_history_ref = _has_any(lowered, HISTORY_REF_WORDS)
    has_period = _has_any(lowered, MONTH_WORDS) or _has_any(lowered, WEEK_WORDS)
    has_signal = _has_any(lowered, SHOPPING_SIGNALS)

    # 2) help questions about the assistant itself
    is_help = _has_any(lowered, HELP_PATTERNS) and not (has_products or has_budget)
    if is_help:
        return {"kind": "help", "clear": True, "missing": [], "products": products, "quantity": quantity}

    # 3) shopping request
    shopping_evidence = has_products or has_budget or has_signal
    if shopping_evidence:
        clear = has_products or has_budget or has_history_ref or has_condition
        missing: list[str] = []
        if not (has_products or has_condition):
            missing.append("products")
        if not has_budget:
            missing.append("budget")
        if not has_period:
            missing.append("period")
        return {
            "kind": "shopping",
            "clear": bool(clear),
            "missing": [] if clear else missing,
            "products": products,
            "quantity": quantity,
            "budget": parse_budget(raw),
        }

    # 4) small talk
    if _has_any(lowered, GREETING_WORDS):
        return {"kind": "greeting", "clear": True, "missing": [], "products": products, "quantity": quantity}
    if _has_any(lowered, THANKS_WORDS):
        return {"kind": "thanks", "clear": True, "missing": [], "products": products, "quantity": quantity}
    if lowered in ACK_WORDS or (len(lowered) <= 12 and _has_any(lowered, ACK_WORDS)):
        return {"kind": "ack", "clear": True, "missing": [], "products": products, "quantity": quantity}

    return {"kind": "unclear", "clear": True, "missing": [], "products": products, "quantity": quantity}


def clarifying_questions(missing: list[str]) -> list[str]:
    questions: list[str] = []
    if "products" in missing:
        questions.append("რომელი პროდუქტები ან კატეგორია გსურთ? (მაგ., რძე, პური, კვერცხი)")
    if "budget" in missing:
        questions.append("რა ბიუჯეტი გაქვთ? (მაგ., 100 ₾ ან 250 ₾)")
    if "period" in missing:
        questions.append("ეს კვირეული თუ თვიური შესყიდვაა?")
    if not questions:
        questions.append("დაწერეთ რა პროდუქტები გსურთ და რა ბიუჯეტით.")
    return questions


def _llm_reply(kind: str, text: str, history: list[dict[str, Any]] | None) -> str | None:
    if not settings.llm_configured:
        return None
    messages: list[dict[str, Any]] = [{"role": "system", "content": LLM_SYSTEM}]
    for entry in (history or [])[-6:]:
        role = entry.get("role")
        content = entry.get("content")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": str(content)[:500]})
    messages.append({"role": "user", "content": text})
    try:
        data = chat_completion(messages)
        content = message_of(data).get("content")
        if isinstance(content, str) and content.strip():
            return content.strip()
    except LLMError:
        return None
    except Exception:
        return None
    return None


def free_chat_reply(kind: str, text: str, history: list[dict[str, Any]] | None = None) -> str:
    """LLM reply when configured, otherwise a deterministic Georgian reply."""
    reply = _llm_reply(kind, text, history)
    if reply:
        return reply
    return DETERMINISTIC_REPLIES.get(kind, DETERMINISTIC_REPLIES["unclear"])
