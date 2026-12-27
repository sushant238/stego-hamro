import os
import hashlib
import time
import uuid
import wave
from pathlib import Path
from typing import Tuple, Optional, Dict, Any
from PIL import Image

STORAGE_ROOT = Path("storage").resolve()

DIRECTORIES = {
    "upload_image": STORAGE_ROOT / "uploads" / "images",
    "upload_audio": STORAGE_ROOT / "uploads" / "audio",
    "stego_image": STORAGE_ROOT / "stego" / "images",
    "stego_multimodal": STORAGE_ROOT / "stego" / "multimodal",
    "extracted_image": STORAGE_ROOT / "extracted" / "images",
    "extracted_audio": STORAGE_ROOT / "extracted" / "audio",
    "report_individual": STORAGE_ROOT / "reports" / "individual",
    "report_combined": STORAGE_ROOT / "reports" / "combined",
    "experimental_results": STORAGE_ROOT / "experimental_results",
}

def ensure_storage_dirs():
    """Ensure all required physical storage directories exist."""
    for d in DIRECTORIES.values():
        d.mkdir(parents=True, exist_ok=True)

ensure_storage_dirs()

def compute_sha256(data: bytes) -> str:
    """Computes SHA-256 checksum hex digest for given byte payload."""
    return hashlib.sha256(data).hexdigest()

def compute_file_sha256(file_path: Path) -> str:
    """Reads file and computes SHA-256 hex digest."""
    sha256 = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(65536):
            sha256.update(chunk)
    return sha256.hexdigest()

def inspect_media(data: bytes, filename: str) -> Tuple[Optional[str], Optional[float]]:
    """
    Returns (dimensions_str, audio_duration_seconds) where applicable.
    """
    dimensions = None
    duration = None
    ext = os.path.splitext(filename)[1].lower()

    if ext in [".png", ".jpg", ".jpeg", ".bmp", ".webp"]:
        try:
            import io
            with Image.open(io.BytesIO(data)) as img:
                dimensions = f"{img.width}x{img.height}"
        except Exception:
            dimensions = None
    elif ext in [".wav"]:
        try:
            import io
            with wave.open(io.BytesIO(data), "rb") as wav:
                frames = wav.getnframes()
                rate = wav.getframerate()
                if rate > 0:
                    duration = round(frames / float(rate), 3)
        except Exception:
            duration = None

    return dimensions, duration

def save_uploaded_file(
    data: bytes,
    original_filename: str,
    category: str = "upload_image"
) -> Tuple[str, str, int, Optional[str], Optional[float]]:
    """
    Saves file bytes to disk in the structured storage directory.
    Returns: (saved_relative_path, sha256_hash, file_size, dimensions, audio_duration)
    """
    ensure_storage_dirs()
    target_dir = DIRECTORIES.get(category, DIRECTORIES["upload_image"])
    
    # Safe unique filename
    clean_name = Path(original_filename).name.replace(" ", "_")
    unique_prefix = f"{int(time.time())}_{uuid.uuid4().hex[:8]}"
    saved_filename = f"{unique_prefix}_{clean_name}"
    full_path = target_dir / saved_filename

    with open(full_path, "wb") as f:
        f.write(data)

    sha256_hash = compute_sha256(data)
    file_size = len(data)
    dimensions, duration = inspect_media(data, original_filename)
    
    # Relative path from project root
    rel_path = str(full_path.relative_to(STORAGE_ROOT.parent))

    return rel_path, sha256_hash, file_size, dimensions, duration

def get_storage_breakdown() -> Dict[str, Dict[str, Any]]:
    """
    Calculates disk space usage and file count across storage buckets.
    """
    breakdown = {}
    total_bytes = 0
    total_files = 0

    for name, path in DIRECTORIES.items():
        if not path.exists():
            breakdown[name] = {"files": 0, "bytes": 0, "readable_size": "0 B"}
            continue

        folder_bytes = 0
        folder_files = 0
        for entry in path.rglob("*"):
            if entry.is_file():
                folder_files += 1
                folder_bytes += entry.stat().st_size

        total_bytes += folder_bytes
        total_files += folder_files

        breakdown[name] = {
            "files": folder_files,
            "bytes": folder_bytes,
            "readable_size": format_bytes(folder_bytes)
        }

    breakdown["total"] = {
        "files": total_files,
        "bytes": total_bytes,
        "readable_size": format_bytes(total_bytes)
    }

    return breakdown

def format_bytes(num_bytes: int) -> str:
    """Helper to format bytes into readable KB/MB/GB string."""
    for unit in ["B", "KB", "MB", "GB", "TB"]:
        if num_bytes < 1024.0:
            return f"{num_bytes:.2f} {unit}"
        num_bytes /= 1024.0
    return f"{num_bytes:.2f} PB"

