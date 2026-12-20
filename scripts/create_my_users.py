import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
import firebase_auth
from firebase_admin import auth

PASSWORD = os.environ["NEW_PASSWORD"]
ROLES = {
    os.environ["BORROWER_EMAIL"]: "BORROWER",
    os.environ["LENDER_EMAIL"]: "LENDER",
    os.environ["ADMIN_EMAIL"]: "ADMIN",
    os.environ["AUDITOR_EMAIL"]: "AUDITOR",
}
for email, role in ROLES.items():
    email = email.strip().lower()
    try:
        u = auth.get_user_by_email(email)
        auth.update_user(u.uid, password=PASSWORD, email_verified=True)
    except auth.UserNotFoundError:
        u = auth.create_user(email=email, password=PASSWORD, email_verified=True)
    auth.set_custom_user_claims(u.uid, {"role": role})
    print("OK", email, role)
