from typing import Any, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str
    full_name: str
    password: str = Field(min_length=4)
    role: str = Field(default="BORROWER")


class LoginRequest(BaseModel):
    email: str
    password: str


class VerifyCredentialRequest(BaseModel):
    credential: dict[str, Any]


class ProductCreate(BaseModel):
    name: str
    min_amount: float = Field(gt=0)
    max_amount: float = Field(gt=0)
    interest_rate_annual: float = Field(gt=0)
    min_tenure_months: int = Field(ge=1)
    max_tenure_months: int = Field(ge=1)
    description: str = ""


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    min_amount: Optional[float] = None
    max_amount: Optional[float] = None
    interest_rate_annual: Optional[float] = None
    min_tenure_months: Optional[int] = None
    max_tenure_months: Optional[int] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class LoanApplyRequest(BaseModel):
    product_id: Optional[int] = None
    requested_amount: float = Field(gt=0)
    tenure_months: int = Field(ge=3, le=120)
    purpose: str = "Working Capital"
    monthly_income: float = Field(gt=0)
    repayment_history_score: float = Field(ge=0, le=100)
    existing_debt_ratio: float = Field(ge=0, le=1)
    employment_years: float = Field(ge=0, le=60)
    num_past_loans: int = Field(ge=0, le=100)
    past_defaults: int = Field(ge=0, le=100)


class DecisionRequest(BaseModel):
    reason: str = Field(min_length=3)


class RepayRequest(BaseModel):
    amount: float = Field(gt=0)


class DemoInvalidActionRequest(BaseModel):
    action: str  # "double_disburse" | "over_repay" | "borrower_approve" | "disburse_unapproved"


class UserRoleUpdate(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None
