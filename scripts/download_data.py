#!/usr/bin/env python3
"""Download the authentic ULB credit-card dataset from the documented mirror."""
from pathlib import Path
from urllib.request import urlretrieve

URL = "https://storage.googleapis.com/download.tensorflow.org/data/creditcard.csv"
DESTINATION = Path("data/raw/creditcard.csv")

if __name__ == "__main__":
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    if DESTINATION.exists():
        print(f"Dataset already exists: {DESTINATION}")
    else:
        print(f"Downloading {URL}")
        urlretrieve(URL, DESTINATION)
        print(f"Saved {DESTINATION} ({DESTINATION.stat().st_size:,} bytes)")
    print("Original source: https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud")