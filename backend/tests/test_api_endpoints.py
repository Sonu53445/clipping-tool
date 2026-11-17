import urllib.request
import json

def test_endpoint(name, url, method='GET', data=None):
    req = urllib.request.Request(url, data=data, method=method)
    if data:
        req.add_header('Content-Type', 'application/json')
    try:
        resp = urllib.request.urlopen(req)
        body = json.loads(resp.read().decode())
        print(f"=== {name} SUCCESS ===")
        print(json.dumps(body, indent=2)[:300])
        print("...")
        return body
    except Exception as e:
        print(f"=== {name} ERROR: {e} ===")
        return None

if __name__ == "__main__":
    test_endpoint("Health", "http://127.0.0.1:8000/api/health")
    test_endpoint("Telemetry", "http://127.0.0.1:8000/api/system/telemetry")
    test_endpoint("Streams List", "http://127.0.0.1:8000/api/streams")
    test_endpoint("Notifications", "http://127.0.0.1:8000/api/notifications")
    pair_res = test_endpoint("Remote Pairing", "http://127.0.0.1:8000/api/remote/pair", method="POST", data=json.dumps({"device_name": "Pixel Phone"}).encode())
    token = pair_res.get("token") if pair_res else ""
    test_endpoint("Remote Status", f"http://127.0.0.1:8000/api/remote/status?token={token}")
