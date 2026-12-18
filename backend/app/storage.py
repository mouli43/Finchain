"""
Decentralized Document Storage service.
Uses a local IPFS Kubo HTTP API if reachable, and automatically falls back
to a local SHA-256 content-addressed store (CAS) when IPFS is unavailable.
"""

import hashlib
import requests

from .config import CAS_DIR, IPFS_API_URL


def get_storage_status() -> dict:
    try:
        resp = requests.post(f"{IPFS_API_URL}/api/v0/version", timeout=1.2)
        if resp.status_code == 200:
            data = resp.json()
            return {
                "mode": "IPFS",
                "ipfs_connected": True,
                "version": data.get("Version", "unknown"),
                "endpoint": IPFS_API_URL,
            }
    except Exception:
        pass
    return {
        "mode": "LOCAL_CAS_FALLBACK",
        "ipfs_connected": False,
        "endpoint": str(CAS_DIR),
    }


def store_bytes(data: bytes, filename: str) -> dict:
    sha256_hex = hashlib.sha256(data).hexdigest()

    # Try IPFS Kubo first
    try:
        resp = requests.post(
            f"{IPFS_API_URL}/api/v0/add",
            files={"file": (filename, data)},
            timeout=2.5,
        )
        if resp.status_code == 200:
            cid = resp.json()["Hash"]
            return {
                "cid": cid,
                "sha256_hash": sha256_hex,
                "storage_mode": "IPFS",
                "size_bytes": len(data),
            }
    except Exception:
        pass

    # Fallback: Local Content-Addressed Store (SHA-256 based CID)
    CAS_DIR.mkdir(parents=True, exist_ok=True)
    cid = f"sha256-{sha256_hex}"
    target_path = CAS_DIR / cid
    target_path.write_bytes(data)

    return {
        "cid": cid,
        "sha256_hash": sha256_hex,
        "storage_mode": "LOCAL_CAS_FALLBACK",
        "size_bytes": len(data),
    }


def retrieve_bytes(cid: str, expected_sha256: str | None = None) -> dict:
    # 1. Try local CAS if it is a sha256-* CID or exists locally
    cas_path = CAS_DIR / cid
    if cas_path.exists():
        data = cas_path.read_bytes()
        actual_hash = hashlib.sha256(data).hexdigest()
        return {
            "data": data,
            "sha256_hash": actual_hash,
            "storage_mode": "LOCAL_CAS_FALLBACK",
            "hash_verified": (actual_hash == expected_sha256) if expected_sha256 else True,
        }

    # 2. Try IPFS Kubo /api/v0/cat
    try:
        resp = requests.post(f"{IPFS_API_URL}/api/v0/cat", params={"arg": cid}, timeout=3.0)
        if resp.status_code == 200:
            data = resp.content
            actual_hash = hashlib.sha256(data).hexdigest()
            return {
                "data": data,
                "sha256_hash": actual_hash,
                "storage_mode": "IPFS",
                "hash_verified": (actual_hash == expected_sha256) if expected_sha256 else True,
            }
    except Exception:
        pass

    raise FileNotFoundError(f"Document with CID '{cid}' not found in IPFS or local CAS.")
