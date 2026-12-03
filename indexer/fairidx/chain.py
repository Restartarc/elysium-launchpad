"""Minimal JSON-RPC client (stdlib only)."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request

TOPIC_LAUNCH_CREATED = "0x394cbac9337ec6bf3aac2c848c528434568430d538270c402d81dfb8adad0768"
TOPIC_COMMITTED = "0xd9fbb97be3dcd6108bba7cbfe79b71843014fb52b3456930496abe8c443851ea"
TOPIC_TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
SEL_TOTAL_SUPPLY = "0x18160ddd"
ZERO = "0x" + "0" * 40
BURN = "0x000000000000000000000000000000000000dead"


class RpcError(Exception):
    pass


class Chain:
    def __init__(self, url: str, batch_size: int = 20):
        self.url = url
        self.batch_size = batch_size
        self._code_cache: dict = {}

    def _post(self, payload, retries: int = 6):
        data = json.dumps(payload).encode()
        delay = 1.0
        for attempt in range(retries):
            try:
                req = urllib.request.Request(self.url, data=data, headers={"content-type": "application/json"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    return json.loads(r.read())
            except (urllib.error.URLError, TimeoutError, ValueError) as e:
                if attempt == retries - 1:
                    raise RpcError(str(e))
                time.sleep(delay)
                delay *= 2

    def call(self, method: str, params: list):
        r = self._post({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        if "error" in r:
            msg = str(r["error"])
            if "rate" in msg.lower():
                time.sleep(2)
                return self.call(method, params)
            raise RpcError(f"{method}: {msg}")
        return r["result"]

    def batch(self, calls: list) -> list:
        out = []
        for i in range(0, len(calls), self.batch_size):
            chunk = calls[i : i + self.batch_size]
            res = self._post([{"jsonrpc": "2.0", "id": j, "method": m, "params": p} for j, (m, p) in enumerate(chunk)])
            by_id = {x["id"]: x.get("result") for x in res}
            out.extend(by_id.get(j) for j in range(len(chunk)))
        return out

    def head(self) -> int:
        return int(self.call("eth_blockNumber", []), 16)

    def logs(self, address, topics, frm: int, to: int, step: int = 50_000) -> list:
        out, start = [], frm
        while start <= to:
            end = min(start + step - 1, to)
            try:
                out += self.call(
                    "eth_getLogs", [{"address": address, "topics": topics, "fromBlock": hex(start), "toBlock": hex(end)}]
                )
                start = end + 1
            except RpcError as e:
                if "limit" in str(e).lower() and end > start:
                    step = max(1, (end - start + 1) // 4)
                    continue
                raise
        return out

    def is_contract(self, addr: str) -> bool:
        if addr not in self._code_cache:
            code = self.call("eth_getCode", [addr, "latest"])
            self._code_cache[addr] = bool(code and code != "0x")
        return self._code_cache[addr]

    def total_supply(self, token: str) -> int:
        return int(self.call("eth_call", [{"to": token, "data": SEL_TOTAL_SUPPLY}, "latest"]), 16)


def topic_addr(t: str) -> str:
    return "0x" + t[-40:].lower()
