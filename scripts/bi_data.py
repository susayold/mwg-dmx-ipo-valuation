#!/usr/bin/env python3
"""Common data layer for the Financial Analytics Studio. Preserve source grain and scope."""
import csv, io, json, sqlite3, math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"public/downloads"
OUT.mkdir(parents=True,exist_ok=True)
P=ROOT/"data/processed"
def read(path):
    with path.open(encoding="utf-8-sig",newline="") as f:
        return list(csv.DictReader(f))
def write_json(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=False)+"\n",encoding="utf-8")
def csv_text(rows):
    f=io.StringIO(newline="")
    w=csv.DictWriter(f,fieldnames=list(rows[0]))
    w.writeheader();w.writerows(rows)
    return f.getvalue()
a=json.loads((P/"dmx_three_statement_analysis.json").read_text(encoding="utf-8"))
raw=read(P/"dmx_three_statement_facts.csv")
assert len(raw)==320 and a["check_summary"]["passed"]==35 and a["check_summary"]["failed"]==0
periods=[]
for i,s in enumerate(a["statements"],1):
    prior=next((p["period"] for p in a["statements"] if p["period_type"]==s["period_type"] and int(p["period_end"][:4])==int(s["period_end"][:4])-1),"")
    periods.append(dict(Period=s["period"],PeriodType=s["period_type"],Date=s["period_end"],Days=s["period_days"],Audit=s["audit_status"],SortOrder=i,PriorPeriod=prior))
names=[s["Period"] for s in periods]
pmap={(s["period_end"],s["period_type"]):s["period"] for s in a["statements"]}
groups={
"Income":"revenue cogs gross_profit financial_income financial_expense interest_expense selling_expense general_admin_expense operating_profit other_income other_expense other_profit pretax_income current_tax_expense deferred_tax_expense tax_expense net_income net_income_parent share_of_jv_profit".split(),
"Balance":"current_assets cash short_term_investments current_receivables receivables inventory_gross inventory_provision inventory fixed_assets jv_investment long_term_deposits total_assets current_liabilities total_liabilities payables short_term_debt long_term_debt total_debt total_equity share_capital retained_earnings other_owner_equity".split(),
"CashFlow":"depreciation_amortization provisions fx_revaluation_adjustment investing_profit_adjustment interest_expense_adjustment operating_profit_before_working_capital change_receivables change_inventory change_payables change_prepaids interest_paid tax_paid operating_cash_flow capex asset_disposal_proceeds term_deposit_placements term_deposit_collections investments_in_other_entities interest_received investing_cash_flow debt_drawdown debt_repayment dividends_paid financing_cash_flow net_change_cash opening_cash fx_cash_effect ending_cash investment_disposal_proceeds capital_contribution".split()
}
def label(m):
    return {"net_income":"Net profit after tax","operating_cash_flow":"Operating cash flow","cogs":"Cost of goods sold","net_income_parent":"NPAT attributable to parent"}.get(m,m.replace("_"," ").title())
facts=[dict(Period=pmap[(r["period_end"],r["period_type"])],MetricKey=r["line_item"],ValueBn=float(r["value"]),SourceID=r["source_document_id"],Locator=r["source_page"],DataStatus=r["data_status"],Scope=r["statement_scope"],Unit=r["unit"]) for r in raw]
assert len({(x["Period"],x["MetricKey"]) for x in facts})==320
assert all(x["Unit"]=="VND_bn" and x["Scope"]=="consolidated" and math.isfinite(x["ValueBn"]) for x in facts)
metrics=[dict(MetricKey=m,Metric=label(m),Statement=next((k for k,v in groups.items() if m in v),"Other")) for m in sorted({x["MetricKey"] for x in facts})]
other=[m["MetricKey"] for m in metrics if m["Statement"]=="Other"]
if other:groups["Other"]=other
src=[dict(SourceID=x["source_document_id"],Title=x["document_title"],URL=x["source_url"],Status=x["data_status"],Notes=x["notes"]) for x in read(P/"dmx_three_statement_sources.csv")]
assert {x["SourceID"] for x in facts}<={x["SourceID"] for x in src}
checks=[dict(Period=x["period"],Check=x["check_code"],DifferenceBn=float(x["difference_vnd_bn"]),Status="PASS" if x["passed"] else "FAIL",Basis=x.get("validation_basis","Accounting identity")) for x in a["accounting_checks"]]
wc=[dict(Period=x["period"],DIO=x["days_inventory_outstanding"],DSO=x["days_sales_outstanding"],DPO=x["days_payables_outstanding"],CCC=x["cash_conversion_cycle"],ProvisionRatio=x["inventory_provision_to_gross"]) for x in a["working_capital"]]
bridges=[dict(Period=x["period"],Bridge=k,Step=i,Component=y["label"],ValueBn=y["amount_vnd_bn"]) for k,v in a["bridges"].items() for x in v for i,y in enumerate(x["components"],1)]
scenarios=[dict(Scenario="Bear",NPAT=6700,PE=10.,Ownership=.86,Stub=28000,Adjustment=-8000),dict(Scenario="Base",NPAT=7350,PE=12.3,Ownership=.86,Stub=45000,Adjustment=-5000),dict(Scenario="Bull",NPAT=8000,PE=14.,Ownership=.86,Stub=65000,Adjustment=-3000)]
updates=read(ROOT/"bi/issuer_updates.csv")
tables={"DimPeriod":periods,"DimMetric":metrics,"DimSource":src,"FactFinancial":facts,"FactChecks":checks,"FactWorkingCapital":wc,"FactBridge":bridges,"Scenario":scenarios}
lookup={(x["Period"],x["MetricKey"]):x["ValueBn"] for x in facts}
def v(p,m):return lookup.get((p,m))
db=sqlite3.connect(":memory:")
db.execute("create table fact(period,metric,amount,primary key(period,metric))")
db.executemany("insert into fact values(?,?,?)",[(p,m,x) for (p,m),x in lookup.items()])
sql={(p,m):db.execute("select sum(amount) from fact where period=? and metric=?",(p,m)).fetchone()[0] for p,m in lookup}
assert all(abs(sql[k]-x)<1e-8 for k,x in lookup.items())
