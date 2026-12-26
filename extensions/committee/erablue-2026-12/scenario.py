"""EraBlue: quarterly filed bridge and conditional post-money dilution (stdlib only)."""
import argparse
import json
from decimal import Decimal, InvalidOperation
D = Decimal

def funded_bridge():
    opening_cost, opening_share = 391404440229, -20245375701
    invested, profit = 122390357255, 36986685211
    opening, closing = 371159064528, 530536106994
    if (opening_cost + opening_share != opening
            or opening_cost + invested != 513794797484
            or opening_share + profit != 16741309510
            or opening + invested + profit != closing):
        raise ValueError("Filed Q3 2026 note 15 does not tie")
    return {"period_end": "2026-09-30", "currency": "VND", "opening_carrying": opening,
            "capital_contributed": invested, "share_of_9m_profit": profit,
            "closing_cost": opening_cost + invested, "closing_accumulated_profit": opening_share + profit,
            "closing_carrying": closing}

def scenario(subscription_pct):
    try:
        x = D(str(subscription_pct))
    except (InvalidOperation, ValueError):
        raise ValueError("subscription_pct must be a number from 0 to 10")
    if not x.is_finite() or not (D(0) <= x <= D(10)):
        raise ValueError("subscription_pct must be a number from 0 to 10")
    dmx_pre, ear_pre, baseline = D(45), D(55), D(100)
    old_share_fraction = 1 - x / 100
    post, ear_post = dmx_pre * old_share_fraction, ear_pre * old_share_fraction
    breakeven = baseline * dmx_pre / post
    # Values in this nested block are hypothetical, never financial-statement facts.
    return {"cdh_post_money_pct": str(x), "dmx_post_pct": str(post),
            "ear_post_pct": str(ear_post),
            "investee_profit_base_index": str(baseline), "dmx_profit_share_before_index": str(dmx_pre),
            "dmx_profit_share_at_unchanged_earnings_index": str(post),
            "investee_profit_index_to_preserve_dmx_share": str(breakeven),
            "required_investee_profit_growth_pct": str(breakeven-baseline)}

def erajaya_jv_note_2026():
    # Erajaya Sep 2026 report, note 11(b), Exhibit E/80 (PDF p.91).
    # These JV table dashes are out-of-scope after consolidation, not numeric zeros.
    return {"period_end": "2026-09-30",
            "reporting_scope": "EraBlue is consolidated by EAR; no 2026 EraBlue JV figures in note 11(b)",
            "total_assets": None, "liabilities": None, "net_sales": None, "period_profit": None}

def report(x):
    return {"evidence_as_of": "2026-12-25", "filed_q3_consolidated": funded_bridge(),
            "transaction_status": "SIGNED; closing expected Q1 2027; not verified closed",
            "dmx_cash_from_primary_subscription_vnd": 0,
            "actual_post_transaction_ownership_pct": None, "actual_post_transaction_carrying_vnd": None,
            "recognized_dilution_gain_vnd": None,
            # Control depends on substantive rights, not a percentage cut-off.
            "actual_ear_control_post_close": None,
            "erajaya_q3_joint_venture_note": erajaya_jv_note_2026(),
            "hypothetical_excluding_esop": scenario(x)}

def tests():
    b = funded_bridge()
    assert b['closing_carrying'] == b['closing_cost'] + b['closing_accumulated_profit']
    for x, post, ear in [('0','45','55'),('5','42.75','52.25'),('10','40.5','49.5')]:
        s = scenario(x)
        assert D(s["dmx_post_pct"]) == D(post)
        assert D(s["ear_post_pct"]) == D(ear)
        assert D(s["dmx_post_pct"]) + D(s["ear_post_pct"]) + D(x) == D(100)
        assert abs(D(s["investee_profit_index_to_preserve_dmx_share"]) * D(post) / 100 - 45) < D('1e-22')
    assert D(scenario('10')['required_investee_profit_growth_pct']).quantize(D('0.01')) == D('11.11')
    for x in ['-0.01','10.01','NaN','Infinity','','bad']:
        try:
            scenario(x)
        except ValueError:
            continue
        raise AssertionError(f"accepted invalid percentage {x!r}")
    # Crossing 50% in a scenario does not identify actual control.
    for x in ('0', '9', '9.1', '10'):
        assert report(x)["actual_ear_control_post_close"] is None
    assert D(scenario("9")["ear_post_pct"]) > D(50) > D(scenario("9.1")["ear_post_pct"])
    r = report('10')
    assert r['actual_post_transaction_ownership_pct'] is None and r['actual_post_transaction_carrying_vnd'] is None
    for field in ("total_assets", "liabilities", "net_sales", "period_profit"):
        assert r["erajaya_q3_joint_venture_note"][field] is None
    assert r['recognized_dilution_gain_vnd'] is None and r['dmx_cash_from_primary_subscription_vnd'] == 0
    print("PASS: Q3 bridge, three dilution scenarios, break-even, six invalid inputs, control not inferred, JV dashes and unbooked fields")

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--subscription-pct', default='10', help='CDH hypothetical post-money stake, 0..10')
    p.add_argument('--test', action='store_true')
    a = p.parse_args()
    if a.test:
        tests()
    else:
        try:
            print(json.dumps(report(a.subscription_pct), indent=2))
        except ValueError as e:
            p.error(str(e))
