"""
System resource telemetry module for Shortify.
Monitors CPU, RAM, Disk, and pipeline workload to ensure smooth operation
on Windows 11 systems with 8 GB RAM and integrated graphics.
"""

import os
import shutil
import psutil
from typing import Dict, Any

def get_system_telemetry() -> Dict[str, Any]:
    """
    Returns real-time system metrics for CPU, RAM, Disk, and hardware safety limits.
    """
    try:
        # psutil cpu_percent (non-blocking)
        cpu_pct = psutil.cpu_percent(interval=None)
        
        # Virtual memory
        vm = psutil.virtual_memory()
        ram_total_gb = round(vm.total / (1024 ** 3), 1)
        ram_used_gb = round(vm.used / (1024 ** 3), 1)
        ram_avail_gb = round(vm.available / (1024 ** 3), 1)
        ram_pct = vm.percent

        # Disk usage for current workspace
        workspace_path = os.path.abspath(os.path.dirname(__file__))
        disk = psutil.disk_usage(workspace_path)
        disk_total_gb = round(disk.total / (1024 ** 3), 1)
        disk_free_gb = round(disk.free / (1024 ** 3), 1)
        disk_pct = disk.percent

        # Determine health status & throttle recommendation
        # If RAM > 88% or available RAM < 0.6 GB, recommend throttling heavy AI jobs
        is_throttled = ram_pct > 88.0 or ram_avail_gb < 0.6
        status_level = "warning" if (ram_pct > 85.0 or cpu_pct > 85.0) else "healthy"
        if ram_pct > 92.0:
            status_level = "critical"

        return {
            "status": "ok",
            "health": status_level,
            "throttling_recommended": is_throttled,
            "cpu": {
                "percent": cpu_pct,
                "cores": psutil.cpu_count(logical=True),
                "physical_cores": psutil.cpu_count(logical=False) or 4,
            },
            "ram": {
                "percent": ram_pct,
                "total_gb": ram_total_gb,
                "used_gb": ram_used_gb,
                "available_gb": ram_avail_gb,
                "low_memory_warning": ram_avail_gb < 1.0,
            },
            "disk": {
                "percent": disk_pct,
                "total_gb": disk_total_gb,
                "free_gb": disk_free_gb,
            },
            "hardware_mode": "CPU (Intel iGPU) - INT8 Quantized",
            "cloud_engine": "Gemini 3.5 Flash-Lite (Active)",
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
            "health": "unknown",
            "throttling_recommended": False,
            "cpu": {"percent": 0},
            "ram": {"percent": 0, "available_gb": 1.0},
            "disk": {"free_gb": 50},
        }
