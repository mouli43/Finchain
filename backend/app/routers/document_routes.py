from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from ..auth import get_current_user, require_roles
from ..database import get_db
from ..ledger import append_ledger_block
from ..models import Document, Loan, User
from ..storage import retrieve_bytes, store_bytes

router = APIRouter(tags=["Documents"])


@router.post("/loans/{loan_id}/documents")
async def upload_supporting_document(
    loan_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("BORROWER", "ADMIN")),
):
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    if current_user.role == "BORROWER" and loan.borrower_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot upload documents to another borrower's loan")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    filename = file.filename or "supporting_doc.txt"
    stored = store_bytes(data, filename)

    doc = Document(
        loan_id=loan.id,
        doc_type="SUPPORTING_DOC",
        filename=filename,
        cid=stored["cid"],
        sha256_hash=stored["sha256_hash"],
        storage_mode=stored["storage_mode"],
        uploaded_by=current_user.id,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    append_ledger_block(
        db,
        loan=loan,
        event_type="DocumentStored",
        actor_did=current_user.did,
        actor_role=current_user.role,
        details={
            "doc_type": "SUPPORTING_DOC",
            "filename": filename,
            "cid": stored["cid"],
            "sha256_hash": stored["sha256_hash"],
            "storage_mode": stored["storage_mode"],
        },
        tx_hash="IPFS_OR_CAS_STORE",
    )

    return {
        "id": doc.id,
        "loan_id": loan.id,
        "doc_type": doc.doc_type,
        "filename": doc.filename,
        "cid": doc.cid,
        "sha256_hash": doc.sha256_hash,
        "storage_mode": doc.storage_mode,
    }


@router.get("/documents/{cid}")
def download_document_by_cid(
    cid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.cid == cid).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document CID not found in registry")

    if current_user.role == "BORROWER":
        loan = db.query(Loan).filter(Loan.id == doc.loan_id).first()
        if loan and loan.borrower_id != current_user.id:
            raise HTTPException(status_code=403, detail="Unauthorized document access")

    try:
        res = retrieve_bytes(cid, expected_sha256=doc.sha256_hash)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    media_type = "application/pdf" if doc.filename.lower().endswith(".pdf") else "application/octet-stream"
    return Response(
        content=res["data"],
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{doc.filename}"',
            "X-Document-CID": cid,
            "X-Document-SHA256": res["sha256_hash"],
            "X-Document-Hash-Verified": str(res["hash_verified"]).lower(),
            "X-Storage-Mode": res["storage_mode"],
            "Access-Control-Expose-Headers": "X-Document-CID, X-Document-SHA256, X-Document-Hash-Verified, X-Storage-Mode",
        },
    )


@router.get("/documents/{cid}/verify")
def verify_document_by_cid(
    cid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(Document).filter(Document.cid == cid).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document CID not found")

    res = retrieve_bytes(cid, expected_sha256=doc.sha256_hash)
    return {
        "cid": cid,
        "filename": doc.filename,
        "expected_sha256": doc.sha256_hash,
        "actual_sha256": res["sha256_hash"],
        "hash_verified": res["hash_verified"],
        "storage_mode": res["storage_mode"],
        "size_bytes": len(res["data"]),
    }
