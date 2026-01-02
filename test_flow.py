import requests
import time
import os

BASE_URL = "http://127.0.0.1:8000"
API_URL = f"{BASE_URL}/api"

import cv2
import numpy as np

def create_dummy_image(filename):
    print(f"Creating dummy image {filename}...")
    # Create a black image
    img = np.zeros((512,512,3), np.uint8)
    # Draw a rectangle
    cv2.rectangle(img,(384,0),(510,128),(0,255,0),3)
    cv2.imwrite(filename, img)

def test_flow():
    # 0. Create dummy images
    create_dummy_image("elon_1.jpg")
    create_dummy_image("elon_2.jpg")

    # 1. Create Event
    print("\n1. Creating Event...")
    response = requests.post(f"{API_URL}/events/", json={"name": "Tech Conference 2025"})
    assert response.status_code == 200
    event = response.json()
    event_id = event['id']
    access_code = event['access_code']
    print(f"Event created: ID={event_id}, Code={access_code}")

    # 2. Upload Photo A to Event
    print("\n2. Uploading Photo A (Elon 1)...")
    with open("elon_1.jpg", "rb") as f:
        files = {'files': f}
        response = requests.post(f"{API_URL}/events/{event_id}/upload", files=files)
    
    assert response.status_code == 200
    print(f"Upload result: {response.json()}")

    # 3. Search using Photo B (Elon 2) - Should find Photo A
    print("\n3. Searching using Photo B (Elon 2)...")
    with open("elon_2.jpg", "rb") as f:
        files = {'file': f}
        response = requests.post(f"{API_URL}/search/{event_id}", files=files)
    
    assert response.status_code == 200
    results = response.json()
    print(f"Search found {len(results)} matches.")
    
    if len(results) > 0:
        print("SUCCESS! Found match.")
        print(results)
    else:
        print("FAILURE! No match found.")

if __name__ == "__main__":
    # Wait for server to start if running immediately (manual run)
    # time.sleep(2)
    test_flow()
