#!/usr/bin/env python3
"""Build and check portable DMX post-IPO native Power BI source. Standard library only."""
import argparse, base64, gzip, hashlib, json, math, re
from decimal import Decimal, InvalidOperation
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree as ET
from zipfile import ZipFile

NAME="DMX_Post_IPO_Desk_Review"
ROOT="https://developer.microsoft.com/json-schemas/fabric/"
REPORT=f"{NAME}.Report"
DEF=f"{REPORT}/definition"
MODEL=f"{NAME}.SemanticModel"
MD=f"{MODEL}/definition"
FG="#17364F"; BG="#F7FAFC"; MUTED="#486275"; EDGE="#DCE6EB"; WHITE="#FFFFFF"; HOLD="#9A3412"; OK="#117363"
INT="Int64.Type"; TXT="type text"; NUM="type number"
def schema(item, spec): return ROOT+f"item/{item}/{spec}/schema.json"
def q(x): return '"'+x.replace('"','""')+'"'
def literal(x):
    if x is None: return "null"
    if isinstance(x,str): return q(x)
    if type(x) is int: return str(x)
    if type(x) is float and math.isfinite(x): return repr(x)
    raise ValueError("Unsafe model literal")
def model_table(name,cols,rows,measures):
    s="table "+name+"\n"
    for key,t in cols:
        s+=f"\n\tcolumn '{key}'\n\t\tdataType: {'string' if t==TXT else 'int64' if t==INT else 'double'}\n\t\t"
        if t==INT: s+='formatString: #,0;(#,0);0\n\t\t'
        if t==NUM: s+='formatString: #,0.000\n\t\t'
        s+=f"summarizeBy: none\n\t\tsourceColumn: {key}\n"
    for key,(dax,number_format) in measures.items():
        s+=f"\n\tmeasure '{key}' = {dax}\n\t\tformatString: {number_format}\n"
    rowm=", ".join("{"+", ".join(map(literal,row))+"}" for row in rows)
    keys=", ".join(q(k) for k,_ in cols)
    casts=", ".join("{"+q(k)+", "+typ+"}" for k,typ in cols)
    s+=f"\n\tpartition {name} = m\n\t\tmode: import\n\t\tsource =\n\t\t\tlet\n\t\t\t    Raw = #table({{{keys}}}, {{{rowm}}}),\n\t\t\t    Typed = Table.TransformColumnTypes(Raw, {{{casts}}}, \"en-US\")\n\t\t\tin\n\t\t\t    Typed\n"
    return s

def check_native_sources(path, origin, field_scope, amount, gate):
    # Check only selected Power BI inputs against the local filed workpaper.
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    rid = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
    with ZipFile(path) as archive:
        def xml(member):
            return ET.fromstring(archive.read(member))
        sheets = xml("xl/workbook.xml").findall(ns + "sheets/" + ns + "sheet")
        sources = [s for s in sheets if s.get("name") == "Sources"]
        gate(len(sources) == 1, "Original XLSX must have one Sources worksheet")
        rels = [r for r in xml("xl/_rels/workbook.xml.rels") if r.get("Id") == sources[0].get(rid)]
        gate(len(rels) == 1 and rels[0].get("TargetMode") != "External", "Original XLSX Sources target must be internal")
        target = rels[0].get("Target", "")
        part = target.lstrip("/") if target.startswith("/") else str(PurePosixPath("xl") / target)
        native = {}
        fields = set(field_scope)
        for cell in xml(part).findall(ns + "sheetData/" + ns + "row/" + ns + "c"):
            addr = cell.get("r")
            if addr in fields:
                gate(addr not in native, f"Original XLSX Sources!{addr}: duplicate input")
                native[addr] = cell
        gate(set(native) == fields, "Original XLSX selected Power BI sources are incomplete")
        strings = ["".join(t.text or "" for t in si.iter(ns + "t"))
                   for si in xml("xl/sharedStrings.xml")] if "xl/sharedStrings.xml" in archive.namelist() else []
        for addr, cell in native.items():
            feed = field_scope[addr]
            gate(cell.find(ns + "f") is None, f"Original XLSX Sources!{addr}: expected a filed value, not a formula")
            kind, raw = cell.get("t", "n"), cell.findtext(ns + "v")
            if addr[0] in "CD":
                try:
                    value = Decimal(raw) if kind == "n" and raw is not None else None
                except InvalidOperation:
                    value = None
                gate(value is not None and value.is_finite() and value == amount(addr[0], int(addr[1:])),
                     f"{feed} Sources!{addr} does not match original XLSX signed VND")
            else:
                if kind == "s" and raw is not None and raw.isdigit() and int(raw) < len(strings):
                    raw = strings[int(raw)]
                elif kind == "inlineStr":
                    raw = "".join(t.text or "" for t in cell.iter(ns + "t"))
                elif kind != "str":
                    raw = None
                gate(raw is not None and raw == origin.get(addr),
                     f"{feed} Sources!{addr} does not match original XLSX source metadata")

