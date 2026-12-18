# Judge Verification & Evidence Guide (`docs/EVIDENCE.md`)

Run these commands from the project root (`finchain-forge/`) to reproduce every proof live.

## 1. AI/ML Dataset, Training & Evaluation Metrics
```bash
.venv/bin/python ml/generate_data.py
.venv/bin/python ml/train.py
.venv/bin/python ml/predict.py
```
Expected evidence:
- `2000` synthetic rows written to `ml/data/loans_synthetic.csv`
- `RandomForestClassifier` accuracy (`0.8125`) vs `LogisticRegression` baseline (`0.7850`), confusion matrices, classification reports
- Sample inference JSON with `risk_category`, `risk_score`, `top_factors`, `explainability_method="shap"`, `anomaly_flag`

## 2. Smart Contract Tests (Success + Revert Rules)
```bash
cd contracts && CI=true npx hardhat test
```
Expected evidence:
- `9 passing` covering full lifecycle (`apply -> approve -> setAgreementCid -> disburse -> repay`) plus reverts for non-lender approve, unapproved disburse, rejected disburse, double disburse, over-repayment, closed-loan repayment, and missing decision reason.

## 3. Full End-to-End Live Flow (All 5 Modules)
With the stack running (`npm run dev:all` in terminal 1), run in terminal 2:
```bash
.venv/bin/python scripts/demo_flow.py
```
Expected evidence printed:
1. Ed25519 Verifiable Credential verification (`valid=True`) and tampered payload rejection (`valid=False`)
2. Live AI risk scoring (`Low`/`Medium`/`High`, `0-100` score, top 3 plain-English factors, anomaly check)
3. Approval PDF agreement CID + storage mode + SHA-256 hash verification (`hash_verified=True`)
4. Live Hardhat tx hashes + forced invalid action (`double_disburse`) reverting with `"Loan already disbursed"`
5. Hash-linked ledger `VERIFIED` -> Admin DB tamper simulation -> `TAMPERED` detected with exact modified fields -> Admin restore -> `VERIFIED`
