import os
import firebase_admin
from firebase_admin import credentials, auth as fb_auth

_here = os.path.dirname(os.path.abspath(__file__))
_path = os.getenv("FIREBASE_CREDENTIALS", os.path.join(_here, "firebase-service-account.json"))
if not os.path.isabs(_path):
    _path = os.path.join(_here, _path)

if not firebase_admin._apps:
    firebase_admin.initialize_app(credentials.Certificate(_path))

def verify_firebase_token(token: str) -> dict:
    """Returns {'uid', 'email', 'role'} or raises an exception."""
    decoded = fb_auth.verify_id_token(token)
    return {
        "uid": decoded["uid"],
        "email": decoded.get("email"),
        "name": decoded.get("name"),
        "role": decoded.get("role", "BORROWER"),
    }
