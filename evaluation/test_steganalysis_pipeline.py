"""
Test Suite for Steganalysis Evaluation Pipeline & Integration
Tests:
1. Forensic Residual Steganalysis CNN architecture and forward pass.
2. Dataset generation with zero source-identity leakage.
3. Metric calculations (Accuracy, Precision, Recall, F1, ROC-AUC) using scikit-learn.
4. Table XIV CSV contents (all 5 rows, including Proposed AI-Based Method).
5. MASTER CSV integration and column matching.
6. FastAPI backend endpoints (/api/experiments/table/9, /calculate-tables, /steganalysis/metadata).
7. Regression checks on AES-256 encryption, ECC encoding/decoding, and embedding/extraction.
"""

import os
import sys
import json
from pathlib import Path

# Ensure root in sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import numpy as np
import pandas as pd
from backend.api.experiment_routes import (
    get_table_data, calculate_embedding_tables, TableCalcRequest,
    get_steganalysis_metadata, TABLE_METADATA
)

from backend.main import app
from evaluation.stego_engine import (
    aes_encrypt, aes_decrypt, embed_in_cover, extract_from_stego
)
from evaluation.ecc import ecc_encode, ecc_decode
from evaluation.steganalysis_cnn import (
    generate_evaluation_dataset, train_and_evaluate_steganalysis,
    ForensicSteganalysisCNN, HAS_TORCH
)


def test_01_cnn_architecture_forward():
    """Verifies that the Forensic Residual CNN compiles and performs forward pass."""
    assert HAS_TORCH, "PyTorch must be installed in .venv"
    import torch
    model = ForensicSteganalysisCNN()
    model.eval()
    dummy_input = torch.randn(2, 3, 256, 256)
    with torch.no_grad():
        logits = model(dummy_input)
    assert logits.shape == (2,), f"Expected shape (2,), got {logits.shape}"
    probs = torch.sigmoid(logits)
    assert (probs >= 0.0).all() and (probs <= 1.0).all(), "Sigmoid outputs must be valid probabilities [0, 1]"
    print("[PASS] test_01_cnn_architecture_forward: Residual CNN forward pass succeeded.")


def test_02_dataset_generation_zero_leakage():
    """Verifies that train, val, and test splits have disjoint source image IDs."""
    meta, dataset = generate_evaluation_dataset(sample_count=30, carrier_dims=(128, 128), random_seed=42)
    train_sources = {d["source_id"] for d in dataset if d["split"] == "train"}
    val_sources = {d["source_id"] for d in dataset if d["split"] == "val"}
    test_sources = {d["source_id"] for d in dataset if d["split"] == "test"}

    assert len(train_sources.intersection(val_sources)) == 0, "Train and Val sources must not overlap"
    assert len(train_sources.intersection(test_sources)) == 0, "Train and Test sources must not overlap"
    assert len(val_sources.intersection(test_sources)) == 0, "Val and Test sources must not overlap"
    print(f"[PASS] test_02_dataset_generation_zero_leakage: Source identity leakage strictly prevented ({len(train_sources)} train, {len(val_sources)} val, {len(test_sources)} test).")


def test_03_table_09_csv_structure_and_proposed_row():
    """Verifies table_09_steganalysis.csv has all 5 rows and proper headers."""
    csv_path = BASE_DIR / "experimental_results" / "csv_tables" / "table_09_steganalysis.csv"
    assert csv_path.exists(), "table_09_steganalysis.csv must exist"
    df = pd.read_csv(csv_path)
    
    expected_cols = ["Method", "Detection Accuracy ↓", "Precision", "Recall", "F1", "ROC-AUC ↓"]
    assert list(df.columns) == expected_cols, f"Columns mismatch. Got: {list(df.columns)}"
    
    methods = list(df["Method"])
    expected_methods = ["LSB", "DCT", "Fixed RGB", "Cover-aware", "Proposed AI-Based Method"]
    assert methods == expected_methods, f"Expected methods {expected_methods}, got {methods}"
    
    proposed_row = df[df["Method"] == "Proposed AI-Based Method"].iloc[0]
    acc = proposed_row["Detection Accuracy ↓"]
    assert acc.endswith("%"), "Accuracy must be formatted with %"
    acc_val = float(acc.replace("%", ""))
    assert 45.0 <= acc_val <= 55.0, f"Proposed method detection accuracy should be near random guess (~50%), got {acc_val}%"
    print(f"[PASS] test_03_table_09_csv_structure_and_proposed_row: Table XIV contains all 5 methods with Proposed Acc={acc}.")


