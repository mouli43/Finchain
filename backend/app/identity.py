"""
Digital Identity & Verifiable Credential (Ed25519) service.
Generates demo DIDs (did:demo:<id>) and signs/verifies VC JSON payloads.
"""

import base64
import copy
import json
import uuid
from datetime import datetime, timezone
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from .config import KEYS_DIR

PRIVATE_KEY_PATH = KEYS_DIR / "platform_ed25519.pem"
PUBLIC_KEY_PATH = KEYS_DIR / "platform_ed25519_pub.pem"
ISSUER_DID = "did:demo:finchain-authority-2k26"


def _load_or_create_keys() -> tuple[Ed25519PrivateKey, Ed25519PublicKey]:
    KEYS_DIR.mkdir(parents=True, exist_ok=True)
    if PRIVATE_KEY_PATH.exists() and PUBLIC_KEY_PATH.exists():
        priv = serialization.load_pem_private_key(PRIVATE_KEY_PATH.read_bytes(), password=None)
        pub = serialization.load_pem_public_key(PUBLIC_KEY_PATH.read_bytes())
        return priv, pub  # type: ignore[return-value]

    priv = Ed25519PrivateKey.generate()
    pub = priv.public_key()
    PRIVATE_KEY_PATH.write_bytes(
        priv.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    PUBLIC_KEY_PATH.write_bytes(
        pub.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
    )
    return priv, pub


def _canonical_bytes(vc_without_sig: dict) -> bytes:
    return json.dumps(vc_without_sig, sort_keys=True, separators=(",", ":")).encode("utf-8")


def issue_verifiable_credential(
    did: str,
    email: str,
    full_name: str,
    role: str,
    wallet_address: str,
) -> tuple[dict, str]:
    priv, _ = _load_or_create_keys()
    now_iso = datetime.now(timezone.utc).isoformat()

    vc_core = {
        "@context": ["https://www.w3.org/2018/credentials/v1"],
        "id": f"urn:uuid:{uuid.uuid4()}",
        "type": ["VerifiableCredential", "FinChainDemoIdentity"],
        "issuer": ISSUER_DID,
        "issuanceDate": now_iso,
        "credentialSubject": {
            "id": did,
            "email": email,
            "fullName": full_name,
            "role": role,
            "walletAddress": wallet_address,
            "kycLevel": "DEMO_SYNTHETIC_VERIFIED",
        },
    }

    sig_bytes = priv.sign(_canonical_bytes(vc_core))
    sig_b64 = base64.b64encode(sig_bytes).decode("ascii")

    vc_full = copy.deepcopy(vc_core)
    vc_full["proof"] = {
        "type": "Ed25519Signature2020",
        "created": now_iso,
        "verificationMethod": f"{ISSUER_DID}#key-1",
        "proofPurpose": "assertionMethod",
        "signature": sig_b64,
    }
    return vc_full, sig_b64


def verify_verifiable_credential(vc_payload: dict) -> dict:
    """Verify Ed25519 signature over the credential payload."""
    _, pub = _load_or_create_keys()
    if not isinstance(vc_payload, dict) or "proof" not in vc_payload:
        return {"valid": False, "reason": "Missing 'proof' block in credential JSON."}

    proof = vc_payload.get("proof", {})
    sig_b64 = proof.get("signature")
    if not sig_b64:
        return {"valid": False, "reason": "Missing proof.signature field."}

    vc_core = copy.deepcopy(vc_payload)
    vc_core.pop("proof", None)

    try:
        sig_bytes = base64.b64decode(sig_b64, validate=True)
    except Exception:
        return {"valid": False, "reason": "Malformed base64 signature."}

    try:
        pub.verify(sig_bytes, _canonical_bytes(vc_core))
        subject = vc_core.get("credentialSubject", {})
        return {
            "valid": True,
            "reason": "Ed25519 signature verified against FinChain Authority public key.",
            "issuer": vc_core.get("issuer"),
            "subject_did": subject.get("id"),
            "role": subject.get("role"),
        }
    except InvalidSignature:
        return {
            "valid": False,
            "reason": "INVALID SIGNATURE: Credential payload or signature was tampered with!",
        }
    except Exception as exc:
        return {"valid": False, "reason": f"Verification error: {exc}"}
