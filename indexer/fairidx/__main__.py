"""Fairness indexer.

  python -m fairidx --rpc URL --factory 0x… --from-block N [--explorer URL | --scan-funding] [--port 8799]

Serves GET /launch/<address> (JSON, CORS open) and GET /health. Syncs every --interval seconds.
Mainnet/testnet: --explorer https://elysium.kinetiq.xyz/api   Local anvil: --scan-funding
"""
from __future__ import annotations

import argparse
import json
import threading
import time
import traceback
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
                return self._send(200, {"ok": state.get("error") is None, "block": state.get("block"), "error": state.get("error")})
            if len(parts) == 2 and parts[0] == "launch":
                s = store.summary(parts[1].lower())
                return self._send(200, s) if s else self._send(404, {"error": "unknown launch (not indexed yet?)"})
            self._send(404, {"error": "try /launch/<address> or /health"})

        def log_message(self, *args):
            pass

    return Handler


def main(argv=None):
    p = argparse.ArgumentParser(prog="fairidx")
    p.add_argument("--rpc", required=True)
    p.add_argument("--factory", required=True)
    p.add_argument("--from-block", type=int, required=True, help="factory deployment block")
    src = p.add_mutually_exclusive_group(required=True)
    src.add_argument("--explorer", help="Blockscout API URL, e.g. https://elysium.kinetiq.xyz/api")
    src.add_argument("--scan-funding", action="store_true", help="scan blocks for funding (local chains only)")
    p.add_argument("--db", default="fairidx.sqlite")
    p.add_argument("--port", type=int, default=8799)
    p.add_argument("--interval", type=float, default=5.0)
    p.add_argument("--hub-fanout", type=int, default=20)
    p.add_argument("--once", action="store_true", help="sync once, print summaries, exit")
    a = p.parse_args(argv)

    chain = Chain(a.rpc)
    store = Store(a.db)
    funding = ScanFunding(chain) if a.scan_funding else ExplorerFunding(chain, a.explorer)
    idx = Indexer(chain, store, a.factory, a.from_block, funding, a.hub_fanout)

    if a.once:
        idx.sync()
        for launch, *_ in store.launches():
            print(json.dumps(store.summary(launch), indent=2))
        return

    state = {"block": None, "error": None}

    def loop():
        while True:
            try:
                state["block"] = idx.sync()
                state["error"] = None
            except Exception as e:  # keep serving the last good summaries
                state["error"] = str(e)
                traceback.print_exc()
            time.sleep(a.interval)

    threading.Thread(target=loop, daemon=True).start()
    print(f"fairidx serving on http://127.0.0.1:{a.port}  (factory {a.factory})", flush=True)
    ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(store, state)).serve_forever()


if __name__ == "__main__":
    main()
