"""Local MVP authentication helpers.

This is deliberately simple and dependency-free:

* passwords are hashed with PBKDF2-HMAC-SHA256 (stdlib only);
* sessions are opaque random bearer tokens stored in the database;
* demo accounts share the password from ``DEMO_PASSWORD`` below.

It is stronger than the old ``X-User-Id`` demo header, but it is still not a
production identity provider (no email verification, no password reset, no
rate limiting, no MFA). See README "REAL vs MOCK".
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import AuthCredential, AuthSession, User, utcnow

DEMO_PASSWORD = "demo1234"
PASSWORD_ITERATIONS = 120_000
SESSION_TTL_DAYS = 30
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(email: str) -> str:
    return email.strip().lower()


def is_valid_email(email: str) -> bool:
    return bool(EMAIL_RE.match(email))


def hash_password(password: str, *, iterations: int = PASSWORD_ITERATIONS) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return f"pbkdf2_sha256${iterations}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, iterations_s, salt_hex, digest_hex = encoded.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations_s)
        )
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


def get_credential(db: Session, user_id: str) -> AuthCredential | None:
    return db.get(AuthCredential, user_id)


def set_password(db: Session, user_id: str, password: str) -> AuthCredential:
    credential = db.get(AuthCredential, user_id)
    if credential is None:
        credential = AuthCredential(user_id=user_id, password_hash=hash_password(password))
        db.add(credential)
    else:
        credential.password_hash = hash_password(password)
        credential.updated_at = utcnow()
    return credential


def ensure_credential(db: Session, user: User, password: str = DEMO_PASSWORD) -> AuthCredential:
    credential = db.get(AuthCredential, user.id)
    if credential is None:
        credential = AuthCredential(user_id=user.id, password_hash=hash_password(password))
        db.add(credential)
        db.flush()
    return credential


def issue_session(db: Session, user_id: str, *, days: int = SESSION_TTL_DAYS) -> AuthSession:
    session = AuthSession(
        token=secrets.token_urlsafe(32),
        user_id=user_id,
        expires_at=utcnow() + timedelta(days=days),
    )
    db.add(session)
    db.flush()
    return session


def resolve_session(db: Session, token: str) -> AuthSession | None:
    session = db.get(AuthSession, token)
    if session is None:
        return None
    if session.revoked or session.expires_at <= utcnow():
        return None
    return session


def revoke_session(db: Session, token: str) -> bool:
    session = db.get(AuthSession, token)
    if session is None:
        return False
    session.revoked = True
    return True


def find_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))
