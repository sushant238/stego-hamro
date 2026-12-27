from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database.connection import get_db, check_db_health, switch_db_engine
from backend.models.models import (
    User, UploadedFile, EncodingRecord, DecodingRecord, ExperimentalResult, PdfReport
)
from backend.schemas.schemas import DatabaseHealthResponse, DatabaseStatsResponse
from backend.services.storage_service import get_storage_breakdown
from backend.database.seed import seed_database

router = APIRouter(prefix="/api/db", tags=["Database Management"])

@router.get("/health", response_model=DatabaseHealthResponse)
def get_database_health(force: bool = False):
    """Returns database connection status, engine dialect, and query ping latency."""
    return check_db_health(force_refresh=force)

@router.post("/switch-engine")
def switch_engine(engine: str = Query(..., description="'sqlite' or 'postgresql'")):
    """
    Switches the active database engine at runtime between SQLite WAL Mode and PostgreSQL.
    Verifies connectivity, initializes schema tables, and populates data if empty.
    """
    try:
        result = switch_db_engine(engine)
        return result
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to switch database engine: {exc}")

@router.get("/stats", response_model=DatabaseStatsResponse)
def get_database_stats(db: Session = Depends(get_db)):
    """Returns total record counts across all relational tables and physical storage volume using optimized aggregate queries."""
    try:
        users_count = db.query(func.count(User.id)).scalar() or 0
        
        # Aggregated single-pass file count grouping
        file_counts = dict(
            db.query(UploadedFile.file_type, func.count(UploadedFile.id))
            .group_by(UploadedFile.file_type)
            .all()
        )
        uploaded_count = sum(
            file_counts.get(ft, 0) for ft in ["cover_image", "secret_image", "secret_audio"]
        )
        extracted_count = sum(
            file_counts.get(ft, 0) for ft in ["extracted_image", "extracted_audio", "extracted_multimodal"]
        )
        
        encodings_count = db.query(func.count(EncodingRecord.id)).scalar() or 0
        decodings_count = db.query(func.count(DecodingRecord.id)).scalar() or 0
        experiments_count = db.query(func.count(ExperimentalResult.id)).scalar() or 0
        reports_count = db.query(func.count(PdfReport.id)).scalar() or 0

        storage_breakdown = get_storage_breakdown()

        return {
            "total_users": users_count,
            "total_uploaded_files": uploaded_count,
            "total_extracted_files": extracted_count,
            "total_encodings": encodings_count,
            "total_decodings": decodings_count,
            "total_experiments": experiments_count,
            "total_pdf_reports": reports_count,
            "storage_breakdown": storage_breakdown
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to fetch database statistics: {exc}")

@router.post("/seed")
def trigger_seed():
    """Seeds baseline research data and experimental benchmarks."""
    try:
        seed_database()
        return {"status": "success", "message": "Database successfully populated with baseline research assets."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Seeding failed: {exc}")
