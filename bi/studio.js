(()=>{"use strict";
const d=window.DMX_BI,a=window.DMX_THREE_STATEMENT_ANALYSIS,$=s=>document.querySelector(s);
if(!d||!a){$("#content").textContent="Financial reports are temporarily unavailable. Please reload the application.";return;}
const root=document.body.dataset.root||"";
const pages=[
 ["executive","Overview","Performance overview","M3 3h7v7H3z M14 3h7v4h-7z M14 11h7v10h-7z M3 14h7v7H3z"],
 ["income","Income statement","Revenue, expenses and earnings","M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h5"],
 ["balance","Balance sheet","Assets, liabilities and equity","M12 3v18 M4 21h16 M3 8h18 M5 8l-3 7h6z M19 8l-3 7h6z"],
 ["cash","Cash flow","Cash generation and movement","M3 7h17l-4-4 M20 7l-4 4 M21 17H4l4-4 M4 17l4 4"],
 ["wc","Working capital","Inventory, collections and payment cycle","M20 7A9 9 0 0 0 4 5L2 9 M2 4v5h5 M4 17a9 9 0 0 0 16 2l2-4 M22 20v-5h-5"],
 ["ratios","Financial ratios","Profitability, leverage and earnings quality","M4 19V5 M4 19h17 M7 15l4-5 4 3 5-7"],
 ["reconciliation","Reconciliation","Accounting checks and financial differences","M4 3h16v18H4z M7 7l2 2 4-4 M7 14l2 2 4-4 M15 8h2 M15 15h2"],
 ["forecast","Operating outlook","Company guidance and latest operating results","M3 18h18 M5 15l5-5 4 3 6-8 M15 5h5v5"],
 ["ipo","IPO analysis","Offering, proceeds and capital structure","M4 21h16 M6 17V8h3v9 M11 17V3h3v14 M16 17V6h3v11"],
 ["valuation","Valuation","Interactive SOTP and discounted cash flow","M3 6h18 M3 18h18 M8 3v6 M16 15v6 M8 6h.01 M16 18h.01"],
 ["reports","Reports & exports","Download ready-to-use financial reports","M6 3h8l4 4v14H6z M14 3v5h5 M12 10v7 M9 14l3 3 3-3"]
];
const groups={executive:"Overview",income:"Financial analysis",reconciliation:"Controls",forecast:"Planning & valuation",reports:"Reports"};
const aliases={top:"executive",case:"executive",financials:"income",bridges:"cash","working-capital":"wc",quality:"ratios",evidence:"reconciliation",methodology:"reports",sources:"reports",powerbi:"executive",excel:"reports",pipeline:"executive",conclusions:"ratios",dashboard:"executive"};
const periodPages=new Set(["executive","income","balance","cash","wc","ratios","reconciliation"]);
const values=new Map(d.facts.map(x=>[x.Period+"|"+x.MetricKey,x.ValueBn]));
const periods=d.periods.map(x=>({...x}));
const state={page:"executive",period:periods.some(x=>x.Period==="Q1 2026A")?"Q1 2026A":periods[periods.length-1].Period,checkFilter:"all",mode:"sotp",sotpName:"Base",dcfName:"Base"};
const scenarioMap=Object.fromEntries(d.scenarios.map(x=>[x.Scenario,{npat:x.NPAT,pe:x.PE,stub:x.Stub,adjustments:x.Adjustment}]));
state.sotp={...scenarioMap.Base};
const dcfCases={Bear:{growth:-3,margin:7,step:.1,tax:20,da:1,capex:1.2,nwc:4,wacc:13,terminal:3,era:1000,lease:0,claims:0},Base:{growth:0,margin:8,step:.2,tax:20,da:1,capex:1,nwc:3,wacc:12,terminal:4,era:1500,lease:0,claims:0},Bull:{growth:2,margin:8.8,step:.25,tax:20,da:1,capex:.9,nwc:2,wacc:11,terminal:4.5,era:2000,lease:0,claims:0}};
state.dcf={...dcfCases.Base};
const outlook=[{y:2025,r:107000,p:6075,g:17.1},{y:2026,r:122500,p:7350,g:17.5},{y:2027,r:135000,p:8500,g:17.8},{y:2028,r:149000,p:9800,g:18},{y:2029,r:164000,p:11300,g:18.3},{y:2030,r:182000,p:13000,g:18.4}];
const e=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const valid=x=>typeof x==="number"&&Number.isFinite(x);
const num=(x,k=1)=>valid(x)?x.toLocaleString("en-US",{minimumFractionDigits:k,maximumFractionDigits:k}):"N/D";
const pct=(x,k=1)=>valid(x)?num(x*100,k)+"%":"N/D";
const signed=(x,k=1)=>valid(x)?(x>0?"+":"")+num(x,k):"N/D";
const deltaPct=(x,k=1)=>valid(x)?signed(x*100,k)+"%":"N/D";
const ratio=(x,y)=>valid(x)&&valid(y)&&y!==0?x/y:null;
const diff=(x,y)=>valid(x)&&valid(y)?x-y:null;
const grow=(x,y)=>valid(x)&&valid(y)&&y>0?x/y-1:null;
const V=(p,k)=>{const x=values.get(p+"|"+k);return valid(x)?x:null};
const F=k=>V(state.period,k);
const P=()=>periods.find(x=>x.Period===state.period);
const prev=()=>P()?.PriorPeriod||"";
const prior=k=>V(prev(),k);
const basisPeriods=()=>periods.filter(p=>p.PeriodType===P()?.PeriodType);
const periodLabel=p=>String(p).replace(/A$/,"");
const clean=x=>String(x).replaceAll("_"," ").replace(/^./,m=>m.toUpperCase());
const delta=k=>grow(F(k),prior(k));
const sum=(...ns)=>ns.every(valid)?ns.reduce((v,x)=>v+x,0):null;
const periodType=()=>P()?.PeriodType==="FY"?"Annual":"First quarter";
const wc=()=>d.wc.find(x=>x.Period===state.period);
const rawStatement=()=>a.statements.find(x=>x.period===state.period);
const labels=Object.fromEntries(d.metrics.map(x=>[x.MetricKey,x.Metric]));
const label=k=>labels[k]||clean(k);
const colors=["#138578","#7899b7","#cf9b4d","#a17ab1"];
function K(t,val,unit="",note="",change=null){
 return '<article class="kpi"><div class="kpi-label">'+e(t)+'</div><strong class="kpi-value" data-kpi="'+e(t)+'">'+e(val)+'</strong><div class="kpi-unit">'+e(unit)+'</div><div class="kpi-note">'+(valid(change)?'<span class="'+(change>=0?"delta-pos":"delta-neg")+'">'+e(deltaPct(change))+' vs prior · </span>':"")+e(note)+'</div></article>';
}
const KP=ks=>'<div class="kpis">'+ks.join("")+'</div>';
const amountK=(title,k,note="",change=false)=>K(title,num(F(k)),"VND bn",note,change?delta(k):null);
const pK=(title,x,note="")=>K(title,pct(x),"",note);
function panel(title,body,sub=""){
 return '<section class="panel" data-section="'+e(title)+'"><div class="panel-head"><div><h2>'+e(title)+'</h2>'+(sub?'<div class="panel-sub">'+e(sub)+'</div>':"")+'</div></div>'+body+'</section>';
}
function callout(t,x){return '<div class="callout"><strong>'+e(t)+'</strong>'+e(x)+'</div>'}
function insights(title,items){return '<section class="insights" data-section="'+e(title)+'"><h2>'+e(title)+'</h2><div class="insight-grid">'+items.map(([h,k,b])=>'<article class="insight"><strong>'+e(h)+'</strong>'+(k?'<span class="key">'+e(k)+'</span>':"")+'<p>'+e(b)+'</p></article>').join("")+'</div></section>'}
function table(headers,rows,options={}){
 const cols=options.numeric||[],total=options.total||[],fmt=options.fmt||{};
 return '<div class="table-scroll"><table class="report-table"><thead><tr>'+headers.map((x,i)=>'<th scope="col" class="'+(cols.includes(i)?"num":"")+'">'+e(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map((row,j)=>'<tr'+(total.includes(j)?' class="total"':"")+'>'+row.map((x,i)=>{
  const cls=[cols.includes(i)?"num":"",x==null?"missing":"",x==="PASS"?"status":x==="FAIL"?"status fail":"",options.highlight===i?"highlight":""].filter(Boolean).join(" ");
  return '<td class="'+cls+'" data-export="'+e(x??"")+'">'+e(x==null?"N/D":valid(x)?(fmt[i]?fmt[i](x):num(x,2)):x)+'</td>'
 }).join("")+'</tr>').join("")+(rows.length?"":'<tr><td colspan="'+headers.length+'" class="empty">No observations are available for this selection.</td></tr>')+'</tbody></table></div>';
}
function searchable(headers,rows,options={}){
 return '<div class="table-tools"><label class="field"><span class="filter-label">Find a line item</span><input id="table-search" type="search" placeholder="Search report…" autocomplete="off"></label><span id="row-count" class="note">'+rows.length+' line items</span></div>'+table(headers,rows,options);
}
function chart(title,categories,series,unit="VND bn",dec=0){
 const points=series.flatMap(s=>s.data).filter(valid);if(!points.length)return '<div class="chart-empty">No comparable observations.</div>';
 let min=Math.min(0,...points),max=Math.max(0,...points);if(min===max)max=min+1;
 const span=max-min; min=min<0?min-span*.09:0;max=max>0?max+span*.13:0;
 const w=600,h=246,l=64,r=15,t=17,b=46,pw=w-l-r,ph=h-t-b,gy=x=>t+(max-x)/(max-min)*ph,zero=gy(0),gw=pw/Math.max(categories.length,1);
 const bw=Math.min(50,gw*.72/series.length);let svg='<svg class="chart" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+e(title)+'" data-chart-title="'+e(title)+'" data-chart-rows="'+e(JSON.stringify([["Period",...series.map(s=>s.name)],...categories.map((c,i)=>[c,...series.map(s=>s.data[i]??null)])]))+'">';
 for(let i=0;i<=4;i++){let y=t+ph*i/4,val=max-(max-min)*i/4;svg+='<line x1="'+l+'" x2="'+(w-r)+'" y1="'+y+'" y2="'+y+'" stroke="#e2e9e9"/><text x="'+(l-8)+'" y="'+(y+4)+'" text-anchor="end">'+e(num(val,dec))+'</text>'}
 svg+='<line x1="'+l+'" x2="'+(w-r)+'" y1="'+zero+'" y2="'+zero+'" stroke="#a0b6b7"/>';
 categories.forEach((c,i)=>{let center=l+gw*(i+.5);series.forEach((s,j)=>{let val=s.data[i];if(!valid(val))return;let x=center+(j-(series.length-1)/2)*bw-bw/2+1,y=Math.min(zero,gy(val)),bh=Math.max(1,Math.abs(gy(val)-zero));svg+='<rect x="'+x+'" y="'+y+'" width="'+Math.max(2,bw-3)+'" height="'+bh+'" rx="2" fill="'+(s.color||colors[j%colors.length])+'"><title>'+e(c+" · "+s.name+": "+num(val,dec)+" "+unit)+'</title></rect>'+(series.length===1?'<text class="val" x="'+(x+(bw-3)/2)+'" y="'+(val>=0?Math.max(12,y-5):Math.min(h-b+14,y+bh+13))+'" text-anchor="middle">'+e(num(val,dec))+'</text>':"")});svg+='<text x="'+center+'" y="'+(h-24)+'" text-anchor="middle">'+e(periodLabel(c))+'</text>'});
 return '<div class="chart-scroll">'+svg+'</svg></div><div class="legend">'+series.map((s,i)=>'<span><i style="background:'+(s.color||colors[i%colors.length])+'"></i>'+e(s.name)+'</span>').join("")+'<span>'+e(unit)+'</span></div>';
}
const trend=(title,items,unit="VND bn",dec=0)=>chart(title,basisPeriods().map(p=>p.Period),items.map(x=>({name:x[0],data:basisPeriods().map(p=>typeof x[1]==="function"?x[1](p.Period):V(p.Period,x[1]))})),unit,dec);
function barList(rows,dec=1){
 const max=Math.max(1,...rows.map(x=>Math.abs(x[1]??0)));
 return '<div class="bars" data-chart-title="Financial breakdown" data-chart-rows="'+e(JSON.stringify([["Metric","Value"],...rows]))+'">'+rows.map(([l,v])=>'<div class="bar-row"><span>'+e(l)+'</span><div class="bar-track"><div class="bar-fill '+(v<0?"neg":"")+'" style="width:'+(valid(v)?Math.abs(v)/max*100:0)+'%"></div></div><b>'+e(num(v,dec))+'</b></div>').join("")+'</div>';
}
const sortMetrics={
 Income:"revenue cogs gross_profit selling_expense general_admin_expense operating_profit financial_income financial_expense interest_expense share_of_jv_profit other_income other_expense other_profit pretax_income current_tax_expense deferred_tax_expense tax_expense net_income net_income_parent".split(" "),
 Balance:"cash short_term_investments current_receivables receivables inventory_gross inventory_provision inventory current_assets fixed_assets jv_investment long_term_deposits total_assets payables short_term_debt current_liabilities long_term_debt total_debt total_liabilities share_capital retained_earnings other_owner_equity total_equity".split(" "),
 CashFlow:"net_income depreciation_amortization provisions fx_revaluation_adjustment investing_profit_adjustment interest_expense_adjustment operating_profit_before_working_capital change_receivables change_inventory change_payables change_prepaids interest_paid tax_paid operating_cash_flow capex asset_disposal_proceeds term_deposit_placements term_deposit_collections investments_in_other_entities interest_received investing_cash_flow debt_drawdown debt_repayment dividends_paid financing_cash_flow net_change_cash opening_cash fx_cash_effect ending_cash".split(" ")
};
function statementRows(group,vertical=false){
 const original=d.metrics.filter(x=>x.Statement===group).map(x=>x.MetricKey);
 const keys=[...new Set([...sortMetrics[group].filter(k=>original.includes(k)),...original])];
 const isIncome=group==="Income";
 return keys.map(k=>{const val=F(k),p=prior(k),difference=diff(val,p);return [label(k),val,p,difference,valid(grow(val,p))?deltaPct(grow(val,p)):"N/D",...(vertical?[pct(ratio(val,F("revenue")))]:[])]});
}
function statementPanel(group,title,vertical=false){
 const rows=statementRows(group,vertical);
 const totals=rows.flatMap((r,i)=>/^(Net profit after tax|Revenue|Gross profit|Operating profit|Total assets|Total liabilities|Total equity|Operating cash flow|Investing cash flow|Financing cash flow|Ending cash)$/i.test(r[0])?[i]:[]);
 return panel(title,searchable(["Line item",periodLabel(state.period),prev()?periodLabel(prev()):"Prior comparable","Change (bn)","Change (%)",...(vertical?["% of revenue"]:[])],rows,{numeric:[1,2,3,4,5],total:totals,highlight:1}),"VND bn · signed amounts · N/D = not disclosed or not comparable");
}
function latestUpdates(){
 const rows=d.updates.filter(x=>["Q3 2026","9M 2026","10M 2026"].includes(x.period));
 return panel("Latest operating results",table(["Period","Indicator","Result","Reported comparison"],rows.map(x=>[x.period,x.metric,valid(+x.value)?num(+x.value,x.unit==="percent"?1:0)+" "+x.unit:x.value,x.comparison||"—"])),"Operating announcements through 9 November 2026; full statement analysis through Q1 2026.");
}
function overview(){
 let gm=ratio(F("gross_profit"),F("revenue")),priorGm=ratio(prior("gross_profit"),prior("revenue")),conv=ratio(F("operating_cash_flow"),F("net_income")),priorConv=ratio(prior("operating_cash_flow"),prior("net_income"));
 return KP([amountK("Net revenue","revenue","Reported consolidated",true),amountK("Net profit after tax","net_income","Reported consolidated",true),pK("Gross margin",gm,valid(diff(gm,priorGm))?signed((gm-priorGm)*100,2)+" pp vs prior":"Reported gross profit / sales"),pK("Cash conversion",conv,"Operating cash flow / net profit")])+
 '<div class="grid wide">'+panel("Revenue performance",trend("Revenue",[["Net revenue","revenue"]]),periodType()+" comparison")+panel("Profit and cash conversion",trend("Earnings and cash",[["Net profit","net_income"],["Operating cash flow","operating_cash_flow"]]),periodType()+" comparison")+'</div>'+
 '<div class="grid">'+panel("Profitability trend",trend("Margins",[["Gross margin",p=>{const x=ratio(V(p,"gross_profit"),V(p,"revenue"));return valid(x)?x*100:null}],["Net margin",p=>{const x=ratio(V(p,"net_income"),V(p,"revenue"));return valid(x)?x*100:null}]],"%",1))+panel("Selected period financial position",barList([["Total assets",F("total_assets")],["Total liabilities",F("total_liabilities")],["Equity",F("total_equity")],["Cash",F("cash")]]),"Period-end balances · VND bn")+'</div>'+
 latestUpdates()+insights("Management summary",[
 ["Revenue and earnings",valid(delta("revenue"))?deltaPct(delta("revenue"))+" revenue growth":"No prior comparator",valid(delta("net_income"))?"Net profit growth is "+deltaPct(delta("net_income"))+" for the same reporting period. Compare it with revenue growth and the margin trend to assess operating performance.":"The reported result is available; prior comparable observations are not sufficient for a growth conclusion."],
 ["Gross margin",pct(gm),valid(diff(gm,priorGm))?"Gross margin changed "+signed((gm-priorGm)*100,2)+" percentage points. Review sales mix, price and costs before treating the movement as sustainable.":"Assess the reported margin without assuming a prior-period change."],
 ["Cash quality",pct(conv),valid(priorConv)?"Cash conversion was "+pct(priorConv)+" in the comparable prior period. Cash and profit do not necessarily move together; inspect the cash bridge and supplier funding.":"Review the cash bridge; the comparable conversion measure is unavailable."],
 ["2026 operating progress","9M profit: VND 7,701bn","The 9M issuer announcement reports 105% of the original annual profit plan. It does not provide a refreshed balance sheet or cash-flow statement in this application."]
 ]);
}
function income(){
 let nm=ratio(F("net_income"),F("revenue")),om=ratio(F("operating_profit"),F("revenue")),gm=ratio(F("gross_profit"),F("revenue"));
 return KP([amountK("Revenue","revenue","Net sales",true),amountK("Gross profit","gross_profit","After cost of goods sold",true),amountK("Operating profit","operating_profit","Reported operating result",true),pK("Net margin",nm,"Net profit / revenue")])+
 '<div class="grid">'+panel("Revenue and gross profit",trend("Sales and gross profit",[["Revenue","revenue"],["Gross profit","gross_profit"]]))+panel("Expense structure",barList([["Cost of goods sold",F("cogs")],["Selling expenses",F("selling_expense")],["Administration",F("general_admin_expense")],["Finance expense",F("financial_expense")]]),"Signed financial statement amounts")+'</div>'+
 statementPanel("Income","Income statement",true)+insights("Income statement assessment",[
 ["Gross profitability",pct(gm),"Gross margin measures the portion of sales retained after cost of goods sold. Review revenue and signed cost movements together."],
 ["Operating margin",pct(om),"Operating profitability incorporates selling and administrative expenses; a higher gross margin need not flow fully into operating earnings."],
 ["Net profitability",pct(nm),"Reported net profit also reflects financing, other income and tax. Compare net margin with operating margin before drawing a conclusion about core performance."],
 ["Comparable growth",valid(delta("revenue"))?deltaPct(delta("revenue")):"N/D","Growth uses matching reporting periods only. Full-year results are not compared with a single quarter as if they covered the same duration."]
 ]);
}
function balance(){
 let liquid=sum(F("cash"),F("short_term_investments"),F("long_term_deposits")),debt=F("total_debt"),net=valid(liquid)&&valid(debt)?liquid-debt:null;
 return KP([amountK("Total assets","total_assets","Period-end"),amountK("Total liabilities","total_liabilities","Period-end"),amountK("Total equity","total_equity","Period-end"),K("Cash + deposits − debt",num(net),"VND bn","Liquidity indicator")])+
 '<div class="grid">'+panel("Selected asset balances",barList([["Cash",F("cash")],["Short-term investments",F("short_term_investments")],["Net inventory",F("inventory")],["Receivables",F("receivables")],["Fixed assets",F("fixed_assets")]]))+panel("Funding and leverage",barList([["Total debt",F("total_debt")],["Trade payables",F("payables")],["Total equity",F("total_equity")]]),"Debt and payables are subsets of liabilities; not additive with total liabilities.")+'</div>'+
 statementPanel("Balance","Balance sheet")+insights("Financial position assessment",[
 ["Liquidity",valid(ratio(F("current_assets"),F("current_liabilities")))?num(ratio(F("current_assets"),F("current_liabilities")),2)+"x":"N/D","Current assets cover short-term obligations to the extent indicated by the current ratio. Inventory and term deposits may not be immediately liquid."],
 ["Leverage",valid(ratio(debt,F("total_equity")))?num(ratio(debt,F("total_equity")),2)+"x debt / equity":"N/D","Debt relative to equity indicates funding leverage. Review maturities and interest obligations alongside the cash and deposits balance."],
 ["Inventory exposure",pct(ratio(F("inventory"),F("total_assets"))),"Inventory as a share of assets highlights stock concentration and the relevance of turnover and provisions."],
 ["IPO timing","Pre-IPO balance sheet","The Q1 2026 statement predates the completed IPO. The later net proceeds and planned debt repayment are presented separately as a pro forma analysis, not reported post-IPO balances."]
 ]);
}
function cash(){
 const b=d.bridges.filter(x=>x.Period===state.period&&x.Bridge==="npat_to_cfo");
 const rolls=d.bridges.filter(x=>x.Period===state.period&&x.Bridge==="cash");
 let fcf=sum(F("operating_cash_flow"),F("capex"));
 return KP([amountK("Operating cash flow","operating_cash_flow","Core operations",true),amountK("Investing cash flow","investing_cash_flow","Investments and capex"),amountK("Financing cash flow","financing_cash_flow","Financing activities"),K("Free cash flow",num(fcf),"VND bn","CFO plus signed capex")])+
 '<div class="grid">'+panel("Cash flows by activity",chart("Cash flow",[periodLabel(state.period)],[{name:"CFO",data:[F("operating_cash_flow")]},{name:"CFI",data:[F("investing_cash_flow")]},{name:"CFF",data:[F("financing_cash_flow")]}]))+panel("Operating cash flow trend",trend("Operating cash flow",[["CFO","operating_cash_flow"],["NPAT","net_income"]]))+'</div>'+
 panel("Profit-to-operating cash bridge",table(["Component","Cash impact (VND bn)"],b.map(x=>[x.Component,x.ValueBn]).concat(b.length?[["Operating cash flow",F("operating_cash_flow")]]:[]),{numeric:[1],total:b.length?[b.length]:[]}),"Signed movements; positive amounts add to cash and negative amounts reduce cash.")+
 panel("Opening-to-closing cash",table(["Cash movement","Amount (VND bn)"],rolls.map(x=>[x.Component,x.ValueBn]).concat(rolls.length?[["Closing cash",F("cash")]]:[]),{numeric:[1],total:rolls.length?[rolls.length]:[]}))+
 statementPanel("CashFlow","Cash flow statement")+insights("Cash flow assessment",[
 ["Earnings conversion",pct(ratio(F("operating_cash_flow"),F("net_income"))),"CFO relative to net profit shows how much reported earnings translated into operating cash during this period. Review working-capital timing and cash taxes."],
 ["Supplier funding",num(F("change_payables"))+" bn","A negative change in payables is a cash use, while a positive change is a cash source. It may reflect payment timing rather than a deterioration in the underlying business."],
 ["Inventory movement",num(F("change_inventory"))+" bn","Inventory increases use cash. Compare this movement with revenue growth and inventory days to assess whether stock accumulation is operationally justified."],
 ["Free cash flow",num(fcf)+" bn","Free cash flow here is operating cash flow plus signed capital expenditure. Investing and financing flows require separate assessment."]
 ]);
}
function workingCapital(){
 const x=wc();const ws=a.working_capital;
 return KP([K("Inventory days",num(x?.DIO),"days","DIO"),K("Receivable days",num(x?.DSO),"days","DSO"),K("Payable days",num(x?.DPO),"days","DPO"),K("Cash conversion cycle",num(x?.CCC),"days","DIO + DSO − DPO")])+
 '<div class="grid">'+panel("Cash conversion cycle",chart("Cash conversion cycle",ws.map(z=>z.period),[{name:"CCC",data:ws.map(z=>z.cash_conversion_cycle)}],"days",1),"Period-specific day counts; Q1 uses the actual 90-day quarter.")+panel("Working capital components",chart("Working capital days",ws.map(z=>z.period),[{name:"DIO",data:ws.map(z=>z.days_inventory_outstanding)},{name:"DSO",data:ws.map(z=>z.days_sales_outstanding)},{name:"DPO",data:ws.map(z=>z.days_payables_outstanding)}],"days",1))+'</div>'+
 panel("Working capital performance",table(["Period","DIO","DSO","DPO","CCC","CFO / NPAT","Inventory provision","Free cash flow (bn)"],ws.map(z=>[periodLabel(z.period),z.days_inventory_outstanding,z.days_sales_outstanding,z.days_payables_outstanding,z.cash_conversion_cycle,pct(z.cfo_to_npat),pct(z.inventory_provision_to_gross,2),z.free_cash_flow_vnd_bn]),{numeric:[1,2,3,4,5,6,7]}))+
 panel("Operating working capital balances",barList([["Inventory",F("inventory")],["Trade receivables",F("receivables")],["Trade payables",F("payables")]]),"Selected period end · VND bn")+
 insights("Working capital assessment",[
 ["Inventory turnover",valid(x?.DIO)?num(x.DIO)+" days":"N/D","Inventory days reflect average net inventory and cost of goods sold. Longer holding periods can raise markdown and financing exposure."],
 ["Cash conversion cycle",valid(x?.CCC)?num(x.CCC)+" days":"N/D","The cash cycle combines inventory, collections and supplier payment terms. A lower figure can release working capital, but short-quarter and annual observations are seasonal."],
 ["Inventory provision coverage",pct(x?.ProvisionRatio,2),"Provision coverage gives a balance-sheet indication of inventory risk, not a detailed aging schedule."],
 ["Supplier and customer terms",valid(x?.DPO)?num(x.DPO)+" payable days":"N/D","Compare payment days with inventory and receivable days. A change in supplier terms can affect cash conversion even when earnings improve."]
 ]);
}
const ratios=[
 ["Gross margin","gross_profit","revenue","pct"],["Operating margin","operating_profit","revenue","pct"],["Net profit margin","net_income","revenue","pct"],["CFO / net profit","operating_cash_flow","net_income","pct"],["Current ratio","current_assets","current_liabilities","x"],["Debt / equity","total_debt","total_equity","x"],["Liabilities / assets","total_liabilities","total_assets","pct"],["Inventory / assets","inventory","total_assets","pct"]
];
function ratioText(x,type){return valid(x)?type==="pct"?pct(x,2):num(x,2)+"x":"N/D"}
function ratioPage(){
 const rs=ratios.map(([title,n,z,t])=>[title,...basisPeriods().map(p=>ratioText(ratio(V(p.Period,n),V(p.Period,z)),t))]);
 const quality=a.quality_of_earnings||[];
 return KP([pK("Gross margin",ratio(F("gross_profit"),F("revenue"))),pK("Net margin",ratio(F("net_income"),F("revenue"))),K("Current ratio",ratioText(ratio(F("current_assets"),F("current_liabilities")),"x"),"","Period-end"),K("Debt / equity",ratioText(ratio(F("total_debt"),F("total_equity")),"x"),"","Period-end")])+
 '<div class="grid">'+panel("Profitability ratios",trend("Profitability",ratios.slice(0,3).map(([name,n,z])=>[name,p=>{let x=ratio(V(p,n),V(p,z));return valid(x)?x*100:null}]),"%",1))+panel("Liquidity and leverage",trend("Liquidity and leverage",ratios.slice(4,6).map(([name,n,z])=>[name,p=>ratio(V(p,n),V(p,z))]),"x",1))+'</div>'+
 panel("Financial ratio comparison",table(["Ratio",...basisPeriods().map(p=>periodLabel(p.Period))],rs))+
 panel("Q1 2026 earnings quality",table(["Indicator","Observation","Financial implication","Watchpoint"],quality.map(q=>[q.indicator,q.observation,q.interpretation,q.risk])),"Fixed assessment of the latest complete quarter, independent of the selected reporting period.")+
 panel("FY2025 reported vs comparable results",table(["Metric","Reported (bn)","Adjustment (bn)","Comparable (bn)","Interpretation"],(a.normalization||[]).map(x=>[x.metric,x.reported_value_vnd_bn,x.adjustment_vnd_bn,x.normalized_value_vnd_bn,x.reason]),{numeric:[1,2,3]}),"Management like-for-like comparator is separate from statutory results.")+
 insights("Financial health assessment",[
 ["Profitability",pct(ratio(F("net_income"),F("revenue"))),"Net margin should be assessed alongside gross and operating margins to distinguish trading performance from financing and tax effects."],
 ["Cash quality",pct(ratio(F("operating_cash_flow"),F("net_income"))),"Operating cash conversion may lag earnings due to working-capital timing. A lower ratio alone does not demonstrate poor accounting quality."],
 ["Capital structure",ratioText(ratio(F("total_debt"),F("total_equity")),"x"),"Debt and equity ratios depend on the reporting date; the balance sheet must be assessed separately from subsequent IPO proceeds."],
 ["Reporting comparability","Reported and like-for-like","Keep management-adjusted comparisons separate from statutory actuals. No unsupported adjustment is made to cash, debt or operating profit."]
 ]);
}
const checkNames={CHK_GROSS_PROFIT:"Gross profit reconciles",CHK_PBT_NPAT_TAX:"Profit before tax / income tax / NPAT",CHK_BALANCE_SHEET:"Assets = liabilities + equity",CHK_INVENTORY_NET:"Gross inventory less provisions",CHK_CFS_TO_BS_CASH:"Cash flow ending balance to balance sheet",CHK_CASH_ROLLFORWARD:"Opening-to-closing cash",CHK_NPAT_TO_CFO:"Profit-to-operating cash bridge",CHK_RETAINED_EARNINGS:"Retained earnings reconciliation"};
function recon(){
 const all=a.accounting_checks,sel=all.filter(x=>x.period===state.period),selected=sel.filter(x=>state.checkFilter==="all"||(state.checkFilter==="pass"?x.passed:!x.passed));
 const pass=sel.filter(x=>x.passed).length;
 const checkFilter='<div class="filters"><div class="field"><label for="check-status">Check status</label><select id="check-status"><option value="all">All checks</option><option value="pass" '+(state.checkFilter==="pass"?"selected":"")+'>Passed</option><option value="fail" '+(state.checkFilter==="fail"?"selected":"")+'>Exceptions</option></select></div><div class="filter-meta">'+selected.length+' checks shown</div></div>';
 return KP([K("Checks in period",String(sel.length),"","Accounting checks"),K("Passed",String(pass),"","Within stated tolerance"),K("Exceptions",String(sel.length-pass),"","Requires review"),K("All-period checks",all.filter(x=>x.passed).length+"/"+all.length,"","Passed")])+
 panel("Accounting reconciliation",checkFilter+table(["Accounting check","Difference (VND bn)","Result"],selected.map(x=>[checkNames[x.check_code]||clean(x.check_code.replace(/^CHK_/,"")),valid(x.difference_vnd_bn)?num(x.difference_vnd_bn,6):null,x.passed?"PASS":"FAIL"]),{numeric:[1]}),"Reported accounting identities and reconciliation results.")+
 panel("Reconciliation by reporting period",table(["Reporting period","Checks","Passed","Exceptions"],periods.map(p=>{let c=all.filter(x=>x.period===p.Period);return [periodLabel(p.Period),c.length,c.filter(x=>x.passed).length,c.filter(x=>!x.passed).length]}),{numeric:[1,2,3]}))+
 insights("Reconciliation assessment",[
 ["Selected-period status",pass+"/"+sel.length+" passed",sel.length===pass&&sel.length>0?"All applicable accounting checks for the selected period passed. This supports internal consistency of the reported balances.":"Review the exceptions or unavailable checks before drawing a conclusion."],
 ["Balance sheet integrity","Assets = liabilities + equity","Balance-sheet reconciliation tests the basic accounting identity, not whether individual assets are recoverable or liabilities complete."],
 ["Cash consistency","Opening cash + movements","The cash roll-forward and cash-flow-to-balance-sheet comparison verify the cash linkage for applicable periods."],
 ["Retained earnings","Residual reconciliation","Where detailed equity movements are unavailable, residual reconciliation does not establish a fully independent reconstruction."]
 ]);
}
function forecast(){
 const latest=d.updates.find(x=>x.period==="10M 2026"&&x.metric==="Revenue");
 return KP([K("2026 revenue plan",num(outlook[1].r,0),"VND bn","Original guidance"),K("10M revenue",num(latest?+latest.value:112430,0),"VND bn","Issuer announcement"),K("9M profit",num(7701,0),"VND bn","105% of original profit plan"),K("2030 revenue outlook",num(outlook[5].r,0),"VND bn","Original management projection")])+
 '<div class="grid">'+panel("Management revenue outlook",chart("Revenue outlook",outlook.map(x=>String(x.y)),[{name:"Revenue",data:outlook.map(x=>x.r)}]),"2025 LFL comparator; 2026–2030 management projections.")+panel("Profit outlook",chart("Net profit outlook",outlook.map(x=>String(x.y)),[{name:"NPAT",data:outlook.map(x=>x.p)}]),"Original guidance, not a refreshed forecast.")+'</div>'+
 panel("Operating plan",table(["Year","Revenue (bn)","Net profit (bn)","Gross margin","Net margin"],outlook.map(x=>[x.y===2025?"2025 LFL":x.y+"F",x.r,x.p,num(x.g,1)+"%",pct(x.p/x.r,2)]),{numeric:[1,2,3,4]}))+
 latestUpdates()+insights("Outlook assessment",[
 ["Revenue plan progress","92% after 10 months","The issuer's November operating update reports revenue of VND 112,430bn, about 92% of the original 2026 plan. The result is an operating update, not a new full-year audited statement."],
 ["Profit plan surpassed","105% at 9M 2026","Nine-month reported profit exceeded the original full-year plan. The original management projections are retained for comparison rather than presented as a revised forecast."],
 ["Growth path","2026–2030 projections","Long-range revenue and margin assumptions imply continued operating growth. Actual outcomes will depend on pricing, volume, expansion and cost discipline."],
 ["Cash-flow implications","Not a cash forecast","The company outlook does not establish future cash flows, capital expenditure or financing requirements; use the valuation scenario controls to explore these separately."]
 ]);
}
function ipo(){
 const q="Q1 2026A",cash=V(q,"cash"),deposits=sum(V(q,"short_term_investments"),V(q,"long_term_deposits")),debt=V(q,"total_debt"),netProceeds=13215.08,gross=13315.08;
 const proDebt=valid(debt)?debt-netProceeds:null;
 return KP([K("Offer price","80,000","VND / share","Completed primary offering"),K("Gross proceeds",num(gross,2),"VND bn","Completed transaction"),K("Net proceeds",num(netProceeds,2),"VND bn","Estimated after offering costs"),K("MWG ownership","~86%","","Rounded post-offer stake")])+
 '<div class="grid">'+panel("IPO transaction summary",table(["Item","Result"],[["New shares issued","166.44 million"],["Post-offer shares","1,267.7 million"],["Offer price","80,000 VND"],["Implied post-money equity value","~101,400 VND bn"],["MWG post-offer ownership","Nearly 86%"]]))+panel("Proceeds allocation",barList([["Gross proceeds",gross],["Estimated offering expenses",gross-netProceeds],["Estimated net proceeds",netProceeds]]),"VND bn")+'</div>'+
 panel("Illustrative debt repayment impact",table(["Financial position","31 Mar 2026 reported","IPO repayment adjustment","Pro forma"],[["Gross debt",debt,-netProceeds,proDebt],["Cash and equivalents",cash,0,cash],["Deposits and investments",deposits,0,deposits],["Cash + deposits − debt",valid(cash)&&valid(deposits)&&valid(debt)?cash+deposits-debt:null,netProceeds,valid(cash)&&valid(deposits)&&valid(proDebt)?cash+deposits-proDebt:null]],{numeric:[1,2,3],total:[3]}),"Illustrative use of the entire estimated net proceeds to repay debt; not an actual post-IPO financial statement.")+
 insights("Transaction assessment",[
 ["Transaction value","~VND 101.4tn post-money","The offering price and post-issue share count establish a transaction valuation anchor, not a current trading price."],
 ["Primary capital","VND 13,215.08bn estimated net","The proceeds belong to DMX rather than MWG as a cash receipt. The planned debt repayment is shown pro forma until executed amounts are reported."],
 ["Capital structure",num(proDebt)+" bn pro forma debt","If the entire estimated proceeds are applied to the Q1 gross debt balance, leverage would fall by that amount before other intervening movements."],
 ["Ownership","Approximately 86%","MWG's remaining stake is a rounded model input; an exact ownership or market-value calculation requires a verified share register."]
 ]);
}
function calculateSOTP(x){
 if(!Object.values(x).every(valid))return null;
 const dmx=x.npat*x.pe,stake=dmx*.86;
 return {dmx,stake,stub:x.stub,adjustments:x.adjustments,equity:stake+x.stub+x.adjustments};
}
function calculateDCF(x){
 if(!Object.values(x).every(valid)||x.wacc<=x.terminal||x.wacc<=0||x.tax<0||x.tax>100)return null;
 let rev=outlook[0].r,rows=[],pv=0;
 for(let i=1;i<outlook.length;i++){
  const last=rev;rev=rev*(1+(outlook[i].r/outlook[i-1].r-1)+x.growth/100);
  const margin=(x.margin+(i-1)*x.step)/100,ebit=rev*margin,nopat=ebit*(1-x.tax/100),da=rev*x.da/100,capex=rev*x.capex/100,nwc=Math.max(0,rev-last)*x.nwc/100,fcff=nopat+da-capex-nwc,factor=1/Math.pow(1+x.wacc/100,i-.5),p=fcff*factor;
  rows.push({year:outlook[i].y,rev,margin,ebit,nopat,da,capex,nwc,fcff,pv:p,factor});pv+=p;
 }
 const last=rows.at(-1),tv=last.fcff*(1+x.terminal/100)/((x.wacc-x.terminal)/100),pvTV=tv*last.factor,ev=pv+pvTV,q="Q1 2026A";
 const debt=V(q,"total_debt"),cash=V(q,"cash"),investments=sum(V(q,"short_term_investments"),V(q,"long_term_deposits")),netIPO=13215.08;
 const equity=[debt,cash,investments].every(valid)?ev-debt+cash+investments-x.lease-x.claims+x.era+netIPO:null;
 return {rows,pv,pvTV,ev,equity,debt,cash,investments,netIPO,tvShare:ratio(pvTV,ev)};
}
function seg(id,opts,sel){return '<div class="seg" role="group" aria-label="'+e(id)+'">'+opts.map(k=>'<button type="button" data-'+id+'="'+e(k)+'" aria-pressed="'+(sel===k)+'" class="'+(sel===k?"active":"")+'">'+e(k)+'</button>').join("")+'</div>'}
const sFields=[["npat","DMX annual NPAT (VND bn)",4000,16000,50],["pe","Forward P/E multiple",5,25,.1],["stub","Non-DMX equity value (VND bn)",0,100000,500],["adjustments","Parent adjustments (VND bn)",-20000,10000,500]];
const dFields=[["growth","Revenue growth adjustment (pp)",-10,10,.25],["margin","2026 EBIT margin (%)",1,20,.1],["step","Annual EBIT margin step (pp)",-1,2,.05],["tax","Cash tax rate (%)",0,50,1],["da","D&A / revenue (%)",0,5,.1],["capex","Capex / revenue (%)",0,10,.1],["nwc","NWC / revenue increase (%)",0,20,.5],["wacc","WACC (%)",5,25,.25],["terminal","Terminal growth (%)",0,10,.25],["era","EraBlue stake value (VND bn)",0,15000,100],["lease","Lease liabilities (VND bn)",0,20000,100],["claims","Other claims (VND bn)",0,20000,100]];
function sInputs(){return sFields.map(([id,t,min,max,step])=>'<div class="slider-field"><label for="s-'+id+'">'+e(t)+'<output id="v-'+id+'">'+e(num(state.sotp[id],id==="pe"?1:0))+'</output></label><input type="range" id="s-'+id+'" data-s-input="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+state.sotp[id]+'"></div>').join("")}
function dInputs(){return '<div class="number-fields">'+dFields.map(([id,t,min,max,step])=>'<div class="field"><label for="d-'+id+'">'+e(t)+'</label><input type="number" id="d-'+id+'" data-d-input="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+state.dcf[id]+'"></div>').join("")+'</div>'}
function renderSOTP(){
 const x=state.sotp,r=calculateSOTP(x);if(!r)return callout("Invalid assumptions","Enter valid numerical assumptions.");
 const pes=[Math.max(1,x.pe-2),Math.max(1,x.pe-1),x.pe,x.pe+1,x.pe+2];
 const profits=[.8,.9,1,1.1,1.2].map(m=>Math.round(x.npat*m));
 return '<div class="value-result"><span>Illustrative MWG equity value</span><strong id="valuation-result">'+e(num(r.equity,1))+'</strong><small>VND billion · '+e(state.sotpName==="Custom"?"Custom scenario":state.sotpName+" scenario")+'</small></div>'+
 table(["Equity component","Value (VND bn)"],[["DMX equity value",r.dmx],["MWG share of DMX (86%)",r.stake],["Non-DMX equity value",r.stub],["Parent adjustments",r.adjustments],["MWG equity value",r.equity]],{numeric:[1],total:[4]})+
 panel("Scenario comparison",chart("Illustrative equity values",["Bear","Base","Bull"],[{name:"MWG equity",data:["Bear","Base","Bull"].map(k=>calculateSOTP(scenarioMap[k]).equity)}]),"Original July 2026 scenario presets.")+
 panel("Sensitivity: NPAT × P/E",table(["NPAT / P/E",...pes.map(x=>num(x,1)+"x")],profits.map(p=>[num(p,0),...pes.map(pe=>calculateSOTP({...x,npat:p,pe}).equity)]),{numeric:[1,2,3,4,5],highlight:3}),"VND bn · non-DMX value and parent adjustments held constant.")+
 callout("Interpretation","This is an illustrative equity-level P/E scenario using an approximate 86% ownership stake. It is not a target price. The original scenario presets predate the later 9M profit announcement; adjust the inputs to examine alternatives.");
}
function renderDCF(){
 const x=state.dcf,r=calculateDCF(x);if(!r)return callout("Review your inputs","All inputs must be valid. WACC must exceed terminal growth, and the cash tax rate must be between 0% and 100%.");
 const waccs=[x.wacc-2,x.wacc-1,x.wacc,x.wacc+1,x.wacc+2],gs=[x.terminal-1,x.terminal-.5,x.terminal,x.terminal+.5,x.terminal+1];
 return '<div class="value-result"><span>Illustrative DMX equity value</span><strong id="valuation-result">'+e(num(r.equity,1))+'</strong><small>VND billion · enterprise value '+e(num(r.ev,1))+'bn</small></div>'+
 table(["Enterprise-to-equity bridge","Value (VND bn)"],[["PV of explicit cash flow",r.pv],["PV of terminal value",r.pvTV],["Enterprise value",r.ev],["Gross debt",valid(r.debt)?-r.debt:null],["Cash and equivalents",r.cash],["Deposits and investments",r.investments],["Lease liabilities",-x.lease],["Other claims",-x.claims],["EraBlue equity stake",x.era],["Net IPO proceeds",r.netIPO],["DMX equity value",r.equity]],{numeric:[1],total:[2,10]})+
 panel("FCFF forecast",table(["Year","Revenue","EBIT margin","NOPAT","D&A","Capex","Change in NWC","FCFF","PV of FCFF"],r.rows.map(z=>[z.year+"E",z.rev,pct(z.margin,2),z.nopat,z.da,z.capex,z.nwc,z.fcff,z.pv]),{numeric:[1,2,3,4,5,6,7,8]}),"VND bn · mid-year discounting")+
 panel("Discounted cash flow",chart("Free cash flow and discounted value",r.rows.map(z=>String(z.year)),[{name:"FCFF",data:r.rows.map(z=>z.fcff)},{name:"PV of FCFF",data:r.rows.map(z=>z.pv)}]))+
 panel("Sensitivity: WACC × terminal growth",table(["WACC / g",...gs.map(g=>num(g,1)+"%")],waccs.map(w=>[num(w,1)+"%",...gs.map(g=>{if(g<0||w<=g||w<=0)return null;return calculateDCF({...x,wacc:w,terminal:g})?.equity??null})]),{numeric:[1,2,3,4,5],highlight:3}),"Illustrative DMX equity value (VND bn). N/D indicates an invalid discount-rate combination.")+
 callout("Valuation interpretation","Terminal value represents "+pct(r.tvShare)+" of enterprise value. The estimate uses pre-IPO Q1 2026 debt and cash, estimated net IPO proceeds once, and EraBlue once. This is an illustrative model output, not a market target or recommendation.");
}
function valuation(){
 const mode=state.mode,active=mode==="sotp"?state.sotpName:state.dcfName;
 return '<div class="filters"><div class="field"><span class="filter-label">Valuation method</span>'+seg("mode",["SOTP","DCF"],mode.toUpperCase())+'</div><div class="field"><span class="filter-label">Scenario</span>'+seg("scenario",["Bear","Base","Bull"],active)+'</div><div class="filter-meta"><button type="button" id="reset-model" class="small-button">Reset Base</button></div></div>'+
 '<div class="valuation-layout"><section class="panel"><div class="panel-head"><div><h2>'+ (mode==="sotp"?"SOTP assumptions":"DCF assumptions")+'</h2><p class="panel-sub">Change inputs to update the results instantly.</p></div></div>'+(mode==="sotp"?sInputs():dInputs())+'<p class="note">Illustrative analyst assumptions. Original case dated July 2026.</p></section><div id="valuation-output">'+(mode==="sotp"?renderSOTP():renderDCF())+'</div></div>';
}
function reports(){
 const items=[["XLSX","Financial analysis workbook","Statements, financial ratios, selected-period dashboard, cash bridges and reconciliation schedules.","DMX_Financial_Analytics.xlsx","Download Excel report"],["XLSX","IPO & valuation workbook","Financial forecast, IPO transaction, DCF and sum-of-the-parts valuation schedules.","MWG_DMX_IPO_SOTP_Model.xlsx","Download valuation workbook"],["PDF","Financial research report","Original July 2026 transaction and financial assessment.","Investment_Memo_EN.pdf","Download PDF report"]];
 return '<div class="report-grid">'+items.map(([type,t,desc,file,btn])=>'<article class="report-card"><div class="file-icon">'+e(type)+'</div><h2>'+e(t)+'</h2><p>'+e(desc)+'</p><a class="primary-button" href="'+root+'public/downloads/'+file+'" download>'+e(btn)+'</a></article>').join("")+'<article class="report-card"><div class="file-icon">CSV</div><h2>Custom report export</h2><p>Open any financial report, select the reporting period or valuation scenario, and export the displayed figures. Use Print / PDF to save a formatted report.</p><a class="secondary-button" href="#executive">Open financial dashboard</a></article></div>'+panel("Reporting periods",table(["Period","Reporting basis","Status"],periods.map(p=>[periodLabel(p.Period),p.PeriodType==="FY"?"Full year":"First quarter",p.Audit||"Reported"])))+callout("Reporting coverage","Complete financial statements in this application extend through Q1 2026. Later issuer operating updates extend through October 2026 and are shown separately.");
}
const renderers={executive:overview,income,balance,cash,wc:workingCapital,ratios:ratioPage,reconciliation:recon,forecast,ipo,valuation,reports};
function controls(){
 const p=P();
 return '<div class="filters"><div class="field"><label for="period-type">Reporting basis</label><select id="period-type"><option value="Q1" '+(p?.PeriodType==="Q1"?"selected":"")+'>Quarterly</option><option value="FY" '+(p?.PeriodType==="FY"?"selected":"")+'>Annual</option></select></div><div class="field"><label for="report-period">Period</label><select id="report-period">'+basisPeriods().map(x=>'<option value="'+e(x.Period)+'" '+(x.Period===state.period?"selected":"")+'>'+e(periodLabel(x.Period))+'</option>').join("")+'</select></div><div class="filter-meta">'+e(p?.Audit||"Reported")+' · '+e(prev()?"Compared with "+periodLabel(prev()):"No prior comparable period")+'</div></div>';
}
function icon(path){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>'}
function renderNav(){ $("#tabs").innerHTML=pages.map(([id,t,desc,path])=>(groups[id]?'<div class="nav-group">'+e(groups[id])+'</div>':"")+'<a href="#'+id+'" '+(state.page===id?'class="active" aria-current="page"':"")+'>'+icon(path)+'<span>'+e(t)+'</span></a>').join(""); }
function render(){
 let hash=location.hash.slice(1);try{hash=decodeURIComponent(hash)}catch{}state.page=Object.hasOwn(renderers,hash)?hash:aliases[hash]||"executive";
 const pg=pages.find(x=>x[0]===state.page);
 renderNav();$("#breadcrumb").textContent=pg[1];document.title=pg[1]+" | MWG / DMX Financial Intelligence";
 $("#content").innerHTML='<div class="page-heading"><div><div class="eyebrow">MWG / DMX · Financial intelligence</div><h1>'+e(pg[1])+'</h1><p>'+e(pg[2])+'</p></div><div class="date-label">'+(periodPages.has(state.page)?"Reporting period":"Coverage")+'<strong>'+e(periodPages.has(state.page)?periodLabel(state.period):state.page==="forecast"?"Through 10M 2026":"FY2023 – 2026")+'</strong></div></div>'+(periodPages.has(state.page)?controls():"")+renderers[state.page]();
 $("#export-report").hidden=state.page==="reports";
 $("#period-type")?.addEventListener("change",ev=>{const list=periods.filter(x=>x.PeriodType===ev.target.value);if(list.length){state.period=list.at(-1).Period;render()}});
 $("#report-period")?.addEventListener("change",ev=>{state.period=ev.target.value;render()});
 $("#check-status")?.addEventListener("change",ev=>{state.checkFilter=ev.target.value;render()});
 $("#table-search")?.addEventListener("input",ev=>{const q=ev.target.value.toLowerCase().trim(),body=ev.target.closest(".panel").querySelector("tbody");let count=0;body.querySelectorAll("tr").forEach(tr=>{tr.hidden=!!q&&!tr.innerText.toLowerCase().includes(q);if(!tr.hidden)count++});$("#row-count").textContent=count+" line items"});
 if(state.page==="valuation")bindValuation();
}
function bindValuation(){
 document.querySelectorAll("[data-mode]").forEach(btn=>btn.addEventListener("click",()=>{state.mode=btn.dataset.mode.toLowerCase();render()}));
 document.querySelectorAll("[data-scenario]").forEach(btn=>btn.addEventListener("click",()=>{const k=btn.dataset.scenario;if(state.mode==="sotp"){state.sotp={...scenarioMap[k]};state.sotpName=k}else{state.dcf={...dcfCases[k]};state.dcfName=k}render()}));
 $("#reset-model")?.addEventListener("click",()=>{if(state.mode==="sotp"){state.sotp={...scenarioMap.Base};state.sotpName="Base"}else{state.dcf={...dcfCases.Base};state.dcfName="Base"}render()});
 const custom=()=>document.querySelectorAll("[data-scenario]").forEach(btn=>{btn.classList.remove("active");btn.setAttribute("aria-pressed","false")});
 document.querySelectorAll("[data-s-input]").forEach(inp=>inp.addEventListener("input",()=>{const k=inp.dataset.sInput;state.sotp[k]=Number(inp.value);state.sotpName="Custom";custom();$("#v-"+k).textContent=num(state.sotp[k],k==="pe"?1:0);$("#valuation-output").innerHTML=renderSOTP()}));
 document.querySelectorAll("[data-d-input]").forEach(inp=>inp.addEventListener("input",()=>{const k=inp.dataset.dInput;state.dcf[k]=inp.value===""||!inp.checkValidity()?NaN:Number(inp.value);state.dcfName="Custom";custom();$("#valuation-output").innerHTML=renderDCF()}));
}
function csvCell(v){
 if(v==null)return '""';
 if(valid(v))return String(v);
 let s=String(v);if(/^[=+@-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
function exportReport(){
 const pg=pages.find(p=>p[0]===state.page),rows=[[pg[1]],["Reporting period",periodPages.has(state.page)?state.period:"Multiple periods"],[]];
 const ks=[...document.querySelectorAll("#content .kpi")];if(ks.length){rows.push(["Summary","Value","Unit"]);ks.forEach(k=>rows.push([k.querySelector(".kpi-label").textContent,k.querySelector(".kpi-value").textContent,k.querySelector(".kpi-unit").textContent]));rows.push([])}
 if(state.page==="valuation"){rows.push(["Valuation method",state.mode.toUpperCase()],["Scenario",state.mode==="sotp"?state.sotpName:state.dcfName],...Object.entries(state.mode==="sotp"?state.sotp:state.dcf),[])}
 document.querySelectorAll("#content .report-table, #content [data-chart-rows]").forEach(el=>{
  rows.push([el.closest("[data-section]")?.dataset.section||el.dataset.chartTitle||"Report"]);
  if(el.hasAttribute("data-chart-rows"))rows.push(...JSON.parse(el.dataset.chartRows));
  else el.querySelectorAll("tr:not([hidden])").forEach(tr=>rows.push([...tr.querySelectorAll("th,td")].map(c=>{const x=c.dataset.export;if(x===undefined)return c.textContent;if(x!==""&&Number.isFinite(Number(x)))return Number(x);return x})));
  rows.push([]);
 });
 const file=new Blob(["\ufeff"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(file),link=document.createElement("a");link.href=url;link.download="DMX_"+state.page+"_"+(periodPages.has(state.page)?state.period.replace(/\s/g,"_"):state.mode)+".csv";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$(".skip-link").addEventListener("click",ev=>{ev.preventDefault();$("#content").focus();$("#content").scrollIntoView({block:"start"})});
$("#export-report").addEventListener("click",exportReport);$("#print-report").addEventListener("click",()=>window.print());
window.addEventListener("hashchange",()=>{render();window.scrollTo(0,0)});
render();
})();