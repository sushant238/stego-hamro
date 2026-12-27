from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

# User Schemas
class UserBase(BaseModel):
    username: str
    email: str
    role: str = "researcher"

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: str
    created_at: datetime

    class Config:
        from_attributes = True


# Uploaded File Schemas
class FileBase(BaseModel):
    original_filename: str
    file_type: str
    mime_type: str
    file_size: int
    dimensions: Optional[str] = None
    audio_duration: Optional[float] = None
    sha256_hash: str
    storage_path: str

class FileResponse(FileBase):
    id: str
    upload_timestamp: datetime
    user_id: Optional[str] = None

    class Config:
        from_attributes = True


# Encoding Schemas
class EncodingCreate(BaseModel):
    original_file_id: str
    stego_file_id: str
    payload_type: str
    payload_size: int
    bit_depth: int = 4
    aes_config: str = "AES-256-CBC"
    ecc_config: str = "None"
    encoding_time_ms: float
    status: str = "completed"

class EncodingResponse(EncodingCreate):
    id: str
    timestamp: datetime
    original_filename: Optional[str] = None
    stego_filename: Optional[str] = None

    class Config:
        from_attributes = True


# Decoding Schemas
class DecodingCreate(BaseModel):
    encoding_id: Optional[str] = None
    extracted_file_id: str
    extracted_file_type: str
    extraction_time_ms: float
    reconstruction_accuracy: float = 100.0
    sha256_verified: bool = True
    status: str = "verified"

class DecodingResponse(DecodingCreate):
    id: str
    timestamp: datetime
    extracted_filename: Optional[str] = None

    class Config:
        from_attributes = True


# Experimental Result Schemas
class ExperimentalResultBase(BaseModel):
    file_id: Optional[str] = None
    encoding_id: Optional[str] = None
    decoding_id: Optional[str] = None
    experiment_category: str
    psnr: Optional[float] = None
    ssim: Optional[float] = None
    mse: Optional[float] = None
    snr: Optional[float] = None
    ber: Optional[float] = None
    recovery_percentage: Optional[float] = None
    encoding_time_ms: Optional[float] = None
    decoding_time_ms: Optional[float] = None
    ecc_time_ms: Optional[float] = None
    aes_time_ms: Optional[float] = None
    memory_bytes: Optional[int] = None
    bit_depth: Optional[int] = None
    distortion_type: Optional[str] = None
    ecc_level: Optional[str] = None

class ExperimentalResultCreate(ExperimentalResultBase):
    pass

class ExperimentalResultResponse(ExperimentalResultBase):
    id: str
    timestamp: datetime

    class Config:
        from_attributes = True


# PDF Report Schemas
class PdfReportBase(BaseModel):
    file_id: Optional[str] = None
    evaluation_id: Optional[str] = None
    experiment_id: Optional[str] = None
    report_filename: str
    storage_path: str
    report_type: str = "individual_extraction"

class PdfReportCreate(PdfReportBase):
    pass

class PdfReportResponse(PdfReportBase):
    id: str
    created_at: datetime
    download_url: Optional[str] = None

    class Config:
        from_attributes = True


# Evaluation Request & Response
class EvaluationRequest(BaseModel):
    original_file_id: Optional[str] = None
    extracted_file_id: str
    file_type: str  # image, audio, multimodal
    distortion_applied: Optional[str] = "None (Lossless)"
    bit_depth: Optional[int] = 4
    ecc_level: Optional[str] = "Low"
    generate_pdf_report: bool = True

class MetricEvaluationResult(BaseModel):
    file_id: str
    original_file_id: Optional[str] = None
    file_type: str
    psnr: Optional[float] = None
    ssim: Optional[float] = None
    mse: Optional[float] = None
    mae: Optional[float] = None
    snr: Optional[float] = None
    ber: Optional[float] = None
    recovery_percentage: float = 100.0
    exact_match: bool = True
    original_sha256: str
    extracted_sha256: str
    sha256_match: bool
    encoding_time_ms: float = 0.0
    decoding_time_ms: float = 0.0
    total_latency_ms: float = 0.0
    pdf_report_id: Optional[str] = None
    pdf_report_url: Optional[str] = None
    status: str  # verified, distorted, failed


# Database Management & Health Schemas
class DatabaseHealthResponse(BaseModel):
    status: str
    engine: str
    is_fallback: bool
    latency_ms: float
    database_url_target: str
    error: Optional[str] = None

class DatabaseStatsResponse(BaseModel):
    total_users: int
    total_uploaded_files: int
    total_extracted_files: int
    total_encodings: int
    total_decodings: int
    total_experiments: int
    total_pdf_reports: int
    storage_breakdown: Dict[str, Dict[str, Any]]

