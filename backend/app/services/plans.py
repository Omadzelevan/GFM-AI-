"""Monthly subscription plan catalog (the SaaS revenue side of the MVP).

Prices are demo GEL amounts. Subscribing never charges a card in this build:
the billing result is explicitly labelled sandbox. A production integration
would create a TBC recurring-payment / merchant-initiated transaction behind
the same plan identifiers.

Every plan is described like a product: image, long description, measurable
parameters and the list of rights (what the family may actually do) it grants.
"""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import FamilySubscription, utcnow

PLANS: list[dict] = [
    {
        "id": "free",
        "name_ka": "უფასო",
        "price": 0.0,
        "currency": "GEL",
        "tagline_ka": "გააცანი ოჯახი AI-ს და ნახე დაზოგვა.",
        "highlight": False,
        "image_url": "/plans/free.jpg",
        "description_ka": (
            "საწყისი პაკეტი პატარა ოჯახისთვის: ასისტენტი ისწავლის თქვენს ჩვევებს, "
            "შეადარებს ფასებს მაღაზიებში და შემოგთავაზებს კვირეულ კალათას. "
            "გადახდა უსაფრთხოა, ბარათი არ იჭრება."
        ),
        "parameters": [
            {"label_ka": "ოჯახის წევრები", "value_ka": "4-მდე"},
            {"label_ka": "ავტონომიური ლიმიტი", "value_ka": "100 ₾"},
            {"label_ka": "მაღაზიები", "value_ka": "5 მაღაზია"},
            {"label_ka": "მხარდაჭერა", "value_ka": "ელფოსტა, 48 საათი"},
            {"label_ka": "ასისტენტის გაშვება", "value_ka": "კვირაში 3-ჯერ"},
        ],
        "rights": [
            {"key": "ai_planning", "label_ka": "AI კალათის დაგეგმვა", "detail_ka": "კვირაში 3 მოთხოვნამდე", "granted": True},
            {"key": "price_compare", "label_ka": "ფასების შედარება", "detail_ka": "5 მაღაზიაში", "granted": True},
            {"key": "budget_control", "label_ka": "ბიუჯეტის კონტროლი", "detail_ka": "თვიური და კვირეული ლიმიტები", "granted": True},
            {"key": "autonomous_purchase", "label_ka": "ავტონომიური შესყიდვა", "detail_ka": "100 ₾-მდე დამტკიცების გარეშე", "granted": True},
            {"key": "recurring_basket", "label_ka": "გამეორებადი კალათა", "detail_ka": "ხელით, ავტომატური შეხსენებით", "granted": False},
            {"key": "tbc_card", "label_ka": "TBC ბარათის დამატება", "detail_ka": "ხელმისაწვდომია „ოჯახი“ პაკეტიდან", "granted": False},
            {"key": "family_money_requests", "label_ka": "ოჯახის თანხის მოთხოვნები", "detail_ka": "ხელმისაწვდომია „ოჯახი“ პაკეტიდან", "granted": False},
            {"key": "advanced_security_log", "label_ka": "გაფართოებული უსაფრთხოების ჟურნალი", "detail_ka": "ხელმისაწვდომია „ოჯახი პლუსი“-ში", "granted": False},
        ],
        "features": [
            "1 ოჯახი · 4 წევრამდე",
            "კვირეული კალათის AI დაგეგმვა",
            "ფასების შედარება 5 მაღაზიაში",
            "ბიუჯეტის კონტროლი",
            "უსაფრთხო გადახდა",
        ],
        "limits_ka": "ავტონომიური ლიმიტი 100 ₾",
    },
    {
        "id": "family",
        "name_ka": "ოჯახი",
        "price": 19.9,
        "currency": "GEL",
        "tagline_ka": "ყოველკვირეული შესყიდვები ავტომატურად, უსაფრთხოდ.",
        "highlight": True,
        "image_url": "/plans/family.jpg",
        "description_ka": (
            "ყველაზე პოპულარული პაკეტი აქტიური ოჯახისთვის: ავტომატური გამეორებადი კალათა, "
            "TBC ბარათი და გადახდების ისტორია, პარტნიორი მაღაზიები და ოჯახის წევრებს შორის "
            "თანხის მოთხოვნა. ასისტენტი მუშაობს უფრო მაღალი ავტონომიური ლიმიტით."
        ),
        "parameters": [
            {"label_ka": "ოჯახის წევრები", "value_ka": "4-მდე"},
            {"label_ka": "ავტონომიური ლიმიტი", "value_ka": "300 ₾"},
            {"label_ka": "მაღაზიები", "value_ka": "ყველა მაღაზია + პარტნიორები"},
            {"label_ka": "მხარდაჭერა", "value_ka": "ელფოსტა, 24 საათი"},
            {"label_ka": "ასისტენტის გაშვება", "value_ka": "ულიმიტო"},
        ],
        "rights": [
            {"key": "ai_planning", "label_ka": "AI კალათის დაგეგმვა", "detail_ka": "ულიმიტო მოთხოვნა", "granted": True},
            {"key": "price_compare", "label_ka": "ფასების შედარება", "detail_ka": "ყველა პარტნიორ მაღაზიაში", "granted": True},
            {"key": "budget_control", "label_ka": "ბიუჯეტის კონტროლი", "detail_ka": "თვიური, კვირეული და ავტონომიური ლიმიტები", "granted": True},
            {"key": "autonomous_purchase", "label_ka": "ავტონომიური შესყიდვა", "detail_ka": "300 ₾-მდე დამტკიცების გარეშე", "granted": True},
            {"key": "recurring_basket", "label_ka": "გამეორებადი კალათა", "detail_ka": "ავტომატური შეხსენება და ერთი დაწკაპუნებით შეკვეთა", "granted": True},
            {"key": "tbc_card", "label_ka": "TBC ბარათის დამატება", "detail_ka": "ბარათი, მხოლოდ ბოლო 4 ციფრი", "granted": True},
            {"key": "family_money_requests", "label_ka": "ოჯახის თანხის მოთხოვნები", "detail_ka": "ბიუჯეტის ნაკლოვანების განაწილება", "granted": True},
            {"key": "advanced_security_log", "label_ka": "გაფართოებული უსაფრთხოების ჟურნალი", "detail_ka": "ხელმისაწვდომია „ოჯახი პლუსი“-ში", "granted": False},
        ],
        "features": [
            "ყველაფერი უფასოში",
            "ავტომატური გამეორებადი კალათა",
            "TBC ბარათის დამატება",
            "TBC გადახდების ისტორია და ანალიზი",
            "პარტნიორი მაღაზიები",
            "ოჯახის თანხის მოთხოვნები",
        ],
        "limits_ka": "ავტონომიური ლიმიტი 300 ₾",
    },
    {
        "id": "family_plus",
        "name_ka": "ოჯახი პლუსი",
        "price": 39.9,
        "currency": "GEL",
        "tagline_ka": "მრავალშვილიანი ოჯახისთვის და უფრო მაღალი ლიმიტებისთვის.",
        "highlight": False,
        "image_url": "/plans/family-plus.jpg",
        "description_ka": (
            "მაქსიმალური პაკეტი დიდი ოჯახისთვის: 8 წევრამდე, ყველაზე მაღალი ავტონომიური "
            "ლიმიტი, პრიორიტეტული მხარდაჭერა და გაფართოებული უსაფრთხოების ჟურნალი. "
            "ყოველთვიური დაზოგვის ანგარიში გიჩვენებთ, რამდენი დაზოგა ოჯახმა."
        ),
        "parameters": [
            {"label_ka": "ოჯახის წევრები", "value_ka": "8-მდე"},
            {"label_ka": "ავტონომიური ლიმიტი", "value_ka": "600 ₾"},
            {"label_ka": "მაღაზიები", "value_ka": "ყველა მაღაზია + პარტნიორები"},
            {"label_ka": "მხარდაჭერა", "value_ka": "პრიორიტეტული, 4 საათი"},
            {"label_ka": "ასისტენტის გაშვება", "value_ka": "ულიმიტო"},
        ],
        "rights": [
            {"key": "ai_planning", "label_ka": "AI კალათის დაგეგმვა", "detail_ka": "ულიმიტო მოთხოვნა", "granted": True},
            {"key": "price_compare", "label_ka": "ფასების შედარება", "detail_ka": "ყველა პარტნიორ მაღაზიაში", "granted": True},
            {"key": "budget_control", "label_ka": "ბიუჯეტის კონტროლი", "detail_ka": "თვიური, კვირეული და ავტონომიური ლიმიტები", "granted": True},
            {"key": "autonomous_purchase", "label_ka": "ავტონომიური შესყიდვა", "detail_ka": "600 ₾-მდე დამტკიცების გარეშე", "granted": True},
            {"key": "recurring_basket", "label_ka": "გამეორებადი კალათა", "detail_ka": "ავტომატური შეხსენება და ერთი დაწკაპუნებით შეკვეთა", "granted": True},
            {"key": "tbc_card", "label_ka": "TBC ბარათის დამატება", "detail_ka": "ბარათი, მხოლოდ ბოლო 4 ციფრი", "granted": True},
            {"key": "family_money_requests", "label_ka": "ოჯახის თანხის მოთხოვნები", "detail_ka": "ბიუჯეტის ნაკლოვანების განაწილება", "granted": True},
            {"key": "advanced_security_log", "label_ka": "გაფართოებული უსაფრთხოების ჟურნალი", "detail_ka": "სრული აუდიტი და თვიური დაზოგვის ანგარიში", "granted": True},
        ],
        "features": [
            "ყველაფერი „ოჯახი“ პაკეტში",
            "8 წევრამდე",
            "პრიორიტეტული მხარდაჭერა",
            "გაფართოებული უსაფრთხოების ჟურნალი",
            "თვიური დაზოგვის ანგარიში",
            "მომავალი: მრავალმაღაზიიანი გაყოფა",
        ],
        "limits_ka": "ავტონომიური ლიმიტი 600 ₾",
    },
]

