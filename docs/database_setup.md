# Database Architecture & Management Guide
**AI-Based Image and Audio Steganography for Secure Data Transmission and Confidential Communication**

---

## 1. Overview & Technology Stack

The application employs a robust, enterprise-grade relational database architecture backed by **PostgreSQL** with **SQLAlchemy ORM**, **Alembic** migrations, and **Pydantic v2** validation.

- **Primary Database**: PostgreSQL (version 14+)
- **ORM / Query Engine**: SQLAlchemy 2.0+
- **Database Driver**: `psycopg` (v3 async/sync binary)
- **Migrations**: Alembic
- **API Framework**: FastAPI + Uvicorn
- **Fail-safe Engine**: Zero-configuration automatic SQLite fallback (`storage/steganography_dev.db`) ensures immediate operation even before PostgreSQL is provisioned.

> [!NOTE]
> Large image, audio, and PDF binaries are **never stored directly inside the relational database**. The actual binary payloads reside in the centralized storage hierarchy (`storage/`), while the database securely tracks storage paths, cryptographic hashes (SHA-256), dimensions, metadata, and execution lineages.

---

## 2. PostgreSQL Installation & Setup

### A. macOS (Homebrew)
```bash
# 1. Install PostgreSQL
brew install postgresql@16

# 2. Start PostgreSQL service
brew services start postgresql@16

# 3. Create database and user
createuser -s postgres
createdb -U postgres steganography_db
```

### B. Linux (Ubuntu/Debian)
```bash
sudo apt update && sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable postgresql
sudo systemctl start postgresql

# Create database and grant privileges
sudo -u postgres psql -c "CREATE USER postgres WITH PASSWORD 'postgres';"
sudo -u postgres psql -c "CREATE DATABASE steganography_db OWNER postgres;"
```

### C. Docker (Quick Container Setup)
```bash
docker run --name stego-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=steganography_db \
  -p 5432:5432 -d postgres:16-alpine
```

---

## 3. Configuring Database Credentials

Set the `DATABASE_URL` environment variable in your `.env` or system environment:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/steganography_db
```

If `DATABASE_URL` is omitted or PostgreSQL is unreachable, the system automatically uses the local SQLite engine (`storage/steganography_dev.db`) without throwing fatal crashes.

---

## 4. Running Migrations

Database schema versioning is managed via Alembic:

```bash
# Check current migration version
alembic current

# Run migrations to the latest revision
alembic upgrade head

# Rollback one migration step
alembic downgrade -1
```

---

## 5. Seeding Baseline Research Data

To populate default users, baseline test carriers, verified encoding/decoding lineages, and empirical CSV benchmark tables:

```bash
PYTHONPATH=. ./.venv/bin/python backend/database/seed.py
```

---

## 6. Database Tables & Schema Reference

1. **`users`**: Administrative and research users with secure password digests and roles (`admin`, `researcher`, `auditor`).
2. **`uploaded_files`**: Central index of cover carriers, secret payloads, and stego containers with cryptographic SHA-256 hashes, file sizes, audio durations, and dimensions.
3. **`encoding_records`**: Tracking of all embedding operations: bit-depths (4-bit, 8-bit, 12-bit, 16-bit), AES encryption, Reed-Solomon redundancy, and execution latency (`time.perf_counter()`).
4. **`decoding_records`**: Verification audit of every extraction: reconstruction accuracy, SHA-256 digest comparison, status (`verified`, `distorted`, `failed`).
5. **`experimental_results`**: Empirical benchmark evaluations (Tables 1-12) containing PSNR, SSIM, MSE, SNR, BER, memory consumption, and channel distortion conditions.
6. **`pdf_reports`**: Index of publication-grade academic PDF evaluation reports generated per extracted file.

---

## 7. Database Backup & Restore

### A. Creating a Backup (Dump)
```bash
# Plain SQL format
pg_dump -U postgres -h localhost -d steganography_db > backup_stego_db.sql

# Compressed custom binary format (Recommended)
pg_dump -U postgres -h localhost -Fc -d steganography_db > backup_stego_db.dump
```

### B. Restoring from a Backup
```bash
# Restoring SQL format
psql -U postgres -h localhost -d steganography_db < backup_stego_db.sql

# Restoring custom binary format
pg_restore -U postgres -h localhost -d steganography_db -v backup_stego_db.dump
```

