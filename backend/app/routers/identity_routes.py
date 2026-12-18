from fastapi import APIRouter

from ..identity import verify_verifiable_credential
from ..schemas import VerifyCredentialRequest

router = APIRouter(prefix="/identity", tags=["Identity"])


@router.post("/verify")
def verify_credential(payload: VerifyCredentialRequest):
    return verify_verifiable_credential(payload.credential)
