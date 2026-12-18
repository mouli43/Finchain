import json
import sys
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..blockchain import blockchain_client
from ..config import ML_DIR
from ..database import get_db
from ..ledger import append_ledger_block
from ..models import ActivityLog, Document, LedgerBlock, Loan, LoanProduct, Repayment, User
from ..pdf_gen import generate_loan_agreement_pdf
from ..schemas import DecisionRequest, DemoInvalidActionRequest, LoanApplyRequest, RepayRequest
from ..storage import store_bytes

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from predict import predict_risk  # noqa: E402

router = APIRouter(tags=["Loans"])


def _compute_emi_schedule(principal: float, annual_rate: float, tenure_months: int, repaid_amount: float) -> list[dict]:
    r = (annual_rate / 100.0) / 12.0
    if r > 0:
        emi = principal * r * ((1 + r) ** tenure_months) / (((1 + r) ** tenure_months) - 1)
    else:
        emi = principal / tenure_months
    monthly_principal = principal / tenure_months
    schedule = []
    remaining_repaid = repaid_amount
    for m in range(1, tenure_months + 1):
        paid = remaining_repaid >= monthly_principal - 0.01
        remaining_repaid = max(0.0, remaining_repaid - monthly_principal)
        schedule.append(
            {
                "installment": m,
                "emi_amount": round(emi, 2),
                "principal_component": round(monthly_principal, 2),
                "status": "Paid" if paid else "Due",
            }
        )
    return schedule


