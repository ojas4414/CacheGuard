import torch
import numpy as np
from pathlib import Path
from cacheguard.model.lstm_detector import Cachelstm
from cacheguard.data.generate_data import dataset

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

def evaluate_model():
    x_test,y_test= dataset(num_samples=1000)

    x_test=torch.tensor(x_test,dtype=torch.float32).unsqueeze(-1).to(device)
    y_test=torch.tensor(y_test,dtype=torch.float32).to(device)

    model=Cachelstm().to(device)

    MODEL_PATH = Path(__file__).parent.parent.parent / "cacheguard_model.pth"
    model.load_state_dict(torch.load(MODEL_PATH, weights_only=True))

    model.eval()

    with torch.no_grad():
        raw_logits = model(x_test)
        raw_logits = raw_logits.squeeze()
        probabilities = torch.sigmoid(raw_logits) 
        
        predictions = (probabilities > 0.5).float()
       

    correct_guesses=(predictions==y_test).sum().item()
    total_guesses=len(y_test)
    accuracy=(correct_guesses/total_guesses)*100

    print("\n=======================")
    print("     FINAL RESULTS     ")
    print("=======================")
    print(f"Total sequences tested: {total_guesses}")
    print(f"Correctly identified:   {correct_guesses}")
    print(f"Accuracy Score:         {accuracy:.2f}%")

if __name__ == "__main__":
    evaluate_model()