import sys
from fastapi import APIRouter, Depends, HTTPException

from ..auth import get_current_user
from ..config import ML_DIR
from ..models import User

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from predict import get_model_info  # noqa: E402

router = APIRouter(prefix="/ml", tags=["ML"])


@router.get("/model-info")
def model_info(current_user: User = Depends(get_current_user)):
    try:
        return get_model_info()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
