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
    pre, baseline = D(45), D(100)
    post = pre * (1-x/100)
    breakeven = baseline * pre/post
    # Values in this nested block are hypothetical, never financial-statement facts.
    return {"cdh_post_money_pct": str(x), "dmx_post_pct": str(post),
            "investee_profit_base_index": str(baseline), "dmx_profit_share_before_index": str(pre),
            "dmx_profit_share_at_unchanged_earnings_index": str(post),
            "investee_profit_index_to_preserve_dmx_share": str(breakeven),
            "required_investee_profit_growth_pct": str(breakeven-baseline)}

def report(x):
    return {"evidence_as_of": "2026-12-25", "filed_q3_consolidated": funded_bridge(),
            "transaction_status": "SIGNED; closing expected Q1 2027; not verified closed",
            "dmx_cash_from_primary_subscription_vnd": 0,
            "actual_post_transaction_ownership_pct": None, "actual_post_transaction_carrying_vnd": None,
            "recognized_dilution_gain_vnd": None, "hypothetical_excluding_esop": scenario(x)}

def tests():
    b = funded_bridge()
    assert b['closing_carrying'] == b['closing_cost'] + b['closing_accumulated_profit']
    for x, post in [('0','45'),('5','42.75'),('10','40.5')]:
        s = scenario(x)
        assert D(s["dmx_post_pct"]) == D(post)
        assert abs(D(s["investee_profit_index_to_preserve_dmx_share"]) * D(post) / 100 - 45) < D('1e-22')
    assert D(scenario('10')['required_investee_profit_growth_pct']).quantize(D('0.01')) == D('11.11')
    for x in ['-0.01','10.01','NaN','Infinity','','bad']:
        try:
            scenario(x)
        except ValueError:
            continue
        raise AssertionError(f"accepted invalid percentage {x!r}")
    r = report('10')
    assert r['actual_post_transaction_ownership_pct'] is None
    assert r['recognized_dilution_gain_vnd'] is None and r['dmx_cash_from_primary_subscription_vnd'] == 0
    print("PASS: Q3 bridge, three dilution scenarios, break-even, six invalid inputs, unbooked fields")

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
