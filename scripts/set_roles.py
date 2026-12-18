import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
import firebase_auth  # initialises Firebase
from firebase_admin import auth

ROLES = {
    os.environ["BORROWER_EMAIL"]: "BORROWER",
    os.environ["LENDER_EMAIL"]: "LENDER",
    os.environ["ADMIN_EMAIL"]: "ADMIN",
    os.environ["AUDITOR_EMAIL"]: "AUDITOR",
}
for email, role in ROLES.items():
    u = auth.get_user_by_email(email.strip().lower())
    auth.set_custom_user_claims(u.uid, {"role": role})
    print("OK", email, role)
