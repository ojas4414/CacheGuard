# filepath: cacheguard/model/lstm_detector.py
# 2-layer LSTM with LayerNorm, Dropout, and raw-logit output for BCEWithLogitsLoss
from __future__ import annotations

import torch
import torch.nn as nn


class CacheLSTM(nn.Module):
    """
    Temporal classifier for cache-timing sequences.

    Architecture:
        LSTM(input=1, hidden=128, layers=2, dropout=0.3)
        → LayerNorm(128)
        → Linear(128 → 1)          ← outputs raw logit
    
    Train with BCEWithLogitsLoss; use torch.sigmoid() at inference.
    """

    def __init__(
        self,
        input_size: int = 1,
        hidden_size: int = 128,
        num_layers: int = 2,
        dropout: float = 0.3,
    ) -> None:
        super().__init__()
        self.hidden_size = hidden_size
        self.num_layers = num_layers

        self.lstm = nn.LSTM(
            input_size=input_size,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.layer_norm = nn.LayerNorm(hidden_size)
        self.dropout = nn.Dropout(p=dropout)
        self.fc = nn.Linear(hidden_size, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """
        Args:
            x: (batch, seq_len, input_size)
        Returns:
            logits: (batch,) — raw pre-sigmoid scores
        """
        out, _ = self.lstm(x)         # (batch, seq_len, hidden)
        last = out[:, -1, :]          # take last timestep
        last = self.layer_norm(last)
        last = self.dropout(last)
        logit = self.fc(last).squeeze(-1)  # (batch,)
        return logit
