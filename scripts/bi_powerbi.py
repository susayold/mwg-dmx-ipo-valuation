#!/usr/bin/env python3
"""Build native-format PBIP/TMSL/PBIR source. Windows Desktop runtime validation is pending."""
import base64, hashlib, shutil, zipfile
from bi_data import *
def build_powerbi():
    project=ROOT/"_bi_project";shutil.rmtree(project,ignore_errors=True);project.mkdir()
    S="https://developer.microsoft.com/json-schemas/fabric/"
    def j(p,o):write_json(project/p,o)
    j("DMX.pbip",{"$schema":S+"pbip/pbipProperties/1.0.0/schema.json","version":"1.0","artifacts":[{"report":{"path":"DMX.Report"}}],"settings":{"enableAutoRecovery":True}})
    j("DMX.SemanticModel/definition.pbism",{"$schema":S+"item/semanticModel/definitionProperties/1.0.0/schema.json","version":"1.0","settings":{}})
    j("DMX.Report/definition.pbir",{"$schema":S+"item/report/definitionProperties/2.0.0/schema.json","version":"4.0","datasetReference":{"byPath":{"path":"../DMX.SemanticModel"}}})
    j("DMX.Report/definition/version.json",{"$schema":S+"item/report/definition/versionMetadata/1.0.0/schema.json","version":"2.0.0"})
    j("DMX.Report/definition/report.json",{"$schema":S+"item/report/definition/report/3.0.0/schema.json","themeCollection":{},"reportSource":"Default"})
    mt=[]
    for name,rows in tables.items():
        payload=csv_text(rows);p=project/"data"/(name+".csv");p.parent.mkdir(exist_ok=True);p.write_text(payload,encoding="utf-8")
        def typ(k):return "int64" if isinstance(rows[0][k],int) else "double" if isinstance(rows[0][k],float) else "string"
        cs=[{"name":k,"dataType":typ(k),"sourceColumn":k,"summarizeBy":"none"} for k in rows[0]]
        if name=="DimPeriod":cs[0]["sortByColumn"]="SortOrder"
        types=", ".join('{"'+k+'", '+{"int64":"Int64.Type","double":"type number","string":"type text"}[typ(k)]+'}' for k in rows[0]);enc=base64.b64encode(payload.encode()).decode()
        expr=["let",'    Source = Csv.Document(Binary.FromText("'+enc+'", BinaryEncoding.Base64), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),',"    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),",'    Typed = Table.TransformColumnTypes(Headers, {'+types+'}, "en-US")',"in","    Typed"]
        mt.append({"name":name,"columns":cs,"partitions":[{"name":name,"mode":"import","source":{"type":"m","expression":expr}}]})
    measures=[]
    def add(name,expression,fmt="#,##0.00",folder="Financial"):
        measures.append({"name":name,"expression":expression,"formatString":fmt,"displayFolder":folder})
    for name,m in [("Revenue","revenue"),("Gross profit","gross_profit"),("NPAT","net_income"),("Operating profit","operating_profit"),("CFO","operating_cash_flow"),("CFI","investing_cash_flow"),("CFF","financing_cash_flow"),("Assets","total_assets"),("Liabilities","total_liabilities"),("Equity","total_equity"),("Debt","total_debt"),("Cash","cash"),("Inventory","inventory"),("Current assets","current_assets"),("Current liabilities","current_liabilities"),("CapEx","capex")]:
        add(name,'IF(HASONEVALUE(DimPeriod[Period]), CALCULATE(SUM(FactFinancial[ValueBn]), REMOVEFILTERS(DimMetric), DimMetric[MetricKey]="'+m+'"))')
    add("Reported amount","IF(HASONEVALUE(DimPeriod[Period]) && HASONEVALUE(DimMetric[MetricKey]), SUM(FactFinancial[ValueBn]))")
    for name,x,y in [("Gross margin","Gross profit","Revenue"),("Net margin","NPAT","Revenue"),("Operating margin","Operating profit","Revenue"),("CFO to NPAT","CFO","NPAT"),("Current ratio","Current assets","Current liabilities"),("Debt to equity","Debt","Equity")]:
        add(name,"DIVIDE(["+x+"],["+y+"])", "0.0%" if "margin" in name or name=="CFO to NPAT" else '0.00"x"')
    add("Revenue YoY",'VAR PriorPeriodKey = SELECTEDVALUE(DimPeriod[PriorPeriod]) VAR Prev = CALCULATE([Revenue],REMOVEFILTERS(DimPeriod),DimPeriod[Period]=PriorPeriodKey) RETURN IF(NOT ISBLANK([Revenue]) && NOT ISBLANK(Prev),DIVIDE([Revenue],Prev)-1)',"0.0%")
    for n in ["DIO","DSO","DPO","CCC","ProvisionRatio"]:
        add(n,"IF(HASONEVALUE(DimPeriod[Period]),MAX(FactWorkingCapital["+n+"]))","0.0%" if n=="ProvisionRatio" else "0.0")
    add("Passed checks",'COALESCE(CALCULATE(COUNTROWS(FactChecks),FactChecks[Status]="PASS"),0)',"0","Controls")
    add("Failed checks",'COALESCE(CALCULATE(COUNTROWS(FactChecks),FactChecks[Status]="FAIL"),0)',"0","Controls")
    add("Balance difference","IF(NOT ISBLANK([Assets]) && NOT ISBLANK([Liabilities]) && NOT ISBLANK([Equity]),[Assets]-[Liabilities]-[Equity])","#,##0.000000","Controls")
    add("Fact count","COUNTROWS(FactFinancial)","0","Controls")
    add("DMX scenario equity","IF(HASONEVALUE(Scenario[Scenario]),SUMX(Scenario,Scenario[NPAT]*Scenario[PE]))")
    add("MWG scenario equity","IF(HASONEVALUE(Scenario[Scenario]),SUMX(Scenario,Scenario[NPAT]*Scenario[PE]*Scenario[Ownership]+Scenario[Stub]+Scenario[Adjustment]))")
    next(t for t in mt if t["name"]=="FactFinancial")["measures"]=measures
    rels=[{"name":f+"_"+c,"fromTable":f,"fromColumn":c,"toTable":d,"toColumn":c,"crossFilteringBehavior":"oneDirection"} for f,c,d in [("FactFinancial","Period","DimPeriod"),("FactFinancial","MetricKey","DimMetric"),("FactFinancial","SourceID","DimSource"),("FactChecks","Period","DimPeriod"),("FactWorkingCapital","Period","DimPeriod"),("FactBridge","Period","DimPeriod")]]
    j("DMX.SemanticModel/model.bim",{"name":"DMX","compatibilityLevel":1601,"model":{"culture":"en-US","defaultPowerBIDataSourceVersion":"powerBI_V3","tables":mt,"relationships":rels}})
    (project/"DAX_measures.dax").write_text("\n\n".join(x["name"]+" = "+x["expression"] for x in measures),encoding="utf-8")
    def proj(t,c,m=False):return {"field":{"Measure" if m else "Column":{"Expression":{"SourceRef":{"Entity":t}},"Property":c}},"queryRef":t+"."+c,"nativeQueryRef":c}
    def M(c):return proj("FactFinancial",c,True)
    def C(t,c):return proj(t,c)
    def chart(*ms,kind="clusteredColumnChart",cat=None):return (kind,{"Category":[cat or C("DimPeriod","Period")],"Y":[M(m) for m in ms]})
    def slicer(t,c):return ("slicer",{"Values":[C(t,c)]})
    def table(*ps):return ("tableEx",{"Values":list(ps)})
    spec=[
    ("Executive overview",[slicer("DimPeriod","PeriodType"),chart("Revenue"),chart("NPAT","CFO"),chart("Gross margin","Net margin",kind="lineChart")]),
    ("Income Statement",[slicer("DimPeriod","Period"),chart("Revenue","Gross profit"),chart("Operating margin","Net margin",kind="lineChart"),table(C("DimPeriod","Period"),C("DimMetric","Statement"),C("DimMetric","Metric"),M("Reported amount"))]),
    ("Balance Sheet",[slicer("DimPeriod","PeriodType"),chart("Assets","Liabilities","Equity"),chart("Current ratio","Debt to equity",kind="lineChart"),chart("Cash","Debt","Inventory")]),
    ("Cash Flow",[slicer("DimPeriod","Period"),chart("CFO","CFI","CFF"),chart("CFO to NPAT",kind="lineChart"),table(C("DimPeriod","Period"),C("FactBridge","Bridge"),C("FactBridge","Step"),C("FactBridge","Component"),C("FactBridge","ValueBn"))]),
    ("Working Capital",[slicer("DimPeriod","PeriodType"),chart("DIO","DSO","DPO","CCC",kind="lineChart"),chart("ProvisionRatio",kind="lineChart"),table(C("DimPeriod","Period"),M("DIO"),M("DSO"),M("DPO"),M("CCC"))]),
    ("Reconciliation",[slicer("DimPeriod","Period"),chart("Passed checks","Failed checks"),table(C("DimPeriod","Period"),M("Balance difference"),M("Fact count")),table(C("FactChecks","Period"),C("FactChecks","Check"),C("FactChecks","Status"),C("FactChecks","DifferenceBn"))]),
    ("IPO & Valuation",[slicer("Scenario","Scenario"),chart("DMX scenario equity","MWG scenario equity",cat=C("Scenario","Scenario")),table(C("Scenario","Scenario"),C("Scenario","NPAT"),C("Scenario","PE"),C("Scenario","Ownership")),table(C("Scenario","Scenario"),C("Scenario","Stub"),C("Scenario","Adjustment"),M("MWG scenario equity"))])]
    def uid(x):return hashlib.sha1(x.encode()).hexdigest()[:20]
    ids=[];pos=[(20,20,1240,95),(20,135,600,260),(640,135,620,260),(20,415,1240,280)]
    for name,vs in spec:
        pid=uid(name);ids.append(pid);p=Path("DMX.Report/definition/pages")/pid
        j(p/"page.json",{"$schema":S+"item/report/definition/page/2.1.0/schema.json","name":pid,"displayName":name,"displayOption":"FitToPage","width":1280,"height":720})
        for i,(kind,roles) in enumerate(vs):
            vid=uid(name+str(i));x,y,ww,h=pos[i]
            j(p/"visuals"/vid/"visual.json",{"$schema":S+"item/report/definition/visualContainer/2.4.0/schema.json","name":vid,"position":{"x":x,"y":y,"width":ww,"height":h,"z":i*1000,"tabOrder":i*1000},"visual":{"visualType":kind,"query":{"queryState":{k:{"projections":v} for k,v in roles.items()}}}})
    j("DMX.Report/definition/pages/pages.json",{"$schema":S+"item/report/definition/pagesMetadata/1.0.0/schema.json","pageOrder":ids,"activePageName":ids[0]})
    fields={t["name"]:{c["name"] for c in t["columns"]}|{m["name"] for m in t.get("measures",[])} for t in mt}
    for file in project.rglob("visual.json"):
        visual=json.loads(file.read_text())
        for role in visual["visual"]["query"]["queryState"].values():
            for q in role["projections"]:
                f=next(iter(q["field"].values()));assert f["Property"] in fields[f["Expression"]["SourceRef"]["Entity"]]
    (project/"README.md").write_text("Extract all files. Open DMX.pbip in a recent Windows Power BI Desktop and Refresh. Power Query uses the bundled embedded CSV snapshot. Annual and Q1 observations are separate; choose a single period where applicable. Model structure and visual bindings are checked, but Desktop loading, M/DAX execution and native rendering are not verified. This is not a published Power BI Service report. Valuation scenarios are illustrative, not price targets.\n",encoding="utf-8")
    zpath=OUT/"DMX_PowerBI_Project.zip"
    with zipfile.ZipFile(zpath,"w",zipfile.ZIP_DEFLATED) as z:
        for p in sorted(project.rglob("*")):
            if p.is_file():z.write(p,p.relative_to(project))
    return dict(powerBIPages=len(spec),powerBIVisuals=sum(len(x) for _,x in spec),daxMeasures=len(measures),modelTables=len(mt),relationships=len(rels),nativeDesktop="PENDING"),measures
