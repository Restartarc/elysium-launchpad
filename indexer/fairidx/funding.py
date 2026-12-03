"""Who funded a wallet first. Two sources:

- ExplorerFunding: Blockscout-style API (txlist + txlistinternal), for Elysium mainnet/testnet.
  If the first inbound HYPE came through a contract (disperser, bridge), the outer tx's sender is the funder.
- ScanFunding: scans every block's top-level transactions. Only for small local chains (anvil).
"""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request

from .chain import Chain


class ExplorerFunding:
    def __init__(self, chain: Chain, api_url: str, min_interval: float = 0.25):
        self.chain = chain
        self.api = api_url
        self.min_interval = min_interval
        self._last = 0.0

    def _get(self, **params) -> list:
        for attempt in range(5):
            wait = self.min_interval - (time.time() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.time()
            try:
                url = self.api + "?" + urllib.parse.urlencode(params)
                with urllib.request.urlopen(url, timeout=60) as r:
                    res = json.loads(r.read()).get("result")
                return res if isinstance(res, list) else []
            except Exception:
                time.sleep(2**attempt)
        return []

    def lookup(self, store, addresses):
        for a in addresses:
            if store.has_funding(a):
                continue
            best = None
            for action in ("txlist", "txlistinternal"):
                for t in self._get(module="account", action=action, address=a, sort="asc", page=1, offset=25):
                    if (t.get("to") or "").lower() == a and int(t.get("value") or 0) > 0 and t.get("isError", "0") == "0":
                        cand = (int(t["timeStamp"]), action, t)
                        if best is None or cand[0] < best[0]:
                            best = cand
                        break
            if best is None:
                store.set_funding(a, None)
                continue
            _, action, t = best
            sender, via = t["from"].lower(), None
            if action == "txlistinternal":
                tx = self.chain.call("eth_getTransactionByHash", [t.get("hash") or t.get("transactionHash")])
                via, sender = sender, tx["from"].lower()
            store.set_funding(a, sender, via, int(t.get("blockNumber") or 0))


class ScanFunding:
    """Indexes the first inbound value transfer of every address by walking blocks (local chains only)."""

    def __init__(self, chain: Chain):
        self.chain = chain

    def scan(self, store, frm: int, to: int):
        for start in range(frm, to + 1, 50):
            blocks = self.chain.batch(
                [("eth_getBlockByNumber", [hex(b), True]) for b in range(start, min(start + 50, to + 1))]
            )
            for blk in blocks:
                for tx in (blk or {}).get("transactions", []):
                    dest = (tx.get("to") or "").lower()
                    if dest and int(tx.get("value", "0x0"), 16) > 0:
                        store.set_funding(dest, tx["from"].lower(), None, int(blk["number"], 16))

    def lookup(self, store, addresses):
        pass  # everything is covered by scan()
