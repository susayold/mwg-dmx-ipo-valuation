"""DMX October disclosure: exact VND reconciliation; no valuation or July reset."""
import csv
import io
import json
import sys
from pathlib import Path

EXPECTED = ("VCB_TAN_BINH", "MIZUHO_HANOI", "HSBC_VN", "BIDV_HCMC", "CITI_HANOI", "SMBC", "ISSUE_FEES")
# Independent transcription from the issuer's actual disbursement column, rows 1–6 and II.
SOURCE_ACTUAL_BY_ID = dict(zip(EXPECTED, (
    3_999_000_000_000, 1_839_150_000_000, 2_341_567_060_000, 1_484_930_000_000,
    1_248_000_000_000, 2_294_000_000_000, 108_432_940_000,
)))
FIELDS = ("plan_vnd", "amended_vnd", "actual_vnd")
GROSS = 166_438_500 * 80_000
SOURCE_BANK = (13_215_080_000_000, 13_206_647_060_000, 13_206_647_060_000)
SOURCE_FEES = (100_000_000_000, 108_432_940_000, 108_432_940_000)

def bridge(rows):
    """Rows are uses only: no bank subtotals or source of funds in the sum."""
    rows = list(rows)
    if len(rows) != len(EXPECTED) or {r["id"] for r in rows} != set(EXPECTED):
        raise ValueError("duplicate, missing, or unknown use of proceeds")
    bank = [0, 0, 0]
    fees = [0, 0, 0]
    changes = {}
    for r in rows:
        i = EXPECTED.index(r["id"])
        if (r["scope"], r["source_row"]) != (("bank", str(i+1)) if i < 6 else ("fees", "II")):
            raise ValueError("scope or source locator mismatch: "+r["id"])
        if not all(str(r[k]).isascii() and str(r[k]).isdigit() for k in FIELDS):
            raise ValueError("use a non-negative integer amount in VND")
        v = [int(r[k]) for k in FIELDS]
        if v[2] != SOURCE_ACTUAL_BY_ID[r["id"]]:
            raise ValueError("counterparty does not match filed actual: "+r["id"])
        if v[1] != v[2]:
            raise ValueError("actual does not match revised allocation: "+r["id"])
        changes[r["id"]] = v[1] - v[0]
        target = bank if r["scope"] == "bank" else fees
        for j, x in enumerate(v):
            target[j] += x
    if changes != {k: (-8_432_940_000 if k == "HSBC_VN" else 8_432_940_000 if k == "ISSUE_FEES" else 0) for k in EXPECTED}:
        raise ValueError("unexpected counterparty-level reallocation")
    residual = [GROSS-b-f for b, f in zip(bank, fees)]
    if any(residual) or tuple(bank) != SOURCE_BANK or tuple(fees) != SOURCE_FEES:
        raise ValueError("source subtotals or gross proceeds do not reconcile")
    return {"status":"TIED_TO_ISSUER_DISCLOSURES", "as_of":"2026-10-23",
            "basis":"DMX issuer; VND integers; not a bank confirmation",
            "columns": list(FIELDS), "gross_primary_proceeds_vnd":GROSS,
            "debt_repayment_vnd": bank, "fees_vnd":fees, "unused_vnd":residual,
            "actual_less_plan_by_use_vnd":changes}

def test(rows):
    baseline = bridge(rows)
    assert bridge(rows[::-1]) == baseline
    tests = {"missing": rows[:-1], "duplicate": rows+[rows[0]], "unknown": [dict(rows[0], id="OTHER")]+rows[1:],
             "subtotal": rows+[dict(rows[0], id="TOTAL")], "blank": [dict(rows[0], actual_vnd="")]+rows[1:],
             "noninteger": [dict(rows[0], actual_vnd="1.2")]+rows[1:],
             "locator": [dict(rows[0],source_row="II")]+rows[1:],
             "wrong_scope": [dict(rows[0],scope="fees")]+rows[1:],
             "wrong_unit": [dict(r, **{k:str(int(r[k])//1000) for k in FIELDS}) for r in rows],
             "offsetting_swaps": [dict(r, actual_vnd=str(int(r["actual_vnd"])+(1 if r["id"]=="HSBC_VN" else -1 if r["id"]=="SMBC" else 0))) for r in rows]}
    tests["balanced_error_in_all_three_states"] = [
        dict(r, **{k:str(int(r[k]) + (1 if r["id"]=="VCB_TAN_BINH" else -1 if r["id"]=="MIZUHO_HANOI" else 0)) for k in FIELDS})
        for r in rows]
    for name, candidate in tests.items():
        try:
            bridge(candidate)
        except ValueError:
            continue
        raise AssertionError("failed to reject " + name)
    return {"baseline": "PASS", "permutation":"PASS","rejected":list(tests)}

if __name__ == "__main__":
    csv_data = sys.stdin.read() if "--stdin" in sys.argv else Path(__file__).with_name("proceeds.csv").read_text()
    rows = list(csv.DictReader(io.StringIO(csv_data)))
    print(json.dumps(test(rows) if "--test" in sys.argv else bridge(rows), indent=2))
