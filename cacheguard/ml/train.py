# filepath: cacheguard/ml/train.py
# Training pipeline: 80/10/10 split, early stopping, LR scheduler, saves best model + normalizer
from __future__ import annotations

import pickle
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from loguru import logger
from sklearn.preprocessing import StandardScaler
from torch.optim.lr_scheduler import ReduceLROnPlateau
from torch.utils.data import DataLoader, TensorDataset, random_split

# ── Project root on path ─────────────────────────────────────────────────────
ROOT = Path(__file__).parent.parent.parent
sys.path.insert(0, str(ROOT))

from cacheguard.config import get_settings
from cacheguard.data.generator import generate_dataset
from cacheguard.model.lstm_detector import CacheLSTM


def _make_tensors(X: np.ndarray, y: np.ndarray) -> TensorDataset:
    return TensorDataset(
        torch.tensor(X, dtype=torch.float32),
        torch.tensor(y, dtype=torch.float32),
    )


def train() -> None:
    settings = get_settings()

    logger.remove()
    logger.add(sys.stderr, level="INFO", colorize=True)

    logger.info("Generating synthetic dataset …")
    X, y = generate_dataset(n_samples=10_000, seq_len=settings.sequence_length)

    # Z-score normalise
    n, t, f = X.shape
    X_flat = X.reshape(n * t, f)
    scaler = StandardScaler()
    X_flat = scaler.fit_transform(X_flat)
    X = X_flat.reshape(n, t, f)

    # 80 / 10 / 10 split
    dataset = _make_tensors(X, y)
    n_train = int(0.80 * len(dataset))
    n_val   = int(0.10 * len(dataset))
    n_test  = len(dataset) - n_train - n_val
    train_ds, val_ds, test_ds = random_split(dataset, [n_train, n_val, n_test])

    train_loader = DataLoader(train_ds, batch_size=256, shuffle=True)
    val_loader   = DataLoader(val_ds,   batch_size=256)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    logger.info("Training on {}", device)

    model = CacheLSTM(
        input_size=settings.input_size,
        hidden_size=settings.hidden_size,
        num_layers=settings.num_layers,
        dropout=settings.dropout,
    ).to(device)

    criterion = nn.BCEWithLogitsLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3, weight_decay=1e-5)
    scheduler = ReduceLROnPlateau(optimizer, mode="min", patience=5, factor=0.5)

    best_val_loss = float("inf")
    patience_counter = 0
    patience = 2

    model_out = settings.model_path
    model_out.parent.mkdir(parents=True, exist_ok=True)
    norm_out = settings.normalizer_path

    for epoch in range(1, 6):
        model.train()
        train_loss = 0.0
        for Xb, yb in train_loader:
            Xb, yb = Xb.to(device), yb.to(device)
            optimizer.zero_grad()
            logits = model(Xb)
            loss = criterion(logits, yb)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()
            train_loss += loss.item() * len(Xb)
        train_loss /= n_train

        model.eval()
        val_loss = 0.0
        correct = 0
        with torch.no_grad():
            for Xb, yb in val_loader:
                Xb, yb = Xb.to(device), yb.to(device)
                logits = model(Xb)
                val_loss += criterion(logits, yb).item() * len(Xb)
                preds = (torch.sigmoid(logits) >= 0.5).float()
                correct += (preds == yb).sum().item()
        val_loss /= n_val
        val_acc = correct / n_val

        scheduler.step(val_loss)

        logger.info(
            "Epoch {:3d} | train_loss={:.4f} val_loss={:.4f} val_acc={:.4f} lr={:.2e}",
            epoch,
            train_loss,
            val_loss,
            val_acc,
            optimizer.param_groups[0]["lr"],
        )

        if val_loss < best_val_loss:
            best_val_loss = val_loss
            patience_counter = 0
            torch.save(model.state_dict(), model_out)
            logger.info("  => Best model saved (val_loss={:.4f})", best_val_loss)
        else:
            patience_counter += 1
            if patience_counter >= patience:
                logger.info("Early stopping triggered at epoch {}", epoch)
                break

    # Save normalizer
    with open(norm_out, "wb") as f:
        pickle.dump(scaler, f)
    logger.info("Normalizer saved to {}", norm_out)
    logger.info("Training complete. Best val_loss={:.4f}", best_val_loss)


if __name__ == "__main__":
    train()
