"""
Transmission Distortion Simulation Module
Simulates realistic channel noise and attacks:
- Lossless Transmission
- Additive Gaussian Noise
- Salt-and-Pepper Impulsive Noise
- JPEG Compression (Lossy DCT)
- Geometric Resizing (Downsampling & Upsampling)
- Geometric Cropping & Zero-Padding
- Combined Multi-Distortion Channel
"""

import io
import numpy as np
from PIL import Image

def apply_lossless(img_arr: np.ndarray) -> np.ndarray:
    """Perfect noiseless channel (identity)."""
    return img_arr.copy()

def apply_gaussian_noise(img_arr: np.ndarray, sigma: float = 0.01) -> np.ndarray:
    """Additive white Gaussian noise with standard deviation sigma relative to [0, 255]."""
    std_dev = sigma * 255.0
    noise = np.random.normal(0, std_dev, img_arr.shape)
    distorted = np.clip(img_arr.astype(float) + noise, 0, 255).astype(np.uint8)
    return distorted

def apply_salt_and_pepper(img_arr: np.ndarray, prob: float = 0.005) -> np.ndarray:
    """Salt-and-pepper impulsive noise on random pixels."""
    distorted = img_arr.copy()
    rnd = np.random.rand(*img_arr.shape[:2])
    # Salt noise
    distorted[rnd < (prob / 2.0)] = 255
    # Pepper noise
    distorted[(rnd >= (prob / 2.0)) & (rnd < prob)] = 0
    return distorted

def apply_jpeg_compression(img_arr: np.ndarray, quality: int = 85) -> np.ndarray:
    """JPEG lossy compression simulation via PIL JPEG encoder."""
    img = Image.fromarray(img_arr)
    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=quality)
    buffer.seek(0)
    compressed_img = Image.open(buffer)
    return np.array(compressed_img)

def apply_resizing(img_arr: np.ndarray, scale: float = 0.9) -> np.ndarray:
    """Bicubic downscaling followed by upscaling back to original resolution."""
    H, W = img_arr.shape[:2]
    img = Image.fromarray(img_arr)
    new_w = max(4, int(W * scale))
    new_h = max(4, int(H * scale))
    down = img.resize((new_w, new_h), Image.Resampling.BILINEAR)
    up = down.resize((W, H), Image.Resampling.BILINEAR)
    return np.array(up)

def apply_cropping(img_arr: np.ndarray, crop_pct: float = 0.05) -> np.ndarray:
    """Perimeter / corner cropping with zero padding recovery."""
    distorted = img_arr.copy()
    H, W = img_arr.shape[:2]
    crop_h = int(H * crop_pct)
    crop_w = int(W * crop_pct)
    # Zero out top-left corner or boundary
    distorted[:crop_h, :crop_w] = 0
    return distorted

def apply_combined_distortion(
    img_arr: np.ndarray,
    sigma: float = 0.005,
    jpeg_quality: int = 85
) -> np.ndarray:
    """Simulates combined Gaussian noise and JPEG compression channel."""
    noisy = apply_gaussian_noise(img_arr, sigma=sigma)
    distorted = apply_jpeg_compression(noisy, quality=jpeg_quality)
    return distorted

DISTORTION_CHANNELS = {
    "Lossless": {
        "fn": lambda img: apply_lossless(img),
        "param_str": "None (Identity)"
    },
    "Gaussian Noise (σ=0.005)": {
        "fn": lambda img: apply_gaussian_noise(img, sigma=0.005),
        "param_str": "σ = 0.005"
    },
    "Gaussian Noise (σ=0.01)": {
        "fn": lambda img: apply_gaussian_noise(img, sigma=0.01),
        "param_str": "σ = 0.010"
    },
    "Salt & Pepper (p=0.005)": {
        "fn": lambda img: apply_salt_and_pepper(img, prob=0.005),
        "param_str": "p = 0.005"
    },
    "JPEG Compression (Q=90)": {
        "fn": lambda img: apply_jpeg_compression(img, quality=90),
        "param_str": "Q = 90"
    },
    "JPEG Compression (Q=75)": {
        "fn": lambda img: apply_jpeg_compression(img, quality=75),
        "param_str": "Q = 75"
    },
    "Resizing (0.9x)": {
        "fn": lambda img: apply_resizing(img, scale=0.9),
        "param_str": "scale = 0.90x"
    },
    "Cropping (5%)": {
        "fn": lambda img: apply_cropping(img, crop_pct=0.05),
        "param_str": "crop = 5.0%"
    },
    "Combined Distortions": {
        "fn": lambda img: apply_combined_distortion(img, sigma=0.005, jpeg_quality=90),
        "param_str": "Gauss σ=0.005 + JPEG Q=90"
    }
}

