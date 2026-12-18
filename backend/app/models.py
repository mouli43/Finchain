from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="BORROWER")  # BORROWER, LENDER, ADMIN, AUDITOR
    did = Column(String(128), unique=True, nullable=False)
    wallet_address = Column(String(64), nullable=False)
    credential_json = Column(Text, nullable=False)
    credential_signature = Column(Text, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)


class LoanProduct(Base):
    __tablename__ = "loan_products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(128), unique=True, nullable=False)
    min_amount = Column(Float, nullable=False)
    max_amount = Column(Float, nullable=False)
    interest_rate_annual = Column(Float, nullable=False)
    min_tenure_months = Column(Integer, nullable=False)
    max_tenure_months = Column(Integer, nullable=False)
    description = Column(Text, default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)


class Loan(Base):
    __tablename__ = "loans"

    id = Column(Integer, primary_key=True, index=True)
    chain_loan_id = Column(Integer, nullable=True)
    borrower_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("loan_products.id"), nullable=True)
    requested_amount = Column(Float, nullable=False)
    tenure_months = Column(Integer, nullable=False)
    interest_rate_annual = Column(Float, nullable=False, default=12.0)
    purpose = Column(String(255), default="Working Capital")

    # ML features
    monthly_income = Column(Float, nullable=False)
    repayment_history_score = Column(Float, nullable=False)
    existing_debt_ratio = Column(Float, nullable=False)
    employment_years = Column(Float, nullable=False)
    num_past_loans = Column(Integer, nullable=False)
    past_defaults = Column(Integer, nullable=False)

    # AI outputs
    risk_category = Column(String(32), nullable=False)
    risk_score = Column(Integer, nullable=False)
    risk_probabilities_json = Column(Text, nullable=False)
    top_factors_json = Column(Text, nullable=False)
    explainability_method = Column(String(64), default="shap")
    anomaly_flag = Column(Boolean, default=False)
    anomaly_note = Column(String(255), default="")

    # Lifecycle
    status = Column(String(32), nullable=False, default="Applied")  # Applied, Approved, Rejected, Disbursed, Repaid
    decision_reason = Column(Text, default="")
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    disbursed_amount = Column(Float, default=0.0)
    repaid_amount = Column(Float, default=0.0)
    outstanding_balance = Column(Float, default=0.0)
    agreement_cid = Column(String(255), default="")

    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    borrower = relationship("User", foreign_keys=[borrower_id])
    product = relationship("LoanProduct")


class Repayment(Base):
    __tablename__ = "repayments"

    id = Column(Integer, primary_key=True, index=True)
    loan_id = Column(Integer, ForeignKey("loans.id"), nullable=False)
    amount = Column(Float, nullable=False)
    tx_hash = Column(String(128), default="OFFCHAIN_LEDGER")
    paid_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=utcnow)


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    loan_id = Column(Integer, ForeignKey("loans.id"), nullable=False)
    doc_type = Column(String(64), nullable=False)  # AGREEMENT_PDF, SUPPORTING_DOC
    filename = Column(String(255), nullable=False)
    cid = Column(String(255), nullable=False, index=True)
    sha256_hash = Column(String(128), nullable=False)
    storage_mode = Column(String(64), nullable=False)  # IPFS, LOCAL_CAS_FALLBACK
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=utcnow)


class LedgerBlock(Base):
    __tablename__ = "ledger_blocks"

    id = Column(Integer, primary_key=True, index=True)
    loan_id = Column(Integer, ForeignKey("loans.id"), nullable=True, index=True)
    event_type = Column(String(64), nullable=False)
    actor_did = Column(String(128), nullable=False)
    actor_role = Column(String(32), nullable=False)
    payload_json = Column(Text, nullable=False)
    data_hash = Column(String(128), nullable=False)
    tx_hash = Column(String(128), nullable=False, default="OFFCHAIN_ONLY")
    prev_hash = Column(String(128), nullable=False)
    timestamp = Column(String(64), nullable=False)
    block_hash = Column(String(128), nullable=False)


class TamperBackup(Base):
    __tablename__ = "tamper_backups"

    id = Column(Integer, primary_key=True, index=True)
    target_table = Column(String(64), nullable=False)
    target_id = Column(Integer, nullable=False)
    original_snapshot_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utcnow)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_email = Column(String(255), nullable=False)
    actor_role = Column(String(32), nullable=False)
    action = Column(String(128), nullable=False)
    details = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow)
