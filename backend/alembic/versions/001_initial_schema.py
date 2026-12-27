"""initial_schema

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-10-30 22:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    # Users table
    op.create_table(
        'users',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('username', sa.String(length=64), nullable=False),
        sa.Column('email', sa.String(length=120), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('role', sa.String(length=32), server_default='researcher', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_users_username'), 'users', ['username'], unique=True)
    op.create_index(op.f('ix_users_email'), 'users', ['email'], unique=True)

    # Uploaded Files table
    op.create_table(
        'uploaded_files',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('original_filename', sa.String(length=255), nullable=False),
        sa.Column('file_type', sa.String(length=64), nullable=False),
        sa.Column('mime_type', sa.String(length=100), nullable=False),
        sa.Column('file_size', sa.Integer(), nullable=False),
        sa.Column('dimensions', sa.String(length=50), nullable=True),
        sa.Column('audio_duration', sa.Float(), nullable=True),
        sa.Column('sha256_hash', sa.String(length=64), nullable=False),
        sa.Column('storage_path', sa.String(length=512), nullable=False),
        sa.Column('upload_timestamp', sa.DateTime(timezone=True), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_uploaded_files_file_type'), 'uploaded_files', ['file_type'], unique=False)
    op.create_index(op.f('ix_uploaded_files_sha256_hash'), 'uploaded_files', ['sha256_hash'], unique=False)
    op.create_index(op.f('ix_uploaded_files_upload_timestamp'), 'uploaded_files', ['upload_timestamp'], unique=False)
    op.create_index('idx_uploaded_files_hash_type', 'uploaded_files', ['sha256_hash', 'file_type'], unique=False)

    # Encoding Records table
    op.create_table(
        'encoding_records',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('original_file_id', sa.String(length=36), nullable=False),
        sa.Column('stego_file_id', sa.String(length=36), nullable=False),
        sa.Column('payload_type', sa.String(length=50), nullable=False),
        sa.Column('payload_size', sa.Integer(), nullable=False),
        sa.Column('bit_depth', sa.Integer(), server_default='4', nullable=False),
        sa.Column('aes_config', sa.String(length=100), server_default='AES-256-CBC', nullable=False),
        sa.Column('ecc_config', sa.String(length=100), server_default='None', nullable=False),
        sa.Column('encoding_time_ms', sa.Float(), nullable=False),
        sa.Column('status', sa.String(length=32), server_default='completed', nullable=False),
        sa.Column('timestamp', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['original_file_id'], ['uploaded_files.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['stego_file_id'], ['uploaded_files.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_encoding_records_original_file_id'), 'encoding_records', ['original_file_id'], unique=False)
    op.create_index(op.f('ix_encoding_records_stego_file_id'), 'encoding_records', ['stego_file_id'], unique=False)
    op.create_index(op.f('ix_encoding_records_payload_type'), 'encoding_records', ['payload_type'], unique=False)
    op.create_index(op.f('ix_encoding_records_timestamp'), 'encoding_records', ['timestamp'], unique=False)
    op.create_index('idx_encoding_payload_status', 'encoding_records', ['payload_type', 'status'], unique=False)

    # Decoding Records table
    op.create_table(
        'decoding_records',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('encoding_id', sa.String(length=36), nullable=True),
        sa.Column('extracted_file_id', sa.String(length=36), nullable=False),
        sa.Column('extracted_file_type', sa.String(length=50), nullable=False),
        sa.Column('extraction_time_ms', sa.Float(), nullable=False),
        sa.Column('reconstruction_accuracy', sa.Float(), server_default='100.0', nullable=False),
        sa.Column('sha256_verified', sa.Boolean(), server_default='1', nullable=False),
        sa.Column('status', sa.String(length=32), server_default='verified', nullable=False),
        sa.Column('timestamp', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['encoding_id'], ['encoding_records.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['extracted_file_id'], ['uploaded_files.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_decoding_records_encoding_id'), 'decoding_records', ['encoding_id'], unique=False)
    op.create_index(op.f('ix_decoding_records_extracted_file_id'), 'decoding_records', ['extracted_file_id'], unique=False)
    op.create_index(op.f('ix_decoding_records_timestamp'), 'decoding_records', ['timestamp'], unique=False)
    op.create_index('idx_decoding_status_acc', 'decoding_records', ['status', 'reconstruction_accuracy'], unique=False)

    # Experimental Results table
    op.create_table(
        'experimental_results',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('file_id', sa.String(length=36), nullable=True),
        sa.Column('encoding_id', sa.String(length=36), nullable=True),
        sa.Column('decoding_id', sa.String(length=36), nullable=True),
        sa.Column('experiment_category', sa.String(length=100), nullable=False),
        sa.Column('psnr', sa.Float(), nullable=True),
        sa.Column('ssim', sa.Float(), nullable=True),
        sa.Column('mse', sa.Float(), nullable=True),
        sa.Column('snr', sa.Float(), nullable=True),
        sa.Column('ber', sa.Float(), nullable=True),
        sa.Column('recovery_percentage', sa.Float(), nullable=True),
        sa.Column('encoding_time_ms', sa.Float(), nullable=True),
        sa.Column('decoding_time_ms', sa.Float(), nullable=True),
        sa.Column('ecc_time_ms', sa.Float(), nullable=True),
        sa.Column('aes_time_ms', sa.Float(), nullable=True),
        sa.Column('memory_bytes', sa.Integer(), nullable=True),
        sa.Column('bit_depth', sa.Integer(), nullable=True),
        sa.Column('distortion_type', sa.String(length=100), nullable=True),
        sa.Column('ecc_level', sa.String(length=50), nullable=True),
        sa.Column('timestamp', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['file_id'], ['uploaded_files.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['encoding_id'], ['encoding_records.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['decoding_id'], ['decoding_records.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_experimental_results_experiment_category'), 'experimental_results', ['experiment_category'], unique=False)
    op.create_index(op.f('ix_experimental_results_file_id'), 'experimental_results', ['file_id'], unique=False)
    op.create_index(op.f('ix_experimental_results_timestamp'), 'experimental_results', ['timestamp'], unique=False)
    op.create_index('idx_exp_cat_bitdepth', 'experimental_results', ['experiment_category', 'bit_depth'], unique=False)

    # PDF Reports table
    op.create_table(
        'pdf_reports',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('file_id', sa.String(length=36), nullable=True),
        sa.Column('evaluation_id', sa.String(length=64), nullable=True),
        sa.Column('experiment_id', sa.String(length=64), nullable=True),
        sa.Column('report_filename', sa.String(length=255), nullable=False),
        sa.Column('storage_path', sa.String(length=512), nullable=False),
        sa.Column('report_type', sa.String(length=64), server_default='individual_extraction', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['file_id'], ['uploaded_files.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_pdf_reports_file_id'), 'pdf_reports', ['file_id'], unique=False)
    op.create_index(op.f('ix_pdf_reports_evaluation_id'), 'pdf_reports', ['evaluation_id'], unique=False)
    op.create_index(op.f('ix_pdf_reports_created_at'), 'pdf_reports', ['created_at'], unique=False)

def downgrade() -> None:
    op.drop_table('pdf_reports')
    op.drop_table('experimental_results')
    op.drop_table('decoding_records')
    op.drop_table('encoding_records')
    op.drop_table('uploaded_files')
    op.drop_table('users')

