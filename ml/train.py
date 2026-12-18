"""
Train AI/ML Risk & Anomaly Models for FinChain Forge 2K26.
- Compares RandomForestClassifier against LogisticRegression.
- Trains IsolationForest for fraud/anomaly detection.
- Saves joblib artifacts and metrics JSON for inspection via /ml/model-info.
"""

import json
from datetime import datetime, timezone
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from generate_data import DATA_PATH, FEATURE_COLUMNS, generate_synthetic_loans

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
RISK_MODEL_PATH = ARTIFACTS_DIR / "risk_model.joblib"
ANOMALY_MODEL_PATH = ARTIFACTS_DIR / "anomaly_model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"

RISK_LABELS = ["Low", "Medium", "High"]


def train_models() -> dict:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    if not DATA_PATH.exists():
        df = generate_synthetic_loans(n_samples=2000, seed=42)
        DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(DATA_PATH, index=False)
    else:
        df = pd.read_csv(DATA_PATH)

    X = df[FEATURE_COLUMNS]
    y = df["risk_category"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # 1. Primary Model: RandomForestClassifier
    rf_model = RandomForestClassifier(
        n_estimators=250,
        max_depth=14,
        min_samples_split=3,
        random_state=42,
        n_jobs=-1,
    )
    rf_model.fit(X_train, y_train)
    rf_preds = rf_model.predict(X_test)
    rf_acc = float(accuracy_score(y_test, rf_preds))
    rf_report = classification_report(y_test, rf_preds, labels=RISK_LABELS, output_dict=True)
    rf_cm = confusion_matrix(y_test, rf_preds, labels=RISK_LABELS).tolist()

    # 2. Baseline Comparison: LogisticRegression
    lr_pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=1000, random_state=42)),
        ]
    )
    lr_pipeline.fit(X_train, y_train)
    lr_preds = lr_pipeline.predict(X_test)
    lr_acc = float(accuracy_score(y_test, lr_preds))
    lr_report = classification_report(y_test, lr_preds, labels=RISK_LABELS, output_dict=True)
    lr_cm = confusion_matrix(y_test, lr_preds, labels=RISK_LABELS).tolist()

    # 3. Anomaly / Fraud Flag Model: IsolationForest
    anomaly_pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("iso", IsolationForest(contamination=0.05, random_state=42)),
        ]
    )
    anomaly_pipeline.fit(X_train)

    # Feature statistics for fast, dependency-free explainability fallback
    feature_stats = {
        col: {
            "mean": float(X_train[col].mean()),
            "std": float(X_train[col].std()) if float(X_train[col].std()) > 1e-9 else 1.0,
            "importance": float(imp),
        }
        for col, imp in zip(FEATURE_COLUMNS, rf_model.feature_importances_)
    }

    # Bundle model + metadata in risk_model.joblib
    risk_bundle = {
        "model": rf_model,
        "feature_columns": FEATURE_COLUMNS,
        "feature_stats": feature_stats,
        "classes": list(rf_model.classes_),
    }
    joblib.dump(risk_bundle, RISK_MODEL_PATH)
    joblib.dump(anomaly_pipeline, ANOMALY_MODEL_PATH)

    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "features": FEATURE_COLUMNS,
        "labels": RISK_LABELS,
        "primary_model": {
            "name": "RandomForestClassifier",
            "accuracy": round(rf_acc, 4),
            "confusion_matrix": rf_cm,
            "classification_report": rf_report,
            "feature_importances": {
                col: round(float(imp), 4)
                for col, imp in zip(FEATURE_COLUMNS, rf_model.feature_importances_)
            },
        },
        "baseline_model": {
            "name": "LogisticRegression",
            "accuracy": round(lr_acc, 4),
            "confusion_matrix": lr_cm,
            "classification_report": lr_report,
        },
        "anomaly_model": {
            "name": "IsolationForest",
            "contamination": 0.05,
        },
        "limitations": (
            "Trained on synthetic data only for hackathon demonstration. "
            "Not a real credit decision and makes no fairness or regulatory claim. "
            "No protected attributes (gender, religion, caste, etc.) are included."
        ),
    }

    METRICS_PATH.write_text(json.dumps(metrics, indent=2))

    print("=== RandomForestClassifier (Primary) ===")
    print(f"Accuracy: {rf_acc:.4f}")
    print("Confusion Matrix (rows=true [Low, Medium, High], cols=pred):")
    print(np.array(rf_cm))
    print(classification_report(y_test, rf_preds, labels=RISK_LABELS))

    print("=== LogisticRegression (Baseline Comparison) ===")
    print(f"Accuracy: {lr_acc:.4f}")
    print("Confusion Matrix (rows=true [Low, Medium, High], cols=pred):")
    print(np.array(lr_cm))
    print(classification_report(y_test, lr_preds, labels=RISK_LABELS))

    print(f"Saved artifacts to {ARTIFACTS_DIR}")
    return metrics


if __name__ == "__main__":
    train_models()
