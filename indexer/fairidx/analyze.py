"""Pure analysis: funding graph, dev linkage, concentration, flags. No I/O, so it is unit-tested directly."""
from __future__ import annotations

from collections import defaultdict


class FundingGraph:
    """address -> first funder. Funders of >= hub_fanout known wallets are hubs (exchanges, bridges,
    faucets) and never link two wallets."""

    def __init__(self, funder: dict, hops: int = 2, hub_fanout: int = 20):
        self.funder = {a.lower(): f.lower() for a, f in funder.items() if f}
        self.hops = hops
        fan = defaultdict(int)
        for f in self.funder.values():
            fan[f] += 1
        self.hubs = {f for f, n in fan.items() if n >= hub_fanout}

    def ancestors(self, a: str) -> set:
        a = a.lower()
        out, cur = {a}, a
        for _ in range(self.hops):
            f = self.funder.get(cur)
            if not f or f in self.hubs:
                break
            out.add(f)
            cur = f
        return out

    def linked(self, a: str, b: str) -> bool:
        a, b = a.lower(), b.lower()
        return a != b and bool(self.ancestors(a) & self.ancestors(b))

    def root(self, a: str) -> str:
        cur = a.lower()
        for _ in range(self.hops):
            f = self.funder.get(cur)
            if not f or f in self.hubs:
                break
            cur = f
        return cur


def linked_wallets(graph: FundingGraph, dev: str, wallets, transfers: list, contracts: set) -> set:
    """Wallets tied to the dev: funding links (up to graph.hops), plus anyone who received the launch's
    tokens directly from the dev or an already-linked wallet (moving the bag to a fresh, unfunded wallet
    does not launder it). Transfers through contracts (pool, routers) do not propagate."""
    dev = dev.lower()
    linked = {w.lower() for w in wallets if w.lower() != dev and graph.linked(w, dev)}
    tainted = {dev} | linked
    changed = True
    while changed:
        changed = False
        for t in transfers:
            frm, to = t["from"].lower(), t["to"].lower()
            if frm in tainted and to not in tainted and to not in contracts:
                tainted.add(to)
                linked.add(to)
                changed = True
    linked.discard(dev)
    return linked


def summarize(supply: int, balances: dict, dev: str, graph: FundingGraph, contracts: set, linked=None) -> dict:
    """balances: holder -> raw token balance. contracts: addresses to leave out of holder stats
    (pool manager, launch contract, routers, burn). linked: precomputed dev-linked set (see
    linked_wallets); defaults to funding links among current holders."""
    dev = dev.lower()
    holders = {h.lower(): b for h, b in balances.items() if b > 0 and h.lower() not in contracts}
    if linked is None:
        linked = {h for h in holders if h != dev and graph.linked(h, dev)}
    linked = sorted(h for h in holders if h in linked)
    linked_amt = sum(holders[h] for h in linked)

    ranked = sorted(holders.values(), reverse=True)
    clusters = defaultdict(int)
    for h, b in holders.items():
        clusters[graph.root(h)] += b
    ranked_clusters = sorted(clusters.values(), reverse=True)

    pct = (lambda x: round(100.0 * x / supply, 4)) if supply else (lambda x: 0.0)
    return {
        "holders": len(holders),
        "devHoldingPct": pct(holders.get(dev, 0)),
        "devLinkedWallets": len(linked),
        "devLinkedPct": pct(linked_amt),
        "devLinked": linked,
        "top10Pct": pct(sum(ranked[:10])),
        "top10ClusterPct": pct(sum(ranked_clusters[:10])),
    }


def flags_for(transfers: list, dev: str, linked: set, contracts: set) -> list:
    """Outgoing token moves by the dev or a dev-linked wallet, in chain order. A move into a contract
    (pool, router) is a sell; a move to another wallet is a transfer (often a step before selling),
    and the recipient is watched from then on. Moves between wallets that were already linked
    (by funding) are not flagged. `linked` should be the funding-linked set; token taint is
    applied here as transfers are replayed."""
    dev = dev.lower()
    watch = {dev} | {w.lower() for w in linked}
    out = []
    for t in transfers:
        frm, to = t["from"].lower(), t["to"].lower()
        if frm not in watch or to in watch:
            continue
        if to not in contracts:
            watch.add(to)
        out.append(
            {
                "kind": "sell" if to in contracts else "transfer",
                "who": "dev" if frm == dev else "dev-linked",
                "wallet": frm,
                "to": to,
                "amount": str(t["amount"]),
                "block": t["block"],
                "tx": t["tx"],
            }
        )
    return out


def commit_share(commits: dict, dev: str, linked: set) -> dict:
    """Share of the sale committed by the dev or dev-linked wallets (matters most while the sale is open)."""
    dev = dev.lower()
    total = sum(commits.values())
    tied = {b: a for b, a in commits.items() if b.lower() == dev or b.lower() in linked}
    return {
        "committers": len(commits),
        "devLinkedCommitters": len(tied),
        "devLinkedCommitPct": round(100.0 * sum(tied.values()) / total, 4) if total else 0.0,
    }
