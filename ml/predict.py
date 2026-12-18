"""
Inference & Explainability module for FinChain Forge 2K26.
Returns risk category, class probabilities, 0-100 risk score,
top 3 influential factors in plain English, and IsolationForest anomaly flag.
"""

import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd

try:
    import shap  # Optional: used if cleanly installed
    HAS_SHAP = True
except Exception:
    shap = None
    HAS_SHAP = False

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
RISK_MODEL_PATH = ARTIFACTS_DIR / "risk_model.joblib"
ANOMALY_MODEL_PATH = ARTIFACTS_DIR / "anomaly_model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"

FEATURE_LABELS = {
    "monthly_income": "Monthly Income",
    "repayment_history_score": "Repayment History Score",
    "requested_amount": "Requested Loan Amount",
    "tenure_months": "Loan Tenure (Months)",
    "existing_debt_ratio": "Existing Debt-to-Income Ratio",
    "employment_years": "Employment Stability (Years)",
    "num_past_loans": "Number of Past Loans",
    "past_defaults": "Past Defaults Count",
}

# Positive z-score increases risk (+1) or decreases risk (-1)
RISK_DIRECTION = {
    "monthly_income": -1,
    "repayment_history_score": -1,
    "requested_amount": 1,
    "tenure_months": -1,
    "existing_debt_ratio": 1,
    "employment_years": -1,
    "num_past_loans": -1,
    "past_defaults": 1,
}

LIMITATIONS_NOTE = (
    "Synthetic data only; demo prototype, not a real credit decision, "
    "and makes no fairness or regulatory compliance claim."
)

_cached_artifacts: dict[str, Any] = {}


def load_artifacts() -> dict[str, Any]:
    if not _cached_artifacts:
        if not RISK_MODEL_PATH.exists() or not ANOMALY_MODEL_PATH.exists():
            raise FileNotFoundError(
                f"ML artifacts missing in {ARTIFACTS_DIR}. Run ml/train.py first."
            )
        _cached_artifacts["risk_bundle"] = joblib.load(RISK_MODEL_PATH)
        _cached_artifacts["anomaly_model"] = joblib.load(ANOMALY_MODEL_PATH)
        if METRICS_PATH.exists():
            _cached_artifacts["metrics"] = json.loads(METRICS_PATH.read_text())
        else:
            _cached_artifacts["metrics"] = {}
    return _cached_artifacts


def is_model_loaded() -> bool:
    try:
        load_artifacts()
        return True
    except Exception:
        return False


def get_model_info() -> dict[str, Any]:
    artifacts = load_artifacts()
    metrics = dict(artifacts.get("metrics", {}))
    metrics["explainability_engine"] = "shap.TreeExplainer" if HAS_SHAP else "importance_x_deviation"
    metrics["loaded"] = True
    return metrics


def _format_value(feature: str, val: float) -> str:
    if feature in ("monthly_income", "requested_amount"):
        return f"{val:,.0f}"
    if feature == "existing_debt_ratio":
        return f"{val * 100:.1f}%"
    if feature in ("tenure_months", "num_past_loans", "past_defaults"):
        return f"{int(round(val))}"
    return f"{val:.1f}"


def _explain_with_fallback(
    row_df: pd.DataFrame,
    feature_columns: list[str],
    feature_stats: dict[str, dict[str, float]],
) -> list[dict[str, Any]]:
    contributions = []
    for col in feature_columns:
        val = float(row_df.iloc[0][col])
        mean = feature_stats[col]["mean"]
        std = feature_stats[col]["std"]
        imp = feature_stats[col]["importance"]

        z = (val - mean) / std
        signed_impact = z * RISK_DIRECTION[col] * imp
        direction_word = "increases risk" if signed_impact > 0 else "reduces risk"
        comparison = "above" if val >= mean else "below"
        label = FEATURE_LABELS[col]
        val_str = _format_value(col, val)
        mean_str = _format_value(col, mean)

        contributions.append(
            {
                "feature": col,
                "label": label,
                "value": round(val, 4),
                "impact": direction_word,
                "contribution": round(float(abs(signed_impact)), 4),
                "explanation": (
                    f"{label} of {val_str} ({comparison} dataset avg {mean_str}) {direction_word}."
                ),
            }
        )

    contributions.sort(key=lambda item: item["contribution"], reverse=True)
    return contributions[:3]


