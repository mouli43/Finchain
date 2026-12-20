import json
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import VALID_ROLES, create_access_token, get_current_user, hash_password, verify_password
from ..blockchain import blockchain_client
from ..database import get_db
from ..identity import issue_verifiable_credential
from ..models import ActivityLog, User
from ..schemas import LoginRequest, RegisterRequest

router = APIRouter(prefix="/auth", tags=["Auth"])


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "did": user.did,
        "wallet_address": user.wallet_address,
        "credential": json.loads(user.credential_json),
        "credential_signature": user.credential_signature,
        "is_active": user.is_active,
    }


def _pick_wallet_for_role(role: str, user_count: int) -> str:
    defaults = blockchain_client.get_default_accounts()
    if role == "ADMIN":
        return defaults["admin"]
    if role == "LENDER":
        return defaults["lender"]
    if role == "AUDITOR":
        return defaults["auditor"]
    return defaults["borrower"]


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    role = payload.role.upper()
    if role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role}'. Choose from {sorted(VALID_ROLES)}")

    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email is already registered")

    did = f"did:demo:{uuid.uuid4().hex[:12]}"
    wallet = _pick_wallet_for_role(role, db.query(User).count())
    vc, sig = issue_verifiable_credential(
        did=did,
        email=payload.email.lower(),
        full_name=payload.full_name,
        role=role,
        wallet_address=wallet,
    )

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=role,
        did=did,
        wallet_address=wallet,
        credential_json=json.dumps(vc),
        credential_signature=sig,
    )
    db.add(user)
    db.add(
        ActivityLog(
            actor_email=user.email,
            actor_role=user.role,
            action="USER_REGISTERED",
            details=f"Issued DID {did}",
        )
    )
    db.commit()
    db.refresh(user)

    _sync_firebase_user(user.email, payload.password, user.role)

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


# ---------------- Firebase integration ----------------
import os
import sys
from pydantic import BaseModel

# make backend/firebase_auth.py importable
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))


class FirebaseLoginRequest(BaseModel):
    id_token: str


def _sync_firebase_user(email: str, password: str, role: str):
    """Mirror a locally registered user into Firebase (skipped if Firebase is unreachable)."""
    try:
        import firebase_auth  # noqa: F401  (initialises the Firebase app)
        from firebase_admin import auth as fb

        try:
            u = fb.get_user_by_email(email)
        except fb.UserNotFoundError:
            u = fb.create_user(email=email, password=password)
        fb.set_custom_user_claims(u.uid, {"role": role})
    except Exception as e:
        print("Firebase sync skipped:", e)


@router.post("/firebase-login")
def firebase_login(payload: FirebaseLoginRequest, db: Session = Depends(get_db)):
    try:
        from firebase_auth import verify_firebase_token

        info = verify_firebase_token(payload.id_token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid Firebase token")

    email = (info.get("email") or "").lower()
    if not email:
        raise HTTPException(status_code=401, detail="Firebase token has no email")
    role = info.get("role") if info.get("role") in VALID_ROLES else "BORROWER"

    user = db.query(User).filter(User.email == email).first()
    if not user:
        # first time this Firebase user reaches the platform: create local profile + DID credential
        did = f"did:demo:{uuid.uuid4().hex[:12]}"
        wallet = _pick_wallet_for_role(role, db.query(User).count())
        full_name = info.get("name") or email.split("@")[0].title()
        vc, sig = issue_verifiable_credential(
            did=did, email=email, full_name=full_name, role=role, wallet_address=wallet
        )
        user = User(
            email=email,
            full_name=full_name,
            password_hash=hash_password(uuid.uuid4().hex),  # unused, Firebase owns the password
            role=role,
            did=did,
            wallet_address=wallet,
            credential_json=json.dumps(vc),
            credential_signature=sig,
        )
        db.add(user)
        db.add(ActivityLog(actor_email=email, actor_role=role, action="USER_REGISTERED",
                           details=f"Firebase user, issued DID {did}"))
        db.commit()
        db.refresh(user)

    if user.role != role:
        # Firebase claim is the source of truth: sync role and re-sign the credential
        user.role = role
        user.wallet_address = _pick_wallet_for_role(role, 0)
        vc, sig = issue_verifiable_credential(
            did=user.did, email=user.email, full_name=user.full_name,
            role=role, wallet_address=user.wallet_address)
        user.credential_json, user.credential_signature = json.dumps(vc), sig
        db.commit()

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    db.add(ActivityLog(actor_email=user.email, actor_role=user.role,
                       action="LOGIN_FIREBASE", details="Verified Firebase ID token"))
    db.commit()
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}
