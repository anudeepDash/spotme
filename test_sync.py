import requests
import json

event_id = "27c6843f-c1ca-4500-9bb7-e8656ec58889"
url = f"http://127.0.0.1:8001/api/events/{event_id}/sync"

print(f"Testing sync endpoint: {url}")
try:
    response = requests.post(url)
    print(f"Status code: {response.status_code}")
    print(f"Headers: {response.headers}")
    print(f"Response text:\n{response.text[:500]}")
    
    if response.status_code == 200:
        print("\nJSON Response:")
        print(json.dumps(response.json(), indent=2))
except Exception as e:
    print(f"ERROR: {e}")
    import traceback
    traceback.print_exc()
