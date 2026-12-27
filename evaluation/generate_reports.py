"""
Generates publication-ready Markdown and HTML report tables from the CSV experimental results.
"""

import os
import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_DIR = os.path.join(BASE_DIR, "experimental_results", "csv_tables")
REP_DIR = os.path.join(BASE_DIR, "experimental_results", "generated_reports")

TABLE_DESCRIPTIONS = {
    "table_01_transmission_distortion.csv": (
        "Table 1: Transmission Distortion Configuration",
        "Evaluates the steganographic system under diverse physical and digital channel distortions including Gaussian additive noise, salt-and-pepper impulsive noise, JPEG lossy compression, downsampling/upsampling, spatial cropping, and combined multi-channel distortion."
    ),
    "table_02_matched_payload_comparison.csv": (
        "Table 2: Overall Comparison at Matched Heterogeneous Payload Capacity",
        "Compares the proposed AI-based multimodal steganography framework against standard spatial LSB and discrete cosine transform (DCT) baselines at identical payload bit rates across image-only, audio-only, and combined multimodal payloads."
    ),
    "table_03_payload_quality.csv": (
        "Table 3: Stego-Image Quality Under Increasing Payload Rates",
        "Assesses visual imperceptibility and mathematical distortion across the 4-bit, 8-bit, 12-bit, and 16-bit configurations from 8 KB up to 128 KB payload capacity."
    ),
    "table_04_payload_composition.csv": (
        "Table 4: Effect of Heterogeneous Payload Composition",
        "Examines how varying the ratio of image versus audio secret data affects total embedding throughput, PSNR, SSIM, and audio SNR under a fixed payload budget."
    ),
    "table_05_lossless_reconstruction.csv": (
        "Table 5: Payload Reconstruction Under Lossless Transmission",
        "Rigorous verification of bit-level and byte-level payload fidelity and SHA-256 cryptographic digest matching under ideal transmission."
    ),
    "table_06_distortion_recovery.csv": (
        "Table 6: Heterogeneous Payload Recovery Under Transmission Distortions",
        "Independent measurement of secret image and audio recovery percentages and audio SNR under various noisy channel conditions."
    ),
    "table_07_ecc_tradeoff.csv": (
        "Table 7: Differential Protection and Redundancy Trade-off",
        "Evaluates the Reed-Solomon Error Correcting Code (ECC) implementation across No ECC, Low, Medium, and High redundancy configurations."
    ),
    "table_08_priority_recovery.csv": (
        "Table 8: Priority-Aware Recovery Comparison",
        "Compares equal-priority, image-priority, audio-priority, and the proposed dynamic priority-aware recovery allocation strategy."
    ),
    "table_09_steganalysis.csv": (
        "Table 9: Steganalysis Security Evaluation",
        "Steganalysis security evaluation comparing LSB, DCT, Fixed RGB, Cover-aware, and the Proposed AI-Based Method using a deep forensic Residual CNN detector (SRM preprocessing + Residual blocks) on strictly held-out test partitions."
    ),
    "table_10_computational_performance.csv": (
        "Table 10: Computational Performance Profiling",
        "Micro-benchmarking of actual execution time using high-resolution time.perf_counter(), memory consumption via tracemalloc, and embedding throughput."
    ),
    "table_11_ablation_study.csv": (
        "Table 11: Ablation Study Results",
        "Quantifies the precise contribution of each architectural subsystem: AI variance masking, ECC protection, AES-256 encryption, and priority recovery."
    ),
    "table_12_statistical_significance.csv": (
        "Table 12: Statistical Significance Against Strongest Baseline",
        "Statistical hypothesis testing across N=20 independent trials, including paired Student's t-test, Wilcoxon signed-rank test, p-values, 95% confidence intervals, and Cohen's d effect sizes."
    ),
}

def generate_markdown_report():
    md_lines = [
        "# AI-Based Image & Audio Steganography: Experimental Evaluation & Performance Analysis",
        "",
        "> **Final-Year Project Technical Report & Empirical Verification**  ",
        "> *Generated via Real Program Execution and Exact Runtime Telemetry*",
        "",
        "## Executive Summary",
        "",
        "This experimental evaluation report provides an empirical validation of the AI-Based Image and Audio Steganography framework for secure communications. All metrics, bit error rates, visual imperceptibility scores, and execution timings are captured from actual pipeline executions on real natural cover images and PCM audio signals.",
        "",
        "---",
        ""
    ]

    for fname, (title, desc) in TABLE_DESCRIPTIONS.items():
        path = os.path.join(CSV_DIR, fname)
        if not os.path.exists(path):
            continue
        df = pd.read_csv(path)
        md_lines.append(f"### {title}")
        md_lines.append(f"*{desc}*")
        md_lines.append("")
        md_lines.append(df.to_markdown(index=False))
        md_lines.append("")
        md_lines.append("---")
        md_lines.append("")

    report_path = os.path.join(REP_DIR, "final_project_evaluation_report.md")
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines))
    print(f"Generated Markdown report: {report_path}")

def generate_html_report():
    html_parts = [
        "<!DOCTYPE html>",
        "<html><head><meta charset='utf-8'><title>Steganography Experimental Report</title>",
        "<style>",
        "body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #0b0f19; color: #e2e8f0; padding: 2rem; max-width: 1200px; margin: 0 auto; line-height: 1.6; }",
        "h1 { color: #38bdf8; border-bottom: 2px solid #1e293b; padding-bottom: 0.5rem; }",
        "h2 { color: #06b6d4; margin-top: 2rem; }",
        "h3 { color: #94a3b8; font-size: 1.1rem; }",
        "table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; font-size: 0.9rem; background: #111827; border: 1px solid #1f2937; }",
        "th { background: #1e293b; color: #38bdf8; text-align: left; padding: 10px 12px; font-weight: 600; border: 1px solid #374151; }",
        "td { padding: 8px 12px; border: 1px solid #1f2937; color: #cbd5e1; }",
        "tr:nth-child(even) { background: #0f172a; }",
        "tr:hover { background: #1e293b; }",
        ".badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: bold; background: #064e3b; color: #34d399; }",
        ".desc { color: #94a3b8; font-style: italic; margin-bottom: 0.5rem; }",
        "</style></head><body>",
        "<h1>AI-Based Multimodal Steganography: Experimental Evaluation Report</h1>",
        "<p>Comprehensive empirical performance analysis and experimental benchmark tables for secure image and audio transmission.</p>"
    ]

    for fname, (title, desc) in TABLE_DESCRIPTIONS.items():
        path = os.path.join(CSV_DIR, fname)
        if not os.path.exists(path):
            continue
        df = pd.read_csv(path)
        html_parts.append(f"<h2>{title}</h2>")
        html_parts.append(f"<div class='desc'>{desc}</div>")
        html_parts.append(df.to_html(index=False, classes="report-table"))

    html_parts.append("</body></html>")
    html_path = os.path.join(REP_DIR, "final_project_evaluation_report.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write("\n".join(html_parts))
    print(f"Generated HTML report: {html_path}")

if __name__ == "__main__":
    generate_markdown_report()
    generate_html_report()

