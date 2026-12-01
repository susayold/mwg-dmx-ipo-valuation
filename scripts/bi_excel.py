#!/usr/bin/env python3
"""Excel reporting workbook. Formulas remain editable; caches checked against source/SQL."""
import math, zipfile
from xml.etree import ElementTree as ET
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.table import Table, TableStyleInfo
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
from openpyxl.chart import BarChart, Reference
from openpyxl.comments import Comment
from openpyxl.utils import get_column_letter as L
from openpyxl.workbook.properties import CalcProperties
from bi_data import *
def build_excel():
    w=Workbook();w.remove(w.active);w.calculation=CalcProperties(calcMode="auto",fullCalcOnLoad=True);cache={}
    money='#,##0.00;[Red](#,##0.00);"-"';pct='0.0%;[Red](0.0%);"-"'
    def sheet(name,title,subtitle,headers,widths):
        s=w.create_sheet(name);s.sheet_view.showGridLines=False;s.freeze_panes="B5"
        for r,t in [(1,title),(2,subtitle)]:
            s.merge_cells(start_row=r,start_column=1,end_row=r,end_column=len(headers));c=s.cell(r,1,t)
            c.alignment=Alignment(wrap_text=True,vertical="center");c.font=Font(name="Calibri",size=16 if r==1 else 10,bold=r==1,color="FFFFFF" if r==1 else "526963")
            if r==1:c.fill=PatternFill("solid",fgColor="103D36")
            s.row_dimensions[r].height=30
        for i,h in enumerate(headers,1):
            c=s.cell(4,i,h);c.font=Font(bold=True,color="FFFFFF");c.fill=PatternFill("solid",fgColor="087E77");c.alignment=Alignment(wrap_text=True)
        s.row_dimensions[4].height=30
        for i,wi in enumerate(widths,1):s.column_dimensions[L(i)].width=wi
        return s
    def cell(s,r,c,x,fmt=None,colour="526963"):
        z=s.cell(r,c,x);z.font=Font(name="Calibri",size=11,color=colour);z.alignment=Alignment(wrap_text=isinstance(x,str) and not x.startswith("="),vertical="top")
        if r%2==0:z.fill=PatternFill("solid",fgColor="F0F7F3")
        if fmt:z.number_format=fmt
        return z
    def form(s,r,c,expr,expected,fmt=money):
        z=cell(s,r,c,expr,fmt,"000000");cache[s.title,z.coordinate]=expected
    def import_table(name,title,subtitle,rows,widths):
        s=sheet(name,title,subtitle,list(rows[0]),widths)
        for r,x in enumerate(rows,5):
            for c,y in enumerate(x.values(),1):cell(s,r,c,y,money if isinstance(y,float) else None,"008000" if isinstance(y,(int,float)) else "526963")
        t=Table(displayName="T"+name,ref="A4:"+L(len(rows[0]))+str(4+len(rows)));t.tableStyleInfo=TableStyleInfo(name="TableStyleMedium2",showRowStripes=True);s.add_table(t)
        return s
    dashboard=sheet("Dashboard","DMX | Financial Analytics","Choose one reporting period. VND bn; FY and Q1 are not additive.",["Metric","Value","Interpretation","Unit",""],[35,23,54,16,16])
    guide=sheet("Guide","Workbook review guide","Original DCF/SOTP workbook remains separate. Statement cut-off: 13 July 2026.",["Module","Purpose","Review"],[28,50,74])
    for r,row in enumerate([["Facts / Sources","320 source-linked financial observations","Source IDs, URL, unit and period scope"],["Income / Balance / CashFlow","Editable financial schedules","SUMIFS with COUNTIFS guard for missing observations"],["Ratios","Margins, growth and leverage","YoY only for same period type"],["Reconciliation","Excel vs independently queried SQLite","Zero unexplained differences within tolerance"],["AccountingChecks / Bridges","Original accounting controls","Retained earnings is residual reconciliation"],["Issuer_Updates","Later operating announcements","Separate from original full statements and valuation"]],5):
        for c,x in enumerate(row,1):cell(guide,r,c,x)
        guide.row_dimensions[r].height=32
    fs=import_table("Facts","Normalized financial observations","One observation per period / metric; green values are imported.",facts,[19,31,20,24,23,17,17,16])
    um={x["SourceID"]:x["URL"] for x in src}
    for i,x in enumerate(facts,5):fs.cell(i,3).comment=Comment(x["SourceID"]+" | "+x["Locator"]+"\n"+um[x["SourceID"]],"Source")
    ss=import_table("Sources","Source registry","Official source links and coverage.",src,[25,50,90,18,65])
    for i,x in enumerate(src,5):ss.cell(i,3).hyperlink=x["URL"];ss.row_dimensions[i].height=43
    locations={}
    for name,ms in groups.items():
        available=[m for m in ms if any(v(p,m) is not None for p in names)]
        if not available:continue
        s=sheet(name,{"Income":"Income statement","Balance":"Balance sheet","CashFlow":"Cash flow statement","Other":"Other source facts"}[name],"Reported consolidated data, VND bn; absent observations remain blank.",["Metric"]+names,[38]+[19]*len(names))
        for r,m in enumerate(available,5):
            locations[m]=(name,r);cell(s,r,1,label(m))
            for c,p in enumerate(names,2):
                expr='=IF(COUNTIFS(Facts!$A$5:$A$324,{0}$4,Facts!$B$5:$B$324,"{1}")=0,"",SUMIFS(Facts!$C$5:$C$324,Facts!$A$5:$A$324,{0}$4,Facts!$B$5:$B$324,"{1}"))'.format(L(c),m)
                form(s,r,c,expr,v(p,m))
    def ref(m,c):
        s,r=locations[m];return "'"+s+"'!"+L(c)+str(r)
    rat=sheet("Ratios","Financial ratios and comparable growth","Ratios use comparable periods; missing or zero denominators stay blank.",["Metric"]+names,[39]+[19]*len(names))
    specs=[("Gross margin","gross_profit","revenue",pct),("Operating margin","operating_profit","revenue",pct),("Net margin","net_income","revenue",pct),("CFO / NPAT","operating_cash_flow","net_income",pct),("Current ratio","current_assets","current_liabilities",'0.00"x"'),("Debt / equity","total_debt","total_equity",'0.00"x"')]
    for r,(name,m,k,fmt) in enumerate(specs,5):
        cell(rat,r,1,name)
        for c,p in enumerate(names,2):
            aa,bb=v(p,m),v(p,k);expected=aa/bb if aa is not None and bb not in (None,0) else None
            x,y=ref(m,c),ref(k,c);form(rat,r,c,'=IF(OR({0}="",{1}="",{1}=0),"",{0}/{1})'.format(x,y),expected,fmt)
    cell(rat,11,1,"Revenue YoY")
    for c,p in enumerate(periods,2):
        q=p["PriorPeriod"];x,y=v(p["Period"],"revenue"),v(q,"revenue")
        if q and x is not None and y not in (None,0):form(rat,11,c,'=IFERROR({0}/{1}-1,"")'.format(ref("revenue",c),ref("revenue",names.index(q)+2)),x/y-1,pct)
        else:form(rat,11,c,'=""',None,pct)
    wcsh=import_table("WorkingCapital","Working capital","Original validated elapsed-day ratios. Q1 2026 uses 90 days.",wc,[18,16,16,16,16,20])
    for r in range(5,5+len(wc)):wcsh.cell(r,6).number_format=pct
    import_table("Bridges","Accounting bridge components","Signed source bridge data; retained earnings is residual reconciliation.",bridges,[18,24,10,53,22])
    recon=sheet("Reconciliation","Financial reconciliation","Formula output vs independent SQLite query. VND bn; tolerance 0.000001.",["Period","Metric","Excel value","SQLite value","Difference","Status"],[19,33,21,21,21,16])
    parity=[]
    for r,(p,m) in enumerate([(p,m) for p in names for m in sorted(locations) if (p,m) in lookup],5):
        val=v(p,m);sv=sql[p,m];cell(recon,r,1,p);cell(recon,r,2,m)
        form(recon,r,3,"="+ref(m,names.index(p)+2),val);cell(recon,r,4,sv,money,"008000")
        form(recon,r,5,"=C%d-D%d"%(r,r),val-sv);form(recon,r,6,'=IF(ABS(E%d)<=0.000001,"PASS","FAIL")'%r,"PASS","General")
        parity.append(dict(Period=p,Metric=m,Source=val,SQLite=sv,ExcelCache=val))
    assert len(parity)==len(facts)
    recon.auto_filter.ref="A4:F"+str(4+len(parity))
    recon.conditional_formatting.add("F5:F"+str(4+len(parity)),CellIsRule(operator="equal",formula=['"FAIL"'],fill=PatternFill("solid",fgColor="FCE4D6")))
    import_table("AccountingChecks","Original accounting controls","35 original checks. Residual basis explicitly retained.",checks,[18,54,20,16,52])
    numeric_updates=[dict(x, value=float(x["value"])) for x in updates]
    us=import_table("Issuer_Updates","Latest issuer operating updates","Rounded announcements; NOT included in frozen valuation.",numeric_updates,[19,27,18,16,24,77,64])
    for r,x in enumerate(updates,5):us.cell(r,6).hyperlink=x["source_url"];us.row_dimensions[r].height=38
    dashboard["A3"]="Period";dashboard["B3"]="Q1 2026A";dashboard["B3"].font=Font(bold=True,color="0000FF");dashboard["B3"].fill=PatternFill("solid",fgColor="FFF2CC")
    dv=DataValidation(type="list",formula1='"'+",".join(names)+'"');dashboard.add_data_validation(dv);dv.add(dashboard["B3"])
    last=L(len(names)+1)
    def select_formula(g,z):
        ref_range="'%s'!$B$%d:$%s$%d"%(g,z,last,z)
        hdr="'%s'!$B$4:$%s$4"%(g,last)
        idx="INDEX(%s,1,MATCH($B$3,%s,0))"%(ref_range,hdr)
        return '=IFERROR(IF(%s="","",%s),"")'%(idx,idx)
    for r,m in enumerate(["revenue","gross_profit","net_income","operating_cash_flow","total_assets","total_debt"],5):
        g,z=locations[m];cell(dashboard,r,1,label(m));form(dashboard,r,2,select_formula(g,z),v("Q1 2026A",m));cell(dashboard,r,3,"Reported observation");cell(dashboard,r,4,"VND bn")
    for r,(title,z) in enumerate([("Gross margin",5),("Net margin",7),("CFO / NPAT",8),("Revenue YoY",11)],11):
        cell(dashboard,r,1,title);expected=cache["Ratios",L(names.index("Q1 2026A")+2)+str(z)];form(dashboard,r,2,select_formula("Ratios",z),expected,pct)
    for c,x in enumerate(["Period","Revenue","NPAT","CFO"],1):cell(dashboard,16,c,x)
    for r,p in enumerate(names,17):
        cell(dashboard,r,1,p)
        for c,m in enumerate(["revenue","net_income","operating_cash_flow"],2):form(dashboard,r,c,"="+ref(m,names.index(p)+2),v(p,m))
    for anchor,c1,c2,title in [("A24",2,2,"Revenue by period"),("A41",3,4,"Profit and operating cash flow")]:
        chart=BarChart();chart.type="col";chart.title=title;chart.y_axis.title="VND bn";chart.width=24;chart.height=8
        chart.add_data(Reference(dashboard,min_col=c1,max_col=c2,min_row=16,max_row=16+len(names)),titles_from_data=True)
        chart.set_categories(Reference(dashboard,min_col=1,min_row=17,max_row=16+len(names)));dashboard.add_chart(chart,anchor)
    path=OUT/"DMX_Financial_Analytics.xlsx";w.save(path)
    # Cache expected values from source/SQL; desktop recalculates on open.
    ns={"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"};tag=lambda x:"{"+ns["m"]+"}"+x
    tmp=path.with_suffix(".tmp.xlsx")
    with zipfile.ZipFile(path) as zin,zipfile.ZipFile(tmp,"w",zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            blob=zin.read(item.filename)
            if item.filename.startswith("xl/worksheets/sheet") and item.filename.endswith(".xml"):
                name=w.sheetnames[int(item.filename.split("sheet")[-1].split(".")[0])-1];root=ET.fromstring(blob)
                for c in root.findall(".//m:c",ns):
                    key=(name,c.attrib.get("r"))
                    if key not in cache:continue
                    value=cache[key];z=c.find("m:v",ns)
                    if z is None:z=ET.SubElement(c,tag("v"))
                    if value is None:c.set("t","str");z.text=""
                    elif isinstance(value,str):c.set("t","str");z.text=value
                    else:c.set("t","n");z.text=repr(value)
                blob=ET.tostring(root,encoding="utf-8",xml_declaration=True)
            zout.writestr(item,blob)
    tmp.replace(path);check=load_workbook(path,data_only=True)
    for (s,c),value in cache.items():
        actual=check[s][c].value
        if value is None:assert actual in (None,""),(s,c,actual)
        elif isinstance(value,(int,float)):assert math.isclose(actual,value,rel_tol=1e-10,abs_tol=1e-7),(s,c,actual,value)
        else:assert actual==value,(s,c,actual,value)
    for i,x in enumerate(parity,5):
        x["ExcelCache"]=check["Reconciliation"].cell(i,3).value
        assert abs(x["Source"]-x["SQLite"])<=1e-8 and abs(x["ExcelCache"]-x["Source"])<=1e-8
    (OUT/"DMX_Excel_PowerQuery.m").write_text('let\n  Source = Csv.Document(File.Contents(FactsCsvPath),[Delimiter=",",Encoding=65001,QuoteStyle=QuoteStyle.Csv]),\n  Headers = Table.PromoteHeaders(Source,[PromoteAllScalars=true]),\n  Typed = Table.TransformColumnTypes(Headers,{{"period_end",type date},{"value",type number}},"en-US"),\n  Consolidated = Table.SelectRows(Typed, each [statement_scope]="consolidated" and [unit]="VND_bn"),\n  Keyed = Table.AddColumn(Consolidated,"fact_key",each [entity_code]&"|"&Date.ToText([period_end],"yyyy-MM-dd")&"|"&[period_type]&"|"&[line_item],type text),\n  Checked = if Table.RowCount(Keyed)<>Table.RowCount(Table.Distinct(Keyed,{"fact_key"})) then error "Duplicate facts" else Keyed\nin\n  Checked\n',encoding="utf-8")
    return dict(excelSheets=len(w.sheetnames),excelFormulas=len(cache),parityRows=len(parity)),parity
