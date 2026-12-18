# FinChain Forge 2K26 — AI-Powered Blockchain Smart Lending & Financial Trust Platform

Working 24-hour hackathon prototype combining **Explainable AI Risk Scoring**, **Solidity Smart Contract Enforcement**, **Ed25519 Verifiable Credentials**, **Decentralized PDF Storage (IPFS / SHA-256 CAS Fallback)**, and a **Tamper-Evident Hash-Linked Audit Ledger**.

> **Disclaimer:** Synthetic demo data only. Simulated test tokens (`FCT`). Not a real credit decision and makes no fairness or regulatory claim.

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind<br/>(Borrower / Lender / Admin / Auditor)"] -->|REST + JWT| API["FastAPI Backend<br/>(RBAC, Ed25519 VC, Web3, PDF, Ledger)"]
    API --> DB[("SQLite + SQLAlchemy<br/>Loans, Users, Hash-Linked Ledger")]
    API --> ML["scikit-learn ML Engine<br/>(RandomForest + IsolationForest + SHAP)"]
    API -->|web3.py| CHAIN["Hardhat Local Node<br/>(LoanManager.sol)"]
    API -->|HTTP API / Fallback| IPFS["IPFS Kubo Node<br/>or Local SHA-256 CAS"]
```

---

## Folder Structure

- `/contracts` — Hardhat + `LoanManager.sol` + `deploy.js` + `LoanManager.test.js`
- `/ml` — Synthetic data generator (`generate_data.py`), model training (`train.py`), SHAP/fallback inference (`predict.py`)
- `/backend` — FastAPI server, SQLAlchemy models, Ed25519 VC identity, hash-linked ledger, PDF generator, `web3.py` & IPFS/CAS integration
- `/frontend` — React + Vite + Tailwind dashboards for Borrower, Lender, Admin, Auditor
- `/scripts` — `seed_demo.py` and end-to-end `demo_flow.py`
- `/docs` — `EVIDENCE.md` with judge verification commands
- `/shared` — Auto-generated `contract_artifact.json` (address + ABI)

---

## One-Command Run

```bash
npm run dev:all
```

This single command starts:
1. Local Hardhat node (`http://127.0.0.1:8545`)
2. Deploys `LoanManager.sol` and writes `shared/contract_artifact.json`
3. Starts FastAPI backend (`http://127.0.0.1:8000`)
4. Runs `scripts/seed_demo.py`
5. Starts React + Vite frontend (`http://localhost:5173`)

---

## Demo Credentials

Password for all seeded accounts: **`demo1234`**

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Borrower** | `borrower@finchain.demo` | Apply for loans, view AI risk explanation, repay, upload/download docs, test invalid actions |
| **Lender** | `lender@finchain.demo` | Review pending loans, approve/reject with mandatory reason, disburse, view ML metrics |
| **Admin** | `admin@finchain.demo` | Manage users/roles, CRUD loan products, activity logs, Simulate Tampering & Restore |
| **Auditor** | `auditor@finchain.demo` | Read-only loan search, timeline audit, Verify Integrity (`VERIFIED` / `TAMPERED`) |

---

## AI/ML Risk Engine

- **Dataset:** `2,000` synthetic rows ([ml/data/loans_synthetic.csv](ml/data/loans_synthetic.csv)), 8 financial features, **zero protected attributes**.
- **Models:** `RandomForestClassifier` (`81.25%` test accuracy) vs `LogisticRegression` baseline (`78.50%` test accuracy), plus `IsolationForest` (`contamination=0.05`) for anomaly flagging.
- **Explainability:** `shap.TreeExplainer` (with automatic `feature_importance * standardized_deviation` fallback).
- **Sample Input:** `monthly_income=75000, repayment_history_score=85, requested_amount=250000, tenure_months=24, existing_debt_ratio=0.18, employment_years=5.5, num_past_loans=2, past_defaults=0`
- **Sample Output:** `risk_category="Low", risk_score=0, probabilities={"Low": 0.9951, "Medium": 0.0046, "High": 0.0003}, explainability_method="shap", anomaly_flag=false`

---

## Known Limitations & Fallbacks

- **IPFS Fallback:** If local IPFS Kubo (`127.0.0.1:5001`) is not running, the backend automatically uses a local SHA-256 content-addressed store (`backend/storage_cas/`) and reports `LOCAL_CAS_FALLBACK` in the UI System Status bar.
- **Synthetic Data Only:** Models and loan agreements are strictly for hackathon demonstration.
