# filepath: cacheguard/data/generator.py
# Synthetic cache-timing dataset generator — normal vs. attack timing distributions
from __future__ import annotations

import numpy as np


def generate_dataset(n_samples: int = 10_000, seq_len: int = 50) -> tuple[np.ndarray, np.ndarray]:
    """
    Generate synthetic cache timing sequences.

    Normal access:  low latency, tight distribution  ~ N(100ns, 10ns)
    Attack pattern: bimodal — cache-miss spikes mixed with low latency ~ N(100, 8) + N(300, 40)

    Returns:
        X: (n_samples, seq_len, 1)  — float32 timing values
        y: (n_samples,)             — float32 labels  0=clean, 1=attack
    """
    rng = np.random.default_rng(seed=42)
    half = n_samples // 2

    # ── Clean sequences ───────────────────────────────────────────────────────
    clean = rng.normal(loc=100.0, scale=10.0, size=(half, seq_len, 1)).astype(np.float32)
    clean = np.clip(clean, 20.0, 200.0)

    # ── Attack sequences ──────────────────────────────────────────────────────
    base  = rng.normal(loc=100.0, scale=8.0,  size=(n_samples - half, seq_len, 1))
    spike = rng.normal(loc=300.0, scale=40.0, size=(n_samples - half, seq_len, 1))
    mask  = rng.binomial(1, 0.35, size=(n_samples - half, seq_len, 1))
    attack = np.where(mask, spike, base).astype(np.float32)
    attack = np.clip(attack, 20.0, 600.0)

    X = np.concatenate([clean, attack], axis=0)
    y = np.concatenate([
        np.zeros(half, dtype=np.float32),
        np.ones(n_samples - half, dtype=np.float32),
    ])

    # Shuffle
    idx = rng.permutation(n_samples)
    return X[idx], y[idx]