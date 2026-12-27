import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.database.connection import init_db, check_db_health
from backend.api.db_routes import router as db_router
from backend.api.file_routes import router as file_router
from backend.api.evaluation_routes import router as evaluation_router
from backend.api.report_routes import router as report_router
from backend.api.experiment_routes import router as experiment_router
from backend.api.storage_routes import router as storage_router
from backend.api.multimodal_routes import router as multimodal_router

app = FastAPI(
    title="AI Steganography Research API",
    description="Backend services for AI-Based Image and Audio Steganography: Database management, evaluation metrics, and automatic PDF reports.",
    version="2.0.0"
)

# CORS Middleware for seamless Vite frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local storage folder for direct file viewing and downloads
storage_dir = Path("storage").resolve()
storage_dir.mkdir(parents=True, exist_ok=True)
app.mount("/storage", StaticFiles(directory=str(storage_dir)), name="storage")

# Include Routers
app.include_router(db_router)
app.include_router(file_router)
app.include_router(evaluation_router)
app.include_router(report_router)
app.include_router(experiment_router)
app.include_router(storage_router)
app.include_router(multimodal_router)

@app.on_event("startup")
def on_startup():
    print("[Server] Starting AI Steganography Research API...")
    init_db()
    health = check_db_health()
    print(f"[Server] DB Health: {health['status']} | Dialect: {health['engine']} | Latency: {health['latency_ms']}ms")

@app.get("/")
def root():
    return {
        "project": "AI-Based Image and Audio Steganography",
        "system": "Research & Evaluation API",
        "status": "online",
        "docs_url": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)

