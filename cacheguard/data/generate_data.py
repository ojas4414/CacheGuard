from pathlib import Path

import numpy as np
import torch
from torch.utils.data import Dataset

try:
    from .generator import generate_timing_seq
except ImportError:
    from generator import generate_timing_seq


DEFAULT_DATA_PATH = Path(__file__).with_name("cache_timing_data.npz")

def dataset(num_samples=1000):
    if num_samples <= 0:
        raise ValueError("num_samples must be greater than 0")

    normal_samples = num_samples // 2
    attack_samples = num_samples - normal_samples

    sequences = []
    labels = []

    for _ in range(normal_samples):
        sq, lbl = generate_timing_seq(0)
        sequences.append(sq)
        labels.append(lbl)

    for _ in range(attack_samples):
        sq, lbl = generate_timing_seq(1)
        sequences.append(sq)
        labels.append(lbl)

    sequences = np.asarray(sequences, dtype=np.float32)
    labels = np.asarray(labels, dtype=np.int64)

    indices = np.random.permutation(len(labels))
    sequences = sequences[indices]
    labels = labels[indices]

    return sequences, labels


def save_data(sequences, labels, path=DEFAULT_DATA_PATH):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(path, sequences=sequences, labels=labels)
    print(f"Saved {len(labels)} samples -> {path}")
    print(f"Normal: {sum(labels==0)} | Attack: {sum(labels==1)}")


class CacheTimingDataset(Dataset):
    def __init__(self, sequences=None, labels=None, npz_path=DEFAULT_DATA_PATH):
        if sequences is None and labels is None:
            data = np.load(npz_path)
            sequences = data["sequences"]
            labels = data["labels"]
        elif sequences is None or labels is None:
            raise ValueError("Provide both sequences and labels, or neither.")

        self.X = torch.tensor(sequences, dtype=torch.float32)
        self.y = torch.tensor(labels, dtype=torch.float32)

        self.X = self.X.unsqueeze(-1)

    def __len__(self):
        return len(self.y)

    def __getitem__(self, idx):
        return self.X[idx], self.y[idx]

if __name__ == "__main__":
    sequences, labels = dataset(num_samples=2000)
    save_data(sequences, labels)
   
    print("\nNormal sample (first 10):", sequences[labels==0][0][:10])
    print("Attack sample (first 10):", sequences[labels==1][0][:10])
