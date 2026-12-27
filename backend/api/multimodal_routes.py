import io
import os
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Response
from fastapi.responses import FileResponse, Response
from backend.services.multimodal_service import (
    full_multimodal_encode, full_multimodal_decode, create_extraction_zip
)
from backend.database.connection import session_scope
from backend.models.models import DecodingRecord, UploadedFile

router = APIRouter(prefix="/api", tags=["Multimodal Steganography"])

@router.post("/multimodal/encode")
async def api_multimodal_encode(
    cover_file: UploadFile = File(...),
    secret_image: Optional[UploadFile] = File(None),
    secret_audio: Optional[UploadFile] = File(None),
    text_content: str = Form(""),
    bit_depth: str = Form("4-bit"),
    passphrase: str = Form(""),
    ecc_level: str = Form("LOW")
):
    """
    Encodes secret image and audio simultaneously into a single carrier image.
    Preserves exact raw byte formats, filenames, and extensions.
    """
    try:
        cover_bytes = await cover_file.read()
        if not cover_bytes:
            raise HTTPException(status_code=400, detail="Cover image file is empty.")

        sec_img_bytes = await secret_image.read() if secret_image else b""
        sec_aud_bytes = await secret_audio.read() if secret_audio else b""

        if not sec_img_bytes and not sec_aud_bytes and not text_content.strip():
            raise HTTPException(status_code=400, detail="Provide at least one secret payload (image, audio, or text).")

        result = full_multimodal_encode(
            cover_file_bytes=cover_bytes,
            cover_filename=cover_file.filename or "cover_image.png",
            secret_image_bytes=sec_img_bytes,
            secret_image_filename=secret_image.filename if secret_image else "",
            secret_audio_bytes=sec_aud_bytes,
            secret_audio_filename=secret_audio.filename if secret_audio else "",
            text_content=text_content,
            bit_depth=bit_depth,
            passphrase=passphrase,
            ecc_level=ecc_level
        )
        return result
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Multimodal encoding failed: {exc}")

@router.post("/multimodal/decode")
async def api_multimodal_decode(
    stego_file: UploadFile = File(...),
    bit_depth: str = Form("4-bit"),
    passphrase: str = Form(""),
    ecc_level: str = Form("LOW"),
    original_image_id: Optional[str] = Form(None),
    original_audio_id: Optional[str] = Form(None)
):
    """
    Decodes stego carrier and independently reconstructs original image and audio payloads.
    Computes quality metrics, validates SHA-256 digests, and generates academic PDF reports.
    """
    try:
        stego_bytes = await stego_file.read()
        if not stego_bytes:
            raise HTTPException(status_code=400, detail="Stego image file is empty.")

        result = full_multimodal_decode(
            stego_file_bytes=stego_bytes,
            stego_filename=stego_file.filename or "stego_image.png",
            bit_depth=bit_depth,
            passphrase=passphrase,
            ecc_level=ecc_level,
            original_image_id=original_image_id,
            original_audio_id=original_audio_id
        )
        return result
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Multimodal extraction failed: {exc}")

@router.get("/extracted/{extraction_id}/image/download")
def download_extracted_image(extraction_id: str):
    """Downloads extracted image payload for the given extraction ID."""
    storage_path = None
    original_filename = None
    mime_type = "image/png"

    with session_scope() as session:
        dec = session.query(DecodingRecord).filter(
            (DecodingRecord.extraction_session_id == extraction_id) |
            (DecodingRecord.id == extraction_id) |
            (DecodingRecord.encoding_id == extraction_id),
            DecodingRecord.extracted_file_type == "image"
        ).first()

        f = None
        if dec:
            f = session.query(UploadedFile).filter(UploadedFile.id == dec.extracted_file_id).first()
        if not f:
            f = session.query(UploadedFile).filter(
                UploadedFile.id == extraction_id,
                UploadedFile.file_type == "extracted_image"
            ).first()

        if f:
            storage_path = str(f.storage_path)
            original_filename = str(f.original_filename)
            mime_type = str(f.mime_type or "image/png")

    if not storage_path:
        raise HTTPException(status_code=404, detail="Extracted image record not found.")

    fpath = Path(storage_path)
    if not fpath.is_absolute():
        fpath = (Path.cwd() / fpath).resolve()

    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Physical extracted image file missing on disk.")

    safe_name = original_filename.replace('"', '\\"')
    return FileResponse(
        path=str(fpath),
        filename=original_filename,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "Content-Length": str(fpath.stat().st_size),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
        }
    )

