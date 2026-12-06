from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ChatHistoryMessage(BaseModel):
    role: str = Field(default="user", max_length=16)
    content: str = Field(default="", max_length=2000)


class AgentRequest(BaseModel):
    message: str = Field(min_length=2, max_length=2000)
    basket_id: str | None = Field(default=None, max_length=40)
    history: list[ChatHistoryMessage] = Field(default_factory=list, max_length=12)


class ApprovalRequest(BaseModel):
    expected_total: float | None = None
    basket_id: str | None = None
    note: str = ""
    provider: str = "mock"


class RejectionRequest(BaseModel):
    note: str = ""


class PaymentRequest(BaseModel):
    provider: str = "mock"


class ManualBasketItem(BaseModel):
    product_id: str = Field(min_length=1, max_length=40)
    merchant_id: str = Field(min_length=1, max_length=40)
    quantity: int = Field(default=1, ge=1, le=10)


class ManualBasketCreate(BaseModel):
    items: list[ManualBasketItem] = Field(min_length=1, max_length=40)
    note: str = Field(default="", max_length=500)


class BasketItemUpdate(BaseModel):
    """User edit of one basket line: quantity and/or a different product offer."""

    quantity: int | None = Field(default=None, ge=1, le=10)
    product_id: str | None = Field(default=None, min_length=1, max_length=40)
    merchant_id: str | None = Field(default=None, min_length=1, max_length=40)


class RefundRequest(BaseModel):
    amount: float | None = Field(default=None, ge=0.01, le=100000)
    reason: str = Field(default="მომხმარებლის მოთხოვნა", max_length=200)


class IssueReport(BaseModel):
    kind: str
    description: str = Field(default="", max_length=2000)
    affected_item: str | None = None
    evidence: dict[str, Any] = Field(default_factory=dict)


class PolicyUpdate(BaseModel):
    policy: dict[str, Any] = Field(default_factory=dict)
    preferences: dict[str, Any] = Field(default_factory=dict)


class DemoFlagUpdate(BaseModel):
    enabled: bool


class InjectionTest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class MoneyRequestCreate(BaseModel):
    amount: float = Field(gt=0, le=100000)
    reason: str = Field(min_length=2, max_length=500)
    to_member_id: str


class MoneyRequestResolve(BaseModel):
    action: str  # approve | decline
    note: str = ""


class CallbackPayload(BaseModel):
    event_id: str
    provider: str = "mock"
    transaction_ref: str
    status: str
    amount: float
    currency: str = "GEL"


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    family_name: str = Field(default="", max_length=160)
    city: str = Field(default="თბილისი", max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class TbcCardCreate(BaseModel):
    holder_name: str = Field(min_length=2, max_length=120)
    pan: str = Field(min_length=12, max_length=25)
    expiry_month: int = Field(ge=1, le=12)
    expiry_year: int = Field(ge=2026, le=2100)
    make_default: bool = True


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    city: str | None = Field(default=None, max_length=80)
    address_line: str | None = Field(default=None, max_length=500)
    entrance: str | None = Field(default=None, max_length=20)
    floor: str | None = Field(default=None, max_length=20)
    apartment: str | None = Field(default=None, max_length=20)
    preferred_delivery_window: str | None = Field(default=None, max_length=60)
    courier_note: str | None = Field(default=None, max_length=500)

