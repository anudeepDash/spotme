import requests
import zipfile
import os
import io

MODEL_URL = "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_l.zip"
MODEL_DIR = "app/models/buffalo_l"

def download_and_extract():
    if not os.path.exists(MODEL_DIR):
        os.makedirs(MODEL_DIR)
        
    print(f"Downloading models from {MODEL_URL}...")
    response = requests.get(MODEL_URL, stream=True)
    
    if response.status_code == 200:
        print("Download complete. Extracting...")
        with zipfile.ZipFile(io.BytesIO(response.content)) as z:
            z.extractall(MODEL_DIR)
        print(f"Models extracted to {MODEL_DIR}")
    else:
        print(f"Failed to download models. Status code: {response.status_code}")
        exit(1)

if __name__ == "__main__":
    download_and_extract()