def _serialize_loan(loan: Loan, db: Session, include_details: bool = False) -> dict:
    borrower = db.query(User).filter(User.id == loan.borrower_id).first()
    data = {
        "id": loan.id,
        "chain_loan_id": loan.chain_loan_id,
        "borrower_id": loan.borrower_id,
        "borrower_name": borrower.full_name if borrower else "Unknown",
        "borrower_did": borrower.did if borrower else "",
        "product_id": loan.product_id,
        "requested_amount": loan.requested_amount,
        "tenure_months": loan.tenure_months,
        "interest_rate_annual": loan.interest_rate_annual,
        "purpose": loan.purpose,
        "monthly_income": loan.monthly_income,
        "repayment_history_score": loan.repayment_history_score,
        "existing_debt_ratio": loan.existing_debt_ratio,
        "employment_years": loan.employment_years,
        "num_past_loans": loan.num_past_loans,
        "past_defaults": loan.past_defaults,
        "risk_category": loan.risk_category,
        "risk_score": loan.risk_score,
        "risk_probabilities": json.loads(loan.risk_probabilities_json),
        "top_factors": json.loads(loan.top_factors_json),
        "explainability_method": loan.explainability_method,
        "anomaly_flag": loan.anomaly_flag,
        "anomaly_note": loan.anomaly_note,
        "status": loan.status,
        "decision_reason": loan.decision_reason,
        "disbursed_amount": loan.disbursed_amount,
        "repaid_amount": loan.repaid_amount,
        "outstanding_balance": loan.outstanding_balance,
        "agreement_cid": loan.agreement_cid,
        "created_at": loan.created_at.isoformat() if loan.created_at else None,
        "updated_at": loan.updated_at.isoformat() if loan.updated_at else None,
    }
    if include_details:
        docs = db.query(Document).filter(Document.loan_id == loan.id).all()
        repayments = db.query(Repayment).filter(Repayment.loan_id == loan.id).all()
        events = (
            db.query(LedgerBlock)
            .filter(LedgerBlock.loan_id == loan.id)
            .order_by(LedgerBlock.id.asc())
            .all()
        )
        data["documents"] = [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "filename": d.filename,
                "cid": d.cid,
                "sha256_hash": d.sha256_hash,
                "storage_mode": d.storage_mode,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in docs
        ]
        data["repayments"] = [
            {
                "id": r.id,
                "amount": r.amount,
                "tx_hash": r.tx_hash,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in repayments
        ]
        data["timeline"] = [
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
            for b in events
        ]
        data["emi_schedule"] = _compute_emi_schedule(
            loan.requested_amount,
            loan.interest_rate_annual,
            loan.tenure_months,
            loan.repaid_amount or 0.0,
        )
    return data


@router.get("/products")
def list_products(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    products = db.query(LoanProduct).filter(LoanProduct.is_active == True).all()  # noqa: E712
    return [
        {
            "id": p.id,
            "name": p.name,
            "min_amount": p.min_amount,
            "max_amount": p.max_amount,
            "interest_rate_annual": p.interest_rate_annual,
            "min_tenure_months": p.min_tenure_months,
            "max_tenure_months": p.max_tenure_months,
            "description": p.description,
            "is_active": p.is_active,
        }
        for p in products
    ]


@router.post("/loans/apply")
def apply_loan(
    payload: LoanApplyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("BORROWER")),
):
    interest_rate = 12.0
    if payload.product_id is not None:
        product = db.query(LoanProduct).filter(LoanProduct.id == payload.product_id, LoanProduct.is_active == True).first()  # noqa: E712
        if not product:
            raise HTTPException(status_code=404, detail="Selected loan product not found")
        if not (product.min_amount <= payload.requested_amount <= product.max_amount):
            raise HTTPException(
                status_code=400,
                detail=f"Amount must be between {product.min_amount} and {product.max_amount} for {product.name}",
            )
        if not (product.min_tenure_months <= payload.tenure_months <= product.max_tenure_months):
            raise HTTPException(
                status_code=400,
                detail=f"Tenure must be between {product.min_tenure_months} and {product.max_tenure_months} months",
            )
        interest_rate = product.interest_rate_annual

    # 1. Run AI/ML risk assessment
    ml_result = predict_risk(
        {
            "monthly_income": payload.monthly_income,
            "repayment_history_score": payload.repayment_history_score,
            "requested_amount": payload.requested_amount,
            "tenure_months": payload.tenure_months,
            "existing_debt_ratio": payload.existing_debt_ratio,
            "employment_years": payload.employment_years,
            "num_past_loans": payload.num_past_loans,
            "past_defaults": payload.past_defaults,
        }
    )

    # 2. Submit on-chain if Hardhat is reachable
    chain_loan_id = None
    apply_tx = "OFFCHAIN_LEDGER_ONLY"
    if blockchain_client.get_status()["connected"]:
        try:
            chain_res = blockchain_client.apply_loan(current_user.wallet_address, int(round(payload.requested_amount)))
            chain_loan_id = chain_res["chain_loan_id"]
            apply_tx = chain_res["tx_hash"]
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Smart contract revert: {exc}")

    loan = Loan(
        chain_loan_id=chain_loan_id,
        borrower_id=current_user.id,
        product_id=payload.product_id,
        requested_amount=payload.requested_amount,
        tenure_months=payload.tenure_months,
        interest_rate_annual=interest_rate,
        purpose=payload.purpose,
        monthly_income=payload.monthly_income,
        repayment_history_score=payload.repayment_history_score,
        existing_debt_ratio=payload.existing_debt_ratio,
        employment_years=payload.employment_years,
        num_past_loans=payload.num_past_loans,
        past_defaults=payload.past_defaults,
        risk_category=ml_result["risk_category"],
        risk_score=ml_result["risk_score"],
        risk_probabilities_json=json.dumps(ml_result["probabilities"]),
        top_factors_json=json.dumps(ml_result["top_factors"]),
        explainability_method=ml_result["explainability_method"],
        anomaly_flag=ml_result["anomaly_flag"],
        anomaly_note=ml_result["anomaly_note"],
        status="Applied",
        outstanding_balance=0.0,
    )
    db.add(loan)
    db.commit()
    db.refresh(loan)

    # 3. Record ApplicationSubmitted + RiskScored in hash-linked ledger
    append_ledger_block(
        db,
        loan=loan,
        event_type="ApplicationSubmitted",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={"requested_amount": loan.requested_amount, "tenure_months": loan.tenure_months, "chain_loan_id": chain_loan_id},
        tx_hash=apply_tx,
    )
    append_ledger_block(
        db,
        loan=loan,
        event_type="RiskScored",
        actor_did="did:demo:ml-risk-engine",
        actor_role="AI_ENGINE",
        details={
            "risk_category": loan.risk_category,
            "risk_score": loan.risk_score,
            "anomaly_flag": loan.anomaly_flag,
            "explainability_method": loan.explainability_method,
        },
        tx_hash="AI_OFFCHAIN_EVENT",
    )
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="LOAN_APPLIED",
            details=f"Loan #{loan.id} ({loan.requested_amount}) scored {loan.risk_category} ({loan.risk_score}/100)",
        )
    )
    db.commit()
    return _serialize_loan(loan, db, include_details=True)


