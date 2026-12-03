"""Sync loop: launches from the factory, token transfers, funding, then per-launch summaries."""
from __future__ import annotations

from . import analyze
from .chain import BURN, TOPIC_COMMITTED, TOPIC_LAUNCH_CREATED, TOPIC_TRANSFER, ZERO, Chain, topic_addr
from .funding import ScanFunding


class Indexer:
    def __init__(self, chain: Chain, store, factory: str, start_block: int, funding, hub_fanout: int = 20):
        self.chain = chain
        self.store = store
        self.factory = factory.lower()
        self.start = start_block
        self.funding = funding
        self.hub_fanout = hub_fanout

    def sync(self) -> int:
        head = self.chain.head()
        frm = self.store.cursor("logs", self.start)
        if frm > head:
            return head

        for log in self.chain.logs(self.factory, [TOPIC_LAUNCH_CREATED], frm, head):
            t = log["topics"]
            self.store.add_launch(topic_addr(t[1]), topic_addr(t[2]), topic_addr(t[3]), int(log["blockNumber"], 16))

        launch_addrs = [r[0] for r in self.store.launches()]
        if launch_addrs:
            for log in self.chain.logs(launch_addrs, [TOPIC_COMMITTED], frm, head):
                self.store.add_commit(log["address"].lower(), topic_addr(log["topics"][1]), int(log["data"][2:66], 16),
                                      log["transactionHash"], int(log["logIndex"], 16))

        tokens = [r[1] for r in self.store.launches()]
        if tokens:
            for log in self.chain.logs(tokens, [TOPIC_TRANSFER], frm, head):
                t = log["topics"]
                self.store.apply_transfer(
                    log["address"].lower(), topic_addr(t[1]), topic_addr(t[2]), int(log["data"], 16),
                    int(log["blockNumber"], 16), log["transactionHash"], int(log["logIndex"], 16),
                )

        if isinstance(self.funding, ScanFunding):
            self.funding.scan(self.store, self.store.cursor("funding_scan", 0), head)
            self.store.set_cursor("funding_scan", head + 1)

        self.store.set_cursor("logs", head + 1)
        self.summarize_all(head)
        return head

    def _contracts(self, launch: str, balances: dict) -> set:
        out = {launch, ZERO, BURN}
        for h in balances:
            if self.chain.is_contract(h):
                out.add(h)
        return out

    def summarize_all(self, head: int):
        for launch, token, dev, _ in self.store.launches():
            balances = self.store.balances(token)
            contracts = self._contracts(launch, balances)
            transfers = self.store.transfers(token)
            commits = self.store.commits(launch)
            wallets = {h for h, b in balances.items() if b > 0 and h not in contracts} | set(commits)
            wallets |= {t["from"] for t in transfers if t["from"] not in contracts}
            wallets.add(dev)
            # funding for every wallet plus their funders (2 hops)
            self.funding.lookup(self.store, sorted(wallets))
            first = self.store.funding()
            self.funding.lookup(self.store, sorted({first[w] for w in wallets if first.get(w)}))

            graph = analyze.FundingGraph(self.store.funding(), hub_fanout=self.hub_fanout)
            every = wallets | {t["to"] for t in transfers if t["to"] not in contracts}
            linked = analyze.linked_wallets(graph, dev, every, transfers, contracts)
            supply = self.chain.total_supply(token)
            s = analyze.summarize(supply, balances, dev, graph, contracts, linked)
            funding_linked = {w for w in every if graph.linked(w, dev)}
            s["flags"] = analyze.flags_for(transfers, dev, funding_linked, contracts)
            s["devLinkedEver"] = len(linked)
            s.update(analyze.commit_share(commits, dev, linked))
            s.update({"launch": launch, "token": token, "dev": dev, "block": head})
            self.store.set_summary(launch, s, head)
