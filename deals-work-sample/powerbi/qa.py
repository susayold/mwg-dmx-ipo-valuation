#!/usr/bin/env python3
"""Read-only negative cases for DMX source and accounting boundaries."""
import argparse,base64,gzip,json,re
from pathlib import Path
from unittest.mock import patch
from build import build
a=argparse.ArgumentParser(); a.add_argument("--repo",type=Path,default=Path(__file__).resolve().parents[2])
repo=a.parse_args().repo.resolve()
_,v=build(repo)
for k,n in {"9M_CFO_change_vnd":-3481948948117,"9M_WC_swing_vnd":-6393805160408,"same_lines_change_vnd":6774043032823,"issuer_headline_change_vnd":-6541036967177,"basis_difference_vnd":13315080000000}.items(): assert v[k]==n
orig=Path.read_text
PAT=r'(<script id="data" type="application/octet-stream">)([^<]+)(</script>)'
def with_packet(s,change):
    def sub(m):
        j=json.loads(gzip.decompress(base64.b64decode(m[2].strip())))
        change(j)
        return m[1]+base64.b64encode(gzip.compress(json.dumps(j).encode())).decode()+m[3]
    return re.sub(PAT,sub,s)
def change_cell(j,sheet,cell,value):
    [s]=[s for s in j["sheets"] if s["name"]==sheet]
    for _row,cs in s["rows"]:
        for c in cs:
            if c[0]==cell:c[1]=value;return
    raise AssertionError(cell)
def reject_sources(mutations,error):
    targets={repo/"deals-work-sample/web"/file: mutation for file,mutation in mutations.items()}
    def inject(self,*a,**kw):
        s=orig(self,*a,**kw)
        mutation=targets.get(self.resolve())
        return mutation(s) if mutation is not None else s
    with patch.object(Path,"read_text",inject):
        try:build(repo)
        except ValueError as e:
            if error not in str(e):raise
        else: raise AssertionError(error)
def reject(file,mutation,error):
    reject_sources({file:mutation},error)
w="dmx-workbook.html";l="dmx-ipo-liquidity.html"
reject(w,lambda s:with_packet(s,lambda j:j.__setitem__("file","DMX_Treasury_Stress.xlsx")),"Wrong source workbook")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Cash Conversion","C8","Q3 2026")),"Invalid reporting basis")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Checks","D24","CLOSED")),"Diligence status drift")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","C31","1,465,062,854,647")),"failed exact VND")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","C21","22,380,763,555,102")),"Note 5 fails")
reject(l,lambda s:s.replace("sepInvest:32769906535577","sepInvest:32769906535578"),"September does not tie")
reject(l,lambda s:s.replace("juneEscrow:","juneCash:"),"Invalid liquidity amounts")
# Exact opposite VND 1bn input drift leaves *both* totals and every generated
# Power BI byte identical in the old builder. Test the individual filed lines.
reject(l,lambda s:s.replace("juneCash:3541409737059,juneInvest:27813466977288",
                            "juneCash:3542409737059,juneInvest:27812466977288"),"Reviewed June code 110")
reject(l,lambda s:s.replace("juneInvest:27813466977288","juneInvest:27813466977289"),"Reviewed June code 120")
reject(l,lambda s:s.replace("juneEscrow:13315080000000","juneEscrow:13315080000001"),"Reviewed June code 165")
# End totals can still tie when driver rows are changed in opposite directions.
def offset_cash_drivers(j):
    change_cell(j,"Sources","C41","(7,757,022,425,953)")
    change_cell(j,"Sources","C42","4,062,601,350,266")
reject(w,lambda s:with_packet(s,offset_cash_drivers),"Sources!C41 does not match original XLSX signed VND")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","B42","Payables cash effect (CFS 110)")),"Statutory code mismatch: 11")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","F42","BS-L")),"Statutory source role mismatch: 11")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","G42","Standalone Q3 trade payable balance")),"Sources!G42 does not match original XLSX source metadata")
# Offsetting Note 5 category changes preserve the subtotal and liquidity comparisons.
def offset_note5(j):
    change_cell(j,"Sources","C22","8,663,706,446,700")
    change_cell(j,"Sources","C23","1,245,805,098,161")
reject(w,lambda s:with_packet(s,offset_note5),"Note 5 feed Sources!C22 does not match original XLSX signed VND")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","F22","BS-A")),"Note 5 feed Sources!F22 does not match original XLSX source metadata")
# The two published structures can repeat the same wrong September cash value.
reject_sources({w:lambda s:with_packet(s,lambda j:change_cell(j,"Sources","C19","5,859,013,211,593")),
                l:lambda s:s.replace("sepCash:5359013211593","sepCash:5859013211593")},
               "September liquidity feed Sources!C19 does not match original XLSX signed VND")
reject(w,lambda s:with_packet(s,lambda j:change_cell(j,"Sources","B20","Net cash placed in loans and deposits (CFS 23)")),
       "September liquidity feed Sources!B20 does not match original XLSX source metadata")
print("PASS: 1 exact positive + 18 source mutations; no model, workpaper or website changes")

