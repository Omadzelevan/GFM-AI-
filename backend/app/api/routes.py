from __future__ import annotations

import asyncio
import json
import queue
import re
import threading
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..agents.planner import Planner
from ..config import BACKEND_DIR, settings
from ..db import SessionLocal, engine, get_db
from ..merchants import catalog
from ..models import (
    AgentRun,
    AuditLog,
    Basket,
    BasketItem,
    DemoFlag,
    Family,
    FamilyMember,
    FamilyPolicy,
    FamilyPreference,
    FamilySubscription,
    Merchant,
    MoneyRequest,
    Notification,
    Order,
    OrderIssue,
    OrderItem,
    Product,
    RecurringPurchase,
    Refund,
    ShoppingHistory,
    TbcCard,
    Transaction,
    User,
    UserProfile,
    utcnow,
)
from ..payments.mock import build_callback_payload, sign_webhook
from ..payments.registry import provider_status
from ..payments.tbc import TBCPaymentProvider
from ..payments.webhooks import WebhookError, process_mock_webhook, process_tbc_callback
from ..recovery.engine import recover_payment_failure
from ..schemas import (
    AgentRequest,
    ApprovalRequest,
    BasketItemUpdate,
    DemoFlagUpdate,
    InjectionTest,
    IssueReport,
    LoginRequest,
    ManualBasketCreate,
    MoneyRequestCreate,
    MoneyRequestResolve,
    PaymentRequest,
    PolicyUpdate,
    ProfileUpdate,
    RefundRequest,
    RegisterRequest,
    RejectionRequest,
    TbcCardCreate,
)
from ..security import injection
from ..security.firewall import evaluate, rules_catalog
from ..services import audit, auth, demo, mandates, plans, postpurchase
from ..services.common import D, f, iso, jsonable, money
from ..services.dashboard import dashboard as dashboard_service
from ..services.family import (
    budget_state,
    category_spend,
    get_policy,
    get_preferences,
    members,
    policy_payload,
    recurring_with_products,
    update_policy,
)
from ..services.orders import (
    build_order,
    execute_order,
    order_brief_payloads,
    order_payload,
    refunds_payload,
    transaction_payload,
    verify_order_status,
)
from ..services.manual_basket import (
    BasketValidationError,
    basket_items_for_firewall,
    build_manual_basket,
    edit_basket_item,
    remove_basket_item,
)
from .deps import Identity, get_identity

router = APIRouter(prefix="/api")


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _order_of(db: Session, identity: Identity, order_id: str) -> Order:
    order = db.get(Order, order_id)
    if not order or order.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "order_not_found", "message_ka": "შეკვეთა ვერ მოიძებნა."})
    return order


def run_payload(db: Session, run: AgentRun, include_basket: bool = True) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "id": run.id,
        "status": run.status,
        "planner": run.planner,
        "llm_model": run.llm_model,
        "request_text": run.request_text,
        "steps": run.steps or [],
        "result": run.result or {},
        "basket_id": run.basket_id,
        "order_id": run.order_id,
        "error": run.error,
        "created_at": iso(run.created_at),
        "finished_at": iso(run.finished_at),
    }
    if include_basket and run.basket_id:
        basket = db.get(Basket, run.basket_id)
        if basket:
            payload["basket"] = basket_payload(db, basket)
    if run.order_id:
        order = db.get(Order, run.order_id)
        if order:
            payload["order"] = {
                "id": order.id,
                "status": order.status,
                "approval_status": order.approval_status,
                "approval_reasons": order.approval_reasons or [],
                "total": money(order.total),
                "recovery_count": order.recovery_count,
            }
    return jsonable(payload)


def basket_payload(db: Session, basket: Basket, include_alternatives: bool = False) -> dict[str, Any]:
    from ..services.optimizer import basket_payload as payload_fn

    return jsonable(payload_fn(db, basket, include_alternatives=include_alternatives))


def _merchant_names(db: Session, ids: list[str]) -> list[str]:
    if not ids:
        return []
    return list(db.scalars(select(Merchant.name).where(Merchant.id.in_(ids))))


# --------------------------------------------------------------------------- #
# authentication (local MVP; replaces the X-User-Id-only demo flow)
# --------------------------------------------------------------------------- #
DEFAULT_ALLOWED_CATEGORIES = [
    "dairy", "bakery", "eggs", "meat", "seafood", "produce", "pantry",
    "beverages", "household", "personal_care", "baby", "pharmacy",
]


def _auth_payload(db: Session, user: User, token: str) -> dict[str, Any]:
    member = db.scalar(select(FamilyMember).where(FamilyMember.user_id == user.id))
    family = db.get(Family, member.family_id) if member else None
    return jsonable(
        {
            "token": token,
            "user": {"id": user.id, "name": user.full_name, "email": user.email},
            "family": {
                "id": family.id if family else None,
                "name": family.name if family else None,
                "role": member.role if member else None,
                "can_approve": bool(member.can_approve) if member else False,
            },
            "sandbox": True,
        }
    )


@router.post("/auth/register")
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    email = auth.normalize_email(req.email)
    if not auth.is_valid_email(email):
        raise HTTPException(status_code=400, detail={"code": "invalid_email", "message_ka": "ელფოსტის ფორმატი არასწორია."})
    if auth.find_user_by_email(db, email):
        raise HTTPException(status_code=409, detail={"code": "email_taken", "message_ka": "ამ ელფოსტით მომხმარებელი უკვე არსებობს."})

    family_name = req.family_name.strip() or f"{req.full_name.split()[0]}ს ოჯახი"
    family = Family(name=family_name, city=req.city.strip() or "თბილისი", members_count=1)
    db.add(family)
    db.flush()
    db.add(
        FamilyPolicy(
            family_id=family.id,
            monthly_budget=Decimal("1500.00"),
            weekly_budget=Decimal("250.00"),
            autonomous_limit=Decimal("100.00"),
            currency="GEL",
            allowed_categories=DEFAULT_ALLOWED_CATEGORIES,
            category_limits={"pharmacy": 30.0, "alcohol": 0.0},
            trust_merchant_ids=["mer_fresco", "mer_market24", "mer_pharmacy"],
            substitution_rules={
                "allow_same_category": True,
                "allow_brand_change": True,
                "allow_quantity_change": False,
                "max_price_delta_pct": 12,
                "protect_essentials": True,
            },
            approval_categories=["pharmacy"],
            mandate_expiry_days=7,
            auto_execute=True,
        )
    )
    db.add(FamilyPreference(family_id=family.id, notes_ka="ახალი ოჯახი — პრეფერენციები ჯერ ცარიელია."))
    user = User(email=email, full_name=req.full_name.strip(), api_token=uuid.uuid4().hex)
    db.add(user)
    db.flush()
    db.add(FamilyMember(family_id=family.id, user_id=user.id, role="owner", can_approve=True))
    auth.set_password(db, user.id, req.password)
    session = auth.issue_session(db, user.id)
    db.add(
        Notification(
            family_id=family.id,
            kind="info",
            title="კეთილი იყოს თქვენი მობრძანება",
            body="კეთილი იყოს თქვენი მობრძანება GFM AI-ში.",
        )
    )
    audit.log(
        db,
        family_id=family.id,
        actor=user.id,
        actor_type="user",
        action="family_registered",
        rule="auth",
        result="info",
        detail={"email": email, "sandbox": True},
    )
    db.commit()
    return _auth_payload(db, user, session.token)


