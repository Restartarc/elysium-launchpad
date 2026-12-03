import unittest

from fairidx.analyze import FundingGraph, flags_for, linked_wallets, summarize

DEV = "0xd0"
POOL = "0xpool"


class GraphTest(unittest.TestCase):
    def test_direct_and_shared_funder_links(self):
        g = FundingGraph({"0xs1": DEV, "0xs2": "0xmid", "0xmid": DEV, "0xhonest": "0xother"})
        self.assertTrue(g.linked("0xs1", DEV))  # funded by dev
        self.assertTrue(g.linked("0xs2", DEV))  # funded via an intermediate wallet (2 hops)
        self.assertFalse(g.linked("0xhonest", DEV))
        self.assertFalse(g.linked(DEV, DEV))

    def test_three_hops_is_out_of_range(self):
        g = FundingGraph({"0xa": "0xb", "0xb": "0xc", "0xc": DEV})
        self.assertFalse(g.linked("0xa", DEV))

    def test_shared_funder_with_dev(self):
        g = FundingGraph({DEV: "0xboss", "0xs": "0xboss"})
        self.assertTrue(g.linked("0xs", DEV))

    def test_hub_never_links(self):
        funder = {f"0xw{i}": "0xexchange" for i in range(25)}
        funder[DEV] = "0xexchange"
        g = FundingGraph(funder, hub_fanout=20)
        self.assertIn("0xexchange", g.hubs)
        self.assertFalse(g.linked("0xw1", DEV))


class SummaryTest(unittest.TestCase):
    def test_linked_share_and_clusters(self):
        g = FundingGraph({"0xs1": DEV, "0xs2": DEV, "0xh": "0xother"})
        bal = {"0xs1": 100, "0xs2": 50, "0xh": 200, DEV: 10, POOL: 640}
        s = summarize(1000, bal, DEV, g, contracts={POOL})
        self.assertEqual(s["devLinkedWallets"], 2)
        self.assertAlmostEqual(s["devLinkedPct"], 15.0)
        self.assertAlmostEqual(s["devHoldingPct"], 1.0)
        self.assertAlmostEqual(s["top10Pct"], 36.0)  # pool excluded
        self.assertAlmostEqual(s["top10ClusterPct"], 36.0)  # dev + sybils merge into one cluster
        self.assertEqual(s["holders"], 4)

    def test_cluster_merging_changes_ranking(self):
        funder = {f"0xs{i}": DEV for i in range(12)}
        bal = {f"0xs{i}": 10 for i in range(12)}
        bal.update({f"0xh{i}": 5 for i in range(12)})
        s = summarize(1000, bal, DEV, FundingGraph(funder), contracts=set())
        self.assertAlmostEqual(s["top10Pct"], 10.0)  # ten sybils at 1% each
        self.assertAlmostEqual(s["top10ClusterPct"], 12.0 + 4.5)  # one 12% cluster + nine 0.5% holders


class TaintTest(unittest.TestCase):
    def test_bag_moved_to_fresh_wallet_stays_linked(self):
        g = FundingGraph({"0xs1": DEV})
        transfers = [
            {"from": "0xlaunch", "to": "0xs1", "amount": 100, "block": 1, "tx": "0x1"},
            {"from": "0xs1", "to": "0xfresh", "amount": 100, "block": 2, "tx": "0x2"},  # never funded with HYPE
            {"from": "0xfresh", "to": "0xfresh2", "amount": 60, "block": 3, "tx": "0x3"},  # and again
            {"from": "0xh", "to": POOL, "amount": 5, "block": 4, "tx": "0x4"},
        ]
        contracts = {POOL, "0xlaunch"}
        linked = linked_wallets(g, DEV, {"0xs1", "0xh"}, transfers, contracts)
        self.assertEqual(linked, {"0xs1", "0xfresh", "0xfresh2"})
        s = summarize(1000, {"0xs1": 0, "0xfresh": 40, "0xfresh2": 60, "0xh": 300}, DEV, g, contracts, linked)
        self.assertAlmostEqual(s["devLinkedPct"], 10.0)
        f = flags_for(transfers, DEV, {"0xs1"}, contracts)  # funding-linked only; taint is replayed in order
        self.assertEqual([(x["kind"], x["tx"]) for x in f], [("transfer", "0x2"), ("transfer", "0x3")])

    def test_buying_from_the_pool_does_not_taint(self):
        g = FundingGraph({"0xs1": DEV})
        transfers = [{"from": "0xs1", "to": POOL, "amount": 50, "block": 1, "tx": "0x1"},
                     {"from": POOL, "to": "0xbuyer", "amount": 50, "block": 2, "tx": "0x2"}]
        self.assertEqual(linked_wallets(g, DEV, {"0xs1"}, transfers, {POOL}), {"0xs1"})


class FlagTest(unittest.TestCase):
    def test_sells_and_transfers_by_dev_and_linked(self):
        transfers = [
            {"from": "0xlaunch", "to": "0xs1", "amount": 100, "block": 1, "tx": "0x1"},  # claim: not flagged
            {"from": "0xs1", "to": POOL, "amount": 40, "block": 2, "tx": "0x2"},  # linked sell
            {"from": DEV, "to": "0xfresh", "amount": 5, "block": 3, "tx": "0x3"},  # dev transfer
            {"from": "0xs1", "to": "0xs2", "amount": 1, "block": 4, "tx": "0x4"},  # inside the cluster: ignored
            {"from": "0xh", "to": POOL, "amount": 9, "block": 5, "tx": "0x5"},  # honest sell: ignored
        ]
        f = flags_for(transfers, DEV, {"0xs1", "0xs2"}, contracts={POOL, "0xlaunch"})
        self.assertEqual([(x["kind"], x["who"], x["tx"]) for x in f], [("sell", "dev-linked", "0x2"), ("transfer", "dev", "0x3")])


if __name__ == "__main__":
    unittest.main()


class CommitShareTest(unittest.TestCase):
    def test_dev_and_linked_commit_share(self):
        from fairidx.analyze import commit_share
        commits = {"0xs1": 8, "0xs2": 8, DEV: 4, "0xh1": 20, "0xh2": 20}
        s = commit_share(commits, DEV, {"0xs1", "0xs2"})
        self.assertEqual(s["committers"], 5)
        self.assertEqual(s["devLinkedCommitters"], 3)
        self.assertAlmostEqual(s["devLinkedCommitPct"], 100 * 20 / 60, places=3)
