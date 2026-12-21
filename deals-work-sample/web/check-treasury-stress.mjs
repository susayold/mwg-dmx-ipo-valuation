// Offline check of the source-linked payment-date worksheet. No dependencies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const read = file => fs.readFileSync(new URL(file,import.meta.url),'utf8');
const page = read('dmx-treasury-stress.html');
const script = id => page.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`))[1];
const model=script('treasury-model');
const m=vm.runInNewContext(model+'\nDMXTreasury;',{}, {timeout:1000});
const viewer=read('dmx-workbook.html');
const packet=viewer.match(/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/);
const book=JSON.parse(zlib.gunzipSync(Buffer.from(packet[1].trim(),'base64')));
const sheet=name=>book.sheets.find(s=>s.name===name);
const cell=(name,addr)=>sheet(name).rows.flatMap(([,cells])=>cells).find(([key])=>key===addr);
for(const [key,addr] of [['cash','C19'],['deposits','C21'],['debt','C26']]){
  assert.equal(m.FILED[key],BigInt(cell('Sources',addr)[1].replaceAll(',','')),`filed input Sources!${addr}`);
}
const shown=[...page.matchAll(/<td class="num">([^<]+)<\/td>/g)].map(([,num])=>num);
assert.deepEqual(shown,['C9','C12','C10'].map(addr=>cell('Cash and Debt',addr)[1]));
const links=[...page.matchAll(/href="(\.\/dmx-workbook\.html\?[^"#]+)"/g)]
  .map(([,local])=>new URL(local.replaceAll('&amp;','&'),'https://draft.invalid/').searchParams);
assert.equal(links.filter(k=>!k.has('book')).length,3,'Expected exactly three filed workbook proofs');
// A nonblank cell can still be the wrong financial proof (e.g. total
// investments instead of ordinary deposits). Bind each row to both records.
const sourceProofs=[
  ['Cash and equivalents · code 110','C9','C19','G61'],
  ['Main time-deposit line · Note 5','C12','C21','G68'],
  ['Short-term borrowings · code 321','C10','C26','G62'],
];
const filedRow=(html,label)=>{
  const table=html.match(/<section\b[^>]*\bid="filed"[^>]*>([\s\S]*?)<\/section>/)?.[1]??'';
  const rows=[...table.matchAll(/<tr>\s*<th scope="row">([^<]+)<\/th>([\s\S]*?)<\/tr>/g)]
    .filter(([,heading])=>heading===label);
  assert.equal(rows.length,1,'Expected one filed proof row: '+label);
  return rows[0][0];
};
const checkFiledProofs=html=>{
  for(const [label,addr,source,pdfCell] of sourceProofs){
    assert.equal(cell('Cash and Debt',addr)[2],`='Sources'!${source}/1000000000`,
      `Cash and Debt!${addr} must trace the right raw-VND amount for ${label}`);
    const targets=[...filedRow(html,label).matchAll(/href="([^"]+)"/g)].map(([,href])=>href.replaceAll('&amp;','&'));
    assert.equal(targets.length,2,'Expected one filed worksheet and one signed PDF for '+label);
    const local=targets.find(href=>href.startsWith('./dmx-workbook.html?'));
    assert.ok(local,'Filed workbook proof is missing: '+label);
    assert.deepEqual([...new URL(local,'https://draft.invalid/').searchParams].sort(),
      [['cell',addr],['sheet','Cash and Debt']],`Filed workbook proof for ${label} must reach Cash and Debt!${addr}`);
    assert.ok(targets.includes(cell('Sources',pdfCell)[1]),'Filed PDF proof must match its source row: '+label);
  }
};
checkFiledProofs(page);
const depositProof=filedRow(page,sourceProofs[1][0]);
const conflictingProof='<a href="./dmx-workbook.html?sheet=Cash%20and%20Debt&amp;cell=C11">Conflicting investment proof</a>';
assert.throws(()=>checkFiledProofs(page.replace(depositProof,depositProof.replace('</td></tr>',conflictingProof+'</td></tr>'))),
  /Expected one filed worksheet and one signed PDF for Main time-deposit/);
assert.throws(()=>checkFiledProofs(page.replace(depositProof,depositProof.replace('cell=C12','cell=C11'))),
  /Filed workbook proof.*must reach Cash and Debt!C12/);
assert.throws(()=>checkFiledProofs(page.replace(depositProof,depositProof.replace('#page=25','#page=5'))),
  /Filed PDF proof must match its source row: Main time-deposit/);
const companion=links.filter(k=>k.has('book'));
assert.deepEqual(companion.map(k=>[...k]),['C29','C34'].map(id=>[['book','treasury'],['sheet','Treasury Stress'],['cell',id]]));
const workbookProofAnchors=[...page.matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)]
  .filter(([,attrs])=>/\bhref="\.\/dmx-workbook\.html\?/.test(attrs));
assert.equal(workbookProofAnchors.length,links.length,'Protect each existing saved workbook proof');
for(const [,attrs,label] of workbookProofAnchors){
  assert.match(attrs,/\btarget="_blank"/,'Saved workbook proof must leave the active scenario open: '+label);
  assert.match(attrs,/\brel="noopener"/,'Saved proof must not receive the scenario tab as opener: '+label);
  assert.match(label,/opens in a new tab/,'Announce the separate proof tab in the visible link');
}
const treasuryPacket=viewer.match(/<script id="treasury-data" type="application\/octet-stream">([^<]+)<\/script>/);
assert.ok(treasuryPacket,'Treasury mode must contain its exact saved values');
const treasury=JSON.parse(zlib.gunzipSync(Buffer.from(treasuryPacket[1].trim(),'base64')));
const exampleSheet=treasury.sheets.find(s=>s.name==='Treasury Stress');
const exampleCells=exampleSheet.rows.flatMap(([,cells])=>cells);
assert.ok(exampleCells.find(c=>c[0]==='C29'&&c[2]),'CTA reaches the saved headroom formula');
assert.deepEqual(exampleCells.find(c=>c[0]==='C34')?.slice(1,3),['33.53%','=IF($C$7="Ready",IF(C33<C31,C32+1,C32)/10000,"")'],'Threshold link reaches the exact saved percentage and formula');
const comparison=read('dmx-ipo-liquidity.html').match(/<section id="comparison">([\s\S]*?)<\/section>/)?.[1];
assert.match(comparison??'',/href="\.\/dmx-treasury-stress\.html#test-title"/);
assert.match(page,/id="test-title"/);
assert.match(page,/The workbook opens its saved example, not your edits here\./);
const filingURL='https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf';
const signedFilingAnchors=[...page.matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)]
  .map(([,attrs,label])=>({attrs,label,href:attrs.match(/\bhref="([^"]+)"/)?.[1]}))
  .filter(a=>a.href?.startsWith(filingURL+'#page='));
assert.deepEqual(signedFilingAnchors.map(a=>Number(new URL(a.href).hash.slice(6))).sort((a,b)=>a-b),[5,7,25,36],
  'Keep the four exact signed physical PDF viewer pages');
const dueHelp=page.match(/<p\b[^>]*\bid="due-help"[^>]*>([\s\S]*?)<\/p>/)?.[1];
assert.ok(dueHelp?.includes('0% is a sensitivity, not the filed schedule.'),'The debt input must distinguish zero sensitivity from the filing');
assert.ok(signedFilingAnchors.some(({href,label})=>href===filingURL+'#page=36'&&
  label.startsWith('Note 22.1, PDF p. 36')&&dueHelp?.includes('href="'+href+'"')),
  'The debt input help must link the exact signed Note 22.1 page');
for(const {attrs,label} of signedFilingAnchors){
  assert.match(attrs,/\btarget="_blank"/,'Signed filing proof must leave the active scenario open: '+label);
  assert.match(attrs,/\brel="noopener noreferrer"/,'External filer must not receive an opener or referrer');
  assert.match(label,/opens in a new tab/,'Announce the separate signed PDF tab in the visible link');
}
for(const from of ['deals-portfolio.html','dmx-ipo-liquidity.html'])assert.match(read(from),/href="\.\/dmx-treasury-stress\.html"/);
assert.match(page,/<noscript>[\s\S]*?331\.058bn modeled headroom[\s\S]*?bank-principal-only example excludes loan interest and bank fees and is not evidence of funding[\s\S]*?<\/noscript>/);
assert.match(page,/Keep the 13 July valuation frozen/);
const bankDebtScope=page.match(/<p\b[^>]*\bid="bank-debt-scope"[^>]*>([\s\S]*?)<\/p>/)?.[1];
const checkPrincipalScope=text=>{
 const note=text.match(/<p\b[^>]*\bid="bank-debt-scope"[^>]*>([\s\S]*?)<\/p>/)?.[1]??'';
 assert.match(note,/<strong>Bank principal only\.<\/strong>[\s\S]*reported short-term borrowing principal \(code 321\)\. They exclude loan interest and bank fees\./,
  'Treasury must say that principal is modeled and loan interest and bank fees are excluded');
 assert.match(note,/96\.738bn of accrued borrowing interest at 30 September; that balance is not a payment schedule\./,
  'Note 19 borrowing interest is a filed balance, not a cash due date');
 const interestProof='https://staticfile.hsx.vn/Uploads/UploadDocuments/2508847/20261028%20-%20DMX%20-%20BCTC%20hop%20nhat%20Quy%203.2026%20V%20-%20Esign.pdf#page=34';
 assert.ok(note.includes('href="'+interestProof+'" target="_blank" rel="noopener noreferrer">Signed Note 19, PDF p. 34 (opens in a new tab)'),
  'Treasury must link the exact signed Note 19 without closing the live scenario');
 return note;
};
const principalScope=checkPrincipalScope(page);
assert.throws(()=>checkPrincipalScope(page.replace(principalScope,principalScope.replace('They exclude loan interest and bank fees.','They include loan interest and bank fees.'))),
 /loan interest and bank fees are excluded/);
assert.throws(()=>checkPrincipalScope(page.replace(principalScope,principalScope.replace('that balance is not a payment schedule','it falls due on the scenario horizon'))),
 /filed balance, not a cash due date/);
assert.throws(()=>checkPrincipalScope(page.replace(principalScope,principalScope.replace('#page=34','#page=35'))),
 /link the exact signed Note 19/);
assert.match(bankDebtScope??'',/24 December 2026.*falls within the 90-day horizon but is not deducted here/);
const dividendNotice='https://staticfile.hsx.vn/Uploads/UploadDocuments/2518967/20261203%20-%20DMX%20-%20TB%20ngay%20DKCC%20tam%20ung%20co%20tuc%20bang%20tien%20mat%20nam%202026.pdf#page=1';
assert.ok(bankDebtScope.includes('href="'+dividendNotice+'" target="_blank" rel="noopener noreferrer"'),
  'The outcome must link to the signed dividend notice without closing the live scenario');
assert.ok(page.indexOf('id="result"')<page.indexOf('id="bank-debt-scope"')&&
  page.indexOf('id="bank-debt-scope"')<page.indexOf('id="result-body"'),
  'Bank-debt scope belongs by the live result, including when the result table is hidden');
assert.match(page,/>Modeled cash and bank principal by selected horizon</);
assert.doesNotMatch(page,/<(?:script|iframe|embed|object)\b[^>]*\b(?:src|data)=/i);

// The initial browser controls and Worked example must match the pinned saved
// workbook, not another hypothetical case that happens to pass model tests.
const inputCells={horizon:'C9',due:'C10',eligible:'C11',reserve:'C12'};
const savedCell=address=>exampleCells.find(([cell])=>cell===address)?.[1];
const defaults=Object.fromEntries(Object.entries(inputCells).map(([key,addr])=>{
  const value=savedCell(addr);
  assert.equal(typeof value,'string',`saved Treasury Stress!${addr} is missing`);
  return [key,value.replaceAll(',','').replace(/%$/,'')];
}));
const expectedOpening=m.parse(defaults);
assert.ok(expectedOpening.terms,'Saved Treasury Stress assumptions must be valid');
const attr=(attrs,name)=>attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const one=(html,pattern,id)=>{
  const matches=[...html.matchAll(pattern)].filter(([,attrs])=>attr(attrs,'id')===id);
  assert.equal(matches.length,1,`expected one treasury control #${id}`);
  return matches[0];
};
const compareOpening=(inputs,description)=>{
  const actual=m.parse(inputs);
  assert.ok(actual.terms,`${description} contains invalid input: ${JSON.stringify(actual.errors)}`);
  for(const [id,addr] of Object.entries(inputCells))
    assert.equal(actual.terms[id==='reserve'?'floor':id],expectedOpening.terms[id==='reserve'?'floor':id],
      `${description} #${id} must match saved Treasury Stress!${addr}`);
};
const readOpening=html=>{
  const [,,horizonOptions]=one(html,/<select\b([^>]*)>([\s\S]*?)<\/select>/g,'horizon');
  const options=[...horizonOptions.matchAll(/<option\b([^>]*)>/g)].map(([,attrs])=>attrs);
  const selected=options.findLast(attrs=>/(?:^|\s)selected(?=\s|=|$)/.test(attrs))??options[0];
  assert.ok(selected,'Treasury horizon must have a selectable value');
  return Object.fromEntries(Object.keys(inputCells).map(id=>[id,attr(id==='horizon'
    ?selected:one(html,/<input\b([^>]*)>/g,id)[1],'value')]));
};
const openingInputs=readOpening(page);
compareOpening(openingInputs,'Treasury page opening');
const alterEligibility=value=>page.replace(one(page,/<input\b([^>]*)>/g,'eligible')[0],
  source=>source.replace(/\bvalue="[^"]*"/,`value="${value}"`));
assert.throws(()=>compareOpening(readOpening(alterEligibility('20')),'Treasury page opening'),
  /#eligible must match saved Treasury Stress!C11/);
assert.throws(()=>compareOpening(readOpening(alterEligibility('')),'Treasury page opening'),
  /contains invalid input:.*"eligible"/);
compareOpening(readOpening(alterEligibility(defaults.eligible)),'Equivalent opening');
const evaluate=override=>{
  const p=m.parse({...defaults,...override});assert.ok(p.terms,JSON.stringify(p.errors));return m.evaluate(p.terms);
};
const example=evaluate();
assert.equal(example.headroom,331057535528n);
assert.equal(example.minimum,7502209708757n);
assert.equal(example.minimumBps,3353n);
const december=evaluate({horizon:'90'});
assert.equal(december.horizon,'29 December 2026');
assert.equal(december.headroom,example.headroom,'The signed dividend notice does not change this bank-debt-only calculation');
assert.equal(december.minimumBps,example.minimumBps);
const stress=evaluate({eligible:'20'});
assert.equal(stress.headroom,-3026056997737n);
assert.equal(stress.minimum,example.minimum);
assert.equal(evaluate({eligible:'33.52'}).headroom,-177765088n);
assert.equal(evaluate({eligible:'33.53'}).headroom,2060311268n);
assert.equal(evaluate({horizon:'60',due:'0',eligible:'0',reserve:'0'}).headroom,5359013211593n);
assert.equal(evaluate({horizon:'60',due:'0',eligible:'0',reserve:'6000'}).headroom,-640986788407n);
const impossible=evaluate({horizon:'90',due:'100',eligible:'100',reserve:'7000'});
assert.equal(impossible.horizon,'29 December 2026');
assert.equal(impossible.possible,false);
assert.equal(impossible.headroom,-982669074006n);
for(const [key,value] of [['due',''],['eligible',' '],['reserve',''],['reserve','100000.001'],['due','1e2'],['due','50%'],['due','-1'],['due','100.01'],['eligible','2.755'],['reserve','1.0001'],['reserve','2,000'],['horizon','__proto__'],['horizon','29']]){
  assert.ok(m.parse({...defaults,[key]:value}).errors?.[key],`${key} must reject ${JSON.stringify(value)}`);
}
assert.equal(evaluate({due:'0.01',eligible:'0.01',reserve:'0.001'}).maturities,2172244585n);
assert.equal(evaluate({due:'0.01',eligible:'0.01',reserve:'0.001'}).floor,1000000n);
// Across regular input slices, each eligible rate increases headroom monotonically;
// for possible thresholds, one discrete 0.01%-point step less must not cover.
const rateInput=bps=>(Number(bps)/100).toFixed(2);
let thresholdChecks=0;
for(let due=0;due<=100;due+=5)for(let reserve=0;reserve<=8000;reserve+=500){
  const params={due:String(due),reserve:String(reserve)};
  const init=evaluate({...params,eligible:'0'});
  assert.ok(evaluate({...params,eligible:'35'}).headroom>init.headroom);
  if(init.possible&&init.minimumBps>0){
    assert.ok(evaluate({...params,eligible:rateInput(init.minimumBps)}).headroom>=0n);
    assert.ok(evaluate({...params,eligible:rateInput(init.minimumBps-1n)}).headroom<0n);
    thresholdChecks++;
  }
}

// UI smoke: synthetic events, not a replacement for browser keyboard/layout QA.
const nodes=Object.fromEntries([...page.matchAll(/\bid="([\w-]+)"/g)].map(([,id])=>[id,{
  hidden:true, dataset:{}, attrs:{}, events:{}, value:openingInputs[id], textContent:'', focused:false,
  addEventListener(name,run){this.events[name]=run;},setAttribute(k,v){this.attrs[k]=v;},
  removeAttribute(k){delete this.attrs[k];},focus(){this.focused=true;},
}]));
const pageEvents={},tasks=[];
vm.runInNewContext(model+'\n'+script('treasury-ui'),{
  document:{getElementById:id=>nodes[id]},
  window:{addEventListener(name,handler){pageEvents[name]=handler;}},
  setTimeout(handler,delay){assert.equal(delay,0);tasks.push(handler);},
},{timeout:1000});
const browserReturn=persisted=>pageEvents.pageshow?.({persisted});
const flush=()=>{while(tasks.length)tasks.shift()();};
assert.equal(nodes.calculator.hidden,false);
assert.equal(nodes.headroom.textContent,'331.058 VND bn');
assert.equal(nodes.result.dataset.state,'surplus');
browserReturn(false);
nodes.horizon.value='90'; // The browser restores the native select after pageshow, with no change event.
flush();
assert.equal(nodes['result-body'].hidden,true,'History-restored horizon must not show a result from another date');
assert.equal(nodes.headroom.hidden,true);
assert.equal(nodes['result-title'].textContent,'Inputs changed');
const submit=()=>nodes['scenario-form'].events.submit({preventDefault(){}});
submit();
assert.match(nodes['result-description'].textContent,/29 December 2026/);
browserReturn(false);
nodes.horizon.value='60';
nodes.horizon.events.change();
submit(); // A deliberate run before the deferred history check must win.
flush();
assert.equal(nodes['result-body'].hidden,false);
assert.match(nodes['result-description'].textContent,/29 November 2026/);
browserReturn(true);flush();
assert.equal(nodes['result-body'].hidden,false,'An already current BFCache result must stay visible');
nodes['case-example'].events.click();
compareOpening(Object.fromEntries(Object.keys(inputCells).map(id=>[id,nodes[id].value])),'Worked example preset');
assert.equal(nodes.headroom.textContent,'331.058 VND bn');
nodes['case-stress'].events.click();
assert.equal(nodes.result.dataset.state,'gap');
assert.equal(nodes.headroom.textContent,'3,026.057 VND bn');
nodes.eligible.value='';nodes.eligible.events.input();
assert.equal(nodes['result-body'].hidden,true);
assert.equal(nodes['result-title'].textContent,'Inputs changed');
submit();
assert.equal(nodes.eligible.attrs['aria-invalid'],'true');
assert.equal(nodes.eligible.focused,true);
assert.equal(nodes['result-body'].hidden,true);
nodes.eligible.value='0';nodes.horizon.value='60';submit();
assert.equal(nodes.eligible.attrs['aria-invalid'],undefined);
assert.equal(nodes['result-body'].hidden,false);
assert.match(nodes['result-description'].textContent,/29 November 2026/);
assert.equal(nodes['out-eligible'].textContent,'0.000');
assert.equal(nodes['out-net'].textContent,'-7,502.210');
console.log(`PASS: 3 filed balances with exact worksheet/PDF proof; ${thresholdChecks} break-even boundary pairs; 13 invalid inputs; UI opening/preset parity, stale-result, history-horizon, gap and recovery checks.`);
