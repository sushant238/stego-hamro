import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, ForeignKey, Text, Index
)
from sqlalchemy.orm import relationship
from backend.database.connection import Base

def generate_uuid() -> str:
    return str(uuid.uuid4())

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    username = Column(String(64), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="researcher", nullable=False)  # admin, researcher, auditor
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    uploaded_files = relationship("UploadedFile", back_populates="user", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<User {self.username} ({self.role})>"


class UploadedFile(Base):
    __tablename__ = "uploaded_files"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    original_filename = Column(String(255), nullable=False)
    file_type = Column(String(64), nullable=False, index=True)  # cover_image, secret_image, secret_audio, stego_image, extracted_image, extracted_audio
    mime_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)  # in bytes
    dimensions = Column(String(50), nullable=True)  # e.g. "512x512"
    audio_duration = Column(Float, nullable=True)  # seconds
    sha256_hash = Column(String(64), nullable=False, index=True)
    storage_path = Column(String(512), nullable=False)
    upload_timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    # Relationships
    user = relationship("User", back_populates="uploaded_files")
    encodings_as_original = relationship("EncodingRecord", foreign_keys="EncodingRecord.original_file_id", back_populates="original_file")
    encodings_as_stego = relationship("EncodingRecord", foreign_keys="EncodingRecord.stego_file_id", back_populates="stego_file")
    decodings_as_extracted = relationship("DecodingRecord", back_populates="extracted_file")
    experimental_results = relationship("ExperimentalResult", back_populates="file")
    pdf_reports = relationship("PdfReport", back_populates="file")

    def __repr__(self):
        return f"<UploadedFile {self.original_filename} ({self.file_type}, {self.file_size}B)>"


class EncodingRecord(Base):
    __tablename__ = "encoding_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    original_file_id = Column(String(36), ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=False, index=True)
    stego_file_id = Column(String(36), ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=False, index=True)
    payload_type = Column(String(50), nullable=False, index=True)  # image, audio, multimodal
    payload_size = Column(Integer, nullable=False)  # in bytes
    bit_depth = Column(Integer, default=4, nullable=False)  # 4, 8, 12, 16
    aes_config = Column(String(100), default="AES-256-CBC", nullable=False)
    ecc_config = Column(String(100), default="None", nullable=False)  # None, Low, Medium, High
    encoding_time_ms = Column(Float, nullable=False)
    status = Column(String(32), default="completed", nullable=False)  # completed, failed, processing
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    # Relationships
    original_file = relationship("UploadedFile", foreign_keys=[original_file_id], back_populates="encodings_as_original")
    stego_file = relationship("UploadedFile", foreign_keys=[stego_file_id], back_populates="encodings_as_stego")
    decodings = relationship("DecodingRecord", back_populates="encoding", cascade="all, delete-orphan")
    experimental_results = relationship("ExperimentalResult", back_populates="encoding")

    def __repr__(self):
        return f"<EncodingRecord {self.id[:8]} ({self.payload_type}, {self.bit_depth}-bit, {self.status})>"


class DecodingRecord(Base):
    __tablename__ = "decoding_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    extraction_session_id = Column(String(36), nullable=True, index=True)
    encoding_id = Column(String(36), ForeignKey("encoding_records.id", ondelete="CASCADE"), nullable=True, index=True)
    extracted_file_id = Column(String(36), ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=False, index=True)
    extracted_file_type = Column(String(50), nullable=False)  # image, audio, multimodal
    extraction_time_ms = Column(Float, nullable=False)
    reconstruction_accuracy = Column(Float, default=100.0, nullable=False)  # percentage
    sha256_verified = Column(Boolean, default=True, nullable=False)
    status = Column(String(32), default="verified", nullable=False)  # verified, distorted, failed
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    # Relationships
    encoding = relationship("EncodingRecord", back_populates="decodings")
    extracted_file = relationship("UploadedFile", back_populates="decodings_as_extracted")
    experimental_results = relationship("ExperimentalResult", back_populates="decoding")

    def __repr__(self):
        return f"<DecodingRecord {self.id[:8]} ({self.status}, {self.reconstruction_accuracy:.2f}%)>"


class ExperimentalResult(Base):
    __tablename__ = "experimental_results"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    file_id = Column(String(36), ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=True, index=True)
    encoding_id = Column(String(36), ForeignKey("encoding_records.id", ondelete="SET NULL"), nullable=True, index=True)
    decoding_id = Column(String(36), ForeignKey("decoding_records.id", ondelete="SET NULL"), nullable=True, index=True)
    experiment_category = Column(String(100), nullable=False, index=True)  # table1_distortion, table2_capacity, etc.
    
    # Quality & Integrity Metrics
    psnr = Column(Float, nullable=True)
    ssim = Column(Float, nullable=True)
    mse = Column(Float, nullable=True)
    snr = Column(Float, nullable=True)
    ber = Column(Float, nullable=True)
    recovery_percentage = Column(Float, nullable=True)
    
    # Performance & Timing Metrics
    encoding_time_ms = Column(Float, nullable=True)
    decoding_time_ms = Column(Float, nullable=True)
    ecc_time_ms = Column(Float, nullable=True)
    aes_time_ms = Column(Float, nullable=True)
    memory_bytes = Column(Integer, nullable=True)
    
    # Configuration Parameters
    bit_depth = Column(Integer, nullable=True)
    distortion_type = Column(String(100), nullable=True)
    ecc_level = Column(String(50), nullable=True)
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    # Relationships
    file = relationship("UploadedFile", back_populates="experimental_results")
    encoding = relationship("EncodingRecord", back_populates="experimental_results")
    decoding = relationship("DecodingRecord", back_populates="experimental_results")

    def __repr__(self):
        return f"<ExperimentalResult {self.experiment_category} ({self.psnr}dB, {self.ssim})>"


class PdfReport(Base):
    __tablename__ = "pdf_reports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    file_id = Column(String(36), ForeignKey("uploaded_files.id", ondelete="CASCADE"), nullable=True, index=True)
    evaluation_id = Column(String(64), nullable=True, index=True)
    experiment_id = Column(String(64), nullable=True, index=True)
    report_filename = Column(String(255), nullable=False)
    storage_path = Column(String(512), nullable=False)
    report_type = Column(String(64), default="individual_extraction", nullable=False)  # individual_image, individual_audio, multimodal, experiment_summary
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    # Relationships
    file = relationship("UploadedFile", back_populates="pdf_reports")

    def __repr__(self):
        return f"<PdfReport {self.report_filename} ({self.report_type})>"


# Composite indexes for fast search and lineage lookups
Index("idx_uploaded_files_hash_type", UploadedFile.sha256_hash, UploadedFile.file_type)
Index("idx_uploaded_files_type_time", UploadedFile.file_type, UploadedFile.upload_timestamp.desc())
Index("idx_encoding_payload_status", EncodingRecord.payload_type, EncodingRecord.status)
Index("idx_encoding_orig_stego", EncodingRecord.original_file_id, EncodingRecord.stego_file_id)
Index("idx_decoding_status_acc", DecodingRecord.status, DecodingRecord.reconstruction_accuracy)
Index("idx_decoding_enc_type", DecodingRecord.encoding_id, DecodingRecord.extracted_file_type)
Index("idx_reports_type_created", PdfReport.report_type, PdfReport.created_at.desc())
Index("idx_exp_cat_bitdepth", ExperimentalResult.experiment_category, ExperimentalResult.bit_depth)

