"""
Automated End-to-End Demo Flow for FinChain Forge 2K26.
Proves all 5 platform components against the live backend & Hardhat node:
  1. Digital Identity & Ed25519 Verifiable Credential (valid + tampered failure)
  2. AI/ML Risk Scoring + Top 3 Factors + Anomaly Flag
  3. Smart Contract Lifecycle + Real Tx Hashes + Live Revert on Invalid Action
  4. Decentralized Document Storage (PDF CID + SHA-256 Retrieval Verification)
  5. Hash-Linked Ledger Verification -> Tamper Simulation -> Detection -> Restore
"""

import copy
import json
import os
import sys
import requests

API_BASE = os.getenv("FINCHAIN_API_URL", "http://127.0.0.1:8000")


def login(email: str, password: str = "demo1234") -> dict:
    r = requests.post(f"{API_BASE}/auth/login", json={"email": email, "password": password}, timeout=5)
    r.raise_for_status()
    return r.json()


def main():
    print("=" * 72)
    print("FINCHAIN FORGE 2K26 — AUTOMATED END-TO-END PROOF")
    print("=" * 72)

    status = requests.get(f"{API_BASE}/system/status", timeout=5).json()
    print(f"[System Status] Chain Connected={status['blockchain']['connected']} "
          f"(Contract={status['blockchain']['contract_address']}) | "
          f"Storage={status['storage']['mode']} | ML Loaded={status['ml_model_loaded']}")

    # 1. Identity & Verifiable Credential
    borrower_auth = login("borrower@finchain.demo")
    lender_auth = login("lender@finchain.demo")
    admin_auth = login("admin@finchain.demo")
    auditor_auth = login("auditor@finchain.demo")

    b_hdr = {"Authorization": f"Bearer {borrower_auth['access_token']}"}
    l_hdr = {"Authorization": f"Bearer {lender_auth['access_token']}"}
    a_hdr = {"Authorization": f"Bearer {admin_auth['access_token']}"}
    u_hdr = {"Authorization": f"Bearer {auditor_auth['access_token']}"}

    vc = borrower_auth["user"]["credential"]
    v_ok = requests.post(f"{API_BASE}/identity/verify", json={"credential": vc}, timeout=5).json()
    tampered_vc = copy.deepcopy(vc)
    tampered_vc["credentialSubject"]["role"] = "ADMIN"
    v_bad = requests.post(f"{API_BASE}/identity/verify", json={"credential": tampered_vc}, timeout=5).json()
    print(f"\n[1. Digital Identity] DID={borrower_auth['user']['did']}")
    print(f"  Valid VC verify -> valid={v_ok['valid']} ({v_ok['reason']})")
    print(f"  Tampered VC verify -> valid={v_bad['valid']} ({v_bad['reason']})")
    assert v_ok["valid"] is True and v_bad["valid"] is False

    # 2. Apply for Loan & AI Risk Explanation
    prods = requests.get(f"{API_BASE}/products", headers=b_hdr, timeout=5).json()
    loan = requests.post(
        f"{API_BASE}/loans/apply",
        headers=b_hdr,
        json={
            "product_id": prods[0]["id"],
            "requested_amount": 80000,
            "tenure_months": 18,
            "purpose": "E2E Proof Working Capital",
            "monthly_income": 90000,
            "repayment_history_score": 86,
            "existing_debt_ratio": 0.16,
            "employment_years": 6.0,
            "num_past_loans": 3,
            "past_defaults": 0,
        },
        timeout=10,
    ).json()
    print(f"\n[2. AI Risk Engine] Loan #{loan['id']} (On-chain ID #{loan['chain_loan_id']})")
    print(f"  Category={loan['risk_category']} | Score={loan['risk_score']}/100 | "
          f"Explain={loan['explainability_method']} | Anomaly={loan['anomaly_flag']}")
    for idx, f in enumerate(loan["top_factors"], 1):
        print(f"  Factor {idx}: {f['explanation']}")

    # 3. Approve -> PDF Stored on IPFS/CAS -> Verify CID retrieval
    approved = requests.post(
        f"{API_BASE}/loans/{loan['id']}/approve",
        headers=l_hdr,
        json={"reason": "Strong AI risk profile and verified demo identity"},
        timeout=10,
    ).json()
    cid = approved["agreement_cid"]
    doc_verify = requests.get(f"{API_BASE}/documents/{cid}/verify", headers=b_hdr, timeout=5).json()
    print(f"\n[3. Approval & Decentralized Storage]")
    print(f"  Agreement PDF CID: {cid}")
    print(f"  Storage Mode: {doc_verify['storage_mode']} | SHA-256 Match Verified={doc_verify['hash_verified']} "
          f"({doc_verify['actual_sha256'][:16]}...)")
    assert doc_verify["hash_verified"] is True

    # 4. Disburse -> Trigger Invalid Action Revert -> Repay
    disbursed = requests.post(f"{API_BASE}/loans/{loan['id']}/disburse", headers=l_hdr, timeout=10).json()
    invalid = requests.post(
        f"{API_BASE}/loans/{loan['id']}/demo-invalid",
        headers=l_hdr,
        json={"action": "double_disburse"},
        timeout=5,
    ).json()
    print(f"\n[4. Smart Contract Execution & Revert Proof]")
    print(f"  Disbursed status={disbursed['status']} | Outstanding={disbursed['outstanding_balance']}")
    print(f"  Invalid Call (double_disburse) -> Reverted={invalid['reverted']} | Message='{invalid['revert_reason']}'")
    assert invalid["reverted"] is True

    repaid = requests.post(
        f"{API_BASE}/loans/{loan['id']}/repay",
        headers=b_hdr,
        json={"amount": 80000},
        timeout=10,
    ).json()
    print(f"  Full Repayment -> New Status={repaid['status']} | Repaid={repaid['repaid_amount']}")
    print("  Recorded Tx Hashes on Timeline:")
    for ev in repaid["timeline"]:
        print(f"    - Block #{ev['block_id']} [{ev['event_type']}] tx={ev['tx_hash']}")

    # 5. Ledger Integrity -> Tamper -> Detect -> Restore
    v1 = requests.get(f"{API_BASE}/auditor/verify", headers=u_hdr, timeout=5).json()
    print(f"\n[5. Tamper-Evident Ledger Proof]")
    print(f"  Initial Verify -> {v1['status']} ({v1['total_blocks']} blocks checked)")
    assert v1["status"] == "VERIFIED"

    tamper_res = requests.post(f"{API_BASE}/admin/tamper/{loan['id']}", headers=a_hdr, timeout=5).json()
    print(f"  Admin Simulated Tampering on Loan #{loan['id']}: {json.dumps(tamper_res['modified_fields'])}")

    v2 = requests.get(f"{API_BASE}/auditor/verify", headers=u_hdr, timeout=5).json()
    print(f"  Verify After Tamper -> {v2['status']}")
    for iss in v2["issues"]:
        print(f"    - [{iss['type']}] {iss['message']}")
    assert v2["status"] == "TAMPERED"

    requests.post(f"{API_BASE}/admin/restore/{loan['id']}", headers=a_hdr, timeout=5).raise_for_status()
    v3 = requests.get(f"{API_BASE}/auditor/verify", headers=u_hdr, timeout=5).json()
    print(f"  Verify After Restore -> {v3['status']}")
    assert v3["status"] == "VERIFIED"

    print("\nALL 5 E2E PROOFS PASSED!")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Demo flow failed: {exc}", file=sys.stderr)
        sys.exit(1)
