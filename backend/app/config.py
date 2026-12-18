import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
ML_DIR = ROOT_DIR / "ml"
SHARED_ARTIFACT_PATH = ROOT_DIR / "shared" / "contract_artifact.json"
DB_PATH = BACKEND_DIR / "finchain.db"
CAS_DIR = BACKEND_DIR / "storage_cas"
KEYS_DIR = BACKEND_DIR / "keys"

JWT_SECRET = os.getenv("JWT_SECRET", "finchain-forge-2k26-hackathon-secret-key")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 24

HARDHAT_RPC_URL = os.getenv("HARDHAT_RPC_URL", "http://127.0.0.1:8545")
IPFS_API_URL = os.getenv("IPFS_API_URL", "http://127.0.0.1:5001")
