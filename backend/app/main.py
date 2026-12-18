import sys
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .blockchain import blockchain_client
from .config import ML_DIR
from .database import Base, engine
from .identity import _load_or_create_keys
from .routers import (
    admin_routes,
    auditor_routes,
    auth_routes,
    document_routes,
    identity_routes,
    loan_routes,
    ml_routes,
)
from .storage import get_storage_status

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from predict import is_model_loaded  # noqa: E402

Base.metadata.create_all(bind=engine)
_load_or_create_keys()

app = FastAPI(
    title="FinChain Forge 2K26 API",
    version="1.0.0",
    description="AI-Powered Blockchain-Based Smart Lending and Financial Trust Platform",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)
app.include_router(identity_routes.router)
app.include_router(ml_routes.router)
app.include_router(loan_routes.router)
app.include_router(document_routes.router)
app.include_router(admin_routes.router)
app.include_router(auditor_routes.router)


@app.get("/system/status")
def system_status():
    return {
        "api": "online",
        "blockchain": blockchain_client.get_status(),
        "storage": get_storage_status(),
        "ml_model_loaded": is_model_loaded(),
    }
