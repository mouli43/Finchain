import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))
import firebase_auth  # initialises the Firebase app
from firebase_admin import auth

USERS = [
    ("borrower@finchain.demo", "BORROWER"),
    ("lender@finchain.demo", "LENDER"),
    ("admin@finchain.demo", "ADMIN"),
    ("auditor@finchain.demo", "AUDITOR"),
]
for email, role in USERS:
    try:
        u = auth.get_user_by_email(email)
    except auth.UserNotFoundError:
        u = auth.create_user(email=email, password="demo1234")
    auth.set_custom_user_claims(u.uid, {"role": role})
    print("OK", email, role)
