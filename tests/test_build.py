"""Offline tests of the pipeline rules."""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts"))
import build_data as B  # noqa: E402


class Rules(unittest.TestCase):
    def test_judge(self):
        self.assertEqual(B.judge(100, None, None), "single")
        self.assertEqual(B.judge(100, 105, None), "ok")
        self.assertEqual(B.judge(100, 115, None), "flag")
        self.assertEqual(B.judge(100, 140, None), "hold")
        self.assertEqual(B.judge(100, 140, 101), "ok")       # Coinbase backs the first source
        self.assertEqual(B.judge(100, 140, 139), "hold")     # Coinbase backs the second

    def test_pack_keeps_gaps_and_trims_a_bad_start(self):
        raw = {"2024-01-01": 50.0, "2024-01-02": 10.0, "2024-01-04": 11.0, "2024-01-05": 12.0}
        f = B.pack("x", raw, {"2024-01-01": 10.0, "2024-01-02": 10.0, "2024-01-05": 13.5}, {}, "2024-01-05")
        self.assertEqual(f["start"], "2024-01-02")
        self.assertEqual(f["p"], [10.0, None, 11.0, 12.0])   # 3 January is missing and stays missing
        self.assertEqual(f["f"], [3])
        self.assertNotIn("w", f)

    def test_day_helpers(self):
        self.assertEqual(B.S.add("2023-12-31", 1), "2024-01-01")
        self.assertEqual(B.S.add("2024-02-28", 1), "2024-02-29")
        self.assertEqual(B.S.ts_day(B.S.day_ts("2024-02-29")), "2024-02-29")

    def test_checks_catch_bad_data(self):
        reg = B.load("registry.json")["coins"]
        files = {c["id"]: B.load(f"coins/{c['id']}.json") for c in reg}
        L = B.load("last.json")["asOf"]
        fails = lambda f, r=reg: {c["id"] for c in B.checks(f, r, L, L) if c["status"] == "fail"}  # noqa: E731
        self.assertEqual(fails(files), set())
        bad = copy.deepcopy(files)
        bad["eth"]["p"][500] = 0
        self.assertIn("positive", fails(bad))
        bad = copy.deepcopy(files)
        bad["eth"]["p"][500] *= 30
        self.assertIn("jumps", fails(bad))
        bad = copy.deepcopy(files)
        bad["btc"]["p"].insert(0, 0.05)                      # every BTC date one day off
        self.assertIn("reference", fails(bad))
        bad = copy.deepcopy(files)
        bad["avax"]["p"][-1] = None
        self.assertIn("core", fails(bad))
        twice = reg + [dict(reg[0])]
        self.assertIn("ids", fails(files, twice))


if __name__ == "__main__":
    unittest.main()