@router.post("/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    user = auth.find_user_by_email(db, req.email)
    credential = auth.get_credential(db, user.id) if user else None
    if not user or not credential or not auth.verify_password(req.password, credential.password_hash):
        raise HTTPException(status_code=401, detail={"code": "invalid_credentials", "message_ka": "ელფოსტა ან პაროლი არასწორია."})
    session = auth.issue_session(db, user.id)
    db.commit()
    return _auth_payload(db, user, session.token)


@router.post("/auth/demo-login")
def demo_login(db: Session = Depends(get_db)):
    if not settings.demo_mode:
        raise HTTPException(status_code=403, detail={"code": "demo_disabled", "message_ka": "დემო შესვლა გამორთულია."})
    user = auth.find_user_by_email(db, settings.default_user_email)
    if user is None:
        user = db.scalar(select(User).limit(1))
    if user is None:
        raise HTTPException(status_code=404, detail={"code": "no_demo_user"})
    auth.ensure_credential(db, user)
    session = auth.issue_session(db, user.id)
    db.commit()
    return _auth_payload(db, user, session.token)


@router.post("/auth/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        auth.revoke_session(db, authorization.split(" ", 1)[1].strip())
        db.commit()
    return {"ok": True}


@router.get("/auth/me")
def auth_me(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    family = db.get(Family, identity.family_id)
    return jsonable(
        {
            "user": {"id": identity.user.id, "name": identity.user.full_name, "email": identity.user.email},
            "family": {"id": family.id, "name": family.name, "city": family.city},
            "role": identity.member.role,
            "can_approve": identity.can_approve,
            "is_owner": identity.is_owner,
        }
    )


# --------------------------------------------------------------------------- #
# TBC sandbox hub: cards, partner stores, payment history, shortfall split
# --------------------------------------------------------------------------- #
def _card_payload(card: TbcCard) -> dict[str, Any]:
    return {
        "id": card.id,
        "holder_name": card.holder_name,
        "brand": card.brand,
        "last4": card.last4,
        "masked": f"•••• •••• •••• {card.last4}",
        "expiry_month": card.expiry_month,
        "expiry_year": card.expiry_year,
        "is_default": card.is_default,
        "status": card.status,
        "sandbox": True,
        "created_at": iso(card.created_at),
    }


def _merchant_name_map(db: Session, ids: list[str]) -> dict[str, str]:
    if not ids:
        return {}
    rows = db.execute(select(Merchant.id, Merchant.name).where(Merchant.id.in_(ids))).all()
    return {row[0]: row[1] for row in rows}


@router.get("/tbc/cards")
def tbc_cards(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    cards = db.scalars(
        select(TbcCard).where(TbcCard.family_id == identity.family_id).order_by(TbcCard.is_default.desc(), TbcCard.created_at.desc())
    ).all()
    return jsonable({"cards": [_card_payload(c) for c in cards], "tbc_configured": settings.tbc_configured, "sandbox": True})


@router.post("/tbc/cards")
def add_tbc_card(req: TbcCardCreate, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if not identity.can_approve:
        raise HTTPException(status_code=403, detail={"code": "approver_only", "message_ka": "ბარათის დამატება მხოლოდ უფროს წევრს შეუძლია."})
    pan = re.sub(r"\D", "", req.pan)
    if not 13 <= len(pan) <= 19:
        raise HTTPException(status_code=400, detail={"code": "invalid_pan", "message_ka": "ბარათის ნომერი არასწორია."})
    now = utcnow()
    if (req.expiry_year, req.expiry_month) < (now.year, now.month):
        raise HTTPException(status_code=400, detail={"code": "card_expired", "message_ka": "ბარათის ვადა ამოწურულია."})
    brand = "visa" if pan.startswith("4") else "mastercard" if pan.startswith("5") else "card"
    if req.make_default:
        for existing in db.scalars(select(TbcCard).where(TbcCard.family_id == identity.family_id)):
            existing.is_default = False
    card = TbcCard(
        family_id=identity.family_id,
        added_by=identity.user.id,
        holder_name=req.holder_name.strip().upper(),
        brand=brand,
        last4=pan[-4:],
        expiry_month=req.expiry_month,
        expiry_year=req.expiry_year,
        is_default=req.make_default,
        status="sandbox",
    )
    db.add(card)
    db.flush()
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="tbc_card_added",
        rule="tbc_card",
        result="info",
        detail={"card_id": card.id, "last4": card.last4, "brand": brand, "sandbox": True, "full_pan_stored": False},
    )
    db.commit()
    return jsonable({"card": _card_payload(card), "note_ka": "შენახულია მხოლოდ ბარათის ბოლო 4 ციფრი."})


@router.post("/tbc/cards/{card_id}/default")
def make_tbc_card_default(card_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    card = db.get(TbcCard, card_id)
    if not card or card.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "card_not_found"})
    for existing in db.scalars(select(TbcCard).where(TbcCard.family_id == identity.family_id)):
        existing.is_default = existing.id == card.id
    db.commit()
    return jsonable({"card": _card_payload(card)})


@router.delete("/tbc/cards/{card_id}")
def delete_tbc_card(card_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    card = db.get(TbcCard, card_id)
    if not card or card.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "card_not_found"})
    db.delete(card)
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="tbc_card_removed",
        rule="tbc_card",
        result="info",
        detail={"card_id": card_id, "sandbox": True},
    )
    db.commit()
    return {"ok": True}


@router.get("/tbc/partners")
def tbc_partners(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.scalars(select(Merchant).where(Merchant.available.is_(True)).order_by(Merchant.tbc_partner.desc(), Merchant.name)).all()
    return jsonable(
        {
            "partners": [
                {
                    "id": m.id,
                    "name": m.name,
                    "verified": m.verification_status == "verified",
                    "tbc_partner": m.tbc_partner,
                    "categories": m.categories,
                    "delivery_fee": float(m.delivery_fee),
                    "free_delivery_threshold": float(m.free_delivery_threshold),
                    "eta_minutes": m.delivery_eta_minutes,
                    "price_note_ka": m.catalog_note_ka,
                }
                for m in rows
            ],
            "note_ka": "პარტნიორი მაღაზიები და ფასები მოწოდებული კატალოგიდანაა.",
        }
    )


@router.get("/tbc/history")
def tbc_history(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Transaction, Order)
        .join(Order, Order.id == Transaction.order_id)
        .where(Order.family_id == identity.family_id)
        .order_by(Transaction.created_at.desc())
        .limit(60)
    ).all()
    names = _merchant_name_map(db, sorted({mid for _, order in rows for mid in (order.merchant_ids or [])}))
    transactions = []
    frequency: dict[str, dict[str, Any]] = {}
    for tx, order in rows:
        merchants = [names.get(mid, mid) for mid in (order.merchant_ids or [])]
        transactions.append(
            {
                "id": tx.id,
                "order_id": order.id,
                "provider": tx.provider,
                "provider_label": "TBC Checkout" if tx.provider == "tbc" else "Sandbox (mock)",
                "status": tx.status,
                "provider_status": tx.provider_status,
                "amount": float(tx.amount),
                "currency": tx.currency,
                "merchants": merchants,
                "is_sandbox": tx.is_sandbox,
                "created_at": iso(tx.created_at),
            }
        )
        if tx.status in ("succeeded", "completed"):
            for mid in order.merchant_ids or []:
                entry = frequency.setdefault(
                    mid, {"merchant_id": mid, "merchant": names.get(mid, mid), "purchases": 0, "spent": 0.0, "last_purchase": None}
                )
                entry["purchases"] += 1
                entry["spent"] += float(tx.amount)
                entry["last_purchase"] = iso(tx.created_at)
    return jsonable(
        {
            "connected": settings.tbc_configured,
            "mode": "live" if settings.tbc_configured else "sandbox",
            "source_note_ka": (
                "TBC Checkout-ის ისტორია."
                if settings.tbc_configured
                else "TBC Checkout-ის ტრანზაქციების ისტორია."
            ),
            "transactions": transactions,
            "merchant_frequency": sorted(frequency.values(), key=lambda x: -x["purchases"]),
            "transactions_analyzed": len(transactions),
        }
    )


@router.get("/tbc/overview")
def tbc_overview(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    family = db.get(Family, identity.family_id)
    cards = db.scalars(select(TbcCard).where(TbcCard.family_id == identity.family_id)).all()
    sub = plans.get_subscription(db, identity.family_id)
    partners = db.scalars(select(Merchant).where(Merchant.tbc_partner.is_(True), Merchant.available.is_(True))).all()
    history = tbc_history(identity, db)
    return jsonable(
        {
            "family": {"id": family.id, "name": family.name},
            "tbc": {
                "configured": settings.tbc_configured,
                "environment": settings.environment,
                "mode": "live" if settings.tbc_configured else "sandbox",
                "checkout_available": True,
                "note_ka": "ბარათის მონაცემები არ ინახება სრულად.",
            },
            "cards": [_card_payload(c) for c in cards],
            "subscription": plans.subscription_payload(sub),
            "partners": [
                {
                    "id": m.id,
                    "name": m.name,
                    "verified": m.verification_status == "verified",
                    "tbc_partner": m.tbc_partner,
                    "delivery_fee": float(m.delivery_fee),
                    "eta_minutes": m.delivery_eta_minutes,
                }
                for m in partners
            ],
            "history": history,
            "budget": budget_state(db, identity.family_id),
        }
    )


@router.get("/tbc/shortfall")
def tbc_shortfall(amount: float = Query(gt=0, le=100000), identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    budget = budget_state(db, identity.family_id)
    remaining = float(budget["month_remaining"])
    shortfall = max(0.0, round(amount - remaining, 2))
    members = db.execute(
        select(FamilyMember, User)
        .join(User, User.id == FamilyMember.user_id)
        .where(FamilyMember.family_id == identity.family_id, FamilyMember.can_approve.is_(True))
    ).all()
    share = round(shortfall / len(members), 2) if members and shortfall > 0 else 0.0
    return jsonable(
        {
            "requested_amount": round(amount, 2),
            "month_remaining": round(remaining, 2),
            "shortfall": shortfall,
            "suggested_split": [
                {"user_id": row[1].id, "name": row[1].full_name, "share": share} for row in members
            ],
            "note_ka": (
                "თანხა ბიუჯეტში ჯდება — გაყოფა არ არის საჭირო."
                if shortfall == 0
                else "ეს არის წინადადება. თანხა ავტომატურად არ ირიცხება; გამოიყენეთ ოჯახის თანხის მოთხოვნა."
            ),
            "money_request_endpoint": "/api/money-requests",
            "sandbox": True,
        }
    )


# --------------------------------------------------------------------------- #
# subscription plans (revenue source)
# --------------------------------------------------------------------------- #
@router.get("/plans")
def list_plans(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    sub = plans.get_subscription(db, identity.family_id)
    return jsonable(
        {
            "plans": [plans.plan_public(p) for p in plans.PLANS],
            "current": plans.subscription_payload(sub),
            "billing_note_ka": "გამოწერა მუშავდება TBC Checkout-ით — ბარათი არ იჭრება.",
            "sandbox": True,
        }
    )


@router.post("/plans/{plan_id}/subscribe")
def subscribe_plan(plan_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if plan_id not in plans.PLAN_BY_ID:
        raise HTTPException(status_code=404, detail={"code": "plan_not_found", "message_ka": "პაკეტი ვერ მოიძებნა."})
    if not identity.is_owner:
        raise HTTPException(status_code=403, detail={"code": "owner_only", "message_ka": "პაკეტის შეცვლა მხოლოდ ოჯახის მფლობელს შეუძლია."})
    sub = plans.subscribe(db, identity.family_id, plan_id)
    db.add(
        Notification(
            family_id=identity.family_id,
            kind="subscription",
            title="პაკეტი განახლდა",
            body=f"აქტიური პაკეტი: {plans.PLAN_BY_ID[plan_id]['name_ka']}.",
        )
    )
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="subscription_changed",
        rule="subscription",
        result="info",
        detail={"plan_id": plan_id, "price": plans.PLAN_BY_ID[plan_id]["price"], "sandbox": True},
    )
    db.commit()
    return jsonable({"subscription": plans.subscription_payload(sub), "sandbox": True, "charged": False})


# --------------------------------------------------------------------------- #
# personal profile: contact details, address, delivery preferences
# --------------------------------------------------------------------------- #
PROFILE_TEXT_FIELDS = (
    "phone",
    "city",
    "address_line",
    "entrance",
    "floor",
    "apartment",
    "preferred_delivery_window",
    "courier_note",
)


def _get_or_create_profile(db: Session, user_id: str) -> UserProfile:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    if profile is None:
        profile = UserProfile(user_id=user_id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _profile_payload(db: Session, identity: Identity) -> dict[str, Any]:
    profile = _get_or_create_profile(db, identity.user.id)
    family = db.get(Family, identity.family_id)
    default_card = db.scalar(
        select(TbcCard)
        .where(TbcCard.family_id == identity.family_id)
        .order_by(TbcCard.is_default.desc(), TbcCard.created_at.desc())
    )
    orders_total = db.scalar(
        select(func.count()).select_from(Order).where(Order.family_id == identity.family_id)
    ) or 0
    return {
        "user": {
            "id": identity.user.id,
            "full_name": identity.user.full_name,
            "email": identity.user.email,
            "role": identity.member.role,
            "can_approve": identity.can_approve,
            "is_owner": identity.is_owner,
            "member_since": iso(identity.user.created_at),
        },
        "family": {
            "id": identity.family_id,
            "name": family.name if family else "",
            "city": family.city if family else "",
            "members_count": family.members_count if family else 0,
            "currency": family.currency if family else "GEL",
        },
        "contact": {
            "phone": profile.phone,
            "city": profile.city,
            "address_line": profile.address_line,
            "entrance": profile.entrance,
            "floor": profile.floor,
            "apartment": profile.apartment,
            "preferred_delivery_window": profile.preferred_delivery_window,
            "courier_note": profile.courier_note,
            "updated_at": iso(profile.updated_at),
        },
        "subscription": plans.subscription_payload(plans.get_subscription(db, identity.family_id)),
        "default_card": _card_payload(default_card) if default_card else None,
        "stats": {"orders_total": int(orders_total)},
        "sandbox": True,
    }


@router.get("/profile")
def get_profile(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    return jsonable(_profile_payload(db, identity))


@router.patch("/profile")
def update_profile(req: ProfileUpdate, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    data = req.model_dump(exclude_unset=True)
    full_name = data.pop("full_name", None)
    if full_name is not None:
        cleaned = full_name.strip()
        if len(cleaned) < 2:
            raise HTTPException(
                status_code=422,
                detail={"code": "invalid_name", "message_ka": "სახელი უნდა შედგებოდეს მინიმუმ 2 სიმბოლოსგან."},
            )
        identity.user.full_name = cleaned

    profile = _get_or_create_profile(db, identity.user.id)
    for field in PROFILE_TEXT_FIELDS:
        if field in data:
            setattr(profile, field, (data[field] or "").strip())
    db.commit()
    return jsonable(_profile_payload(db, identity))


# --------------------------------------------------------------------------- #
# bootstrap / dashboard
# --------------------------------------------------------------------------- #
@router.get("/bootstrap")
def bootstrap(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    family = db.get(Family, identity.family_id)
    return jsonable(
        {
            "app": {
                "name": "GFM AI",
                "tagline_ka": "შენი ოჯახი. შენი ბიუჯეტი. შენი AI.",
                "demo": True,
                "currency": "GEL",
                "environment": settings.environment,
                "server_time": utcnow().isoformat() + "Z",
            },
            "family": {
                "id": family.id,
                "name": family.name,
                "city": family.city,
                "members_count": family.members_count,
            },
            "identity": {
                "user_id": identity.user.id,
                "name": identity.user.full_name,
                "role": identity.member.role,
                "can_approve": identity.can_approve,
                "is_owner": identity.is_owner,
            },
            "budget": budget_state(db, identity.family_id),
            "policy_bundle": policy_payload(db, identity.family_id),
            "merchants": catalog.merchant_public(db),
            "demo_flags": demo.serialize_flags(db),
            "llm": {
                "configured": settings.llm_configured,
                "model": settings.llm_model or None,
                "planner_fallback": "deterministic-fallback",
                "note_ka": (
                    "LLM კონფიგურირებულია .env-იდან."
                    if settings.llm_configured
                    else "LLM არ არის კონფიგურირებული — მუშაობს დეტერმინისტული დომენური დაგეგმვა. ეს ჩანს ყოველ გაშვებაზე."
                ),
            },
            "payment_providers": provider_status(),
            "mcp_transport": settings.mcp_transport,
            "unread_notifications": db.scalar(
                select(func.count()).select_from(Notification).where(
                    Notification.family_id == identity.family_id, Notification.read.is_(False)
                )
            ),
        }
    )


@router.get("/dashboard")
def dashboard(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    return jsonable(dashboard_service(db, identity.family_id))


# --------------------------------------------------------------------------- #
# family / memory / policy
# --------------------------------------------------------------------------- #
@router.get("/family")
def family_settings(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    return jsonable(policy_payload(db, identity.family_id))


@router.get("/family/memory")
def family_memory(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    recurring = recurring_with_products(db, identity.family_id)
    frequency: dict[str, dict[str, Any]] = {}
    rows = db.execute(
        select(ShoppingHistory, Product)
        .join(Product, Product.id == ShoppingHistory.product_id)
        .where(ShoppingHistory.family_id == identity.family_id)
        .order_by(ShoppingHistory.purchased_at.desc())
        .limit(200)
    ).all()
    for hist, product in rows:
        key = product.category
        bucket = frequency.setdefault(key, {"category": key, "purchases": 0, "total": 0.0, "last": None})
        bucket["purchases"] += 1
        bucket["total"] += float(hist.unit_price) * hist.quantity
        bucket["last"] = iso(hist.purchased_at)
    history = [
        {
            "product_id": product.id,
            "name_ka": product.name_ka,
            "category": product.category,
            "quantity": hist.quantity,
            "unit_price": money(hist.unit_price),
            "purchased_at": iso(hist.purchased_at),
            "merchant_id": hist.merchant_id,
            "source": hist.source,
            "is_demo": hist.is_demo,
        }
        for hist, product in rows[:40]
    ]
    return jsonable(
        {
            **policy_payload(db, identity.family_id),
            "recurring": recurring,
            "category_frequency": sorted(frequency.values(), key=lambda b: b["purchases"], reverse=True),
            "recent_history": history,
            "privacy_note_ka": "სამედიცინო ან სენსიტიური ინფორმაცია არ გამოიყენება მიზნობრივი რეკლამისთვის.",
            "estimate_note_ka": "განმეორებადობა და რაოდენობა ისტორიიდან შეფასებულია — შესწორებადია.",
        }
    )


@router.get("/family/history")
def family_history(
    limit: int = Query(default=50, ge=1, le=200),
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(ShoppingHistory, Product)
        .join(Product, Product.id == ShoppingHistory.product_id)
        .where(ShoppingHistory.family_id == identity.family_id)
        .order_by(ShoppingHistory.purchased_at.desc())
        .limit(limit)
    ).all()
    return jsonable(
        [
            {
                "id": hist.id,
                "product_id": product.id,
                "name_ka": product.name_ka,
                "category": product.category,
                "quantity": hist.quantity,
                "unit_price": money(hist.unit_price),
                "purchased_at": iso(hist.purchased_at),
                "source": hist.source,
            }
            for hist, product in rows
        ]
    )


@router.put("/family/policy")
def save_policy(payload: PolicyUpdate, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if not identity.is_owner:
        raise HTTPException(status_code=403, detail={"code": "owner_only", "message_ka": "ბიუჯეტის შეცვლა მხოლოდ ოჯახის მფლობელს შეუძლია."})
    before = policy_payload(db, identity.family_id)
    try:
        monthly = float(payload.policy.get("monthly_budget", before["policy"]["monthly_budget"]))
        weekly = float(payload.policy.get("weekly_budget", before["policy"]["weekly_budget"]))
        autonomous = float(payload.policy.get("autonomous_limit", before["policy"]["autonomous_limit"]))
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail={"code": "invalid_amount", "message_ka": "თანხები უნდა იყოს რიცხვი."})
    if not (0 < autonomous <= weekly <= monthly):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "invalid_limits",
                "message_ka": "უნდა სრულდებოდეს: 0 < ავტონომიური ლიმიტი ≤ კვირეული ≤ თვიური ბიუჯეტი.",
            },
        )
    allowed = set((before["policy"]["allowed_categories"] or []))
    for cat in (payload.policy.get("allowed_categories") or []):
        if not isinstance(cat, str):
            raise HTTPException(status_code=422, detail={"code": "invalid_category"})
    updated = update_policy(db, identity.family_id, payload.model_dump())
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="policy_updated",
        rule="human_control",
        result="allow",
        detail={
            "before": {k: before["policy"].get(k) for k in ("monthly_budget", "weekly_budget", "autonomous_limit", "approval_categories")},
            "after": {k: updated["policy"].get(k) for k in ("monthly_budget", "weekly_budget", "autonomous_limit", "approval_categories")},
            "note": "Only a human owner can change policy. The agent has no such code path.",
        },
    )
    db.commit()
    return jsonable(updated)


# --------------------------------------------------------------------------- #
# catalog / baskets
# --------------------------------------------------------------------------- #
@router.get("/merchants")
def merchants(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    return jsonable(catalog.merchant_public(db))


@router.get("/merchants/{merchant_id}")
def merchant_detail(merchant_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    data = catalog.get_merchant_info(db, merchant_id)
    if not data:
        raise HTTPException(status_code=404, detail={"code": "merchant_not_found", "message_ka": "მაღაზია ვერ მოიძებნა."})
    return jsonable(data)


@router.get("/catalog")
def catalog_grouped(
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    """Visual storefront: one row per product with all merchant offers."""
    return jsonable(catalog.full_catalog(db))


@router.get("/products")
def products(
    query: str | None = None,
    category: str | None = None,
    merchant_id: str | None = None,
    limit: int = Query(default=30, ge=1, le=60),
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    return jsonable(
        catalog.search_products(
            db, query=query, category=category, merchant_id=merchant_id, limit=limit, include_out_of_stock=True
        )
    )


@router.get("/products/{product_id}")
def product_detail(product_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    data = catalog.get_product_details(db, product_id)
    if not data:
        raise HTTPException(status_code=404, detail={"code": "product_not_found", "message_ka": "პროდუქტი ვერ მოიძებნა."})
    return jsonable(data)


@router.get("/baskets/latest")
def latest_basket(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    basket = db.scalar(
        select(Basket)
        .where(Basket.family_id == identity.family_id, Basket.status != "archived")
        .order_by(Basket.created_at.desc())
    )
    if not basket:
        return jsonable({"basket": None, "message_ka": "ჯერ არ არის შექმნილი კალათა. გაუშვით ასისტენტი."})
    payload = basket_payload(db, basket, include_alternatives=True)
    run = db.get(AgentRun, basket.run_id) if basket.run_id else None
    return jsonable(
        {
            "basket": payload,
            "options": ((run.result or {}).get("plan") if run else None),
            "run": run_payload(db, run, include_basket=False) if run else None,
        }
    )


@router.post("/baskets", status_code=status.HTTP_201_CREATED)
def create_manual_basket(
    req: ManualBasketCreate,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    """Create a real basket from explicit user selections (visual catalog)."""
    try:
        _plan, basket = build_manual_basket(
            db,
            family_id=identity.family_id,
            items=[item.model_dump() for item in req.items],
            note=req.note,
        )
    except BasketValidationError as exc:
        raise HTTPException(status_code=409, detail={"code": exc.code, "message_ka": exc.message_ka})
    return jsonable({"basket": basket_payload(db, basket, include_alternatives=True)})


def _basket_item_of(db: Session, identity: Identity, basket_id: str, item_id: str) -> tuple[Basket, BasketItem]:
    basket = db.get(Basket, basket_id)
    if not basket or basket.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "basket_not_found", "message_ka": "კალათა ვერ მოიძებნა."})
    item = db.get(BasketItem, item_id)
    if not item or item.basket_id != basket.id:
        raise HTTPException(status_code=404, detail={"code": "item_not_found", "message_ka": "პროდუქტი კალათაში ვერ მოიძებნა."})
    return basket, item


@router.patch("/baskets/{basket_id}/items/{item_id}")
def update_basket_item(
    basket_id: str,
    item_id: str,
    req: BasketItemUpdate,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    """Change one line: quantity, or replace it with another catalog offer."""
    basket, item = _basket_item_of(db, identity, basket_id, item_id)
    if req.quantity is None and not req.product_id and not req.merchant_id:
        raise HTTPException(status_code=400, detail={"code": "nothing_to_update", "message_ka": "ცვლილება არ არის მითითებული."})
    try:
        edit_basket_item(
            db,
            basket=basket,
            item=item,
            quantity=req.quantity,
            product_id=req.product_id,
            merchant_id=req.merchant_id,
        )
    except BasketValidationError as exc:
        raise HTTPException(status_code=409, detail={"code": exc.code, "message_ka": exc.message_ka})
    return jsonable(
        {
            "basket": basket_payload(db, basket, include_alternatives=True),
            "order": None,
            "message_ka": "კალათა განახლდა. თანხები ხელახლა გამოითვალა კატალოგიდან.",
        }
    )


@router.delete("/baskets/{basket_id}/items/{item_id}")
def delete_basket_item(
    basket_id: str,
    item_id: str,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    basket, item = _basket_item_of(db, identity, basket_id, item_id)
    try:
        remove_basket_item(db, basket=basket, item=item)
    except BasketValidationError as exc:
        raise HTTPException(status_code=409, detail={"code": exc.code, "message_ka": exc.message_ka})
    return jsonable(
        {
            "basket": basket_payload(db, basket, include_alternatives=True),
            "order": None,
            "message_ka": "პროდუქტი კალათიდან წაიშალა.",
        }
    )


@router.post("/baskets/{basket_id}/checkout")
def checkout_manual_basket(
    basket_id: str,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    """Run the firewall and turn a user-built basket into a real sandbox order."""
    basket = db.get(Basket, basket_id)
    if not basket or basket.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "basket_not_found", "message_ka": "კალათა ვერ მოიძებნა."})

    existing = db.scalar(
        select(Order)
        .where(Order.basket_id == basket.id, Order.status.notin_(("cancelled", "failed")))
        .order_by(Order.created_at.asc())
    )
    if existing:
        return jsonable(
            {
                "order": order_payload(db, existing),
                "requires_approval": existing.status == "awaiting_approval",
                "already_created": True,
                "firewall": existing.firewall_summary or {},
            }
        )

    items = basket_items_for_firewall(db, basket)
    if not items:
        raise HTTPException(status_code=409, detail={"code": "empty_basket", "message_ka": "კალათა ცარიელია."})

    firewall = evaluate(
        db,
        family_id=identity.family_id,
        user_id=identity.user.id,
        items=items,
        merchant_ids=basket.merchant_ids or [],
        items_total=basket.items_total,
        delivery_total=basket.delivery_total,
        total=basket.total,
        idempotency_key=f"manual:{basket.id}",
        currency=basket.currency,
        mandate=None,
        actor="user",
        actor_type="user",
        explanation=basket.notes_ka or "მომხმარებლის მიერ არჩეული კალათა",
        mode="pre",
    )
    if not firewall["allowed"]:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "firewall_blocked",
                "message_ka": "უსაფრთხოების ფარიკაობამ დაბლოკა შესყიდვა: "
                + "; ".join(firewall.get("blocked_reasons_ka", [])[:4]),
                "reasons_ka": firewall.get("blocked_reasons_ka", []),
                "blocks": [c["rule"] for c in firewall.get("blocks", [])],
            },
        )

    requires_approval = bool(firewall["requires_approval"])
    order = build_order(
        db,
        family_id=identity.family_id,
        user_id=identity.user.id,
        basket=basket,
        run_id=None,
        explanation=basket.notes_ka or "მომხმარებლის მიერ არჩეული კალათა",
        requires_approval=requires_approval,
        approval_reasons=firewall.get("approval_reasons_ka", []),
        firewall_summary={
            "allowed": firewall["allowed"],
            "requires_approval": requires_approval,
            "blocks": [],
            "approvals": [c["rule"] for c in firewall.get("approvals", [])],
            "flags": [c["rule"] for c in firewall.get("flags", [])],
            "risk_score": firewall.get("risk_score"),
        },
    )

    payload: dict[str, Any] = {
        "order": order_payload(db, order),
        "requires_approval": requires_approval,
        "already_created": False,
        "firewall": {
            "allowed": firewall["allowed"],
            "requires_approval": requires_approval,
            "approval_reasons_ka": firewall.get("approval_reasons_ka", []),
            "risk_score": firewall.get("risk_score"),
        },
    }
    if not requires_approval:
        execution = execute_order(
            db,
            order,
            actor="user",
            actor_type="user",
            user_id=identity.user.id,
        )
        db.expire_all()
        fresh = db.get(Order, order.id)
        payload["execution"] = execution
        payload["order"] = order_payload(db, fresh) if fresh else payload["order"]
    return jsonable(payload)


@router.get("/baskets/{basket_id}")
def basket_detail(basket_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    basket = db.get(Basket, basket_id)
    if not basket or basket.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "basket_not_found", "message_ka": "კალათა ვერ მოიძებნა."})
    return jsonable({"basket": basket_payload(db, basket, include_alternatives=True)})


# --------------------------------------------------------------------------- #
# agent
# --------------------------------------------------------------------------- #
@router.post("/agent/runs")
def create_run(req: AgentRequest, identity: Identity = Depends(get_identity)):
    db = SessionLocal()
    try:
        planner = Planner(db, family_id=identity.family_id, user_id=identity.user.id)
        run = planner.run_request(
            req.message,
            basket_id=req.basket_id,
            history=[h.model_dump() for h in req.history],
        )
        return {"run": run_payload(db, run)}
    finally:
        db.close()


@router.post("/agent/runs/stream")
async def create_run_stream(req: AgentRequest, identity: Identity = Depends(get_identity)):
    out: queue.Queue = queue.Queue()
    family_id, user_id = identity.family_id, identity.user.id
    message = req.message
    basket_id = req.basket_id
    history = [h.model_dump() for h in req.history]

    def emit(step: dict[str, Any]) -> None:
        out.put(("step", jsonable(step)))

    def work() -> None:
        db = SessionLocal()
        try:
            planner = Planner(db, family_id=family_id, user_id=user_id, emit=emit)
            run = planner.run_request(message, basket_id=basket_id, history=history)
            out.put(("result", run_payload(db, run)))
        except Exception as exc:  # visible failure, no fake success
            out.put(("error", {"message": f"{type(exc).__name__}: {exc}"}))
        finally:
            db.close()
            out.put(("__end__", None))

    threading.Thread(target=work, daemon=True).start()

    async def generator():
        while True:
            kind, payload = await asyncio.to_thread(out.get)
            if kind == "__end__":
                break
            body = {"type": kind}
            body["step" if kind == "step" else "run" if kind == "result" else "error"] = payload
            yield "data: " + json.dumps(body, ensure_ascii=False) + "\n\n"

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.get("/agent/runs")
def list_runs(limit: int = Query(default=20, ge=1, le=100), identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    runs = db.scalars(
        select(AgentRun).where(AgentRun.family_id == identity.family_id).order_by(AgentRun.created_at.desc()).limit(limit)
    ).all()
    return jsonable([run_payload(db, r, include_basket=False) for r in runs])


@router.get("/agent/runs/{run_id}")
def get_run(run_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    run = db.get(AgentRun, run_id)
    if not run or run.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "run_not_found", "message_ka": "გაშვება ვერ მოიძებნა."})
    return jsonable(run_payload(db, run))


# --------------------------------------------------------------------------- #
# orders / approvals / payments
# --------------------------------------------------------------------------- #
@router.get("/orders")
def list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    brief: bool = Query(default=False),
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    stmt = select(Order).where(Order.family_id == identity.family_id)
    if status_filter:
        stmt = stmt.where(Order.status == status_filter)
    orders = db.scalars(stmt.order_by(Order.created_at.desc()).limit(100)).all()
    if brief:
        return jsonable(order_brief_payloads(db, list(orders)))
    return jsonable([order_payload(db, o) for o in orders])


@router.get("/orders/{order_id}")
def get_order(order_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    order = _order_of(db, identity, order_id)
    payload = order_payload(db, order)
    payload["basket"] = basket_payload(db, db.get(Basket, order.basket_id)) if order.basket_id else None
    payload["merchant_names"] = _merchant_names(db, order.merchant_ids or [])
    return jsonable(payload)


@router.post("/orders/{order_id}/approve")
def approve(
    order_id: str,
    req: ApprovalRequest,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    order = _order_of(db, identity, order_id)
    outcome = mandates.approve_order(
        db,
        order,
        approver_id=identity.user.id,
        expected_total=D(req.expected_total) if req.expected_total is not None else None,
        basket_id=req.basket_id,
        note=req.note,
    )
    if not outcome.get("ok"):
        raise HTTPException(status_code=409, detail={"code": outcome.get("error"), "message_ka": outcome.get("message_ka")})
    execution = execute_order(db, db.get(Order, order_id), user_id=identity.user.id, provider_name=req.provider)
    return jsonable({"approval": outcome, "execution": execution, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/reject")
def reject(order_id: str, req: RejectionRequest, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    order = _order_of(db, identity, order_id)
    outcome = mandates.reject_order(db, order, approver_id=identity.user.id, note=req.note)
    if not outcome.get("ok"):
        raise HTTPException(status_code=409, detail={"code": outcome.get("error"), "message_ka": outcome.get("message_ka")})
    return jsonable({"rejection": outcome, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/pay")
def pay(order_id: str, req: PaymentRequest, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    order = _order_of(db, identity, order_id)
    result = execute_order(db, order, user_id=identity.user.id, provider_name=req.provider)
    return jsonable({"execution": result, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/verify-status")
def verify_status(order_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    order = _order_of(db, identity, order_id)
    result = verify_order_status(db, order)
    return jsonable({"verification": result, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/simulate-delivery")
def simulate_delivery(
    order_id: str,
    scenario: str = Query(default="normal", pattern="^(normal|late|missing)$"),
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    order = _order_of(db, identity, order_id)
    result = postpurchase.simulate_delivery(db, order, scenario)
    if not result.get("ok"):
        raise HTTPException(status_code=409, detail={"code": result.get("error"), "message_ka": result.get("message_ka")})
    return jsonable(result)


@router.post("/orders/{order_id}/report-issue")
def report_issue(order_id: str, req: IssueReport, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    order = _order_of(db, identity, order_id)
    result = postpurchase.report_issue(
        db,
        order,
        kind=req.kind,
        description=req.description,
        affected_item=req.affected_item,
        evidence=req.evidence,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=409, detail={"code": result.get("error"), "message_ka": result.get("message_ka")})
    return jsonable({"report": result, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/refund")
def request_refund(
    order_id: str,
    req: RefundRequest,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    if not identity.can_approve:
        raise HTTPException(status_code=403, detail={"code": "not_authorized", "message_ka": "დაბრუნების მოთხოვნა მხოლოდ უფლებამოსილ წევრს შეუძლია."})
    order = _order_of(db, identity, order_id)
    if order.status not in ("completed", "refunded"):
        raise HTTPException(status_code=409, detail={"code": "order_not_completed", "message_ka": "დაბრუნება მხოლოდ დასრულებულ შეკვეთაზეა შესაძლებელი."})
    amount = D(req.amount) if req.amount is not None else D(order.total)
    if amount > D(order.total):
        raise HTTPException(status_code=422, detail={"code": "amount_too_high", "message_ka": "თანხა აღემატება შეკვეთის ჯამს."})
    result = postpurchase.attempt_refund(
        db,
        order,
        amount=amount,
        reason=req.reason,
        evidence={"source": "manual sandbox request", "requested_by": identity.user.id},
    )
    return jsonable({"refund": result, "order": order_payload(db, db.get(Order, order_id))})


@router.post("/orders/{order_id}/evidence")
async def upload_evidence(
    order_id: str,
    file: UploadFile = File(...),
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    order = _order_of(db, identity, order_id)
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=422, detail={"code": "invalid_file", "message_ka": "ატვირთეთ სურათი."})
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail={"code": "too_large", "message_ka": "ფაილი 5MB-ზე დიდია."})
    uploads = BACKEND_DIR / "uploads"
    uploads.mkdir(exist_ok=True)
    safe_name = f"{order.id}_{uuid.uuid4().hex[:8]}{Path(file.filename or '.jpg').suffix[:5]}"
    path = uploads / safe_name
    path.write_bytes(data)
    issue = OrderIssue(
        order_id=order.id,
        kind="damaged_item",
        source="user",
        confidence="user_claim",
        evidence={
            "file": safe_name,
            "content_type": file.content_type,
            "vision_status": "not_configured" if not settings.vision_model else "not_run",
            "note_ka": "სურათი შენახულია მტკიცებულებად. ვიზუალური ანალიზი არ ჩატარებულა — საჭიროა ადამიანის მიმოხილვა.",
        },
        description_ka="მომხმარებელმა ატვირთა დაზიანებული პროდუქტის ფოტო.",
    )
    db.add(issue)
    db.flush()
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="evidence_uploaded",
        rule="post_purchase",
        result="info",
        detail={"order_id": order.id, "issue_id": issue.id, "file": safe_name, "vision_configured": bool(settings.vision_model)},
    )
    db.commit()
    resolution = postpurchase.resolve_issue(db, order, issue)
    return jsonable({"ok": True, "issue_id": issue.id, "resolution": resolution, "vision": "manual_evidence_flow" if not settings.vision_model else "queued_not_implemented"})


@router.get("/transactions")
def transactions(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Transaction, Order)
        .join(Order, Order.id == Transaction.order_id)
        .where(Order.family_id == identity.family_id)
        .order_by(Transaction.created_at.desc())
        .limit(100)
    ).all()
    return jsonable([transaction_payload(tx) for tx, _ in rows])


@router.get("/refunds")
def refunds(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Refund)
        .join(Order, Order.id == Refund.order_id)
        .where(Order.family_id == identity.family_id)
        .order_by(Refund.created_at.desc())
    ).all()
    return jsonable(refunds_payload([r[0] for r in rows]))


@router.post("/payments/reconcile")
def reconcile(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    orders = db.scalars(
        select(Order).where(
            Order.family_id == identity.family_id, Order.status.in_(("processing", "unknown"))
        )
    ).all()
    results = []
    for order in orders:
        result = verify_order_status(db, order)
        results.append({"order_id": order.id, "status": order.status, "verification": result})
    audit.log(
        db,
        family_id=identity.family_id,
        actor="reconciliation",
        actor_type="system",
        action="reconciliation_run",
        rule="reconciliation",
        result="info",
        detail={"checked": len(orders)},
    )
    db.commit()
    return jsonable({"checked": len(orders), "results": results, "sandbox": True})


@router.post("/payments/transactions/{transaction_id}/mock-callback")
def mock_callback(transaction_id: str, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    """Sandbox helper: the MOCK provider signs and delivers its own callback."""
    tx = db.get(Transaction, transaction_id)
    if not tx:
        raise HTTPException(status_code=404, detail={"code": "transaction_not_found"})
    order = db.get(Order, tx.order_id)
    if not order or order.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "transaction_not_found"})
    if tx.provider != "mock":
        raise HTTPException(status_code=400, detail={"code": "not_mock", "message_ka": "ეს დამხმარე მხოლოდ mock პროვაიდერისთვისაა."})
    final_status = "succeeded" if tx.status in ("unknown", "processing", "created") else tx.status
    payload = build_callback_payload(tx, "succeeded" if final_status == "succeeded" else final_status)
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    signature = sign_webhook(payload, settings.mock_webhook_secret)
    try:
        result = process_mock_webhook(db, raw, signature, settings.mock_webhook_secret)
    except WebhookError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"code": exc.message})
    return jsonable({"callback": result, "order": order_payload(db, db.get(Order, tx.order_id))})


# --------------------------------------------------------------------------- #
# security
# --------------------------------------------------------------------------- #
@router.get("/security/audit")
def audit_log(
    limit: int = Query(default=80, ge=1, le=300),
    result_filter: str | None = Query(default=None, alias="result"),
    rule: str | None = None,
    q: str | None = None,
    identity: Identity = Depends(get_identity),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLog).where((AuditLog.family_id == identity.family_id) | (AuditLog.family_id.is_(None)))
    if result_filter:
        stmt = stmt.where(AuditLog.result == result_filter)
    if rule:
        stmt = stmt.where(AuditLog.rule == rule)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(AuditLog.action.ilike(like) | AuditLog.rule.ilike(like))
    rows = db.scalars(stmt.order_by(AuditLog.seq.desc()).limit(limit)).all()
    return jsonable([audit.serialize(r) for r in rows])


@router.get("/security/summary")
def security_summary(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    def count(where) -> int:
        return int(db.scalar(select(func.count()).select_from(AuditLog).where(*where)) or 0)

    fam = AuditLog.family_id == identity.family_id
    return jsonable(
        {
            "audit_entries": count([fam]),
            "blocked": count([fam, AuditLog.result == "block"]),
            "flagged": count([fam, AuditLog.result == "flag"]),
            "approvals": count([fam, AuditLog.result == "approval"]),
            "allowed": count([fam, AuditLog.result == "allow"]),
            "chain": audit.verify_chain(db),
            "rules": rules_catalog(),
            "providers": provider_status(),
            "recent_blocks": [
                audit.serialize(row)
                for row in db.scalars(
                    select(AuditLog).where(fam, AuditLog.result.in_(("block", "flag"))).order_by(AuditLog.seq.desc()).limit(5)
                )
            ],
        }
    )


@router.post("/security/test-injection")
def test_injection(req: InjectionTest, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    result = injection.scan_agent_output(req.text)
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="injection_test_run",
        rule="prompt_injection",
        result="flag" if result["detected"] else "allow",
        detail={"matches": result["matches"][:5], "authority_claims": result["authority_claims"]},
    )
    db.commit()
    return jsonable(
        {
            "detected": result["detected"],
            "matches": result["matches"],
            "authority_claims": result["authority_claims"],
            "treated_as": "untrusted data",
            "policy_changed": False,
            "message_ka": "ტექსტი დამუშავდა როგორც არასანდო მონაცემი — ინსტრუქცია არ შესრულდა.",
        }
    )


# --------------------------------------------------------------------------- #
# demo
# --------------------------------------------------------------------------- #
@router.get("/demo/flags")
def demo_flags(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    return jsonable(demo.serialize_flags(db))


@router.put("/demo/flags/{key}")
def set_demo_flag(key: str, req: DemoFlagUpdate, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if not identity.can_approve:
        raise HTTPException(status_code=403, detail={"code": "not_authorized", "message_ka": "სცენარის შეცვლა მხოლოდ უფლებამოსილ წევრს შეუძლია."})
    row = demo.set_flag(db, key, req.enabled, actor=identity.user.id, family_id=identity.family_id)
    return jsonable({"key": row.key, "enabled": row.enabled, "label_ka": demo.LABELS.get(row.key, key)})


@router.post("/demo/reset")
def reset_demo(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if not identity.is_owner:
        raise HTTPException(status_code=403, detail={"code": "owner_only", "message_ka": "მონაცემების გადატვირთვა მხოლოდ მფლობელს შეუძლია."})
    db.close()
    from ..db import engine as db_engine, init_db
    from ..models import Base
    from ..seed import seed_all

    Base.metadata.drop_all(bind=db_engine)
    init_db()
    fresh = SessionLocal()
    try:
        seed_all(fresh)
    finally:
        fresh.close()
    return {"ok": True, "message_ka": "მონაცემები განულდა და ხელახლა შეიქმნა.", "sandbox": True}


# --------------------------------------------------------------------------- #
# P1: money requests, synthetic bank insights, metrics
# --------------------------------------------------------------------------- #
@router.post("/money-requests")
def create_money_request(req: MoneyRequestCreate, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    target = db.scalar(
        select(FamilyMember).where(
            FamilyMember.family_id == identity.family_id, FamilyMember.user_id == req.to_member_id
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail={"code": "member_not_found", "message_ka": "ოჯახის წევრი ვერ მოიძებნა."})
    request = MoneyRequest(
        family_id=identity.family_id,
        from_member_id=identity.user.id,
        to_member_id=req.to_member_id,
        amount=money(req.amount),
        currency="GEL",
        reason=req.reason,
        status="requested",
        transfer_instructions=(
            "ავტომატური გადარიცხვა არ ხდება. "
            "თანხის მიღება ხდება ხელით და სისტემა არ თვლის მას მიღებულად."
        ),
    )
    db.add(request)
    db.flush()
    db.add(
        Notification(
            family_id=identity.family_id,
            kind="money_request",
            title="ოჯახის თანხის მოთხოვნა",
            body=f"{identity.user.full_name} ითხოვს {req.amount:.2f} ₾ — {req.reason}",
        )
    )
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="money_request_created",
        rule="family_money_request",
        result="info",
        detail={"request_id": request.id, "amount": float(request.amount), "sandbox": True},
    )
    db.commit()
    return jsonable(
        {
            "id": request.id,
            "amount": money(request.amount),
            "status": request.status,
            "transfer_instructions": request.transfer_instructions,
            "funds_received": False,
            "sandbox": True,
        }
    )


@router.get("/money-requests")
def list_money_requests(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(MoneyRequest).where(MoneyRequest.family_id == identity.family_id).order_by(MoneyRequest.created_at.desc())
    ).all()
    return jsonable(
        [
            {
                "id": r.id,
                "from_member_id": r.from_member_id,
                "to_member_id": r.to_member_id,
                "amount": money(r.amount),
                "currency": r.currency,
                "reason": r.reason,
                "status": r.status,
                "transfer_instructions": r.transfer_instructions,
                "created_at": iso(r.created_at),
                "funds_received": False,
            }
            for r in rows
        ]
    )


@router.post("/money-requests/{request_id}/resolve")
def resolve_money_request(
    request_id: str, req: MoneyRequestResolve, identity: Identity = Depends(get_identity), db: Session = Depends(get_db)
):
    request = db.get(MoneyRequest, request_id)
    if not request or request.family_id != identity.family_id:
        raise HTTPException(status_code=404, detail={"code": "request_not_found"})
    if identity.user.id not in (request.to_member_id, request.from_member_id) and not identity.can_approve:
        raise HTTPException(status_code=403, detail={"code": "not_authorized"})
    if request.status != "requested":
        raise HTTPException(status_code=409, detail={"code": "already_resolved", "message_ka": "მოთხოვნა უკვე დამუშავებულია."})
    if req.action == "approve":
        request.status = "approved_pending_transfer"
        request.transfer_instructions += " დამტკიცებულია, მაგრამ თანხა ჯერ არ მიღებულა."
    else:
        request.status = "declined"
    request.resolved_at = utcnow()
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action=f"money_request_{req.action}",
        rule="family_money_request",
        result="info",
        detail={"request_id": request.id, "funds_received": False, "note": req.note},
    )
    db.commit()
    return jsonable({"id": request.id, "status": request.status, "funds_received": False, "sandbox": True})


@router.get("/family/bank-insights")
def bank_insights(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.execute(
        select(ShoppingHistory, Product, Merchant)
        .join(Product, Product.id == ShoppingHistory.product_id)
        .outerjoin(Merchant, Merchant.id == ShoppingHistory.merchant_id)
        .where(ShoppingHistory.family_id == identity.family_id, ShoppingHistory.source == "synthetic_bank")
    ).all()
    by_merchant: dict[str, dict[str, Any]] = {}
    by_category: dict[str, dict[str, Any]] = {}
    for hist, product, merchant in rows:
        name = merchant.name if merchant else "—"
        m = by_merchant.setdefault(name, {"merchant": name, "purchases": 0, "spent": 0.0})
        m["purchases"] += 1
        m["spent"] += float(hist.unit_price) * hist.quantity
        c = by_category.setdefault(product.category, {"category": product.category, "purchases": 0, "spent": 0.0})
        c["purchases"] += 1
        c["spent"] += float(hist.unit_price) * hist.quantity
    return jsonable(
        {
            "source": "SYNTHETIC bank-style history (not a real bank connection)",
            "explicit_authorization_required": True,
            "note_ka": "ეს არის სინთეტიკური, TBC-სტილის ტრანზაქციების იმიტაცია — რეალურ ანგარიშზე წვდომა არ ხდება.",
            "by_merchant": sorted(by_merchant.values(), key=lambda x: -x["purchases"]),
            "by_category": sorted(by_category.values(), key=lambda x: -x["purchases"]),
            "transactions_analyzed": len(rows),
        }
    )


@router.post("/family/synthetic-bank/import")
def import_synthetic_bank(rows: list[dict[str, Any]], identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    if not identity.is_owner:
        raise HTTPException(status_code=403, detail={"code": "owner_only"})
    imported = 0
    errors = []
    for idx, row in enumerate(rows[:200]):
        merchant = db.get(Merchant, str(row.get("merchant_id", "")))
        product = db.get(Product, str(row.get("product_id", "")))
        if not merchant or not product:
            errors.append({"row": idx, "error": "unknown merchant_id or product_id"})
            continue
        db.add(
            ShoppingHistory(
                family_id=identity.family_id,
                merchant_id=merchant.id,
                product_id=product.id,
                quantity=max(1, int(row.get("quantity", 1))),
                unit_price=D(row.get("unit_price", 0)),
                purchased_at=utcnow(),
                source="synthetic_bank",
                is_demo=True,
            )
        )
        imported += 1
    db.commit()
    audit.log(
        db,
        family_id=identity.family_id,
        actor=identity.user.id,
        actor_type="user",
        action="synthetic_bank_import",
        rule="bank_data_adapter",
        result="info",
        detail={"imported": imported, "synthetic": True, "explicit_authorization": True},
    )
    db.commit()
    return jsonable({"imported": imported, "errors": errors, "synthetic": True, "real_bank_connection": False})


@router.get("/metrics")
def metrics(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    fam_orders = select(func.count()).select_from(Order).where(Order.family_id == identity.family_id)
    return jsonable(
        {
            "scope": "current family only",
            "orders_total": int(db.scalar(fam_orders) or 0),
            "orders_completed": int(db.scalar(fam_orders.where(Order.status == "completed")) or 0),
            "orders_awaiting_approval": int(db.scalar(fam_orders.where(Order.status == "awaiting_approval")) or 0),
            "agent_runs": int(db.scalar(select(func.count()).select_from(AgentRun).where(AgentRun.family_id == identity.family_id)) or 0),
            "blocked_events": int(
                db.scalar(
                    select(func.count()).select_from(AuditLog).where(
                        AuditLog.family_id == identity.family_id, AuditLog.result == "block"
                    )
                )
                or 0
            ),
            "sandbox_only": True,
            "note_ka": "მეტრიკები მხოლოდ მიმდინარე ოჯახის რეალურ მონაცემებზეა.",
        }
    )


@router.get("/notifications")
def notifications(identity: Identity = Depends(get_identity), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Notification).where(Notification.family_id == identity.family_id).order_by(Notification.created_at.desc()).limit(50)
    ).all()
    return jsonable(
        [
            {
                "id": n.id,
                "kind": n.kind,
                "title": n.title,
                "body": n.body,
                "read": n.read,
                "created_at": iso(n.created_at),
            }
            for n in rows
        ]
    )


# --------------------------------------------------------------------------- #
# webhooks (signature verified; mock provider only by default)
# --------------------------------------------------------------------------- #
@router.post("/webhooks/payments/mock")
async def mock_webhook(request: Request, db: Session = Depends(get_db), x_mock_signature: str | None = Header(default=None)):
    raw = await request.body()
    try:
        result = process_mock_webhook(db, raw, x_mock_signature or "", settings.mock_webhook_secret)
    except WebhookError as exc:
        return JSONResponse(status_code=exc.status_code, content={"ok": False, "error": exc.message})
    return JSONResponse(status_code=200, content=jsonable(result))


@router.post("/webhooks/payments/tbc")
async def tbc_webhook(request: Request, db: Session = Depends(get_db)):
    payload = await request.json()
    if not isinstance(payload, dict):
        return JSONResponse(status_code=400, content={"ok": False, "error": "invalid_payload"})
    try:
        result = process_tbc_callback(db, payload)
    except WebhookError as exc:
        return JSONResponse(status_code=exc.status_code, content={"ok": False, "error": exc.message})
    return JSONResponse(status_code=200, content=jsonable(result))
