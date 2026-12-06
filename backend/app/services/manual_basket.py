"""User-built baskets (visual catalog -> cart -> checkout).

Prices are ALWAYS recomputed from the catalog. The request only carries
product/merchant/quantity identifiers, so a tampered client cannot invent a
price, a discount or a total.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Basket, BasketItem, Merchant, MerchantProduct, Order, PaymentMandate, Product
from .common import D, money
from .family import get_policy
from .optimizer import _totals, save_basket

MAX_QTY_PER_LINE = 10
MAX_LINES = 40
# A basket may only change while nothing has been paid for it yet.
LOCKED_ORDER_STATUSES = ("completed", "processing", "authorized", "unknown")
OPEN_ORDER_STATUSES = ("awaiting_approval", "draft")


class BasketValidationError(Exception):
    def __init__(self, code: str, message_ka: str) -> None:
        super().__init__(message_ka)
        self.code = code
        self.message_ka = message_ka


def _validate_selection(
    db: Session,
    policy: Any,
    product: Product,
    merchant: Merchant,
    qty: int,
) -> tuple[MerchantProduct, Decimal, Decimal]:
    """Validate a product/merchant/quantity line and price it from the catalog."""
    allowed = set(policy.allowed_categories or [])
    if not (1 <= qty <= MAX_QTY_PER_LINE):
        raise BasketValidationError(
            "invalid_quantity",
            f"„{product.name_ka}“-ის რაოდენობა უნდა იყოს 1-დან {MAX_QTY_PER_LINE}-მდე.",
        )
    if product.prescription_only:
        raise BasketValidationError(
            "prescription_blocked", f"„{product.name_ka}“ რეცეპტით გასაცემია და ავტომატურად არ იყიდება."
        )
    if product.category == "pharmacy" and not product.is_otc:
        raise BasketValidationError(
            "pharmacy_otc_only", f"აფთიაქში დასაშვებია მხოლოდ ურეცეპტო პროდუქტი („{product.name_ka}“)."
        )
    if product.category == "pharmacy" and qty > 2:
        raise BasketValidationError(
            "pharmacy_quantity", "აფთიაქის პროდუქტის რაოდენობა არ უნდა აღემატებოდეს 2-ს."
        )
    if product.category not in allowed:
        raise BasketValidationError(
            "category_not_allowed", f"კატეგორია „{product.category}“ ოჯახის პოლიტიკით დაშვებული არ არის."
        )
    if merchant.verification_status != "verified":
        raise BasketValidationError(
            "merchant_not_verified", f"მაღაზია „{merchant.name}“ ვერიფიცირებული არ არის."
        )
    if not merchant.available:
        raise BasketValidationError(
            "merchant_unavailable", f"მაღაზია „{merchant.name}“ დროებით მიუწვდომელია."
        )
    mp = db.scalar(
        select(MerchantProduct).where(
            MerchantProduct.merchant_id == merchant.id, MerchantProduct.product_id == product.id
        )
    )
    if not mp:
        raise BasketValidationError(
            "not_sold_here", f"„{product.name_ka}“ ამ მაღაზიაში არ იყიდება."
        )
    if mp.stock < qty:
        raise BasketValidationError(
            "insufficient_stock",
            f"„{product.name_ka}“-ის მარაგი არასაკმარისია (ხელმისაწვდომია {mp.stock}).",
        )
    unit_price = money(mp.price)
    return mp, unit_price, money(unit_price * qty)


def build_manual_basket(
    db: Session,
    *,
    family_id: str,
    items: list[dict[str, Any]],
    note: str = "",
) -> tuple[dict[str, Any], Any]:
    policy = get_policy(db, family_id)

    merged: dict[tuple[str, str], int] = {}
    for raw in items:
        pid = str(raw.get("product_id", "")).strip()
        mid = str(raw.get("merchant_id", "")).strip()
        try:
            qty = int(raw.get("quantity", 1))
        except (TypeError, ValueError):
            raise BasketValidationError("invalid_quantity", "რაოდენობა უნდა იყოს მთელი რიცხვი.")
        if not pid or not mid:
            raise BasketValidationError("invalid_item", "პროდუქტი ან მაღაზია მითითებული არ არის.")
        current = merged.get((pid, mid), 0)
        merged[(pid, mid)] = current + qty

    if not merged:
        raise BasketValidationError("empty_basket", "კალათა ცარიელია.")
    if len(merged) > MAX_LINES:
        raise BasketValidationError("too_many_lines", f"კალათაში მაქსიმუმ {MAX_LINES} სხვადასხვა პოზიციაა დასაშვები.")

    plan_items: list[dict[str, Any]] = []
    for (pid, mid), qty in merged.items():
        product = db.get(Product, pid)
        merchant = db.get(Merchant, mid)
        if not product:
            raise BasketValidationError("product_not_found", "პროდუქტი ვერ მოიძებნა.")
        if not merchant:
            raise BasketValidationError("merchant_not_found", "მაღაზია ვერ მოიძებნა.")
        mp, unit_price, line_total = _validate_selection(db, policy, product, merchant, qty)
        plan_items.append(
            {
                "product_id": product.id,
                "requested_product_id": product.id,
                "merchant_id": merchant.id,
                "name_ka": product.name_ka,
                "name_en": product.name_en,
                "category": product.category,
                "brand": product.brand,
                "size_label": product.size_label,
                "quantity": qty,
                "unit_price": unit_price,
                "quoted_price": unit_price,
                "line_total": line_total,
                "is_essential": bool(product.recurring_candidate),
                "preferred_brand": False,
                "reason_ka": "მომხმარებლის მიერ ხელით შერჩეული",
                "alternatives": [],
            }
        )

    totals = _totals(db, plan_items)
    explanation = (
        note.strip()
        or "მომხმარებლის მიერ ვიზუალური კატალოგიდან შეკრებული კალათა. "
        "ფასები და მიწოდება გადამოწმებულია კატალოგიდან."
    )
    plan = {
        "ok": True,
        "mode": "manual",
        "items": plan_items,
        "items_total": totals["items_total"],
        "delivery_total": totals["delivery_total"],
        "total": totals["total"],
        "merchant_ids": totals["merchant_ids"],
        "deliveries": totals["deliveries"],
        "baseline_total": totals["total"],
        "savings": Decimal("0"),
        "currency": "GEL",
        "explanation_ka": explanation,
    }
    basket = save_basket(db, family_id=family_id, plan=plan, run_id=None, status="proposed")
    db.commit()
    return plan, basket


def _ensure_editable(db: Session, basket: Basket) -> None:
    paid = db.scalar(
        select(Order).where(Order.basket_id == basket.id, Order.status.in_(LOCKED_ORDER_STATUSES)).limit(1)
    )
    if paid:
        raise BasketValidationError(
            "basket_locked", "ეს კალათა უკვე გადახდილია ან მუშავდება — პროდუქტების შეცვლა შეუძლებელია."
        )


def _recalculate(db: Session, basket: Basket) -> None:
    rows = list(db.scalars(select(BasketItem).where(BasketItem.basket_id == basket.id)))
    totals = _totals(db, [{"merchant_id": row.merchant_id, "line_total": D(row.line_total)} for row in rows])
    basket.merchant_ids = totals["merchant_ids"]
    basket.items_total = totals["items_total"]
    basket.delivery_total = totals["delivery_total"]
    basket.total = totals["total"]


def _cancel_open_orders(db: Session, basket: Basket) -> None:
    """A changed basket invalidates any order that was waiting for approval."""
    orders = list(db.scalars(select(Order).where(Order.basket_id == basket.id, Order.status.in_(OPEN_ORDER_STATUSES))))
    for order in orders:
        order.status = "cancelled"
        order.approval_status = "cancelled"
        order.failure_reason = "basket_edited"
        if order.mandate_id:
            mandate = db.get(PaymentMandate, order.mandate_id)
            if mandate:
                mandate.approval_status = "expired"


def edit_basket_item(
    db: Session,
    *,
    basket: Basket,
    item: BasketItem,
    quantity: int | None = None,
    product_id: str | None = None,
    merchant_id: str | None = None,
) -> Basket:
    """Change quantity or replace the product/merchant of one line."""
    _ensure_editable(db, basket)
    policy = get_policy(db, basket.family_id)

    target_pid = product_id or item.product_id
    target_mid = merchant_id or item.merchant_id
    product = db.get(Product, target_pid)
    merchant = db.get(Merchant, target_mid)
    if not product:
        raise BasketValidationError("product_not_found", "პროდუქტი ვერ მოიძებნა.")
    if not merchant:
        raise BasketValidationError("merchant_not_found", "მაღაზია ვერ მოიძებნა.")

    qty = int(quantity if quantity is not None else item.quantity)
    duplicate = db.scalar(
        select(BasketItem).where(
            BasketItem.basket_id == basket.id,
            BasketItem.product_id == target_pid,
            BasketItem.merchant_id == target_mid,
            BasketItem.id != item.id,
        )
    )
    total_qty = qty + (duplicate.quantity if duplicate else 0)
    _mp, unit_price, line_total = _validate_selection(db, policy, product, merchant, total_qty)

    if duplicate:
        duplicate.quantity = total_qty
        duplicate.unit_price = unit_price
        duplicate.quoted_price = unit_price
        duplicate.line_total = money(unit_price * total_qty)
        db.delete(item)
    else:
        item.product_id = product.id
        item.merchant_id = merchant.id
        item.name_ka = product.name_ka
        item.category = product.category
        item.quantity = qty
        item.unit_price = unit_price
        item.quoted_price = unit_price
        item.line_total = line_total

    db.flush()
    _cancel_open_orders(db, basket)
    _recalculate(db, basket)
    db.commit()
    return basket


def remove_basket_item(db: Session, *, basket: Basket, item: BasketItem) -> Basket:
    _ensure_editable(db, basket)
    db.delete(item)
    db.flush()
    _cancel_open_orders(db, basket)
    _recalculate(db, basket)
    db.commit()
    return basket


def find_basket_item(db: Session, *, basket: Basket, product_ids: list[str] | None = None) -> BasketItem | None:
    """Return the first basket line matching one of the given product ids."""
    if not product_ids:
        return None
    return db.scalar(
        select(BasketItem).where(
            BasketItem.basket_id == basket.id,
            BasketItem.product_id.in_(product_ids),
        )
    )


def add_basket_item(
    db: Session,
    *,
    basket: Basket,
    product_id: str,
    quantity: int = 1,
    merchant_id: str | None = None,
) -> tuple[Basket, str]:
    """Add a product to an existing basket (chat command "add X").

    Prices are recomputed from the catalog. The cheapest verified, in-stock
    merchant is chosen unless one is supplied. Returns the basket and the
    product name that was added.
    """
    _ensure_editable(db, basket)
    policy = get_policy(db, basket.family_id)

    product = db.get(Product, product_id)
    if not product:
        raise BasketValidationError("product_not_found", "პროდუქტი ვერ მოიძებნა.")

    qty = max(1, min(MAX_QTY_PER_LINE, int(quantity or 1)))
    existing = db.scalar(
        select(BasketItem).where(
            BasketItem.basket_id == basket.id,
            BasketItem.product_id == product_id,
        )
    )

    # Prefer the merchant already used for this product, otherwise the cheapest.
    if merchant_id:
        candidates = [merchant_id]
    elif existing is not None:
        candidates = [existing.merchant_id]
    else:
        rows = db.execute(
            select(MerchantProduct.merchant_id)
            .join(Merchant, Merchant.id == MerchantProduct.merchant_id)
            .where(
                MerchantProduct.product_id == product_id,
                MerchantProduct.stock > 0,
                Merchant.verification_status == "verified",
                Merchant.available.is_(True),
            )
            .order_by(MerchantProduct.price.asc())
        ).all()
        candidates = [row[0] for row in rows]

    if not candidates:
        raise BasketValidationError(
            "no_offers",
            f"„{product.name_ka}“ ვერიფიცირებულ მაღაზიებში მიუწვდომელია.",
        )

    chosen = None
    target_qty = qty + (existing.quantity if existing is not None else 0)
    last_error: BasketValidationError | None = None
    for mid in candidates:
        merchant = db.get(Merchant, mid)
        if not merchant:
            continue
        try:
            _validate_selection(db, policy, product, merchant, target_qty)
            chosen = merchant
            break
        except BasketValidationError as exc:
            last_error = exc
    if chosen is None:
        raise last_error or BasketValidationError("not_sellable", "პროდუქტი ვერ დაემატა.")

    _mp, unit_price, line_total = _validate_selection(db, policy, product, chosen, target_qty)
    if existing is not None:
        existing.quantity = target_qty
        existing.merchant_id = chosen.id
        existing.unit_price = unit_price
        existing.quoted_price = unit_price
        existing.line_total = money(unit_price * target_qty)
    else:
        db.add(
            BasketItem(
                basket_id=basket.id,
                product_id=product.id,
                merchant_id=chosen.id,
                name_ka=product.name_ka,
                category=product.category,
                quantity=qty,
                unit_price=unit_price,
                quoted_price=unit_price,
                line_total=line_total,
                is_essential=bool(product.recurring_candidate),
                reason_ka="ჩატიდან დამატებული",
            )
        )
    db.flush()
    _cancel_open_orders(db, basket)
    _recalculate(db, basket)
    db.commit()
    return basket, product.name_ka


def remove_basket_items(
    db: Session,
    *,
    basket: Basket,
    product_ids: list[str] | None = None,
    name_query: str | None = None,
) -> tuple[Basket, list[str]]:
    """Remove one or more lines matching product ids or a name substring."""
    _ensure_editable(db, basket)
    rows = list(db.scalars(select(BasketItem).where(BasketItem.basket_id == basket.id)))
    removed: list[str] = []
    query = (name_query or "").strip().lower()
    for item in rows:
        matches = False
        if product_ids and item.product_id in product_ids:
            matches = True
        if query and query in item.name_ka.lower():
            matches = True
        if matches:
            removed.append(item.name_ka)
            db.delete(item)
    if not removed:
        raise BasketValidationError(
            "item_not_found", "კალათაში ვერ ვიპოვე მითითებული პროდუქტი."
        )
    db.flush()
    _cancel_open_orders(db, basket)
    _recalculate(db, basket)
    db.commit()
    return basket, removed


def clear_basket(db: Session, *, basket: Basket) -> Basket:
    """Remove every line from the basket (chat command "clear cart")."""
    _ensure_editable(db, basket)
    for item in list(db.scalars(select(BasketItem).where(BasketItem.basket_id == basket.id))):
        db.delete(item)
    db.flush()
    _cancel_open_orders(db, basket)
    _recalculate(db, basket)
    db.commit()
    return basket


def basket_items_for_firewall(db: Session, basket) -> list[dict[str, Any]]:
    from ..models import BasketItem

    rows = list(db.scalars(select(BasketItem).where(BasketItem.basket_id == basket.id)))
    return [
        {
            "product_id": item.product_id,
            "merchant_id": item.merchant_id,
            "name_ka": item.name_ka,
            "category": item.category,
            "quantity": item.quantity,
            "unit_price": D(item.unit_price),
            "quoted_price": D(item.quoted_price),
            "line_total": D(item.line_total),
            "is_essential": item.is_essential,
        }
        for item in rows
    ]
