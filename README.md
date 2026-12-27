<div align="center">

# AI-Based Image & Audio Steganography

### Hiding confidential data in plain sight — securely, measurably, and recoverably.

[![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)](#tech-stack)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](#tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#tech-stack)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](#tech-stack)
[![TensorFlow](https://img.shields.io/badge/TensorFlow-FF6F00?style=for-the-badge&logo=tensorflow&logoColor=white)](#tech-stack)

</div>

---

## Overview

**Stego-Hamro** is an AI-powered steganography platform for hiding and recovering confidential data inside **images and audio**. It combines neural embedding techniques — **CNNs and autoencoders** — with **AES encryption** and **DCT-based embedding**, then evaluates the result rigorously using **PSNR, MSE and SSIM** so that secrecy, media quality and recovery accuracy can be compared rather than guessed.

The project includes a React/TypeScript research interface, a FastAPI backend, database-backed experiment and file management, an evaluation pipeline covering distortions, error correction and steganalysis, and generated experimental reports.

## Key Features

- **Image steganography** — embed and extract secret data in cover images with quality metrics and visual comparison.
- **Audio steganography** — hide and recover data in audio while monitoring distortion.
- **Multi-modal embedding** — combine image and audio carriers for layered, priority-based recovery.
- **AES encryption** — payloads are encrypted before embedding, so extraction alone does not reveal the secret.
- **Neural techniques** — CNN and autoencoder-based embedding and steganalysis experiments.
- **Evaluation suite** — PSNR, MSE and SSIM measurement, transmission-distortion tests, ECC trade-off analysis, ablation studies and statistical-significance reporting.
- **Research dashboard** — interactive views for embedding, extraction, training simulation, experimental evaluation, database management and report libraries.
- **PDF reporting** — generated evaluation reports from stored experiment data.

## How It Works

```text
Secret data
    │
    ▼
AES encryption ──► Neural / DCT embedding ──► Stego image or audio
                                                      │
                                                      ▼
Recovered data ◄── AES decryption ◄── Extraction ◄── Transmission
    │
    ▼
Evaluation: PSNR · MSE · SSIM · recovery accuracy · steganalysis
```

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy, Alembic, Pydantic |
| AI / ML | TensorFlow, CNNs, autoencoders, OpenCV, Scikit-learn |
| Security | AES encryption, DCT-based embedding, error-correcting codes |
| Data | Pandas, NumPy, SQLite/PostgreSQL, CSV experiment tables |
| Reporting | Generated Markdown/HTML reports and PDF report services |

## Repository Structure

```text
stego-hamro/
├── src/                    # React + TypeScript research interface
│   ├── components/         # Embed, extract, audio, multi-modal, evaluation views
│   └── lib/                # Steganography, CNN, metrics and API logic
├── backend/                # FastAPI research & evaluation API
│   ├── api/                # File, database, evaluation, experiment and report routes
│   ├── database/           # Connection, seeding and health checks
│   ├── models/             # SQLAlchemy models
│   ├── schemas/            # Pydantic schemas
│   └── services/           # Evaluation, multi-modal, storage and PDF services
├── evaluation/             # Stego engine, distortions, ECC, steganalysis, experiments
├── experimental_results/   # CSV tables, logs and generated evaluation reports
├── public/                 # Static assets and published experimental results
└── docs/                   # Database setup documentation
```

## Getting Started

### Frontend

Prerequisites: **Node.js** and npm.

```bash
npm install
npm run dev
```

The Vite development server runs on port **3000**. To create a production build:

```bash
npm run build
```

### Backend

Prerequisites: **Python 3** with FastAPI, Uvicorn, SQLAlchemy, Alembic, Pydantic and Pandas available in your environment.

```bash
python -m backend.main
```

The API starts on port **8000**, with interactive documentation at `http://localhost:8000/docs`.

Copy `.env.example` to your local environment file and set your own values before using AI-backed features. Never commit real API keys.

## Experimental Results

Experiment outputs are included in the repository:

- [Master experimental results](experimental_results/csv_tables/master_experimental_results.csv)
- [Final project evaluation report](experimental_results/generated_reports/final_project_evaluation_report.md)
- [Database setup guide](docs/database_setup.md)

The evaluation covers payload quality, transmission distortions, matched-payload comparison, lossless reconstruction, distortion recovery, ECC trade-offs, priority recovery, steganalysis, computational performance and ablation studies.

## Author

**Sushant Bichha** — Computer Science and Engineering, BMS Institute of Technology and Management, Bengaluru.

[![GitHub](https://img.shields.io/badge/GitHub-sushant238-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/sushant238)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/sushant-bichha-587702286/)

---

<sub>Built for research and education in secure communication, data hiding and intelligent systems.</sub>
