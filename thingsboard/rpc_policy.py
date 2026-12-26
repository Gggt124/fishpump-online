"""Which RPC methods a customer may not send straight to a board (spec 6.2), and the shop-path names.

rpc_policy.json is the single source: the rule chains, tb_setup.py, the tests and the frontend app read it.
is_dangerous() is the Python twin of the "Direct RPC allowed?" TBEL filter in rule_chains/fishpump.json.
"""
import json
import re
from pathlib import Path

POLICY_FILE = Path(__file__).resolve().parent / "rpc_policy.json"


def load():
    return json.loads(POLICY_FILE.read_text(encoding="utf-8"))


def is_dangerous(method, params, policy=None):
    policy = policy or load()
    if method in policy["dangerous_methods"]:
        return True
    if method == "cooling.mode.set" and params is not None:
        # Same rule as the TBEL filter: params arrive as a JSON string over REST and as an object elsewhere,
        # so look at the text. Any mention of a test mode is dropped (fail closed; auto/force_off never match).
        text = params if isinstance(params, str) else json.dumps(params)
        return any(mode in text for mode in policy["dangerous_cooling_modes"])
    if method in policy.get("shop_rule_methods", []) and params is not None:
        if isinstance(params, str):
            raw = params.strip()
            if not raw:
                return False
            try:
                obj = json.loads(raw)
            except Exception:
                return True
        else:
            obj = params
        if not isinstance(obj, dict):
            return True
        rid = obj.get("id")
        if rid is None:
            return False
        if isinstance(rid, bool):
            return True
        if isinstance(rid, float):
            if not rid.is_integer():
                return True
            rid = int(rid)
        elif isinstance(rid, str):
            s = rid.strip()
            if not s.isdigit():
                return True
            rid = int(s)
        elif not isinstance(rid, int):
            return True
        min_id = policy.get("shop_rule_min_id", 1000)
        max_id = policy.get("shop_rule_max_id", 64999)
        return min_id <= rid <= max_id
    return False


def device_api_methods(text):
    """Method names from the code block under '## 9.' of docs/firmware/device-api.md."""
    m = re.search(r"^## 9\..*?^```\s*\n(.*?)^```", text, re.S | re.M)
    if not m:
        return set()
    return set(m.group(1).split())
