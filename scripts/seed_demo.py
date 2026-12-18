"""
Seed demo data for FinChain Forge 2K26 via the live FastAPI backend.
Creates 4 demo users (BORROWER, LENDER, ADMIN, AUDITOR), 3 loan products,
and 2 sample loans (1 Disbursed & partially repaid, 1 Pending Applied).
Idempotent: safe to run multiple times.
"""

import os
import sys
import time
import requests

API_BASE = os.getenv("FINCHAIN_API_URL", "http://127.0.0.1:8000")

DEMO_USERS = [
    ("borrower@finchain.demo", "Aarav Mehta (Demo Borrower)", "demo1234", "BORROWER"),
    ("lender@finchain.demo", "Priya Nair (Demo Lender)", "demo1234", "LENDER"),
    ("admin@finchain.demo", "Vikram Rao (Demo Admin)", "demo1234", "ADMIN"),
    ("auditor@finchain.demo", "Elena Vance (Demo Auditor)", "demo1234", "AUDITOR"),
]

DEMO_PRODUCTS = [
    {
        "name": "MSME Working Capital",
        "min_amount": 10000,
        "max_amount": 500000,
        "interest_rate_annual": 11.5,
        "min_tenure_months": 6,
        "max_tenure_months": 36,
        "description": "Short-term working capital for verified demo MSMEs.",
    },
    {
        "name": "Green Equipment Micro-Loan",
        "min_amount": 25000,
        "max_amount": 1000000,
        "interest_rate_annual": 9.8,
        "min_tenure_months": 12,
        "max_tenure_months": 48,
        "description": "Equipment financing with lower APR for sustainable assets.",
    },
    {
        "name": "Emergency Liquidity Line",
        "min_amount": 5000,
        "max_amount": 150000,
        "interest_rate_annual": 14.0,
        "min_tenure_months": 3,
        "max_tenure_months": 18,
        "description": "Fast-approval small-ticket liquidity bridge.",
    },
]


def wait_for_backend():
    for _ in range(40):
        try:
            r = requests.get(f"{API_BASE}/system/status", timeout=2)
            if r.status_code == 200:
                return r.json()
        except Exception:
            pass
        time.sleep(0.5)
    raise RuntimeError(f"Backend not reachable at {API_BASE}")


def register_or_login(email: str, full_name: str, password: str, role: str) -> dict:
    r = requests.post(
        f"{API_BASE}/auth/register",
        json={"email": email, "full_name": full_name, "password": password, "role": role},
        timeout=5,
    )
    if r.status_code == 201:
        return r.json()
    r2 = requests.post(
        f"{API_BASE}/auth/login",
        json={"email": email, "password": password},
        timeout=5,
    )
    r2.raise_for_status()
    return r2.json()


def main():
    status = wait_for_backend()
    print(f"Backend online. Chain connected={status['blockchain']['connected']}, Storage={status['storage']['mode']}")

    tokens = {}
    for email, name, pw, role in DEMO_USERS:
        res = register_or_login(email, name, pw, role)
        tokens[role] = res["access_token"]
        print(f"  User ready: {email} ({role}) -> {res['user']['did']}")

    admin_hdr = {"Authorization": f"Bearer {tokens['ADMIN']}"}
    borrower_hdr = {"Authorization": f"Bearer {tokens['BORROWER']}"}
    lender_hdr = {"Authorization": f"Bearer {tokens['LENDER']}"}

    existing_prods = requests.get(f"{API_BASE}/products", headers=admin_hdr, timeout=5).json()
    existing_names = {p["name"] for p in existing_prods}
    for prod in DEMO_PRODUCTS:
        if prod["name"] not in existing_names:
            requests.post(f"{API_BASE}/admin/products", json=prod, headers=admin_hdr, timeout=5).raise_for_status()
            print(f"  Created product: {prod['name']}")

    prods = requests.get(f"{API_BASE}/products", headers=borrower_hdr, timeout=5).json()
    prod_id = prods[0]["id"]

    existing_loans = requests.get(f"{API_BASE}/loans", headers=lender_hdr, timeout=5).json()
    if not existing_loans:
        # Sample Loan 1: Full lifecycle up to partial repayment
        loan1 = requests.post(
            f"{API_BASE}/loans/apply",
            headers=borrower_hdr,
            json={
                "product_id": prod_id,
                "requested_amount": 100000,
                "tenure_months": 24,
                "purpose": "Solar Cold-Storage Unit",
                "monthly_income": 95000,
                "repayment_history_score": 88,
                "existing_debt_ratio": 0.15,
                "employment_years": 6.5,
                "num_past_loans": 3,
                "past_defaults": 0,
            },
            timeout=10,
        ).json()
        requests.post(
            f"{API_BASE}/loans/{loan1['id']}/approve",
            headers=lender_hdr,
            json={"reason": "Low AI risk (strong repayment score & low DTI)"},
            timeout=10,
        ).raise_for_status()
        requests.post(
            f"{API_BASE}/loans/{loan1['id']}/disburse",
            headers=lender_hdr,
            timeout=10,
        ).raise_for_status()
        requests.post(
            f"{API_BASE}/loans/{loan1['id']}/repay",
            headers=borrower_hdr,
            json={"amount": 25000},
            timeout=10,
        ).raise_for_status()
        print(f"  Seeded Loan #{loan1['id']} (Disbursed + 25,000 repaid)")

        # Sample Loan 2: Pending review for Lender dashboard demo
        loan2 = requests.post(
            f"{API_BASE}/loans/apply",
            headers=borrower_hdr,
            json={
                "product_id": prod_id,
                "requested_amount": 220000,
                "tenure_months": 12,
                "purpose": "Retail Expansion",
                "monthly_income": 48000,
                "repayment_history_score": 52,
                "existing_debt_ratio": 0.48,
                "employment_years": 1.5,
                "num_past_loans": 2,
                "past_defaults": 1,
            },
            timeout=10,
        ).json()
        print(f"  Seeded Loan #{loan2['id']} (Applied / Pending review, AI={loan2['risk_category']})")
    else:
        print(f"  Loans already exist ({len(existing_loans)}); skipping sample loan creation.")

    print("Seed completed successfully.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Seed failed: {exc}", file=sys.stderr)
        sys.exit(1)