@router.get("/loans")
def list_loans(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = db.query(Loan)
    if current_user.role == "BORROWER":
        query = query.filter(Loan.borrower_id == current_user.id)
    loans = query.order_by(Loan.id.desc()).all()
    return [_serialize_loan(l, db, include_details=False) for l in loans]


@router.get("/loans/{loan_id}")
def get_loan(loan_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if current_user.role == "BORROWER" and loan.borrower_id != current_user.id:
        raise HTTPException(status_code=403, detail="Borrowers can only access their own loans")
    return _serialize_loan(loan, db, include_details=True)


@router.post("/loans/{loan_id}/approve")
def approve_loan(
    loan_id: int,
    payload: DecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("LENDER")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if loan.status != "Applied":
        raise HTTPException(status_code=400, detail=f"Cannot approve loan in '{loan.status}' status")

    tx_hash = "OFFCHAIN_LEDGER_ONLY"
    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        try:
            tx_hash = blockchain_client.approve_loan(current_user.wallet_address, loan.chain_loan_id, payload.reason)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Smart contract revert: {exc}")

    loan.status = "Approved"
    loan.decision_reason = payload.reason
    loan.approved_by = current_user.id
    db.commit()
    db.refresh(loan)

    append_ledger_block(
        db,
        loan=loan,
        event_type="Approved",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={"reason": payload.reason},
        tx_hash=tx_hash,
    )

    # Generate Agreement PDF -> store on IPFS / fallback CAS -> record DocumentStored
    borrower = db.query(User).filter(User.id == loan.borrower_id).first()
    pdf_bytes = generate_loan_agreement_pdf(
        loan_id=loan.id,
        chain_loan_id=loan.chain_loan_id,
        borrower_name=borrower.full_name if borrower else "Demo Borrower",
        borrower_did=borrower.did if borrower else "did:demo:unknown",
        principal=loan.requested_amount,
        tenure_months=loan.tenure_months,
        interest_rate_annual=loan.interest_rate_annual,
        risk_category=loan.risk_category,
        risk_score=loan.risk_score,
        decision_reason=payload.reason,
        lender_did=current_user.did,
    )
    stored = store_bytes(pdf_bytes, f"loan_{loan.id}_agreement.pdf")
    doc_tx = "OFFCHAIN_LEDGER_ONLY"
    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        try:
            doc_tx = blockchain_client.set_agreement_cid(current_user.wallet_address, loan.chain_loan_id, stored["cid"])
        except ValueError:
            pass

    loan.agreement_cid = stored["cid"]
    doc = Document(
        loan_id=loan.id,
        doc_type="AGREEMENT_PDF",
        filename=f"loan_{loan.id}_agreement.pdf",
        cid=stored["cid"],
        sha256_hash=stored["sha256_hash"],
        storage_mode=stored["storage_mode"],
        uploaded_by=current_user.id,
    )
    db.add(doc)
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="LOAN_APPROVED",
            details=f"Approved Loan #{loan.id}; Agreement CID {stored['cid']} ({stored['storage_mode']})",
        )
    )
    db.commit()
    db.refresh(loan)

    append_ledger_block(
        db,
        loan=loan,
        event_type="DocumentStored",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={
            "doc_type": "AGREEMENT_PDF",
            "cid": stored["cid"],
            "sha256_hash": stored["sha256_hash"],
            "storage_mode": stored["storage_mode"],
        },
        tx_hash=doc_tx,
    )
    return _serialize_loan(loan, db, include_details=True)


@router.post("/loans/{loan_id}/reject")
def reject_loan(
    loan_id: int,
    payload: DecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("LENDER")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if loan.status != "Applied":
        raise HTTPException(status_code=400, detail=f"Cannot reject loan in '{loan.status}' status")

    tx_hash = "OFFCHAIN_LEDGER_ONLY"
    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        try:
            tx_hash = blockchain_client.reject_loan(current_user.wallet_address, loan.chain_loan_id, payload.reason)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Smart contract revert: {exc}")

    loan.status = "Rejected"
    loan.decision_reason = payload.reason
    loan.approved_by = current_user.id
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="LOAN_REJECTED",
            details=f"Rejected Loan #{loan.id}: {payload.reason}",
        )
    )
    db.commit()
    db.refresh(loan)

    append_ledger_block(
        db,
        loan=loan,
        event_type="Rejected",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={"reason": payload.reason},
        tx_hash=tx_hash,
    )
    return _serialize_loan(loan, db, include_details=True)


