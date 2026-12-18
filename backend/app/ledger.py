"""
Hash-linked append-only ledger and integrity verifier.
Mirrors every key loan & document event and stores canonical loan state snapshots
so direct DB tampering is detected immediately with exact block/loan pinpointing.
"""

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Optional
from sqlalchemy.orm import Session

from .models import LedgerBlock, Loan

GENESIS_HASH = "0" * 64


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def canonical_json(data: Any) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), default=str)


def loan_state_snapshot(loan: Loan) -> dict[str, Any]:
    return {
        "loan_id": loan.id,
        "borrower_id": loan.borrower_id,
        "requested_amount": round(float(loan.requested_amount), 2),
        "tenure_months": int(loan.tenure_months),
        "status": loan.status,
        "risk_category": loan.risk_category,
        "risk_score": int(loan.risk_score),
        "disbursed_amount": round(float(loan.disbursed_amount or 0.0), 2),
        "repaid_amount": round(float(loan.repaid_amount or 0.0), 2),
        "outstanding_balance": round(float(loan.outstanding_balance or 0.0), 2),
        "agreement_cid": loan.agreement_cid or "",
    }


def _compute_block_hash(
    block_id: int, prev_hash: str, data_hash: str, tx_hash: str, timestamp: str
) -> str:
    raw = f"{block_id}|{prev_hash}|{data_hash}|{tx_hash}|{timestamp}"
    return sha256_hex(raw)


def append_ledger_block(
    db: Session,
    *,
    loan: Optional[Loan],
    event_type: str,
    actor_did: str,
    actor_role: str,
    details: dict[str, Any],
    tx_hash: str = "OFFCHAIN_ONLY",
) -> LedgerBlock:
    last_block = db.query(LedgerBlock).order_by(LedgerBlock.id.desc()).first()
    next_id = (last_block.id + 1) if last_block else 1
    prev_hash = last_block.block_hash if last_block else GENESIS_HASH

    payload = {
        "event_type": event_type,
        "details": details,
        "state_snapshot": loan_state_snapshot(loan) if loan is not None else None,
    }
    payload_str = canonical_json(payload)
    data_hash = sha256_hex(payload_str)
    ts = datetime.now(timezone.utc).isoformat()
    block_hash = _compute_block_hash(next_id, prev_hash, data_hash, tx_hash, ts)

    block = LedgerBlock(
        id=next_id,
        loan_id=loan.id if loan is not None else None,
        event_type=event_type,
        actor_did=actor_did,
        actor_role=actor_role,
        payload_json=payload_str,
        data_hash=data_hash,
        tx_hash=tx_hash,
        prev_hash=prev_hash,
        timestamp=ts,
        block_hash=block_hash,
    )
    db.add(block)
    db.commit()
    db.refresh(block)
    return block


def verify_ledger_integrity(db: Session) -> dict[str, Any]:
    blocks = db.query(LedgerBlock).order_by(LedgerBlock.id.asc()).all()
    issues: list[dict[str, Any]] = []
    latest_snapshots: dict[int, dict[str, Any]] = {}

    expected_prev = GENESIS_HASH
    for block in blocks:
        if block.prev_hash != expected_prev:
            issues.append(
                {
                    "type": "CHAIN_LINK_BROKEN",
                    "block_id": block.id,
                    "loan_id": block.loan_id,
                    "message": f"Block #{block.id} prev_hash does not match prior block_hash.",
                }
            )

        recomputed_data_hash = sha256_hex(block.payload_json)
        if recomputed_data_hash != block.data_hash:
            issues.append(
                {
                    "type": "DATA_HASH_MISMATCH",
                    "block_id": block.id,
                    "loan_id": block.loan_id,
                    "message": f"Block #{block.id} payload_json was altered (data_hash mismatch).",
                }
            )

        recomputed_block_hash = _compute_block_hash(
            block.id, block.prev_hash, block.data_hash, block.tx_hash, block.timestamp
        )
        if recomputed_block_hash != block.block_hash:
            issues.append(
                {
                    "type": "BLOCK_HASH_MISMATCH",
                    "block_id": block.id,
                    "loan_id": block.loan_id,
                    "message": f"Block #{block.id} block_hash verification failed.",
                }
            )

        try:
            parsed = json.loads(block.payload_json)
            if block.loan_id is not None and parsed.get("state_snapshot"):
                latest_snapshots[block.loan_id] = parsed["state_snapshot"]
        except Exception:
            issues.append(
                {
                    "type": "MALFORMED_PAYLOAD",
                    "block_id": block.id,
                    "loan_id": block.loan_id,
                    "message": f"Block #{block.id} has invalid JSON payload.",
                }
            )

        expected_prev = block.block_hash

    # Cross-check live Loan rows against the latest ledger snapshot
    loans = db.query(Loan).all()
    for loan in loans:
        snap = latest_snapshots.get(loan.id)
        if not snap:
            continue
        current = loan_state_snapshot(loan)
        diffs = {}
        for key, expected_val in snap.items():
            actual_val = current.get(key)
            if actual_val != expected_val:
                diffs[key] = {"expected": expected_val, "actual": actual_val}
        if diffs:
            issues.append(
                {
                    "type": "OFFCHAIN_RECORD_TAMPERED",
                    "block_id": None,
                    "loan_id": loan.id,
                    "diffs": diffs,
                    "message": (
                        f"Loan #{loan.id} database fields differ from anchored ledger snapshot: "
                        + ", ".join(f"{k} ({v['expected']} -> {v['actual']})" for k, v in diffs.items())
                    ),
                }
            )

    status = "VERIFIED" if not issues else "TAMPERED"
    return {
        "status": status,
        "total_blocks": len(blocks),
        "total_loans_checked": len(loans),
        "issues": issues,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
