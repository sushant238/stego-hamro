from fastapi import APIRouter
from backend.services.storage_service import get_storage_breakdown

router = APIRouter(prefix="/api/storage", tags=["Storage Monitor"])

@router.get("/overview")
def get_storage_overview():
    """Returns disk usage, file counts, and human-readable capacity for all storage buckets."""
    return get_storage_breakdown()