@router.get("/extracted/{extraction_id}/audio/download")
def download_extracted_audio(extraction_id: str):
    """Downloads extracted audio payload for the given extraction ID."""
    storage_path = None
    original_filename = None
    mime_type = "audio/wav"

    with session_scope() as session:
        dec = session.query(DecodingRecord).filter(
            (DecodingRecord.extraction_session_id == extraction_id) |
            (DecodingRecord.id == extraction_id) |
            (DecodingRecord.encoding_id == extraction_id),
            DecodingRecord.extracted_file_type == "audio"
        ).first()

        f = None
        if dec:
            f = session.query(UploadedFile).filter(UploadedFile.id == dec.extracted_file_id).first()
        if not f:
            f = session.query(UploadedFile).filter(
                UploadedFile.id == extraction_id,
                UploadedFile.file_type == "extracted_audio"
            ).first()

        if f:
            storage_path = str(f.storage_path)
            original_filename = str(f.original_filename)
            mime_type = str(f.mime_type or "audio/wav")

    if not storage_path:
        raise HTTPException(status_code=404, detail="Extracted audio record not found.")

    fpath = Path(storage_path)
    if not fpath.is_absolute():
        fpath = (Path.cwd() / fpath).resolve()

    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Physical extracted audio file missing on disk.")

    safe_name = original_filename.replace('"', '\\"')
    return FileResponse(
        path=str(fpath),
        filename=original_filename,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "Content-Length": str(fpath.stat().st_size),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
        }
    )

@router.get("/extracted/{extraction_id}/download")
def download_extracted_generic(extraction_id: str):
    """Generic download for an extracted file by extraction ID or file ID."""
    storage_path = None
    original_filename = None
    mime_type = "application/octet-stream"

    with session_scope() as session:
        f = session.query(UploadedFile).filter(UploadedFile.id == extraction_id).first()
        if not f:
            dec = session.query(DecodingRecord).filter(
                (DecodingRecord.extraction_session_id == extraction_id) |
                (DecodingRecord.id == extraction_id) |
                (DecodingRecord.encoding_id == extraction_id)
            ).first()
            if dec:
                f = session.query(UploadedFile).filter(UploadedFile.id == dec.extracted_file_id).first()

        if f:
            storage_path = str(f.storage_path)
            original_filename = str(f.original_filename)
            mime_type = str(f.mime_type or "application/octet-stream")

    if not storage_path:
        raise HTTPException(status_code=404, detail="Extracted file not found.")

    fpath = Path(storage_path)
    if not fpath.is_absolute():
        fpath = (Path.cwd() / fpath).resolve()

    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Physical file missing on server storage.")

    safe_name = original_filename.replace('"', '\\"')
    return FileResponse(
        path=str(fpath),
        filename=original_filename,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "Content-Length": str(fpath.stat().st_size),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
        }
    )

@router.get("/extracted/{extraction_id}/zip")
def download_extracted_bundle_zip(extraction_id: str):
    """
    Streams a ZIP archive containing both extracted image and extracted audio
    for a given multimodal extraction ID.
    """
    try:
        zip_bytes, zip_filename = create_extraction_zip(extraction_id)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{zip_filename}"',
                "Content-Length": str(len(zip_bytes)),
                "Access-Control-Expose-Headers": "Content-Disposition, Content-Length"
            }
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate ZIP archive: {exc}")