def build(repo):
    case=repo/"deals-work-sample"
    viewer=case/"web/dmx-workbook.html"; liquidity=case/"web/dmx-ipo-liquidity.html"
    def gate(x,reason):
        if not x: raise ValueError(reason)
    def find(rx,s,why):
        count=len(re.findall(rx,s,re.S));gate(count==1,why);return re.search(rx,s,re.S).group(1)
    raw=find(r'<script id="data" type="application/octet-stream">([^<]+)</script>',viewer.read_text(encoding="utf-8"),"Missing or duplicated original workbook packet")
    book=json.loads(gzip.decompress(base64.b64decode(raw.strip(),validate=True)))
    filename=book["file"]
    # The report intentionally consumes only the original, recorded displayed source sheet values.
    gate(filename=="DMX_Post_IPO_Workpaper.xlsx","Wrong source workbook")
    sheets={}
    for sheet in book["sheets"]:
        name=sheet["name"]
        gate(name not in sheets,"Duplicate worksheet")
        rows=[c for _no,cs in sheet["rows"] for c in cs]
        gate(len(rows)==len({c[0] for c in rows}),name+": duplicate cell")
        sheets[name]={c[0]:c[1] for c in rows}
    origin=sheets["Sources"]; flow=sheets["Cash Conversion"]; debt=sheets["Cash and Debt"]; checks=sheets["Checks"]
    gate((flow["C8"],flow["D8"],debt["C8"])==("9M 2026","9M 2025","30 Sep 2026"),"Invalid reporting basis/cutoff")
    for code in ("D14","D18","D19"):
        gate(checks[code]=="PASS","Saved independent arithmetic check does not pass: "+code)
    for code in ("D23","D24"):
        gate(checks[code]=="OPEN","Diligence status drift: manual review required")
    def amount(col,row):
        raw=origin[col+str(row)]
        gate(origin["E"+str(row)]=="VND" and re.fullmatch(r'(?:\(?[0-9][0-9,]*\)?)',raw) is not None and (raw.startswith("(")==raw.endswith(")")),"Unexpected unit/number at Sources!"+col+str(row))
        n=int(raw.strip("()").replace(",",""))
        return -n if raw.startswith("(") else n
    bn=lambda n:n/1_000_000_000
    categories=[
        (39,"01  Before working capital","08","Cash before WC"),
        (40,"02  Receivables","09","Cash-flow WC"),
        (41,"03  Inventory","10","Cash-flow WC"),
        (42,"04  Payables","11","Cash-flow WC"),
        (43,"05  Prepayments","12","Cash-flow WC"),
        (44,"06  Cash interest paid","14","Taxes and financing cost"),
        (45,"07  Cash tax paid","15","Taxes and financing cost"),
        (31,"08  Reported operating cash","20","Statutory total"),
        (38,"09  Reported PAT","60","Statutory profit")]
    cols=[("Component",TXT),("Source code",TXT),("Basis",TXT),("9M25 VND bn",NUM),("9M26 VND bn",NUM),("Change VND bn",NUM),("Workbook source",TXT)]
    fc=[]
    for row,k,code,part in categories:
        a=amount("D",row);b=amount("C",row)
        code_name, role = ("IS", "IS-PAT") if row == 38 else ("CFS", "CF-OP")
        gate(origin["B"+str(row)].endswith(f" ({code_name} {code})"), "Statutory code mismatch: "+code)
        gate(origin.get("F"+str(row)) == role, "Statutory source role mismatch: "+code)
        fc.append((k,code,part,bn(a),bn(b),bn(b-a),f"Sources!C{row}/D{row}"))
    inc=lambda row:amount("C",row)-amount("D",row)
    wc=sum(inc(i) for i in (40,41,42,43))
    cfo=inc(31)
    gate(all(sum(amount(col,i) for i in range(39,46))==amount(col,31) for col in ("C","D")) and inc(39)+wc+inc(44)+inc(45)==cfo,"CFS cash flow failed exact VND reconciliation")
    cfg=find(r"\bconst amounts\s*=\s*\{([^}]+)\};",liquidity.read_text(encoding="utf-8"),"Missing or duplicated owned liquidity data contract")
    token=r"\s*(juneCash|juneInvest|juneEscrow|sepCash|sepInvest)\s*:\s*([0-9]+)\s*"
    pairs=[re.fullmatch(token,s) for s in cfg.strip().split(",")]
    gate(len(pairs)==5 and all(pairs),"Wrong basis keys, values or units")
    amount_by_basis={m[1]:int(m[2]) for m in pairs}
    gate(len(amount_by_basis)==5 and all(n>0 for n in amount_by_basis.values()),"Invalid liquidity amounts")
    # Independent raw-VND anchors: reviewed consolidated 30 June 2026, PDF p. 8
    # closing column, codes 110/120/165; p. 27 Note 4.2 confirms restricted escrow.
    # Do not accept offsetting substitutions simply because the two aggregate bars tie.
    june_filed={"juneCash": (110, 3_541_409_737_059),
                "juneInvest": (120, 27_813_466_977_288),
                "juneEscrow": (165, 13_315_080_000_000)}
    for key,(code,filed_vnd) in june_filed.items():
        web_vnd=amount_by_basis[key]
        gate(web_vnd==filed_vnd,
             f"Reviewed June code {code} does not tie: web {web_vnd:,} VND vs filed {filed_vnd:,} VND")
    gate(amount_by_basis["sepCash"]==amount("C",19) and amount_by_basis["sepInvest"]==amount("C",20),"Public web September does not tie to the workpaper")
    n26=amount_by_basis["sepCash"]+amount_by_basis["sepInvest"]; same=amount_by_basis["juneCash"]+amount_by_basis["juneInvest"]; headline=same+amount_by_basis["juneEscrow"]
    gate((n26-same)-(n26-headline)==amount_by_basis["juneEscrow"],"Escrow bridge fails")
    lc=[("Comparison",TXT),("30 June VND bn",NUM),("30 September VND bn",NUM),("Change VND bn",NUM),("June escrow included VND bn",NUM),("Evidence and constraint",TXT)]
    liquidity_rows=[("A | Same reported asset lines",bn(same),bn(n26),bn(n26-same),0.0,"June and September BS 110 + 120. Not unrestricted cash."),
                    ("B | Reconstructed issuer headline",bn(headline),bn(n26),bn(n26-headline),bn(amount_by_basis["juneEscrow"]),"June adds restricted IPO escrow (165), September does not. Not an IPO use bridge.")]
    invcols=[("September Note 5",TXT),("30 September VND bn",NUM),("Workbook source",TXT),("Diligence note",TXT)]
    invrows=[]
    for row,label,note in [(21,"Time deposits","Check availability, pledge and withdrawal conditions"),(22,"Bonds","Check issuer, marketability and maturities"),(23,"Loans / deposits","Check collection calendar and counterparties"),(24,"INFY contracts","Separate from cash and ordinary time deposits")]:
        invrows.append((label,bn(amount("C",row)),f"Sources!C{row}",note))
    gate(sum(amount("C",i) for i in range(21,25))==amount("C",20),"Note 5 fails to match the same-cutoff short-term investment total")
    fields = {col + str(row): "Cash feed" for row, *_ in categories for col in "BCDEFG"}
    # The Note 5 report consumes the September amounts, not the opening column.
    fields.update({col + str(row): "Note 5 feed" for row in range(21,25) for col in "BCEFG"})
    # September liquidity uses reported BS 110/120, not financing or investing cash flows.
    fields.update({col + "19": "September liquidity feed" for col in "BCEFG"})
    # The BS 120 amount already follows from the four individually validated Note 5 values.
    fields.update({col + "20": "September liquidity feed" for col in "BEFG"})
    check_native_sources(case/"DMX_Post_IPO_Workpaper.xlsx", origin, fields, amount, gate)
    m="#,0.000;(#,0.000);0.000"
    p="0.0%;(0.0%);0.0%"
    cash_measures={
      "CFO change":('CALCULATE ( SELECTEDVALUE ( Cash[Change VND bn] ), Cash[Source code] = "20" )',m),
      "WC swing":('CALCULATE ( SUM ( Cash[Change VND bn] ), Cash[Basis] = "Cash-flow WC" )',m),
      "9M26 CFO to PAT":('DIVIDE ( CALCULATE ( SELECTEDVALUE ( Cash[9M26 VND bn] ), Cash[Source code] = "20" ), CALCULATE ( SELECTEDVALUE ( Cash[9M26 VND bn] ), Cash[Source code] = "60" ) )',p),
      "Cash flow driver change":('CALCULATE ( SUM ( Cash[Change VND bn] ), KEEPFILTERS ( Cash[Source code] <> "20" && Cash[Source code] <> "60" ) )',m),
    }
    liq_measures={
      "Same lines change":('CALCULATE ( SELECTEDVALUE ( Liquidity[Change VND bn] ), Liquidity[Comparison] = "A | Same reported asset lines" )',m),
      "Issuer headline change":('CALCULATE ( SELECTEDVALUE ( Liquidity[Change VND bn] ), Liquidity[Comparison] = "B | Reconstructed issuer headline" )',m),
      "Escrow basis difference":('CALCULATE ( SELECTEDVALUE ( Liquidity[June escrow included VND bn] ), Liquidity[Comparison] = "B | Reconstructed issuer headline" )',m),
      "June comparison amount":("SELECTEDVALUE ( Liquidity[30 June VND bn] )",m),
      "September comparison amount":("SELECTEDVALUE ( Liquidity[30 September VND bn] )",m),
    }
    out={}
    def js(k,v): out[k]=json.dumps(v,ensure_ascii=False,indent=2)+"\n"
    js(NAME+".pbip",{"$schema":ROOT+"pbip/pbipProperties/1.0.0/schema.json","version":"1.0","artifacts":[{"report":{"path":REPORT}}],"settings":{"enableAutoRecovery":True}})
    js(REPORT+"/definition.pbir",{"$schema":schema("report","definitionProperties/2.0.0"),"version":"4.0","datasetReference":{"byPath":{"path":"../"+MODEL}}})
    js(MODEL+"/definition.pbism",{"$schema":schema("semanticModel","definitionProperties/1.0.0"),"version":"4.2","settings":{"qnaEnabled":False}})
    out[MD+"/database.tmdl"]="database e430099c-ff4c-521e-b024-8f3b333b5b70\n\tcompatibilityLevel: 1600\n\tcompatibilityMode: powerBI\n"
    out[MD+"/model.tmdl"]='model Model\n\tculture: en-US\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tsourceQueryCulture: en-US\n\tdataAccessOptions\n\t\tlegacyRedirects\n\nannotation __PBI_TimeIntelligenceEnabled = 0\n\nannotation PBI_QueryOrder = ["Cash", "Liquidity", "Investments"]\n\nref table Cash\nref table Liquidity\nref table Investments\n'
    out[MD+"/tables/Cash.tmdl"]=model_table("Cash",cols,fc,cash_measures)
    out[MD+"/tables/Liquidity.tmdl"]=model_table("Liquidity",lc,liquidity_rows,liq_measures)
    out[MD+"/tables/Investments.tmdl"]=model_table("Investments",invcols,invrows,{})
    out[".gitignore"]="**/.pbi/\n"
    js(DEF+"/report.json",{"$schema":schema("report","definition/report/1.2.0"),"layoutOptimization":"None","themeCollection":{"baseTheme":{"name":"CY24SU10","reportVersionAtImport":"5.61","type":"SharedResources"}},"resourcePackages":[{"name":"SharedResources","type":"SharedResources","items":[{"name":"CY24SU10","path":"BaseThemes/CY24SU10.json","type":"BaseTheme"}]}]})
    js(DEF+"/version.json",{"$schema":schema("report","definition/versionMetadata/1.0.0"),"version":"2.0.0"})
    pages=("b9e9e0c53af82d628c22","07bb53818c39490fbbc2")
    js(DEF+"/pages/pages.json",{"$schema":schema("report","definition/pagesMetadata/1.0.0"),"pageOrder":list(pages),"activePageName":pages[0]})
    def lit(v): return {"expr":{"Literal":{"Value":v}}}
    def col(h): return {"solid":{"color":lit("'"+h+"'")}}
    def obj(**p): return [{"properties":p}]
    def fld(t,key,role="Column"):
        return {"field":{role:{"Expression":{"SourceRef":{"Entity":t}},"Property":key}},"queryRef":f"{t}.{key}","nativeQueryRef":key,"active":True}
    def visual(page,key,kind,box,order,title=None,query=None,objects=None,white=True):
        name=hashlib.sha256(key.encode()).hexdigest()[:20]
        x,y,w,h=box
        if min(x,y)<0 or min(w,h)<=0 or x+w>1440 or y+h>900:
            raise ValueError(f"Outside canvas: {key}")
        vv={"visualType":kind}
        vc={}
        if query: vv["query"]={"queryState":query}
        if objects: vv["objects"]=objects
        if white:
            vc={"background":obj(show=lit("true"),color=col(WHITE),transparency=lit("0D")),
                "border":obj(show=lit("true"),color=col(EDGE),radius=lit("6D"),width=lit("1D"))}
        if title: vc["title"]=obj(show=lit("true"),text=lit("'"+title.replace("'","''")+"'"),fontSize=lit("13D"),fontColor=col(FG),fontFamily=lit("'Segoe UI Semibold'"))
        if vc: vv["visualContainerObjects"]=vc
        js(f"{DEF}/pages/{page}/visuals/{name}/visual.json",{"$schema":schema("report","definition/visualContainer/2.0.0"),"name":name,"position":dict(x=x,y=y,width=w,height=h,z=order,tabOrder=order),"visual":vv})
    def tx(page,key,value,box,order,font=16,ink=FG,italic=False,white=False):
        style={"fontFamily":"Segoe UI Semibold" if font>=20 else "Segoe UI","fontSize":str(font)+"px","color":ink}
        if italic: style["fontStyle"]="italic"
        visual(page,key,"textbox",box,order,objects={"general":obj(paragraphs=[{"textRuns":[{"value":value,"textStyle":style}],"horizontalTextAlignment":"left"}])},white=white)
    table_style={"columnHeaders":obj(fontSize=lit("12D"),fontColor=col(WHITE),backColor=col(FG),wordWrap=lit("true")),
                 "values":obj(fontSize=lit("12D"),fontColor=col(FG),backColorPrimary=col(WHITE),backColorSecondary=col(BG),wordWrap=lit("true")),
                 "grid":obj(rowPadding=lit("8D"),gridHorizontal=lit("true"),gridHorizontalColor=col("#E5EDF1")),
                 "total":obj(totals=lit("false"))}
    def table(page,key,t,cols,title,box,order):
        visual(page,key,"tableEx",box,order,title,{"Values":{"projections":[fld(t,k) for k in cols]}},table_style)
    for pid,title in zip(pages,("01  Cash conversion","02  Liquidity on two bases")):
        js(f"{DEF}/pages/{pid}/page.json",{"$schema":schema("report","definition/page/1.3.0"),"name":pid,"displayName":title,"displayOption":"FitToPage","width":1440,"height":900,"objects":{"background":obj(color=col(BG),transparency=lit("0D"))}})
    def card(page,key,table,measure,title,box,order,color=FG):
        visual(page,key,"card",box,order,title,{"Values":{"projections":[fld(table,measure,"Measure")]}},{"labels":obj(color=col(color),fontSize=lit("27D"),labelDisplayUnits=lit("1D")),"categoryLabels":obj(show=lit("false"))})
    p1,p2=pages
    tx(p1,"kicker","DEALS / PUBLIC FILINGS     •     DMX CONSOLIDATED     •     9M ENDED 30 SEP 2026",(32,18,1376,31),100,15,MUTED)
    tx(p1,"title","Điện Máy Xanh | Earnings and cash conversion",(32,56,1376,54),200,35)
    tx(p1,"gate","KEEP THE REVIEW OPEN   ·   Profit rose; cash conversion weakened. No July valuation repricing.",(32,122,1376,50),300,20,HOLD,white=True)
    for i,(m,t) in enumerate(zip(("CFO change","WC swing","9M26 CFO to PAT"),("9M CFO change | VND bn","9M working-capital swing | VND bn","9M26 CFO / reported PAT"))):
        card(p1,f"cash{i}","Cash",m,t,(32+i*464,192,448,105),400+i,HOLD if i<2 else FG)
    visual(p1,"cfo_drivers","clusteredBarChart",(32,322,794,252),500,"Operating cash bridge | signed YoY component changes, VND bn",{"Category":{"projections":[fld("Cash","Component")]},"Y":{"projections":[fld("Cash","Cash flow driver change","Measure")]}},{"labels":obj(show=lit("true"),color=col(FG)),"dataPoint":obj(defaultColor=col(OK))})
    tx(p1,"why","Inventory and aggregate payables",(852,322,556,48),520,22)
    tx(p1,"cfo_action","More operating cash before working capital was more than offset by inventory cash use, less cash from payables, and higher cash interest and tax. Ask for SKU aging, sell-through and supplier settlement schedules. These are 9M signed cash effects, not balances or a standalone Q3 result.",(852,390,556,184),530,18,FG,white=True)
    table(p1,"cfs_register","Cash",[k for k,_ in cols],"Signed statement trace | subtotal and PAT rows are not incremental drivers",(32,598,1376,229),600)
    tx(p1,"footer","Source: 30 Sep signed consolidated statements, PDF pp. 9 (PAT) and 10 (operating cash flow). Reported figures are not like-for-like sales or unlevered cash flow.",(32,845,1376,40),650,14,MUTED)
    tx(p2,"kicker","DEALS / POST-IPO LIQUIDITY     •     30 JUN VS 30 SEP 2026     •     VND BN",(32,18,1376,31),100,15,MUTED)
    tx(p2,"title","Điện Máy Xanh | Which liquidity basis?",(32,56,1376,54),200,35)
    tx(p2,"gate","AVAILABILITY UNVERIFIED   ·   The headline basis changes the direction, not the past cash.",(32,122,1376,50),300,20,HOLD,white=True)
    for i,(m,t) in enumerate(zip(("Same lines change","Issuer headline change","Escrow basis difference"),("Same-line change | VND bn","Issuer-headline change | VND bn","June escrow basis difference | VND bn"))):
        card(p2,f"basis{i}","Liquidity",m,t,(32+i*464,192,448,105),400+i,OK if i==0 else HOLD if i==1 else FG)
    visual(p2,"basis_comparison","clusteredBarChart",(32,322,794,225),500,"Two mutually exclusive comparisons | VND bn",{"Category":{"projections":[fld("Liquidity","Comparison")]},"Y":{"projections":[fld("Liquidity",k,"Measure") for k in ("June comparison amount","September comparison amount")]}},{"legend":obj(show=lit("true"))})
    tx(p2,"basis_note","What the headline includes",(852,321,556,45),510,22)
    tx(p2,"basis_action","Both September figures use the same two lines. Only the reconstructed June headline includes restricted IPO escrow. Confirm deposit eligibility, lien/withdrawal constraints, minimum operating cash and bank/GL settlement timing before treating balance-sheet assets as cash available for debt.",(852,377,556,170),520,18,FG,white=True)
    table(p2,"basis_reg","Liquidity",[k for k,_ in lc],"Source scope | do not add the two bases",(32,567,1376,122),535)
    table(p2,"note5","Investments",[k for k,_ in invcols],"September Note 5 | short-term investments are not one cash bucket",(32,704,1376,122),600)
    tx(p2,"foot","Restricted escrow and related obligations are not new IPO proceeds. Adjusted net debt, post-IPO debt availability and valuation withheld.",(32,845,1376,40),650,14,MUTED)
    containers={p:[] for p in pages}
    fields={"Cash":{k:"Column" for k,_ in cols}|{k:"Measure" for k in cash_measures},"Liquidity":{k:"Column" for k,_ in lc}|{k:"Measure" for k in liq_measures},"Investments":{k:"Column" for k,_ in invcols}}
    roles={"card":{"Values"},"slicer":{"Values"},"tableEx":{"Values"},"clusteredBarChart":{"Category","Y"},"textbox":set()}
    for path,data in out.items():
        if not path.endswith((".json",".pbip",".pbir",".pbism")): continue
        doc=json.loads(data)
        if not doc["$schema"].startswith(ROOT): raise ValueError(path+": unexpected schema")
        if not path.endswith("/visual.json"): continue
        v=doc["visual"]
        bindings=v.get("query",{}).get("queryState",{})
        if set(bindings)!=roles[v["visualType"]]: raise ValueError(path+": incompatible roles")
        for binding in bindings.values():
            for projection in binding["projections"]:
                [(typ,ref)]=projection["field"].items()
                if fields[ref["Expression"]["SourceRef"]["Entity"]][ref["Property"]]!=typ: raise ValueError(path+": unresolved field")
        rect=doc["position"]
        siblings=containers[path.split("/")[3]]
        for old in siblings:
            if (max(old["x"],rect["x"])<min(old["x"]+old["width"],rect["x"]+rect["width"])
                and max(old["y"],rect["y"])<min(old["y"]+old["height"],rect["y"]+rect["height"])):
                raise ValueError(path+": overlapping visual")
        siblings.append(rect)
    if Path(json.loads(out[NAME+".pbip"])["artifacts"][0]["report"]["path"],"definition.pbir").as_posix() not in out:
        raise ValueError("PBIP report path does not resolve")
    if (Path(REPORT)/json.loads(out[REPORT+"/definition.pbir"])["datasetReference"]["byPath"]["path"]).parts[-1]!=MODEL:
        raise ValueError("PBIR semantic model path does not resolve")
    return out,{"9M_CFO_change_vnd":cfo,"9M_WC_swing_vnd":wc,"same_lines_change_vnd":n26-same,"issuer_headline_change_vnd":n26-headline,"basis_difference_vnd":amount_by_basis["juneEscrow"],"withheld":["adjusted net debt","debt availability","valuation and settlement"],"report_files":len(out),"input_sha256":{a.name:hashlib.sha256(a.read_bytes()).hexdigest() for a in (viewer,liquidity)}}