PLAN_BY_ID = {plan["id"]: plan for plan in PLANS}


def plan_public(plan: dict) -> dict:
    return {
        "id": plan["id"],
        "name_ka": plan["name_ka"],
        "price": plan["price"],
        "currency": plan["currency"],
        "tagline_ka": plan["tagline_ka"],
        "highlight": plan["highlight"],
        "image_url": plan["image_url"],
        "description_ka": plan["description_ka"],
        "parameters": plan["parameters"],
        "rights": plan["rights"],
        "features": plan["features"],
        "limits_ka": plan["limits_ka"],
    }


def get_subscription(db: Session, family_id: str) -> FamilySubscription | None:
    return db.scalar(select(FamilySubscription).where(FamilySubscription.family_id == family_id))


def subscription_payload(sub: FamilySubscription | None) -> dict:
    if sub is None:
        plan = PLAN_BY_ID["free"]
        return {
            "plan_id": "free",
            "plan_name_ka": plan["name_ka"],
            "status": "active",
            "price": 0.0,
            "currency": "GEL",
            "started_at": None,
            "renews_at": None,
            "sandbox": True,
        }
    plan = PLAN_BY_ID.get(sub.plan_id or "free", PLAN_BY_ID["free"])
    return {
        "plan_id": sub.plan_id,
        "plan_name_ka": plan["name_ka"],
        "status": sub.status,
        "price": float(sub.price),
        "currency": sub.currency,
        "started_at": sub.started_at.isoformat() + "Z" if sub.started_at else None,
        "renews_at": sub.renews_at.isoformat() + "Z" if sub.renews_at else None,
        "sandbox": True,
    }


def subscribe(db: Session, family_id: str, plan_id: str) -> FamilySubscription:
    plan = PLAN_BY_ID[plan_id]
    sub = get_subscription(db, family_id)
    now = utcnow()
    if sub is None:
        sub = FamilySubscription(
            family_id=family_id,
            plan_id=plan_id,
            status="active",
            price=plan["price"],
            currency=plan["currency"],
            started_at=now,
            renews_at=now + timedelta(days=30),
        )
        db.add(sub)
    else:
        sub.plan_id = plan_id
        sub.status = "active"
        sub.price = plan["price"]
        sub.currency = plan["currency"]
        sub.started_at = now
        sub.renews_at = now + timedelta(days=30)
        sub.cancelled_at = None
    return sub
