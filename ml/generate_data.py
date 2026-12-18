"""
Synthetic loan dataset generator for FinChain Forge 2K26.
Generates 2,000 synthetic loan applications with NO protected attributes
(no gender, religion, caste, race, etc.) and saves to ml/data/loans_synthetic.csv.
"""

from pathlib import Path
import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "monthly_income",
    "repayment_history_score",
    "requested_amount",
    "tenure_months",
    "existing_debt_ratio",
    "employment_years",
    "num_past_loans",
    "past_defaults",
]

DATA_PATH = Path(__file__).resolve().parent / "data" / "loans_synthetic.csv"


def generate_synthetic_loans(n_samples: int = 2000, seed: int = 42) -> pd.DataFrame:
    """Create synthetic loan application data with rule-based + noisy risk labels."""
    rng = np.random.default_rng(seed)

    # Monthly income in simulated test tokens (e.g., 15,000 to 250,000)
    monthly_income = np.clip(rng.lognormal(mean=10.8, sigma=0.55, size=n_samples), 15000, 250000)
    monthly_income = np.round(monthly_income, 2)

    # Repayment history score (0 - 100)
    repayment_history_score = np.clip(rng.normal(loc=68, scale=18, size=n_samples), 5, 100)
    repayment_history_score = np.round(repayment_history_score, 1)

    # Tenure choices in months
    tenure_months = rng.choice([6, 12, 18, 24, 36, 48, 60], size=n_samples, p=[0.08, 0.22, 0.12, 0.25, 0.18, 0.09, 0.06])

    # Requested amount correlated loosely with income, plus variance
    income_multiple = rng.uniform(1.5, 14.0, size=n_samples)
    requested_amount = np.clip(monthly_income * income_multiple, 10000, 1500000)
    requested_amount = np.round(requested_amount / 500.0) * 500.0

    # Existing debt-to-income ratio (0.0 - 0.85)
    existing_debt_ratio = np.clip(rng.beta(a=2.2, b=4.0, size=n_samples) * 0.9, 0.02, 0.85)
    existing_debt_ratio = np.round(existing_debt_ratio, 3)

    # Employment years (0 - 30)
    employment_years = np.clip(rng.gamma(shape=2.4, scale=2.8, size=n_samples), 0.0, 30.0)
    employment_years = np.round(employment_years, 1)

    # Number of past loans (0 - 12)
    num_past_loans = rng.poisson(lam=2.5, size=n_samples)
    num_past_loans = np.clip(num_past_loans, 0, 12)

    # Past defaults (higher probability when repayment_history_score is low)
    default_prob = np.clip((70.0 - repayment_history_score) / 110.0, 0.02, 0.65)
    past_defaults = rng.binomial(n=np.maximum(num_past_loans, 1), p=default_prob)
    past_defaults = np.minimum(past_defaults, num_past_loans)

    # Rule-based latent risk score with realistic non-linear stress interaction (higher = riskier)
    monthly_emi_est = requested_amount / tenure_months
    emi_to_income = monthly_emi_est / monthly_income
    debt_stress_interaction = (
        np.where(emi_to_income > 0.45, 0.16 * (emi_to_income - 0.45), 0.0)
        + np.where((existing_debt_ratio > 0.40) & (repayment_history_score < 60), 0.14, 0.0)
        + np.where(past_defaults >= 2, 0.12, 0.0)
    )

    latent_risk = (
        0.42 * (100.0 - repayment_history_score) / 100.0
        + 0.25 * existing_debt_ratio
        + 0.22 * np.clip(emi_to_income, 0.0, 1.5)
        + 0.18 * np.minimum(past_defaults, 3) / 3.0
        + debt_stress_interaction
        - 0.10 * np.minimum(employment_years, 10.0) / 10.0
        - 0.04 * np.minimum(num_past_loans, 6) / 6.0
        + rng.normal(loc=0.0, scale=0.032, size=n_samples)
    )

    # Assign Low / Medium / High labels using interpretable thresholds
    risk_category = np.where(
        latent_risk < 0.26,
        "Low",
        np.where(latent_risk < 0.41, "Medium", "High"),
    )

    df = pd.DataFrame(
        {
            "monthly_income": monthly_income,
            "repayment_history_score": repayment_history_score,
            "requested_amount": requested_amount,
            "tenure_months": tenure_months.astype(int),
            "existing_debt_ratio": existing_debt_ratio,
            "employment_years": employment_years,
            "num_past_loans": num_past_loans.astype(int),
            "past_defaults": past_defaults.astype(int),
            "risk_category": risk_category,
        }
    )
    return df


def main() -> None:
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_loans(n_samples=2000, seed=42)
    df.to_csv(DATA_PATH, index=False)
    print(f"Generated {len(df)} synthetic rows at {DATA_PATH}")
    print("Class distribution:")
    print(df["risk_category"].value_counts().to_string())


if __name__ == "__main__":
    main()