@router.post("/loans/{loan_id}/disburse")
def disburse_loan(
    loan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("LENDER")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    tx_hash = "OFFCHAIN_LEDGER_ONLY"
    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        try:
            tx_hash = blockchain_client.disburse(current_user.wallet_address, loan.chain_loan_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Smart contract revert: {exc}")
    else:
        if loan.status in ("Disbursed", "Repaid"):
            raise HTTPException(status_code=400, detail="Loan already disbursed")
        if loan.status != "Approved":
            raise HTTPException(status_code=400, detail="Cannot disburse unapproved loan")

    loan.status = "Disbursed"
    loan.disbursed_amount = loan.requested_amount
    loan.outstanding_balance = loan.requested_amount
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="LOAN_DISBURSED",
            details=f"Disbursed {loan.requested_amount} test tokens for Loan #{loan.id}",
        )
    )
    db.commit()
    db.refresh(loan)

    append_ledger_block(
        db,
        loan=loan,
        event_type="Disbursed",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={"disbursed_amount": loan.disbursed_amount},
        tx_hash=tx_hash,
    )
    return _serialize_loan(loan, db, include_details=True)


@router.post("/loans/{loan_id}/repay")
def repay_loan(
    loan_id: int,
    payload: RepayRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("BORROWER")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if loan.borrower_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the borrower of this loan can repay it")

    tx_hash = "OFFCHAIN_LEDGER_ONLY"
    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        try:
            tx_hash = blockchain_client.repay(
                current_user.wallet_address, loan.chain_loan_id, int(round(payload.amount))
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Smart contract revert: {exc}")
    else:
        if loan.status == "Repaid":
            raise HTTPException(status_code=400, detail="Cannot repay a closed loan")
        if loan.status != "Disbursed":
            raise HTTPException(status_code=400, detail="Cannot repay a non-disbursed loan")
        if payload.amount > loan.outstanding_balance + 1e-6:
            raise HTTPException(status_code=400, detail="Repayment exceeds outstanding balance")

    loan.repaid_amount = round((loan.repaid_amount or 0.0) + payload.amount, 2)
    loan.outstanding_balance = round(max(0.0, loan.requested_amount - loan.repaid_amount), 2)
    if loan.outstanding_balance <= 0.01:
        loan.outstanding_balance = 0.0
        loan.status = "Repaid"

    repayment = Repayment(
        loan_id=loan.id,
        amount=payload.amount,
        tx_hash=tx_hash,
        paid_by=current_user.id,
    )
    db.add(repayment)
    db.add(
        ActivityLog(
            actor_email=current_user.email,
            actor_role=current_user.role,
            action="LOAN_REPAID",
            details=f"Repaid {payload.amount} on Loan #{loan.id} (status: {loan.status})",
        )
    )
    db.commit()
    db.refresh(loan)

    append_ledger_block(
        db,
        loan=loan,
        event_type="Repaid",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={
            "amount": payload.amount,
            "total_repaid": loan.repaid_amount,
            "outstanding_balance": loan.outstanding_balance,
            "new_status": loan.status,
        },
        tx_hash=tx_hash,
    )
    return _serialize_loan(loan, db, include_details=True)


@router.post("/loans/{loan_id}/demo-invalid")
def demo_invalid_action(
    loan_id: int,
    payload: DemoInvalidActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("BORROWER", "LENDER", "ADMIN")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")

    defaults = blockchain_client.get_default_accounts()
    borrower = db.query(User).filter(User.id == loan.borrower_id).first()
    borrower_addr = borrower.wallet_address if borrower else defaults["borrower"]
    lender_addr = defaults["lender"]

    if loan.chain_loan_id and blockchain_client.get_status()["connected"]:
        result = blockchain_client.trigger_invalid_action(
            action=payload.action,
            chain_loan_id=loan.chain_loan_id,
            borrower_addr=borrower_addr,
            lender_addr=lender_addr,
        )
        return result

    # Fallback simulation if Hardhat node is offline
    fallback_reasons = {
        "double_disburse": "Loan already disbursed",
        "disburse_unapproved": "Cannot disburse unapproved loan",
        "over_repay": "Repayment exceeds outstanding balance",
        "borrower_approve": "Only lender can approve, reject, or disburse",
    }
    return {
        "reverted": True,
        "action": payload.action,
        "chain_loan_id": loan.chain_loan_id,
        "revert_reason": fallback_reasons.get(payload.action, "Invalid smart contract state transition"),
        "note": "Hardhat RPC offline; returned contract invariant rule.",
    }
