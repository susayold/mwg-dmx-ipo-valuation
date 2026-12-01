#!/usr/bin/env python3
"""Build Financial Analytics Studio artifacts from the repository's verified snapshot."""
import hashlib
from bi_data import *
from bi_excel import build_excel
from bi_powerbi import build_powerbi
excel,parity=build_excel()
powerbi,measures=build_powerbi()
summary=dict(facts=len(facts),periods=len(periods),checks=len(checks),failedChecks=sum(x["Status"]=="FAIL" for x in checks),statementCutoff="2026-07-13",issuerUpdateThrough="2026-11-09",**excel,**powerbi)
payload=dict(summary=summary,periods=periods,facts=facts,metrics=metrics,checks=checks,wc=wc,bridges=bridges,scenarios=scenarios,sources=src,updates=updates,parity=parity,measures=measures)
(OUT/"dmx-bi-data.js").write_text("window.DMX_BI = "+json.dumps(payload,ensure_ascii=False,allow_nan=False)+";\n",encoding="utf-8")
summary["files"]={p:hashlib.sha256((OUT/p).read_bytes()).hexdigest() for p in ["DMX_Financial_Analytics.xlsx","DMX_PowerBI_Project.zip","DMX_Excel_PowerQuery.m","dmx-bi-data.js"]}
write_json(OUT/"dmx-bi-manifest.json",summary)
print(json.dumps(summary,indent=2))
