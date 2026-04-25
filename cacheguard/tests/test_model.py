import pytest
import torch
from cacheguard.model.lstm_detector import Cachelstm
from cacheguard.config import settings
import pytest
import torch

@pytest.fixture

def model():
    return Cachelstm()

def test_initialize(model):
    assert model is not None
    assert isinstance(model,torch.nn.Module)

def test_forward_shape(model):
    batch_size = 8

    dummy_input = torch.randn(batch_size, settings.SEQUENCE_LENGTH, 1)

    output=model(dummy_input)


    assert output.shape == (batch_size, 1), f"CRITICAL: Expected shape {(batch_size, 1)}, but got {output.shape}"

def test_model_flow(model):

    dummy_input = torch.randn(4, settings.SEQUENCE_LENGTH, 1)
    dummy_target = torch.empty(4, 1).random_(2) 
    
    criterion = torch.nn.BCEWithLogitsLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    
    
    output = model(dummy_input)
    loss = criterion(output, dummy_target)
    loss.backward()
    
    
    assert model.fc.weight.grad is not None, "CRITICAL: Gradients are missing! The computation graph is broken."

    assert torch.sum(torch.abs(model.fc.weight.grad)) > 0, "CRITICAL: Gradients are zero. Model cannot learn."
