import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import zlib from 'node:zlib';
const file = process.argv[2] || fileURLToPath(new URL('./dmx-ipo-liquidity.html', import.meta.url));
if (!file) throw Error('Pass the assembled dmx-ipo-liquidity.html path as arg 1.');
const source=fs.readFileSync(file,'utf8');
const scripts=[...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length,1);
const ids=[...source.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'No duplicate HTML ids');
for(const [,link] of source.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(link),`In-page link #${link} exists`);
// Match each visible evidence row to the same filed inputs the interactive chart uses.
const amountBlock=scripts[0][1].match(/\bconst amounts\s*=\s*\{([^}]+)\};/)?.[1];
assert.ok(amountBlock,'Filed liquidity amounts are present');
const filed=Object.fromEntries(amountBlock.split(',').map(token=>{
 const pair=/^\s*([a-zA-Z]+)\s*:\s*(\d+)\s*$/.exec(token);
 assert.ok(pair,'Each filed liquidity input is a whole-VND amount');
 assert.ok(Number.isSafeInteger(Number(pair[2])),'Filed VND amount must retain integer precision');
 return [pair[1],Number(pair[2])];
}));
assert.deepEqual(Object.keys(filed).sort(),['juneCash','juneEscrow','juneInvest','sepCash','sepInvest']);
const filedNumber=new Intl.NumberFormat('en-US',{minimumFractionDigits:3,maximumFractionDigits:3});
const fmt=value=>filedNumber.format(value/1e9);
const juneSame=filed.juneCash+filed.juneInvest,sepSame=filed.sepCash+filed.sepInvest;
const juneHeadline=juneSame+filed.juneEscrow;
const expectedRows=[
 ['Cash and equivalents · code 110',fmt(filed.juneCash),fmt(filed.sepCash)],
 ['Short-term financial investments · code 120',fmt(filed.juneInvest),fmt(filed.sepInvest)],
 ['Frozen IPO cash in the June headline · code 165',fmt(filed.juneEscrow),'Not added'],
 ['Same accounting lines · 110 + 120',fmt(juneSame),fmt(sepSame)],
 ['Issuer headlines · reconciled to filed components',fmt(juneHeadline),fmt(sepSame)],
];
const checkStaticLiquidityRows=html=>{
 const table=html.match(/<table aria-label="DMX liquidity inputs and scope comparison, VND billions">([\s\S]*?)<\/table>/)?.[1];
 assert.ok(table,'Static liquidity evidence table is present');
 const rows=[...table.matchAll(/<tr>\s*<th scope="row">([^<]+)<\/th>\s*<td class="num">([^<]+)<\/td>\s*<td class="num">([^<]+)<\/td>\s*<\/tr>/g)];
 assert.equal(rows.length,expectedRows.length,'Static liquidity table has one row for each filed line or calculation');
 for(const [index,expected] of expectedRows.entries()){
  assert.deepEqual(rows[index].slice(1),expected,`Static liquidity table: ${expected[0]} (June / September)`);
 }
 return rows;
};
const [, , , sameRow, headlineRow]=checkStaticLiquidityRows(source);
// Negative control: both correct amounts still appear, but under the wrong June basis.
const swapped=source.replace(sameRow[0],sameRow[0].replace(`>${sameRow[2]}</td>`,`>${headlineRow[2]}</td>`))
 .replace(headlineRow[0],headlineRow[0].replace(`>${headlineRow[2]}</td>`,`>${sameRow[2]}</td>`));
