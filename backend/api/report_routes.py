import os
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse as FastFileResponse
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.models import PdfReport, UploadedFile
from backend.schemas.schemas import PdfReportResponse

router = APIRouter(prefix="/api/reports", tags=["PDF Report Library"])

@router.get("", response_model=List[PdfReportResponse])
def list_reports(
    report_type: Optional[str] = Query(None, description="Filter by report type"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """Retrieves list of generated publication PDF reports."""
    query = db.query(PdfReport)
    if report_type:
        query = query.filter(PdfReport.report_type == report_type)
    
    reports = query.order_by(PdfReport.created_at.desc()).limit(limit).all()
    results = []
    for r in reports:
        item = PdfReportResponse.from_orm(r)
        item.download_url = f"/api/reports/download/{r.id}"
        results.append(item)
    return results

@router.get("/download/{report_id}")
@router.get("/{report_id}/download")
def download_pdf_report(report_id: str, db: Session = Depends(get_db)):
    """Downloads a generated PDF report file with standard attachment headers."""
    report_rec = db.query(PdfReport).filter(PdfReport.id == report_id).first()
    if not report_rec:
        raise HTTPException(status_code=404, detail="Report record not found.")

    pdf_path = Path(report_rec.storage_path)
    if not pdf_path.is_absolute():
        pdf_path = (Path.cwd() / pdf_path).resolve()

    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="PDF report file missing on disk.")

    safe_filename = report_rec.report_filename.replace('"', '\\"')
    return FastFileResponse(
        path=str(pdf_path),
        filename=report_rec.report_filename,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"',
            "Content-Length": str(pdf_path.stat().st_size),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
        }
    )