def predict_risk(payload: dict[str, Any]) -> dict[str, Any]:
    artifacts = load_artifacts()
    risk_bundle = artifacts["risk_bundle"]
    anomaly_model = artifacts["anomaly_model"]

    rf_model = risk_bundle["model"]
    feature_columns: list[str] = risk_bundle["feature_columns"]
    feature_stats: dict[str, dict[str, float]] = risk_bundle["feature_stats"]
    classes: list[str] = risk_bundle["classes"]

    row = {col: float(payload[col]) for col in feature_columns}
    row_df = pd.DataFrame([row], columns=feature_columns)

    probs_arr = rf_model.predict_proba(row_df)[0]
    probabilities = {
        cls: round(float(prob), 4) for cls, prob in zip(classes, probs_arr)
    }

    # Predicted class
    risk_category = str(rf_model.predict(row_df)[0])

    # Convert class probabilities into an intuitive 0-100 risk score (0=lowest risk, 100=highest risk)
    p_med = probabilities.get("Medium", 0.0)
    p_high = probabilities.get("High", 0.0)
    risk_score = int(np.clip(round(p_med * 50.0 + p_high * 100.0), 0, 100))

    # Top 3 explanations
    explain_method = "feature_importance_x_deviation"
    top_factors = None
    if HAS_SHAP:
        try:
            explainer = shap.TreeExplainer(rf_model)
            shap_vals = explainer.shap_values(row_df)
            # Handle shap output shape across versions
            high_idx = classes.index("High") if "High" in classes else 0
            if isinstance(shap_vals, list):
                vals = shap_vals[high_idx][0]
            else:
                vals = shap_vals[0, :, high_idx] if shap_vals.ndim == 3 else shap_vals[0]
            factors = []
            for col, sv in zip(feature_columns, vals):
                val = float(row[col])
                direction_word = "increases risk" if sv > 0 else "reduces risk"
                factors.append(
                    {
                        "feature": col,
                        "label": FEATURE_LABELS[col],
                        "value": round(val, 4),
                        "impact": direction_word,
                        "contribution": round(float(abs(sv)), 4),
                        "explanation": f"{FEATURE_LABELS[col]} ({_format_value(col, val)}) {direction_word} (SHAP {sv:+.3f}).",
                    }
                )
            factors.sort(key=lambda item: item["contribution"], reverse=True)
            top_factors = factors[:3]
            explain_method = "shap"
        except Exception:
            top_factors = None

    if top_factors is None:
        top_factors = _explain_with_fallback(row_df, feature_columns, feature_stats)

    # Anomaly / Fraud check
    iso_pred = int(anomaly_model.predict(row_df)[0])
    iso_score = float(anomaly_model.decision_function(row_df)[0])
    anomaly_flag = iso_pred == -1
    anomaly_note = (
        "Unusual application profile detected (IsolationForest outlier)."
        if anomaly_flag
        else "Application profile within normal synthetic distribution."
    )

    return {
        "risk_category": risk_category,
        "risk_score": risk_score,
        "probabilities": {
            "Low": probabilities.get("Low", 0.0),
            "Medium": probabilities.get("Medium", 0.0),
            "High": probabilities.get("High", 0.0),
        },
        "top_factors": top_factors,
        "explainability_method": explain_method,
        "anomaly_flag": anomaly_flag,
        "anomaly_score": round(iso_score, 4),
        "anomaly_note": anomaly_note,
        "limitations": LIMITATIONS_NOTE,
    }


if __name__ == "__main__":
    sample = {
        "monthly_income": 75000,
        "repayment_history_score": 85,
        "requested_amount": 250000,
        "tenure_months": 24,
        "existing_debt_ratio": 0.18,
        "employment_years": 5.5,
        "num_past_loans": 2,
        "past_defaults": 0,
    }
    print(json.dumps(predict_risk(sample), indent=2))
