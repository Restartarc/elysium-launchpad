"""SQLite storage. Balances and amounts are stored as decimal strings (uint256 does not fit in SQLite ints)."""
from __future__ import annotations

import json
import sqlite3
import threading

SCHEMA = """
create table if not exists launches (launch text primary key, token text, dev text, block integer);
create table if not exists balances (token text, holder text, balance text, primary key (token, holder));
create table if not exists transfers (token text, frm text, too text, amount text, block integer, tx text, log_index integer,
  primary key (tx, log_index));
create table if not exists funding (address text primary key, funder text, via text, block integer);
create table if not exists commits (launch text, buyer text, amount text, tx text, log_index integer, primary key (tx, log_index));
create table if not exists summaries (launch text primary key, json text, block integer);
create table if not exists cursor (name text primary key, block integer);
"""


class Store:
    def __init__(self, path: str):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript(SCHEMA)
        self.lock = threading.Lock()

    def cursor(self, name: str, default: int) -> int:
        r = self.db.execute("select block from cursor where name=?", (name,)).fetchone()
        return r[0] if r else default

    def set_cursor(self, name: str, block: int):
        with self.lock, self.db:
            self.db.execute("insert or replace into cursor values (?,?)", (name, block))

    def add_launch(self, launch, token, dev, block):
        with self.lock, self.db:
            self.db.execute("insert or ignore into launches values (?,?,?,?)", (launch, token, dev, block))

    def launches(self) -> list:
        return self.db.execute("select launch, token, dev, block from launches").fetchall()

    def apply_transfer(self, token, frm, to, amount: int, block, tx, log_index):
        with self.lock, self.db:
            cur = self.db.execute(
                "insert or ignore into transfers values (?,?,?,?,?,?,?)", (token, frm, to, str(amount), block, tx, log_index)
            )
            if cur.rowcount == 0:
                return  # already applied
            for holder, delta in ((frm, -amount), (to, amount)):
                r = self.db.execute("select balance from balances where token=? and holder=?", (token, holder)).fetchone()
                bal = (int(r[0]) if r else 0) + delta
                self.db.execute("insert or replace into balances values (?,?,?)", (token, holder, str(bal)))

    def balances(self, token) -> dict:
        rows = self.db.execute("select holder, balance from balances where token=?", (token,)).fetchall()
        return {h: int(b) for h, b in rows}

    def transfers(self, token) -> list:
        rows = self.db.execute(
            "select frm, too, amount, block, tx from transfers where token=? order by block, log_index", (token,)
        ).fetchall()
        return [{"from": f, "to": t, "amount": int(a), "block": b, "tx": x} for f, t, a, b, x in rows]

    def add_commit(self, launch, buyer, amount: int, tx, log_index):
        with self.lock, self.db:
            self.db.execute("insert or ignore into commits values (?,?,?,?,?)", (launch, buyer, str(amount), tx, log_index))

    def commits(self, launch) -> dict:
        """buyer -> total committed (wei)"""
        out: dict = {}
        for b, a in self.db.execute("select buyer, amount from commits where launch=?", (launch,)).fetchall():
            out[b] = out.get(b, 0) + int(a)
        return out

    def funding(self) -> dict:
        return {a: f for a, f in self.db.execute("select address, funder from funding").fetchall()}

    def has_funding(self, address) -> bool:
        return self.db.execute("select 1 from funding where address=?", (address,)).fetchone() is not None

    def set_funding(self, address, funder, via=None, block=None):
        with self.lock, self.db:
            self.db.execute("insert or ignore into funding values (?,?,?,?)", (address, funder, via, block))

    def set_summary(self, launch, data: dict, block: int):
        with self.lock, self.db:
            self.db.execute("insert or replace into summaries values (?,?,?)", (launch, json.dumps(data), block))

    def summary(self, launch):
        r = self.db.execute("select json from summaries where launch=?", (launch,)).fetchone()
        return json.loads(r[0]) if r else None
