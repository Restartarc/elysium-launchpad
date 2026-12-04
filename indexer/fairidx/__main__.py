"""Fairness indexer.

  python -m fairidx --rpc URL --factory 0x… --from-block N [--explorer URL | --scan-funding] [--port 8799]

Every flag can also come from the environment (handy on a host, where the RPC URL is a secret):
  FAIRIDX_RPC, FAIRIDX_FACTORY, FAIRIDX_FROM_BLOCK, FAIRIDX_EXPLORER, FAIRIDX_DB, FAIRIDX_HOST, PORT

Serves GET /launch/<address> (JSON, CORS open) and GET /health. Syncs every --interval seconds.
Mainnet/testnet: --explorer https://elysium.kinetiq.xyz/api   Local anvil: --scan-funding
"""
from __future__ import annotations

import argparse
import json
import os
import threading
import time
import traceback
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .chain import Chain
from .funding import ExplorerFunding, ScanFunding
from .indexer import Indexer
from .store import Store


def make_handler(store: Store, state: dict):
    class Handler(BaseHTTPRequestHandler):
        def _send(self, code: int, body: dict):
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("content-type", "application/json")
            self.send_header("access-control-allow-origin", "*")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            parts = [p for p in self.path.split("?")[0].split("/") if p]
            if parts == ["health"]:
                last = state.get("synced_at")
                return self._send(200, {
                    "ok": state.get("error") is None and last is not None,
                    "block": state.get("block"),
                    "secondsSinceSync": None if last is None else round(time.time() - last, 1),
                    "error": state.get("error"),
                })
            if len(parts) == 2 and parts[0] == "launch":
                s = store.summary(parts[1].lower())
                return self._send(200, s) if s else self._send(404, {"error": "unknown launch (not indexed yet?)"})
            self._send(404, {"error": "try /launch/<address> or /health"})

        def do_HEAD(self):  # uptime monitors
            parts = [p for p in self.path.split("?")[0].split("/") if p]
            self.send_response(200 if parts == ["health"] else 404)
            self.send_header("access-control-allow-origin", "*")
            self.end_headers()

        def log_message(self, *args):
            pass

    return Handler


def main(argv=None):
    p = argparse.ArgumentParser(prog="fairidx")
    env = os.environ.get
    p.add_argument("--rpc", default=env("FAIRIDX_RPC"), required=not env("FAIRIDX_RPC"))
    p.add_argument("--factory", default=env("FAIRIDX_FACTORY"), required=not env("FAIRIDX_FACTORY"))
    p.add_argument("--from-block", type=int, default=env("FAIRIDX_FROM_BLOCK"), required=not env("FAIRIDX_FROM_BLOCK"), help="factory deployment block")
    src = p.add_mutually_exclusive_group(required=not env("FAIRIDX_EXPLORER"))
    src.add_argument("--explorer", default=env("FAIRIDX_EXPLORER"), help="Blockscout API URL, e.g. https://elysium.kinetiq.xyz/api")
    src.add_argument("--scan-funding", action="store_true", help="scan blocks for funding (local chains only)")
    p.add_argument("--db", default=env("FAIRIDX_DB", "fairidx.sqlite"))
    p.add_argument("--host", default=env("FAIRIDX_HOST", "127.0.0.1"), help="0.0.0.0 inside a container")
    p.add_argument("--port", type=int, default=int(env("PORT", "8799")))
    p.add_argument("--interval", type=float, default=5.0)
    p.add_argument("--hub-fanout", type=int, default=20)
    p.add_argument("--once", action="store_true", help="sync once, print summaries, exit")
    a = p.parse_args(argv)

    chain = Chain(a.rpc)
    store = Store(a.db)
    if a.scan_funding:
        a.explorer = None  # an explicit --scan-funding wins over FAIRIDX_EXPLORER
    funding = ScanFunding(chain) if a.scan_funding else ExplorerFunding(chain, a.explorer)
    idx = Indexer(chain, store, a.factory, a.from_block, funding, a.hub_fanout)

    if a.once:
        idx.sync()
        for launch, *_ in store.launches():
            print(json.dumps(store.summary(launch), indent=2))
        return

    state = {"block": None, "error": None, "synced_at": None}

    def loop():
        while True:
            try:
                state["block"] = idx.sync()
                state["error"] = None
                state["synced_at"] = time.time()
            except Exception as e:  # keep serving the last good summaries
                state["error"] = str(e)
                traceback.print_exc()
            time.sleep(a.interval)

    threading.Thread(target=loop, daemon=True).start()
    # the RPC URL may carry a node key: log only its host
    print(f"fairidx serving on http://{a.host}:{a.port}  (factory {a.factory}, rpc {urllib.parse.urlsplit(a.rpc).hostname})", flush=True)
    ThreadingHTTPServer((a.host, a.port), make_handler(store, state)).serve_forever()


if __name__ == "__main__":
    main()