assert.throws(()=>checkStaticLiquidityRows(swapped),/Static liquidity table: Same accounting lines/);
for(const change of [sepSame-juneSame,juneHeadline-sepSame]) assert.ok(source.includes(fmt(change)),`No-JS document exposes ${fmt(change)}`);
assert.ok(source.includes('href="./dmx-workbook.html"'),'Sibling workbook CTA');
assert.match(source,/<a id="scope-link" target="_blank" rel="noopener">/,'Native comparison permalink must work without clipboard permissions');
const reportUse=source.match(/<li><time datetime="2026-10-23">[^<]+<\/time><h3>Use of funds reported through 23 Oct<\/h3>[\s\S]*?<\/li>/)?.[0]??'';
assert.match(reportUse,/cumulative use from the 30 June offer close through 23 October:[\s\S]*13,206\.647bn[\s\S]*108\.433bn[\s\S]*does not give individual repayment dates\./,'23 Oct is a cumulative reporting boundary, not a repayment date');
assert.match(reportUse,/4dfa46ec924cbb67faaf0176b3470c8b\.pdf#page=3/,'Cumulative use is linked to the signed physical page 3');
const fundingGate=source.match(/<div class="ledger-note">([\s\S]*?)<\/div>/)?.[1]??'';
assert.match(fundingGate,/30 September reported cash and debt as the starting balances; do not add IPO proceeds again[\s\S]*value date after 30 September and it has not already been included/,'Use reported September balances and gate later repayments on value date and no double count');
assert.match(source,/<div class="gate" id="cash-conversion-review" tabindex="-1">[\s\S]*<details class="numeric-table" id="quarter-cash-proof">/,'Evidence handoff can focus the cash-conversion gate');
const quarterProof=source.match(/<details\b[^>]*\bid="quarter-cash-proof"[^>]*>([\s\S]*?)<\/details>/)?.[1]??'';
assert.match(quarterProof,/<summary>[^<]+<\/summary>[\s\S]*implied from 9M minus H1[\s\S]*694\.378 inflow[\s\S]*1,413\.768 outflow[\s\S]*2,798\.777 more negative[\s\S]*690\.630[\s\S]*Not separately filed quarterly cash flow\. The prior-year H1 comparative was unreviewed\./,'Static proof preserves the implied quarter, signs, inventory offset and H1 assurance boundary');
const quarterSources=[...quarterProof.matchAll(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">[^<]+\bnew tab\)<\/a>/g)].map(m=>m[1]);
assert.deepEqual(quarterSources,[
 'https://static2.vietstock.vn/vietstock/2026/9/3/20260828___dmx___bctc_hop_nhat__da_kiem_toan__v___esign.pdf#page=13',
 'https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=10',
 'https://static2.vietstock.vn/vietstock/2026/9/3/20260828___dmx___bctc_hop_nhat__da_kiem_toan__v___esign.pdf#page=14',
 'https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=11',
],'The implied quarter links all four original and financing cumulative cash-flow pages, without leaving the case');
const quarterCashBalance=quarterProof.match(/<p class="small" id="quarter-cash-balance-bridge">([\s\S]*?)<\/p>/)?.[1]??'';
assert.match(quarterCashBalance,/consolidated cash and equivalents rose <strong>1,817\.603<\/strong> from 30 June to 30 September 2026[\s\S]*9M-minus-H1 bridge \(VND bn\)[\s\S]*−5,592\.126[\s\S]*operating and investing combined[\s\S]*\+7,409\.676[\s\S]*from financing[\s\S]*\+0\.053[\s\S]*exchange effects[\s\S]*Borrowing proceeds less principal repayments were a <strong>681\.311 outflow[\s\S]*does not establish payment-date cash availability or identify which funds paid a lender/,'Cash bridge preserves the consolidated interval, signed flows and availability boundary');
assert.ok(!/<script\s+src=/.test(source),'No external JS dependencies');
const make=()=>({dataset:{},style:{},textContent:'',hidden:true,attributes:{},events:{},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,fn){this.events[k]=fn}});
const elements=Object.fromEntries(ids.map(id=>[id,make()]));
const scope=elements['scope-controls'];
let checked='same';
scope.querySelector=selector=>{
 if(selector==='input:checked')return {value:checked};
 const choices=['same','headline'];
 const value=choices.find(key=>selector==='input[value="'+key+'"]');
 assert.ok(value,'Requested comparison basis must be an exact radio');
 return {set checked(state){if(state)checked=value;}};
};
const list=elements['source-list'];
list.children=[...source.matchAll(/<li data-order="(\d+)" data-date="([\d-]+)"/g)].map(([,order,date])=>({dataset:{order,date}}));
assert.equal(list.children.length,6);
let reordered=0;
list.append=(...ordered)=>{list.children=ordered;reordered++;};
const sort=elements['source-sort'];
sort.options=[{text:'By topic'},{text:'Newest publication'},{text:'Oldest publication'}];
sort.value='topic';sort.selectedIndex=0;
const pageEvents={}, tasks=[];
const window={addEventListener:(event,listener)=>{(pageEvents[event]??=[]).push(listener);}};
const showPage=persisted=>pageEvents.pageshow.forEach(fn=>fn({persisted}));
const flushTasks=()=>{while(tasks.length)tasks.shift()();};
const boot=href=>{
 window.location={href};
 for(const key of Object.keys(pageEvents))delete pageEvents[key];
 vm.runInNewContext(scripts[0][1],{document:{getElementById:id=>elements[id]},window,Intl,URL,
  setTimeout:(work,wait)=>{assert.equal(wait,0,'Use a deferred history restore check');tasks.push(work);}});
};
const localEntry='file:///case/web/dmx-ipo-liquidity.html';
boot(localEntry+'?review=07#comparison');
const val=id=>elements[id].textContent;
assert.equal(scope.hidden,false);
assert.equal(val('scope-delta'),'+6,774.043');
assert.equal(val('june-total'),'31,354.877');
assert.equal(val('sep-total'),'38,128.920');
assert.equal(elements['june-escrow'].style.width,'0.000000%');
checked='headline';
scope.events.change({target:{name:'scope',value:checked}});
assert.equal(val('scope-delta'),'−6,541.037');
assert.equal(val('june-total'),'44,669.957');
assert.equal(val('sep-total'),'38,128.920');
assert.equal(elements['scope-result'].dataset.neg,'yes');
assert.ok(Number.parseFloat(elements['june-escrow'].style.width)>0);
assert.ok(elements['scope-chart'].attributes['aria-label'].startsWith('Issuer headline comparison.'));
assert.equal(elements['scope-link'].href,localEntry+'?review=07&scope=headline#comparison');
assert.match(val('scope-link'),/^Open issuer-headline/);
assert.equal(window.location.href,localEntry+'?review=07#comparison','Changing basis does not rewrite browser history');
checked='same';
scope.events.change({target:{name:'scope',value:checked}});
assert.equal(val('scope-delta'),'+6,774.043');
assert.equal(elements['scope-result'].dataset.neg,'no');
assert.ok(pageEvents.pageshow?.length,'Resync the comparison on browser history return');
showPage(false);
checked='headline'; // Native browser restore after pageshow, with no input change event.
assert.equal(val('scope-delta'),'+6,774.043','The simulated restoration does not fire change');
assert.ok(tasks.length>=1);
flushTasks();
assert.equal(val('june-total'),'44,669.957');
assert.equal(val('scope-delta'),'−6,541.037');
assert.equal(elements['scope-result'].dataset.neg,'yes');
assert.match(elements['scope-chart'].attributes['aria-label'],/^Issuer headline comparison/);
showPage(true);
checked='same';
flushTasks();
assert.equal(val('june-total'),'31,354.877');
assert.equal(val('scope-delta'),'+6,774.043');
assert.equal(elements['scope-result'].dataset.neg,'no');
assert.match(elements['scope-chart'].attributes['aria-label'],/^Same accounting lines/);
const sortAs=(value,selectedIndex)=>{
 sort.value=value;sort.selectedIndex=selectedIndex;sort.events.change();return list.children.map(x=>x.dataset.order).join(',');
};
assert.equal(sortAs('new',1),'3,5,6,4,1,2');
assert.equal(sortAs('old',2),'2,1,4,3,5,6');
assert.equal(sortAs('topic',0),'1,2,3,4,5,6');
assert.equal(val('sort-status'),'Evidence sorted: by topic.');
for(const [value,selectedIndex,expected,label] of [
 ['new',1,'3,5,6,4,1,2','newest publication'],
 ['old',2,'2,1,4,3,5,6','oldest publication'],
]){
 showPage(false);
 sort.value=value;sort.selectedIndex=selectedIndex; // restored natively, without change
 flushTasks();
 assert.equal(list.children.map(x=>x.dataset.order).join(','),expected,'Cold proof return restores the selected filing order');
 assert.equal(val('sort-status'),'Evidence sorted: '+label+'.');
 const before=reordered;
 showPage(true);flushTasks();
 assert.equal(reordered,before,'BFCache with already-correct order must not detach focused anchors');
}
sortAs('topic',0);
for(const [params,basis,delta] of [
 ['','same','+6,774.043'],
 ['?scope=headline','headline','−6,541.037'],
 ['?scope=same','same','+6,774.043'],
 ['?scope=headline&scope=same','same','+6,774.043'],
 ['?scope=payment','same','+6,774.043'],
 ['?scope=','same','+6,774.043'],
]){
 checked='same'; // fresh document; no native history restoration
 boot(localEntry+params+'#evidence');
 assert.equal(checked,basis,'Cold permalink must select exactly one valid basis');
 assert.equal(val('scope-delta'),delta,'A fresh permalink must reproduce the selected comparison');
 assert.equal(elements['scope-link'].href,localEntry+'?scope='+basis+'#comparison','Permalink stays local and canonical');
}
const viewer=fs.readFileSync(path.join(path.dirname(file),'dmx-workbook.html'),'utf8');
const packet=viewer.match(/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/);
assert.ok(packet,'Workbook viewer carries an embedded local dataset');
const embedded=JSON.parse(zlib.gunzipSync(Buffer.from(packet[1].trim(),'base64')));
// This is an accounting coverage ratio, not the bank-debt scenario or cash available at a due date.
assert.equal(embedded.file,'DMX_Post_IPO_Workpaper.xlsx');
const sourceCells=new Map(embedded.sheets.find(sheet=>sheet.name==='Sources').rows.flatMap(([,cells])=>cells.map(([address,value])=>[address,value])));
const filedWholeVnd=(row,label,role,column='C')=>{
 assert.equal(sourceCells.get('B'+row),label);
 assert.equal(sourceCells.get('E'+row),'VND');
 assert.equal(sourceCells.get('F'+row),role);
 const address=column+row;
 const raw=sourceCells.get(address);
 assert.match(raw,/^\d{1,3}(?:,\d{3})+$/, 'Filed input must be a whole-VND amount: Sources!'+address);
 return BigInt(raw.replaceAll(',',''));
};
const cash=filedWholeVnd(19,'Cash and equivalents, BS 110','BS-A');
const holdings=filedWholeVnd(20,'Short-term investments, BS 120','BS-A');
const borrowing=filedWholeVnd(26,'Short-term debt, BS 321','BS-L');
assert.equal(cash,BigInt(filed.sepCash));
assert.equal(holdings,BigInt(filed.sepInvest));
assert.ok(borrowing>0n,'Coverage ratio requires positive filed short-term borrowings');
const coverageMultiple=(numerator)=>{
 const cents=(200n*numerator+borrowing)/(2n*borrowing);
 return `${cents/100n}.${String(cents%100n).padStart(2,'0')}`;
};
const checkTreasuryCoverage=html=>{
 const text=html.match(/<h3>Confirm liquidity by due date<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1]??'';
 const proof=text.match(/^At 30 Sep, cash alone covers <strong>([\d.]+)×<\/strong> short-term borrowings; cash plus all short-term investments covers <strong>([\d.]+)×<\/strong> on paper\./);
 assert.ok(proof,'Treasury coverage must show cash alone and cash plus all short-term investments over short-term borrowings');
 assert.deepEqual(proof.slice(1),[coverageMultiple(cash),coverageMultiple(cash+holdings)],
   'Treasury coverage ratios must tie to filed September BS codes 110, 120 and 321');
 assert.match(text,/Confirm maturities, pledges and amounts available when needed before giving cash-like credit\./,
   'Treasury coverage is not proof of payment-date cash');
 return proof[0];
};
const coverageCopy=checkTreasuryCoverage(source);
assert.throws(()=>checkTreasuryCoverage(source.replace(coverageCopy,coverageCopy.replace('all short-term investments','ordinary time deposits'))),
 /Treasury coverage must show cash alone and cash plus all short-term investments/);
assert.throws(()=>checkTreasuryCoverage(source.replace(coverageCopy,
 coverageCopy.replace(`>${coverageMultiple(cash+holdings)}×</strong>`,`>${coverageMultiple(cash)}×</strong>`))),
 /Treasury coverage ratios must tie to filed September BS codes/);
// The headline compares CFS 20 / reported IS 60 within each signed 9M period.
const cashConversion=new Map(embedded.sheets.find(sheet=>sheet.name==='Cash Conversion')
 .rows.flatMap(([,cells])=>cells.map(([address,...cell])=>[address,cell])));
const reportedCfo=col=>filedWholeVnd(31,'Cash flow from operations (CFS 20)','CF-OP',col);
const reportedPat=col=>filedWholeVnd(38,'Net profit after tax (IS 60)','IS-PAT',col);
const cfoToPat=(numerator,denominator)=>{
 assert.ok(denominator>0n,'A positive reported PAT is needed for this comparison');
 const tenths=(2000n*numerator+denominator)/(2n*denominator);
 return `${tenths/10n}.${tenths%10n}%`;
};
const expectedCfoRatios=[['D','9M 2025'],['C','9M 2026']].map(([col,period])=>{
 assert.equal(cashConversion.get(col+'8')[0],period);
 assert.equal(cashConversion.get(col+'10')[1],`='Sources'!${col}38/1000000000`);
 assert.equal(cashConversion.get(col+'11')[1],`='Sources'!${col}31/1000000000`);
 const expected=cfoToPat(reportedCfo(col),reportedPat(col));
 assert.deepEqual(cashConversion.get(col+'14').slice(0,2),
  [expected,`=IFERROR(${col}11/${col}10,"n.a.")`],`Cash Conversion!${col}14 must use CFO and PAT from the same 9M period`);
 return expected;
});
const checkCfoRatioCopy=html=>{
 const gate=html.match(/<div\b[^>]*\bid="cash-conversion-review"[^>]*>([\s\S]*?)<details\b/)?.[1]??'';
 const claim=gate.match(/<p>9M operating cash flow \/ net profit after tax fell from <strong>([\d.]+%) to ([\d.]+%)<\/strong>/);
 assert.ok(claim,'Controllership must identify 9M operating cash flow over net profit after tax');
 assert.deepEqual(claim.slice(1),expectedCfoRatios,'Controllership ratio must tie to each signed 9M period, 2025 then 2026');
 return claim[0];
};
const cfoRatioCopy=checkCfoRatioCopy(source);
const wrongPatRatio=cfoToPat(reportedCfo('C'),reportedPat('D'));
assert.throws(()=>checkCfoRatioCopy(source.replace(cfoRatioCopy,
 cfoRatioCopy.replace(`to ${expectedCfoRatios[1]}`,`to ${wrongPatRatio}`))),/ratio must tie to each signed 9M period/);
assert.throws(()=>checkCfoRatioCopy(source.replace(cfoRatioCopy,
 cfoRatioCopy.replace(expectedCfoRatios.join(' to '),[...expectedCfoRatios].reverse().join(' to ')))),/ratio must tie to each signed 9M period/);
// September financing cash and October debt use are different disclosures.
const issueCash=Number(filedWholeVnd(13,'Cash from issuing shares (CFS 31)','CF-FIN'));
assert.ok(Number.isSafeInteger(issueCash),'Signed code 31 cash must retain whole-VND precision');
const ipo=embedded.sheets.find(x=>x.name==='IPO Bridge').rows.flatMap(([,cells])=>cells);
const [,publishedCash,issueCashFormula]=ipo.find(([address])=>address==='C21');
const [,octoberUse]=ipo.find(([address])=>address==='C28');
assert.equal(issueCashFormula,"='Sources'!C13/1000000000");
assert.equal(publishedCash,fmt(issueCash));
assert.equal(sourceCells.get('G13'),'Reported financing cash at 30 Sep');
assert.equal(sourceCells.get('B66'),'CF-FIN');
// July Board allocation is a plan, not a dated repayment. A matching gross total
// does not make the later October composition a valid July comparator.
const plannedCost=filedWholeVnd(11,'Issue costs, July plan','USE');
const plannedDebt=filedWholeVnd(12,'Debt repayment, July plan','USE');
assert.equal(plannedCost+plannedDebt,filedWholeVnd(10,'Gross proceeds disclosed','IPO'));
assert.equal(sourceCells.get('G11'),'7 Jul NQ15 estimate');
assert.equal(sourceCells.get('G12'),'7 Jul NQ15 allocation');
const expectedPlan=[fmt(Number(plannedDebt)),fmt(Number(plannedCost))];
assert.deepEqual(ipo.find(([address])=>address==='C16').slice(1,3),[expectedPlan[0],'=C14-C15']);
assert.deepEqual(ipo.find(([address])=>address==='C15').slice(1,3),[expectedPlan[1],"='Sources'!C11/1000000000"]);
const planPdf=sourceCells.get('G59');
assert.equal(sourceCells.get('B59'),'IPO');
assert.match(planPdf,/\.pdf#page=2$/,'July plan ties to the signed report physical p. 2');
const checkJulyPlan=html=>{
 const row=html.match(/<li>\s*<time datetime="2026-07-07">[^<]+<\/time>([\s\S]*?)<\/li>/)?.[1]??'';
 const statement=row.match(/\bplanned <strong>([0-9,.]+)bn<\/strong> for bank debt after estimated costs of ([0-9,.]+)bn\./i);
 assert.ok(statement,'July timeline must describe the planned debt allocation and estimated costs, not a completed repayment');
 assert.deepEqual(statement.slice(1),expectedPlan,'July timeline must preserve the July plan, not the October use mix');
 assert.ok(row.includes(`href="${planPdf}"`),'July plan must link physical p. 2 of the signed disposition report');
 return statement[0];
};
const planClaim=checkJulyPlan(source);
assert.throws(()=>checkJulyPlan(source.replace(planClaim,planClaim.replace('planned','settled'))),
 /not a completed repayment/);
const revisedCosts=fmt(Number(filedWholeVnd(16,'Issue costs, October revised use','USE')));
assert.throws(()=>checkJulyPlan(source.replace(planClaim,planClaim.replace(expectedPlan[0],octoberUse).replace(expectedPlan[1],revisedCosts))),
 /preserve the July plan, not the October use mix/);
const signedCashPdf=sourceCells.get('G66');
assert.match(signedCashPdf,/\.pdf#page=11$/,'Code 31 ties to the signed financing statement page');
const checkSeptemberFinancing=html=>{
 const event=html.match(/<li>\s*<time datetime="2026-09-30">[^<]+<\/time>\s*<h3>Financing statement<\/h3>([\s\S]*?)<\/li>/)?.[1]??'';
 assert.match(event,/\bnine-month\b/i,'September financing must state the signed cumulative period');
 const amount=event.match(/\bcode 31\b[^<]*<strong>([0-9,.]+)bn<\/strong>/i)?.[1];
 assert.equal(amount,publishedCash,'September financing timeline must match filed 9M code 31, not October debt use');
 assert.ok(event.includes(`href="${signedCashPdf}"`),'September financing timeline must link signed code 31 evidence');
 const proof=html.match(/<p data-proof="financing">([\s\S]*?)<\/p>/)?.[1]??'';
 const workbookHref=proof.match(/href="(\.\/dmx-workbook\.html\?[^"]+)"/)?.[1];
 assert.ok(workbookHref,'The financing evidence row must link the saved workbook cell');
 const route=new URL(workbookHref.replaceAll('&amp;','&'),'https://draft.invalid/');
 assert.equal(route.searchParams.size,2,'Financing evidence needs one sheet and one cell');
 assert.deepEqual([route.searchParams.getAll('sheet'),route.searchParams.getAll('cell')],[['IPO Bridge'],['C21']],
  'Financing evidence must link IPO Bridge!C21 (September code 31), not October debt use');
 return {event,proof,workbookHref};
};
const financing=checkSeptemberFinancing(source);
assert.throws(()=>checkSeptemberFinancing(source.replace(financing.event,financing.event.replace(`>${publishedCash}bn<`,`>${octoberUse}bn<`))),
 /September financing timeline must match filed 9M code 31/);
assert.throws(()=>checkSeptemberFinancing(source.replace(financing.proof,financing.proof.replace(financing.workbookHref,
 financing.workbookHref.replace('cell=C21','cell=C28')))),
 /Financing evidence must link IPO Bridge!C21/);
// Direct workbook handoff for the exact balance-sheet cash tie, not the adjacent CFS 70 control.
const closingCheck=embedded.sheets.find(s=>s.name==='Checks').rows.find(([row])=>row===17)[1];
const closingModel=embedded.sheets.find(s=>s.name==='Cash and Debt').rows;
const entryCell=(rows,addr)=>rows.flatMap(([,cells])=>cells).find(([coordinate])=>coordinate===addr);
assert.deepEqual(closingCheck.find(([a])=>a==='C17').slice(1,3),
 ['0.000000',"='Cash and Debt'!C32-'Sources'!C19/1000000000"]);
assert.equal(closingCheck.find(([a])=>a==='E17')[1],'Reported BS 110');
assert.deepEqual(entryCell(closingModel,'C32').slice(1,3),[fmt(Number(cash)),'=SUM(C27:C31)']);
assert.deepEqual(entryCell(closingModel,'C9').slice(1,3),[fmt(Number(cash)),"='Sources'!C19/1000000000"]);
const cashTieCard=html=>{
 const section=html.split('<section id="workbook">')[1]?.split('</section>')[0]??'';
 const panel=section.match(/<h3>Distinguish cash from investments<\/h3>([\s\S]*?)<\/div>/)?.[1]??'';
 const href=panel.match(/href="([^"]+)">Check the September closing cash tie \(C17\)<\/a>/)?.[1];
 assert.ok(href,'The Cash and Debt audit card must link its September closing cash tie');
 const local=new URL(href.replaceAll('&amp;','&'),'https://draft.invalid/case/');
 assert.equal(local.origin+local.pathname,'https://draft.invalid/case/dmx-workbook.html','Cash tie must link the local signed-filing viewer');
 assert.equal(local.hash,'');
 assert.deepEqual([...local.searchParams],[['sheet','Checks'],['cell','C17']],
  'Cash tie must open exactly Checks!C17 (BS 110), not the adjacent CFS 70 control or a scenario');
 for(const address of ['C9','C10','C11'])assert.ok(panel.includes(`href="./dmx-workbook.html?sheet=Cash%20and%20Debt&amp;cell=${address}"`),
  'Preserve the original Cash and Debt link at '+address);
 assert.match(panel,/arithmetical agreement only, not usable cash or approval to change the valuation/,
  'Cash tie must not approve liquidity or a valuation change');
 return href;
};
const cashTieHref=cashTieCard(source);
assert.throws(()=>cashTieCard(source.replace(cashTieHref,cashTieHref.replace('cell=C17','cell=C16'))),/exactly Checks!C17/);
assert.throws(()=>cashTieCard(source.replace(cashTieHref,cashTieHref.replace('?sheet=','?book=treasury&amp;sheet='))),/exactly Checks!C17/);
assert.throws(()=>cashTieCard(source.replace('Check the September closing cash tie','Check the June closing cash tie')),/must link its September/);
assert.throws(()=>cashTieCard(source.replace('not usable cash or approval to change the valuation','now usable for debt')),/must not approve liquidity/);
// The lender-date gate compares the signed 9M repayment outflow and the later proceeds-only report.
const checksDebtRepayment=(html)=>{
 const panel=html.match(/<div class="gate" id="financing-review">([\s\S]*?)<\/div>/)?.[1]??'';
 const proof=[...panel.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)];
 assert.equal(proof.length,2,'The lender-date gate must expose two separated repayment proofs');
 const expected=[
  ['Cash and Debt','C23','9M principal repayments (code 34)'],
  ['IPO Bridge','C28','IPO funds reported used for debt through 23 Oct'],
 ];
 for(const [[,href,caption],[sheet,cell,label]] of proof.map((link,i)=>[link,expected[i]])){
  const route=new URL(href.replaceAll('&amp;','&'),'https://draft.invalid/case/');
  assert.equal(route.origin+route.pathname,'https://draft.invalid/case/dmx-workbook.html','Repayment proof must use the local filing viewer');
  assert.equal(route.hash,'');
  assert.deepEqual([...route.searchParams],[['sheet',sheet],['cell',cell]],'Repayment proof cannot substitute issuance, net debt or the other evidence basis');
  assert.equal(caption,label,'Repayment proof must name its actual reporting basis');
 }
 assert.match(panel,/the consolidated principal cash outflow through 30 September.*cover only offering proceeds from the 30 June close/s,
  'Keep the 9M group cash outflow and October offering-only scopes separate');
 assert.match(panel,/Do not subtract one from the other: neither identifies lender value dates or the IPO-funded share booked by 30 Sep/,
  'Do not infer lender dates or the amount of IPO-funded repayments through September');
 return {panel,sep:proof[0][1],oct:proof[1][1]};
};
const cashRepayment=sourceCells.get('C29');
assert.match(cashRepayment,/^\([1-9][\d,]+\)$/,'Signed CFS code 34 must remain an outflow');
assert.equal(sourceCells.get('B29'),'Principal repaid (CFS 34, signed)');
assert.equal(sourceCells.get('F29'),'CF-FIN');
assert.equal(sourceCells.get('G29'),'Aggregate; not traced to IPO');
assert.equal(sourceCells.get('C66'),'9M 2026');
assert.deepEqual(entryCell(closingModel,'C23').slice(1,3),
 [fmt(-Number(cashRepayment.slice(1,-1).replaceAll(',',''))).replace(/^-(.+)$/,'($1)'),"='Sources'!C29/1000000000"]);
const reportedUse=filedWholeVnd(17,'Debt repayment, October use report','USE');
assert.deepEqual(ipo.find(([a])=>a==='C28').slice(1,3),[fmt(Number(reportedUse)),"='Sources'!C17/1000000000"]);
assert.equal(sourceCells.get('C60'),'23 Oct 2026');
assert.match(sourceCells.get('G60'),/\.pdf#page=3$/);
const {panel:repayments,sep:sepRepayments,oct:octUse}=checksDebtRepayment(source);
for(const [href,wrong] of [[sepRepayments,sepRepayments.replace('cell=C23','cell=C24')],
 [octUse,octUse.replace('cell=C28','cell=C21')],[sepRepayments,sepRepayments.replace('?sheet=','?book=treasury&amp;sheet=')]]){
 assert.throws(()=>checksDebtRepayment(source.replace(repayments,repayments.replace(href,wrong))),/cannot substitute/);
}
assert.throws(()=>checksDebtRepayment(source.replace(repayments,repayments.replace('consolidated principal cash outflow through 30 September','IPO-only repayments in September'))),/Keep the 9M group/);
assert.throws(()=>checksDebtRepayment(source.replace(repayments,repayments.replace('Do not subtract one from the other: neither identifies','Subtract one from the other to identify'))),/Do not infer lender dates/);
// Compare the two signed flow adjustments, not BS 311 stocks or supplier disbursements.
const checkPayablesCashProof=html=>{
 const panel=html.match(/<div\b[^>]*\bid="cash-conversion-review"[^>]*>([\s\S]*?)<details\b/)?.[1]??'';
 const proof=panel.match(/<p class="small" id="payables-cash-proof">([\s\S]*?)<\/p>/)?.[1]??'';
 const links=[...proof.matchAll(/href="([^"]+)">([^<]+)<\/a>/g)];
 assert.equal(links.length,2,'Controllership must expose both exact period-matched payables proofs');
 for(const [[,href,label],[year,cell]] of links.map((link,i)=>[link,[[2026,'C19'],[2025,'D19']][i]])){
  assert.equal(label,'9M '+year+' payables adjustment','Label each dated payables adjustment, not a balance');
  const route=new URL(href.replaceAll('&amp;','&'),'https://draft.invalid/case/');
  assert.equal(route.origin+route.pathname,'https://draft.invalid/case/dmx-workbook.html');
  assert.equal(route.hash,'');
  assert.deepEqual([...route.searchParams],[['sheet','Cash Conversion'],['cell',cell]],
   'Payables proof cannot substitute a stock, another period or a different workbook');
 }
 assert.match(proof,/payables cash-flow adjustment \(code 11\).*aggregate cash-flow adjustment, not the trade payables balance \(BS 311\) or cash paid to suppliers/s,
  'The signed adjustment is not a trade payables stock or supplier cash payment');
 return {proof,current:links[0][1],prior:links[1][1]};
};
const payablesModel=embedded.sheets.find(s=>s.name==='Cash Conversion').rows;
assert.equal(entryCell(payablesModel,'B19')[1],'Payables cash effect');
assert.equal(sourceCells.get('B42'),'Payables cash effect (CFS 11)');
assert.equal(sourceCells.get('E42'),'VND');
assert.equal(sourceCells.get('F42'),'CF-OP');
assert.match(sourceCells.get('G65'),/\.pdf#page=10$/);
for(const [col,period,raw] of [['C','9M 2026','3,062,601,350,266'],['D','9M 2025','5,598,412,163,235']]){
 assert.equal(sourceCells.get(col+'42'),raw,'Both signed code 11 amounts are positive');
 assert.equal(entryCell(payablesModel,col+'8')[1],period);
 assert.deepEqual(entryCell(payablesModel,col+'19').slice(1,3),[fmt(Number(raw.replaceAll(',',''))), "='Sources'!"+col+'42/1000000000']);
}
const {proof:payablesProof,current:currentPayables,prior:priorPayables}=checkPayablesCashProof(source);
for(const [href,wrong] of [[currentPayables,currentPayables.replace('C19','C30')],[priorPayables,priorPayables.replace('D19','C19')],
 [currentPayables,currentPayables.replace('C19','C24')],[priorPayables,priorPayables.replace('?sheet=','?book=treasury&amp;sheet=')]]){
 assert.throws(()=>checkPayablesCashProof(source.replace(payablesProof,payablesProof.replace(href,wrong))),/cannot substitute/);
}
assert.throws(()=>checkPayablesCashProof(source.replace(payablesProof,payablesProof.replace('not the trade payables balance (BS 311) or cash paid to suppliers','the cash paid to suppliers'))),/not a trade payables stock/);
const deepLinks=[...source.matchAll(/href="(\.\/dmx-workbook\.html\?[^"]+)"/g)].map(x=>new URL(x[1].replaceAll('&amp;','&'),'https://draft.invalid/case/'));
const workbookSection=source.split('<section id="workbook">')[1]?.split('</section>')[0]??'';
const workbookLinks=[...workbookSection.matchAll(/href="\.\/dmx-workbook\.html\?[^"]+"/g)];
assert.equal(workbookLinks.length,8,'Eight exact cells in the dedicated walkthrough');
const verified=deepLinks.map(link=>{
 const name=link.searchParams.get('sheet');
 const addr=link.searchParams.get('cell');
 const sheet=embedded.sheets.find(x=>x.name===name);
 assert.ok(sheet,'Workbook sheet '+name+' exists');
 const cell=sheet.rows.flatMap(row=>row[1]).find(c=>c[0]===addr);
 assert.ok(cell,'Workbook '+name+'!'+addr+' exists');
 assert.ok(cell[1]!==''&&cell[1]!==null,'Workbook '+name+'!'+addr+' contains a saved value');
 return name+'!'+addr+': '+cell[1];
});
console.log('Checks passed: static evidence rows, filed Treasury coverage, same-period CFO/PAT, July plan, separate lender-date repayment and payables adjustment proofs, September financing and closing cash lineage, both comparison bases, history and source links. No browser layout test in this script.');
console.log('Workpaper deep links:',verified.join(' · '));
