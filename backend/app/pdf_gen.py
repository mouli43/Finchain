"""
Synthetic Loan Agreement PDF generator using ReportLab.
"""

from datetime import datetime, timezone
from io import BytesIO
from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas


def generate_loan_agreement_pdf(
    *,
    loan_id: int,
    chain_loan_id: int | None,
    borrower_name: str,
    borrower_did: str,
    principal: float,
    tenure_months: int,
    interest_rate_annual: float,
    risk_category: str,
    risk_score: int,
    decision_reason: str,
    lender_did: str,
) -> bytes:
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=LETTER)
    width, height = LETTER

    y = height - 60
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, "FINCHAIN FORGE 2K26 — SMART LOAN AGREEMENT (DEMO)")
    y -= 20
    c.setFont("Helvetica", 9)
    c.drawString(50, y, "Synthetic Demo Agreement • Simulated Test Tokens Only • Not Legal Advice")
    y -= 15
    c.line(50, y, width - 50, y)
    y -= 30

    monthly_rate = (interest_rate_annual / 100.0) / 12.0
    if monthly_rate > 0:
        emi = principal * monthly_rate * ((1 + monthly_rate) ** tenure_months) / (
            ((1 + monthly_rate) ** tenure_months) - 1
        )
    else:
        emi = principal / tenure_months

    lines = [
        f"Agreement Date (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}",
        f"Off-Chain Loan ID: #{loan_id}",
        f"On-Chain Loan ID: #{chain_loan_id if chain_loan_id is not None else 'Pending'}",
        "",
        "PARTIES",
        f"  Borrower Name: {borrower_name}",
        f"  Borrower DID:  {borrower_did}",
        f"  Lender DID:    {lender_did}",
        "",
        "LOAN TERMS (SIMULATED TEST TOKENS)",
        f"  Principal Amount:     {principal:,.2f} FCT (Test Tokens)",
        f"  Tenure:               {tenure_months} months",
        f"  Annual Interest Rate: {interest_rate_annual:.2f}%",
        f"  Estimated Monthly EMI:{emi:,.2f} FCT",
        "",
        "AI RISK & UNDERWRITING SUMMARY",
        f"  AI Risk Category:     {risk_category}",
        f"  AI Risk Score:        {risk_score} / 100",
        f"  Lender Decision Note: {decision_reason}",
        "",
        "BLOCKCHAIN & TAMPER-EVIDENT RECORDING",
        "  All lifecycle events (apply, approve, disburse, repay) and this PDF's",
        "  content-addressed CID are anchored to LoanManager.sol and the",
        "  platform's SHA-256 hash-linked audit ledger.",
    ]

    c.setFont("Helvetica", 11)
    for line in lines:
        if line in ("PARTIES", "LOAN TERMS (SIMULATED TEST TOKENS)", "AI RISK & UNDERWRITING SUMMARY", "BLOCKCHAIN & TAMPER-EVIDENT RECORDING"):
            c.setFont("Helvetica-Bold", 11)
            c.drawString(50, y, line)
            c.setFont("Helvetica", 10)
        else:
            c.drawString(50, y, line)
        y -= 20

    c.showPage()
    c.save()
    return buffer.getvalue()