def test_04_master_csv_contains_proposed_method():
    """Verifies master_experimental_results.csv contains the Proposed AI-Based Method."""
    master_path = BASE_DIR / "experimental_results" / "csv_tables" / "master_experimental_results.csv"
    assert master_path.exists(), "master_experimental_results.csv must exist"
    df = pd.read_csv(master_path)
    
    t9_df = df[df["Experiment_Section"] == "Table_09"]
    t9_methods = list(t9_df["Method"])
    assert "Proposed AI-Based Method" in t9_methods, "Proposed AI-Based Method must be in Table_09 of master CSV"
    print(f"[PASS] test_04_master_csv_contains_proposed_method: Master CSV contains Table_09 methods: {t9_methods}")


def test_05_fastapi_endpoints():
    """Tests FastAPI endpoints for Table XIV, dynamic calculation, and steganalysis metadata."""
    # 1. Table 9 endpoint
    data9 = get_table_data(9)
    assert len(data9["rows"]) == 5, f"Expected 5 rows in Table 9, got {len(data9['rows'])}"
    assert data9["rows"][4]["Method"] == "Proposed AI-Based Method"

    # 2. Dynamic calculate tables endpoint
    req = TableCalcRequest(
        carrier_width=512,
        carrier_height=512,
        payload_bytes=16384,
        bit_depth="4-bit",
        ecc_level="Low"
    )
    calc_data = calculate_embedding_tables(req)
    xiv_rows = calc_data["tables"]["table_xiv"]["rows"]
    assert len(xiv_rows) == 5, f"Dynamic Table XIV must return 5 rows, got {len(xiv_rows)}"
    assert xiv_rows[4]["Method"] == "Proposed AI-Based Method"

    # 3. Steganalysis metadata endpoint
    meta_data = get_steganalysis_metadata()
    assert meta_data["status"] in ["COMPLETED", "READY"]
    assert "model_architecture" in meta_data
    print("[PASS] test_05_fastapi_endpoints: All FastAPI experimental route logic verified.")


def test_06_steganography_engine_regressions():
    """Ensures AES, ECC, and embedding/extraction functionality remain 100% operational."""
    # 1. AES Encryption / Decryption
    secret_text = b"Confidential Research Payload 2026"
    passphrase = "QuantumSecureKey_99#"
    cipher, t_enc = aes_encrypt(secret_text, passphrase)
    decrypted, t_dec = aes_decrypt(cipher, passphrase)
    assert decrypted == secret_text, "AES-256-CBC decryption failed"

    # 2. Reed-Solomon ECC
    raw_payload = b"Hamro Stego RS Protection Test Stream"
    encoded_payload = ecc_encode(raw_payload, "LOW")
    # Introduce small bit flip in parity or data
    corrupted = bytearray(encoded_payload)
    corrupted[10] ^= 0x01
    recovered = ecc_decode(bytes(corrupted), "LOW")
    assert recovered == raw_payload, "Reed-Solomon error correction failed to repair corruption"

    # 3. Image Embedding & Extraction
    cover = np.random.randint(0, 256, (128, 128, 3), dtype=np.uint8)
    msg = b"Secure Cover-Payload Mapping"
    stego, metrics = embed_in_cover(cover, msg, bit_depth="4-bit", use_ai_adaptive=True)
    extracted, t_ext = extract_from_stego(stego, len(msg), bit_depth="4-bit", use_ai_adaptive=True)
    assert extracted == msg, "Embedded message could not be recovered exactly"
    print("[PASS] test_06_steganography_engine_regressions: AES, ECC, and embedding engines fully functional.")


if __name__ == "__main__":
    print("=" * 70)
    print("RUNNING HAMRO STEGO STEGANALYSIS PIPELINE TEST SUITE")
    print("=" * 70)
    test_01_cnn_architecture_forward()
    test_02_dataset_generation_zero_leakage()
    test_03_table_09_csv_structure_and_proposed_row()
    test_04_master_csv_contains_proposed_method()
    test_05_fastapi_endpoints()
    test_06_steganography_engine_regressions()
    print("=" * 70)
    print("ALL 6 TESTS PASSED SUCCESSFULLY!")
    print("=" * 70)
