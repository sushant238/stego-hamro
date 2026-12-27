"""
Error Correcting Code (ECC) Module
Implements multi-level Reed-Solomon Codec for Differential and Priority Protection:
- NONE:   Rate 1.00,  0.0% redundancy overhead, t=0
- LOW:    Rate 0.875, 14.3% redundancy overhead, t=2 symbols/block
- MEDIUM: Rate 0.750, 33.3% redundancy overhead, t=4 symbols/block
- HIGH:   Rate 0.500, 100.0% redundancy overhead, t=8 symbols/block
"""

import math
import reedsolo

ECC_LEVELS = {
    "NONE": {
        "nsym": 0,
        "block_k": 32,
        "code_rate": 1.00,
        "redundancy_pct": 0.0,
        "t_correctable": 0,
        "description": "No ECC Protection (Raw Payload)"
    },
    "LOW": {
        "nsym": 4,
        "block_k": 28,
        "code_rate": 28 / 32,
        "redundancy_pct": (4 / 28) * 100.0,
        "t_correctable": 2,
        "description": "Low Redundancy ECC: RS(32, 28) t=2"
    },
    "MEDIUM": {
        "nsym": 8,
        "block_k": 24,
        "code_rate": 24 / 32,
        "redundancy_pct": (8 / 24) * 100.0,
        "t_correctable": 4,
        "description": "Medium Redundancy ECC: RS(32, 24) t=4"
    },
    "HIGH": {
        "nsym": 16,
        "block_k": 16,
        "code_rate": 16 / 32,
        "redundancy_pct": (16 / 16) * 100.0,
        "t_correctable": 8,
        "description": "High Redundancy ECC: RS(32, 16) t=8"
    }
}

def ecc_encode(payload: bytes, level: str = "MEDIUM") -> bytes:
    lvl = level.upper()
    cfg = ECC_LEVELS.get(lvl, ECC_LEVELS["NONE"])
    nsym = cfg["nsym"]
    block_k = cfg["block_k"]

    if nsym == 0:
        return payload

    rsc = reedsolo.RSCodec(nsym)
    # Prefix original payload length as a 4-byte big-endian header
    header = len(payload).to_bytes(4, "big")
    data_with_header = header + payload

    encoded_blocks = []
    for i in range(0, len(data_with_header), block_k):
        chunk = data_with_header[i : i + block_k]
        if len(chunk) < block_k:
            chunk = chunk.ljust(block_k, b"\x00")
        enc = rsc.encode(chunk)
        encoded_blocks.append(enc)

    return b"".join(encoded_blocks)

def ecc_decode(encoded_payload: bytes, level: str = "MEDIUM") -> bytes:
    lvl = level.upper()
    cfg = ECC_LEVELS.get(lvl, ECC_LEVELS["NONE"])
    nsym = cfg["nsym"]
    block_k = cfg["block_k"]

    if nsym == 0:
        return encoded_payload

    rsc = reedsolo.RSCodec(nsym)
    block_n = block_k + nsym
    decoded_chunks = []

    for i in range(0, len(encoded_payload), block_n):
        block = encoded_payload[i : i + block_n]
        if len(block) < block_n:
            block = block.ljust(block_n, b"\x00")
        try:
            dec, _, _ = rsc.decode(block)
            decoded_chunks.append(dec)
        except reedsolo.ReedSolomonError:
            # If corruption exceeds error-correction capacity, take systematic portion
            decoded_chunks.append(block[:block_k])

    recovered = b"".join(decoded_chunks)
    if len(recovered) < 4:
        return recovered

    orig_len = int.from_bytes(recovered[:4], "big")
    if 0 < orig_len <= len(recovered) - 4:
        return bytes(recovered[4 : 4 + orig_len])
    return bytes(recovered[4:])
