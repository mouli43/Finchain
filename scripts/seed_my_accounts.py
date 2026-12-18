import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
import firebase_auth  # initialises the Firebase app
from firebase_admin import auth

ACCOUNTS = [
    (os.environ["ADMIN_EMAIL"], os.environ["ADMIN_PASSWORD"], "ADMIN"),
    (os.environ["AUDITOR_EMAIL"], os.environ["AUDITOR_PASSWORD"], "AUDITOR"),
]
for email, password, role in ACCOUNTS:
    email = email.strip().lower()
    try:
        u = auth.get_user_by_email(email)
        auth.update_user(u.uid, password=password, email_verified=True)
    except auth.UserNotFoundError:
        u = auth.create_user(email=email, password=password, email_verified=True)
    auth.set_custom_user_claims(u.uid, {"role": role})
    print("OK", email, role)