def check_project(project, out):
    for path,body in out.items():
        target=project/path
        if not target.is_file() or target.read_text(encoding="utf-8")!=body:
            raise ValueError("generated file missing or differs: "+path)
    # In PBIR a separate visual.json under definition/ is part of the report,
    # even when every generated file is present. Ignore local files outside
    # the native definition folders (for example Desktop's .pbi cache).
    for folder,suffix in ((REPORT,".json"),(MODEL,".tmdl")):
        observed={p.relative_to(project).as_posix() for p in (project/folder/"definition").rglob("*")
                  if p.is_file() and p.suffix.lower()==suffix}
        extra=sorted(observed-set(out))
        if extra:
            raise ValueError("unexpected project definition: "+", ".join(extra))

if __name__=="__main__":
    a=argparse.ArgumentParser();a.add_argument("--repo",type=Path,default=Path(__file__).resolve().parents[2]);mode=a.add_mutually_exclusive_group();mode.add_argument("--write",type=Path);mode.add_argument("--check",type=Path);args=a.parse_args()
    out,result=build(args.repo)
    if args.write:
        if args.write.exists(): a.error("--write must be a new folder")
        for path,body in out.items():
            target=args.write/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(body,encoding="utf-8",newline="\n")
    if args.check:
        try: check_project(args.check,out)
        except ValueError as e: a.error(str(e))
        result["matched_project_files"]=len(out)
    print(json.dumps(result,indent=2))

