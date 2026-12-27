import os
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from fastapi.responses import FileResponse as FastFileResponse
from sqlalchemy.orm import Session
from pathlib import Path

from backend.database.connection import get_db
from backend.models.models import UploadedFile, EncodingRecord, DecodingRecord, PdfReport, generate_uuid
from backend.schemas.schemas import FileResponse
from backend.services.storage_service import save_uploaded_file

router = APIRouter(prefix="/api/files", tags=["File Management"])

@router.get("", response_model=List[FileResponse])
def list_files(
    file_type: Optional[str] = Query(None, description="Filter by file type"),
    search: Optional[str] = Query(None, description="Search by original filename"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0, description="Pagination offset"),
    db: Session = Depends(get_db)
):
    """Retrieves list of tracked files with filtering and efficient offset/limit pagination."""
    query = db.query(UploadedFile)
    if file_type:
        query = query.filter(UploadedFile.file_type == file_type)
    if search:
        query = query.filter(UploadedFile.original_filename.ilike(f"%{search}%"))
    
    return query.order_by(UploadedFile.upload_timestamp.desc()).offset(offset).limit(limit).all()

@router.get("/{file_id}")
def get_file_detail(file_id: str, db: Session = Depends(get_db)):
    """Retrieves comprehensive file metadata, lineage, and associated reports."""
    file_rec = db.query(UploadedFile).filter(UploadedFile.id == file_id).first()
    if not file_rec:
        raise HTTPException(status_code=404, detail="File record not found.")

    # Fetch lineage
    encodings = db.query(EncodingRecord).filter(
        (EncodingRecord.original_file_id == file_id) | (EncodingRecord.stego_file_id == file_id)
    ).all()

    decodings = db.query(DecodingRecord).filter(
        DecodingRecord.extracted_file_id == file_id
    ).all()

    reports = db.query(PdfReport).filter(
        PdfReport.file_id == file_id
    ).all()

    return {
        "file": {
            "id": file_rec.id,
            "original_filename": file_rec.original_filename,
            "file_type": file_rec.file_type,
            "mime_type": file_rec.mime_type,
            "file_size": file_rec.file_size,
            "dimensions": file_rec.dimensions,
            "audio_duration": file_rec.audio_duration,
            "sha256_hash": file_rec.sha256_hash,
            "storage_path": file_rec.storage_path,
            "upload_timestamp": file_rec.upload_timestamp.isoformat(),
        },
        "encodings_count": len(encodings),
        "decodings_count": len(decodings),
        "reports_count": len(reports),
        "reports": [
            {
                "id": r.id,
                "report_filename": r.report_filename,
                "report_type": r.report_type,
                "created_at": r.created_at.isoformat(),
                "download_url": f"/api/reports/download/{r.id}"
            }
            for r in reports
        ]
    }

@router.post("/upload", response_model=FileResponse)
async def upload_file(
    file: UploadFile = File(...),
    file_type: str = Form(..., description="cover_image, secret_image, secret_audio, stego_image, extracted_image, extracted_audio"),
    db: Session = Depends(get_db)
):
    """Uploads file to structured centralized storage and creates database record."""
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty file upload.")

    cat = "upload_audio" if "audio" in file_type else "upload_image"
    if "extracted" in file_type:
        cat = "extracted_audio" if "audio" in file_type else "extracted_image"
    elif "stego" in file_type:
        cat = "stego_image"

    rel_path, sha_hash, fsize, dims, dur = save_uploaded_file(
        data=data,
        original_filename=file.filename or "uploaded_asset",
        category=cat
    )

    db_file = UploadedFile(
        id=generate_uuid(),
        original_filename=file.filename or "uploaded_asset",
        file_type=file_type,
        mime_type=file.content_type or "application/octet-stream",
        file_size=fsize,
        dimensions=dims,
        audio_duration=dur,
        sha256_hash=sha_hash,
        storage_path=rel_path
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)

    return db_file

@router.get("/download/{file_id}")
@router.get("/{file_id}/download")
def download_file(file_id: str, db: Session = Depends(get_db)):
    """Downloads physical file by File ID with standard attachment headers."""
    file_rec = db.query(UploadedFile).filter(UploadedFile.id == file_id).first()
    if not file_rec:
        raise HTTPException(status_code=404, detail="File record not found.")

    file_path = Path(file_rec.storage_path)
    if not file_path.is_absolute():
        file_path = (Path.cwd() / file_path).resolve()

    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Physical file '{file_rec.original_filename}' missing on server storage.")

    safe_filename = file_rec.original_filename.replace('"', '\\"')
    return FastFileResponse(
        path=str(file_path),
        filename=file_rec.original_filename,
        media_type=file_rec.mime_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"',
            "Content-Length": str(file_path.stat().st_size),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
        }
    )

