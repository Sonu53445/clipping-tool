"""
Remote device authentication and pairing module for Shortify.
Enables secure mobile-browser remote control on local Wi-Fi without app store installs.
"""

import socket
import secrets
import string
from typing import Dict, Any, Optional
from backend.database import register_remote_device, verify_device_token, get_remote_devices, revoke_remote_device

# In-memory store for pending pairing pins: {pin: {"token": token, "expires_at": ...}}
PENDING_PAIRING_CODES: Dict[str, Dict[str, Any]] = {}

def get_local_ip() -> str:
    """Detect the local Wi-Fi / LAN IP address of this machine."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        # Doesn't actually establish connection; selects the outbound route
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

def create_pairing_invitation(device_name: str = "Mobile Browser") -> Dict[str, Any]:
    """
    Generates a secure 6-digit PIN and permanent access token for a mobile browser.
    Returns the LAN connection URL and QR code friendly link.
    """
    pin = "".join(secrets.choice(string.digits) for _ in range(6))
    lan_ip = get_local_ip()
    port = 3000  # Frontend dev/production port
    
    # Store token in database as authorized device
    registered = register_remote_device(device_name=device_name, device_type="mobile", ip_address=lan_ip)
    token = registered["token"]
    device_id = registered["device_id"]
    
    # URL for mobile browser to connect
    remote_url = f"http://{lan_ip}:{port}/?token={token}"
    
    return {
        "pin": pin,
        "token": token,
        "device_id": device_id,
        "device_name": device_name,
        "lan_ip": lan_ip,
        "remote_url": remote_url,
        "instructions": f"Open {remote_url} on your phone connected to the same Wi-Fi."
    }

def authenticate_remote_request(token: Optional[str]) -> bool:
    """Verifies that an incoming request possesses a valid authorized remote token."""
    if not token:
        return False
    return verify_device_token(token)
