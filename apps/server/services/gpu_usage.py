"""Live load of the graphics card, for the hardware rings (Create, Cloud tab).

NVIDIA: nvidia-smi. Windows with any other card (AMD, Intel): the Windows performance counters, which every vendor's
driver feeds ("GPU Engine" utilisation and "GPU Adapter Memory" dedicated usage). Nothing here may ever raise or block:
no answer means None and the display shows a dash.
"""
from __future__ import annotations

import json
import subprocess
import sys
import threading
import time

_CACHE: dict = {"at": 0.0, "value": None, "busy": False}
_LOCK = threading.Lock()
_MAX_AGE = 2.0

_PS = (
    "$e=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | "
    "Select-Object InstanceName,CookedValue; "
    "$m=(Get-Counter '\\GPU Adapter Memory(*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples | "
    "Select-Object InstanceName,CookedValue; "
    "@{e=@($e);m=@($m)} | ConvertTo-Json -Compress -Depth 4"
)


def parse_nvidia(out: str) -> dict | None:
    """`nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits` (first card)."""
    for line in out.strip().splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) >= 3:
            try:
                return {"gpu_percent": float(parts[0]), "vram_used_gb": round(float(parts[1]) / 1024, 2),
                        "vram_total_gb": round(float(parts[2]) / 1024, 2)}
            except ValueError:
                continue
    return None


def parse_counters(text: str) -> dict | None:
    """The PowerShell output of _PS: busiest engine type of the card (sum over its processes) and dedicated memory in use."""
    try:
        data = json.loads(text)
    except (ValueError, TypeError):
        return None
    if not isinstance(data, dict):
        return None

    def rows(key: str) -> list[dict]:
        v = data.get(key) or []
        return [v] if isinstance(v, dict) else [r for r in v if isinstance(r, dict)]

    by_type: dict[str, float] = {}
    for r in rows("e"):
        name = str(r.get("InstanceName", ""))
        if "engtype_" not in name:
            continue
        kind = name.split("engtype_", 1)[1]
        try:
            by_type[kind] = by_type.get(kind, 0.0) + float(r.get("CookedValue") or 0)
        except (TypeError, ValueError):
            pass
    used = 0.0
    for r in rows("m"):
        try:
            used += float(r.get("CookedValue") or 0)
        except (TypeError, ValueError):
            pass
    if not by_type and used <= 0:
        return None
    return {"gpu_percent": round(min(100.0, max(by_type.values(), default=0.0)), 1),
            "vram_used_gb": round(used / 1024**3, 2), "vram_total_gb": None}


def _run(cmd: list[str], timeout: float) -> str:
    kw: dict = {}
    if sys.platform == "win32":
        kw["creationflags"] = 0x08000000  # CREATE_NO_WINDOW
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, **kw).stdout or ""
    except (OSError, subprocess.SubprocessError):
        return ""


def _measure() -> dict | None:
    got = parse_nvidia(_run(["nvidia-smi", "--query-gpu=utilization.gpu,memory.used,memory.total",
                              "--format=csv,noheader,nounits"], 4))
    if got:
        return got
    if sys.platform == "win32":
        return parse_counters(_run(["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS], 8))
    return None


# The same numbers through WMI, whose names are English on every Windows (Get-Counter wants the names in the language of Windows)
_PS_MEMORY = ("Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory -ErrorAction SilentlyContinue | "
              "Select-Object DedicatedUsage,SharedUsage | ConvertTo-Json -Compress")


def parse_adapter_memory(text: str) -> tuple[float, float] | None:
    """The PowerShell output of _PS_MEMORY: (GB on the card, GB that the card uses in the computer's memory) of the busiest card."""
    try:
        data = json.loads(text)
        rows = [(float(r.get("DedicatedUsage") or 0), float(r.get("SharedUsage") or 0)) for r in ([data] if isinstance(data, dict) else data)]
    except (ValueError, TypeError, AttributeError):
        return None
    best = max(rows, default=(0.0, 0.0))
    return (round(best[0] / 1024**3, 2), round(best[1] / 1024**3, 2)) if best[0] > 0 else None


def adapter_memory() -> tuple[float, float] | None:
    """Graphics memory in use and what of it Windows keeps in the computer's memory (much slower). Takes about a second; None = unknown."""
    if sys.platform != "win32":
        return None
    return parse_adapter_memory(_run(["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS_MEMORY], 15))


def _refresh() -> None:
    try:
        value = _measure()
    except Exception:  # never let a monitoring probe take anything down
        value = None
    with _LOCK:
        _CACHE.update(at=time.time(), value=value, busy=False)


def sample() -> dict | None:
    """The last measurement (at most ~2 s old); a new one is taken in the background, so this never waits."""
    with _LOCK:
        stale = time.time() - _CACHE["at"] > _MAX_AGE
        start = stale and not _CACHE["busy"]
        if start:
            _CACHE["busy"] = True
        value = _CACHE["value"]
    if start:
        threading.Thread(target=_refresh, daemon=True).start()
    return value


_HINT_STARTED = False


def total_vram_hint() -> float | None:
    """Graphics memory of the best card from the machine report (measured once and cached there); until it is ready this
    asks for it in the background and answers None."""
    global _HINT_STARTED
    try:
        from services import capabilities
        report = capabilities._cache
        if report is None:
            if not _HINT_STARTED:
                _HINT_STARTED = True
                threading.Thread(target=lambda: capabilities.get_report(), daemon=True).start()
            return None
        gpus = (report.get("machine") or {}).get("gpus") or []
        best = max((float(g.get("vram_gb") or 0) for g in gpus), default=0.0)
        return best or None
    except Exception:
        return None
