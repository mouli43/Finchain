import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import VALID_ROLES, require_roles
from ..database import get_db
from ..ledger import loan_state_snapshot
from ..models import ActivityLog, Loan, LoanProduct, TamperBackup, User
from ..schemas import ProductCreate, ProductUpdate, UserRoleUpdate

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/users")
def list_users(db: Session = Depends(get_db), current_user: User = Depends(require_roles("ADMIN"))):
    users = db.query(User).order_by(User.id.asc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role,
            "did": u.did,
            "wallet_address": u.wallet_address,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.patch("/users/{user_id}/role")
def update_user(
    user_id: int,
    payload: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if payload.role is not None:
        role_up = payload.role.upper()
        if role_up not in VALID_ROLES:
            raise HTTPException(status_code=400, detail="Invalid role")
        user.role = role_up
    if payload.is_active is not None:
        user.is_active = payload.is_active
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="USER_UPDATED",
            details=f"Updated {user.email} -> role={user.role}, active={user.is_active}",
        )
    )
    db.commit()
    return {"id": user.id, "email": user.email, "role": user.role, "is_active": user.is_active}


@router.post("/products")
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    if db.query(LoanProduct).filter(LoanProduct.name == payload.name).first():
        raise HTTPException(status_code=409, detail="Product name already exists")
    prod = LoanProduct(**payload.model_dump())
    db.add(prod)
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="PRODUCT_CREATED",
            details=f"Created loan product '{payload.name}'",
        )
    )
    db.commit()
    db.refresh(prod)
    return prod


@router.put("/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    prod = db.query(LoanProduct).filter(LoanProduct.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(prod, k, v)
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="PRODUCT_UPDATED",
            details=f"Updated loan product #{product_id}",
        )
    )
    db.commit()
    db.refresh(prod)
    return prod


@router.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    prod = db.query(LoanProduct).filter(LoanProduct.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    prod.is_active = False
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="PRODUCT_DEACTIVATED",
            details=f"Deactivated loan product #{product_id}",
        )
    )
    db.commit()
    return {"deleted": True, "id": product_id}


@router.get("/activity")
def get_activity(db: Session = Depends(get_db), current_user: User = Depends(require_roles("ADMIN", "AUDITOR"))):
    logs = db.query(ActivityLog).order_by(ActivityLog.id.desc()).limit(100).all()
    return [
        {
            "id": l.id,
            "actor_email": l.actor_email,
            "actor_role": l.actor_role,
            "action": l.action,
            "details": l.details,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]


@router.post("/tamper/{loan_id}")
def simulate_tampering(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    # Save backup if not already tampered
    existing_backup = (
        db.query(TamperBackup)
        .filter(TamperBackup.target_table == "loans", TamperBackup.target_id == loan.id)
        .first()
    )
    if not existing_backup:
        snapshot = loan_state_snapshot(loan)
        db.add(
            TamperBackup(
                target_table="loans",
                target_id=loan.id,
                original_snapshot_json=json.dumps(snapshot),
            )
        )

    # Directly mutate off-chain DB record WITHOUT recording a ledger block
    old_amount = loan.requested_amount
    old_risk = loan.risk_score
    loan.requested_amount = round(old_amount + 50000.0, 2)
    loan.risk_score = 5
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="SIMULATE_TAMPERING",
            details=f"Directly modified Loan #{loan.id} amount ({old_amount} -> {loan.requested_amount}) and risk_score ({old_risk} -> 5) in DB",
        )
    )
    db.commit()
    return {
        "tampered": True,
        "loan_id": loan.id,
        "modified_fields": {
            "requested_amount": {"from": old_amount, "to": loan.requested_amount},
            "risk_score": {"from": old_risk, "to": 5},
        },
    }


@router.post("/restore/{loan_id}")
def restore_tampered_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("ADMIN")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    backup = (
        db.query(TamperBackup)
        .filter(TamperBackup.target_table == "loans", TamperBackup.target_id == loan.id)
        .first()
    )
    if not backup:
        raise HTTPException(status_code=404, detail="No tamper backup found for this loan")

    snap = json.loads(backup.original_snapshot_json)
    loan.requested_amount = snap["requested_amount"]
    loan.tenure_months = snap["tenure_months"]
    loan.status = snap["status"]
    loan.risk_category = snap["risk_category"]
    loan.risk_score = snap["risk_score"]
    loan.disbursed_amount = snap["disbursed_amount"]
    loan.repaid_amount = snap["repaid_amount"]
    loan.outstanding_balance = snap["outstanding_balance"]
    loan.agreement_cid = snap["agreement_cid"]

    db.delete(backup)
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="RESTORE_TAMPERED_RECORD",
            details=f"Restored Loan #{loan.id} from tamper backup",
        )
    )
    db.commit()
    return {"restored": True, "loan_id": loan.id}
