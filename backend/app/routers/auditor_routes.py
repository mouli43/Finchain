import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import require_roles
from ..database import get_db
from ..ledger import verify_ledger_integrity
from ..models import LedgerBlock, Loan, User

router = APIRouter(prefix="/auditor", tags=["Auditor"])


@router.get("/loans/{loan_id}/timeline")
def get_loan_timeline(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("AUDITOR", "ADMIN")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    blocks = (
        db.query(LedgerBlock)
        .filter(LedgerBlock.loan_id == loan_id)
        .order_by(LedgerBlock.id.asc())
        .all()
    )
    return {
        "loan_id": loan.id,
        "chain_loan_id": loan.chain_loan_id,
        "status": loan.status,
        "agreement_cid": loan.agreement_cid,
        "events": [
            {
                "block_id": b.id,
                "event_type": b.event_type,
                "actor_did": b.actor_did,
                "actor_role": b.actor_role,
                "tx_hash": b.tx_hash,
                "data_hash": b.data_hash,
                "prev_hash": b.prev_hash,
                "block_hash": b.block_hash,
                "timestamp": b.timestamp,
                "payload": json.loads(b.payload_json),
            }
            for b in blocks
        ],
    }


@router.get("/verify")
def verify_integrity(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("AUDITOR", "ADMIN")),
):
    return verify_ledger_integrity(db)
