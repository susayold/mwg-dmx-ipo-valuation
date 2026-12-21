#!/usr/bin/env node
/**
 * DMX workbook navigation runtime gate (Node 24+, no packages).
 * From repo root: node deals-work-sample/web/check-workbook-navigation.mjs --self-test
 * Runs the production inline script and gzip payloads with a minimal desktop DOM.
 * Not a visual/browser layout, operating-system clipboard, or Excel recalculation test.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setImmediate} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {gzipSync,gunzipSync} from 'node:zlib';
import vm from 'node:vm';

const {values:options}=parseArgs({options:{
  case:{type:'string'}, viewer:{type:'string'}, brief:{type:'string'}, stress:{type:'string'}, 'self-test':{type:'boolean'},
}});
const base=options.case ? resolve(options.case) : fileURLToPath(new URL('../',import.meta.url));
const web=file=>resolve(base,'web',file);
const read=file=>readFileSync(file,'utf8');
const viewer=read(options.viewer ?? web('dmx-workbook.html'));
const brief=read(options.brief ?? web('dmx-ipo-liquidity.html'));
const portfolio=read(web('deals-portfolio.html'));
const stress=read(options.stress ?? web('dmx-treasury-stress.html'));

const entry=new URL('https://case.invalid/portfolio-checkout/deals-work-sample/web/dmx-workbook.html');
const evidenceFile='DMX_Post_IPO_Workpaper.xlsx';
const treasuryFile='DMX_Treasury_Stress.xlsx';
const evidenceSha='ea406f90cd3ea66e992677d31e41ed041f35e1a1d73875ed3eddb9f4448442a1';
const treasurySha='e983c8e6d24abd4977343ebe105a9f3943149f98a0cd8ffcc06c2f6f8ec009f9';
const hash=data=>createHash('sha256').update(data).digest('hex');
const hrefs=html=>[...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
const cite=(file,sheet,cell)=>"'["+file+"]"+sheet+"'!"+cell;
const formulaDatedIssue="='Sources'!C13/1000000000";
const savedTreasury={
  C29:{value:'331,057,535,528',formula:'=IF($C$7="Ready",C28-SUM(C26:C27),"")'},
  C34:{value:'33.53%',formula:'=IF($C$7="Ready",IF(C33<C31,C32+1,C32)/10000,"")'},
};

function openInlineViewer(html,url,clipboard='available',allowObjectURL=true,navigation={}){
  const body=html.match(/<script>([\s\S]+?)<\/script>/)?.[1];
  assert.ok(body,'Production inline viewer script missing');
  const packets=new Map([...html.matchAll(/<script id="([\w-]+)" type="application\/octet-stream">([^<]+)<\/script>/g)]
    .map(([,id,encoded])=>[id,encoded]));
  const nodes=new Map(), downloaded=[], blobs=new Map(), copies=[], decodes=[];
  const panelId=html.match(/<div id="([\w-]+)" role="tabpanel" aria-labelledby="active">/)?.[1];
  const evidenceDownload=html.match(/<a\b[^>]*\bid="download"\s+href="([^"]+)"\s+download>/)?.[1];
  let release;

  class Element {
    constructor(tag,text=''){
      Object.assign(this,{tag,textContent:text,children:[],attrs:{},dataset:{},events:{},style:{}});
      this.classList={add(){},remove(){}};
    }
    setAttribute(k,v){this.attrs[k]=v;}
    getAttribute(k){return this.attrs[k]??null;}
    querySelector(selector){
      assert.equal(selector,'a[href]','Expected search for the selected cell’s actionable link');
      return this.children.find(el=>el.tag==='a'&&el.href)??null;
    }
    removeAttribute(k){delete this.attrs[k];}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    addEventListener(k,f){this.events[k]=f;}
    insert(tag){const item=new Element(tag);this.append(item);return item;}
    createTHead(){return this.insert('thead');}
    createTBody(){return this.insert('tbody');}
    insertRow(){return this.insert('tr');}
    insertCell(){return this.insert('td');}
    select(){this.selected=true;}
    focus(){document.activeElement=this;}
    getBoundingClientRect(){return this.bounds??{top:0,bottom:0};}
    scrollIntoView(options){this.scrollOptions=options;}
    click(event={button:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}}){
      const result=this.onclick?.(event);
      if(this.tag==='a'&&this.href&&!event.defaultPrevented)downloaded.push(this);
      return result;
    }
  }
  const n=id=>{
    if(!nodes.has(id)){
      const el=new Element(id==='download'&&evidenceDownload?'a':id,packets.get(id));
      if(id==='download'&&evidenceDownload){el.href=evidenceDownload;el.download=evidenceDownload.split('/').at(-1);}
      if(id===panelId)el.id=panelId;
      nodes.set(id,el);
    }
    return nodes.get(id);
  };
  const document={title:'Filing workpaper',getElementById:n,createElement:tag=>new Element(tag)};
  if(navigation.type){
    document.body=n('body');
    document.activeElement=n(navigation.focus??'body');
  }
  const location={href:url.href,search:url.search};
  let manualFormula='';
  const routeEvents=new Map(), stack=[url.href];
  let position=0;
  const window={innerHeight:620,
    addEventListener(name,handler){routeEvents.set(name,handler);},
    getSelection(){return {selectAllChildren(node){manualFormula=node.textContent;}};},
    performance:{getEntriesByType(){return navigation.type?[{type:navigation.type}]:[];}},
  };
  function updateLocation(next){const u=new URL(next);location.href=u.href;location.search=u.search;}
  const history={
    state:navigation.state,
    replaceState(state,_title,next){
      this.state=state;
      if(next===undefined)return;
      stack[position]=next.href;updateLocation(next);
    },
    pushState(_state,_title,next){stack.splice(++position,Infinity,next.href);updateLocation(next);},
  };
  function travel(delta){
    const next=position+delta;
    if(next<0||next>=stack.length)return false;
    position=next;updateLocation(stack[position]);routeEvents.get('popstate')?.({state:null});
    return true;
  }
  class LocalURL extends URL {
    static createObjectURL(blob){
      if(!allowObjectURL)throw new Error('Blob URL creation unavailable');
      const id='blob:test-'+blobs.size;blobs.set(id,blob);return id;
    }
    static revokeObjectURL(id){blobs.delete(id);}
  }
  const navigator=clipboard==='unavailable'?{}:{clipboard:{async writeText(value){
    if(clipboard==='denied')throw new Error('Clipboard permission denied for test');
    if(clipboard==='pending')await new Promise(done=>{release=done;});
    copies.push(value);
  }}};
  class TrackedResponse extends Response {
    json(){const decoded=super.json();decodes.push(decoded);return decoded;}
  }
  vm.runInNewContext(body,{document,window,location,history,navigator,URL:LocalURL,URLSearchParams,
    atob,Uint8Array,Blob,DecompressionStream,Response:TrackedResponse,setTimeout(){}},{timeout:2000});
  const locate=(element,addr)=>element.dataset.addr===addr?element:element.children.map(x=>locate(x,addr)).find(Boolean);
  function cell(addr){const found=locate(n('grid'),addr);assert.ok(found,'Missing viewer cell '+addr);return found;}
  async function loaded(label){
    const stop=Date.now()+3000;
    while(n('active').textContent!==label&&Date.now()<stop)await setImmediate();
    assert.equal(n('active').textContent,label,'Viewer rendered wrong sheet');
  }
  return {
    n,cell,loaded,copies,downloaded,blobs,location,travel,history,resolveClipboard:()=>release(),
    get focused(){return document.activeElement;},
    get manualFormula(){return manualFormula;},
    async settleDecodes(){await Promise.allSettled(decodes);await setImmediate();},
    switchBook(book){const select=n('book-mode');select.value=book;select.events.change();},
    tab(index){n('tabs').children[index].click();},
    clickCell(addr){n('grid').events.click({target:{closest:tag=>tag==='td'?cell(addr):null}});},
    copy(){return n('copy-reference').events.click();},
    copyFormula(){return n('copy-formula').events.click();},
  };
}

function expectCell(ui,{file,sheet,cell,value,formula,path}){
  assert.equal(ui.n('address').textContent,cell,'Address');
  assert.equal(ui.cell(cell).dataset.val,value,'Cached value');
  assert.equal(ui.n('formula').textContent,formula??value,'Native formula or saved value');
  assert.equal(ui.n('cell-reference-text').value,cite(file,sheet,cell),'Workbook citation');
  const reopen=ui.n('reopen-cell').attrs.href;
  assert.equal(reopen,path,'Reopen URL must preserve workbook, sheet and address');
  return new URL(reopen,ui.location.href);
}
function noSelection(ui){
  assert.equal(ui.n('reference-controls').hidden,true,'Stale cell reference must clear');
  assert.equal(ui.n('cell-reference-text').value,'','Stale clipboard text must clear');
  assert.equal(ui.n('reopen-cell').attrs.href,undefined,'Stale reopen href must clear');
  assert.equal(ui.n('reference-status').textContent,'','Stale clipboard status must clear');
}
function verifyPublicDownloadTargets(html){
  const filing=html.match(/<a\b[^>]*\bid="download"\s+href="([^"]+)"\s+download>/)?.[1];
  assert.equal(filing,'../'+evidenceFile,'Filing archive download target');
  assert.match(html,/<title>DMX \| Saved workbook viewer<\/title>/,'Static title must not claim a selected workbook');
  const offlineCss=html.match(/<noscript><style>([^<]+)<\/style><\/noscript>/)?.[1]??'';
  assert.match(offlineCss,/#evidence-mode,#treasury-mode,main\{display:none\}/,
    'No-JavaScript view must hide mode-specific headings and the inactive inspector');
  const noJs=html.match(/<noscript>(<div id="offline-viewer">[\s\S]*?)<\/noscript>/)?.[1]??'';
  assert.match(noJs,/<h1>DMX \| Saved workbook viewer<\/h1>[\s\S]+No workbook or cell was opened/,
    'No-JavaScript fallback cannot claim to have opened a workbook or cell');
  const fallbackDownloads=[...noJs.matchAll(/<a\b[^>]*\bhref="([^"]+)"\s+download>([^<]+)<\/a>/g)]
    .map(([,href,label])=>[href,label]);
  assert.deepEqual(fallbackDownloads,[
    ['../'+evidenceFile,'Download filing evidence XLSX'],
    ['../'+treasuryFile,'Download editable treasury sensitivity XLSX'],
  ],'No-JavaScript downloads must visibly distinguish the two exact sibling workbooks');
  const primary=html.match(/<div id="treasury-mode"[^>]*>[\s\S]*?<a\b[^>]*\bhref="([^"]+)"\s+download>/)?.[1];
  assert.equal(primary,'../'+treasuryFile,'Treasury primary download target');
  assert.equal(hash(readFileSync(resolve(base,'web',primary))),treasurySha,'Treasury exact binary');
  assert.equal(hash(readFileSync(resolve(base,evidenceFile))),evidenceSha,'Filing workpaper exact binary');
}
function verifyOfflineFilingBrief(html){
  const header=html.split('<div id="evidence-mode">')[1]?.split('<div class="kpis">')[0]??'';
  const local=hrefs(header).find(h=>h==='./dmx-ipo-liquidity.html#evidence');
  assert.ok(local,'Filing mode must link to the bundled source briefing');
  const archived=new URL('file:///extracted/DMX-draft/deals-work-sample/web/dmx-workbook.html?sheet=IPO%20Bridge&cell=C21');
  const resolved=new URL(local,archived);
  assert.equal(resolved.href,'file:///extracted/DMX-draft/deals-work-sample/web/dmx-ipo-liquidity.html#evidence');
  assert.match(brief,/<section id="evidence">/,'Bundled briefing must contain the signed source section');
}
function documentLinks(html,file){
  const referer=new URL(file,entry);
  return hrefs(html).filter(h=>h.includes('dmx-workbook.html?')).map(h=>{
    const url=new URL(h,referer);
    assert.equal(url.origin,entry.origin,'Workbook link must remain local');
    assert.equal(url.pathname,entry.pathname,'Case-local workbook viewer path');
    return url;
  });
}
function verifyPortfolioWorkbookRoles(html){
  const dmx=html.split('<article class="case" aria-labelledby="dmx-title">')[1]?.split('</article>')[0]??'';
  const downloads=[...dmx.matchAll(/<a href="([^"]+\.xlsx)"( download)?>([^<]+)<\/a>/g)].map(([,href,download,label])=>({href,download:Boolean(download),label}));
  assert.deepEqual(downloads,[
    {href:'../'+evidenceFile,download:true,label:'Filing workpaper XLSX'},
    {href:'../'+treasuryFile,download:true,label:'Editable treasury scenario XLSX'},
  ],'Portfolio must distinguish the filing evidence download from the editable treasury model');
  for(const [i,download] of downloads.entries()){
    assert.equal(hash(readFileSync(resolve(base,'web',download.href))),[evidenceSha,treasurySha][i],
      'Portfolio download must contain the exact advertised workbook');
  }
  const [source]=documentLinks(dmx,'deals-portfolio.html');
  assert.ok(source&&!source.searchParams.has('book')&&source.searchParams.get('sheet')==='IPO Bridge'
    &&source.searchParams.get('cell')==='C21','Portfolio evidence must open the signed IPO Bridge formula, not Treasury');
}
verifyPortfolioWorkbookRoles(portfolio);
const filingLink=documentLinks(brief,'dmx-ipo-liquidity.html').find(u=>
  !u.searchParams.has('book')&&u.searchParams.get('sheet')==='IPO Bridge'&&u.searchParams.get('cell')==='C21');
assert.ok(filingLink,'Liquidity brief must link the filing reconciliation at IPO Bridge!C21');
const exampleLinks=documentLinks(stress,'dmx-treasury-stress.html')
  .filter(u=>u.searchParams.get('book')==='treasury');
assert.ok(exampleLinks.length>0,'Payment-date worksheet must link a treasury example');
for(const link of exampleLinks){
  assert.equal(link.searchParams.get('sheet'),'Treasury Stress','Saved example must stay in treasury');
  assert.ok(Object.hasOwn(savedTreasury,link.searchParams.get('cell')),'Expected saved headroom or threshold formula');
}

const signedHandoffs=[
  {kind:'operating',page:'10',task:'cash-conversion-review',sheet:'Cash Conversion',cell:'C24',
    label:'Cash Conversion · 4 / 7',value:'1,465.063',formula:'=C16+C21+SUM(C22:C23)'},
  {kind:'financing',page:'11',task:'financing-review',sheet:'IPO Bridge',cell:'C21',
    label:'IPO Bridge · 2 / 7',value:'13,161.875',formula:formulaDatedIssue},
];
async function verifySignedHandoffs(html){
  assert.ok(hrefs(portfolio).includes('./dmx-ipo-liquidity.html#evidence'),'Portfolio evidence entry');
  const gates=brief.split('<section id="gates">')[1]?.split('</section>')[0]??'';
  const register=brief.split('<section id="evidence">')[1]?.split('</section>')[0]??'';
  for(const proof of signedHandoffs){
    const chain=register.split('<p data-proof="'+proof.kind+'">')[1]?.split('</p>')[0]??'';
    const basePDF='https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf';
    const path='./dmx-workbook.html?sheet='+encodeURIComponent(proof.sheet)+'&cell='+proof.cell;
    assert.deepEqual(hrefs(chain),[basePDF+'#page='+proof.page,path,'#'+proof.task],
      'Signed source → exact cell → reviewer action for '+proof.kind);
    assert.ok(chain.includes('target="_blank" rel="noopener noreferrer"'),'Keep proof trail open when PDF is followed');
    assert.ok(gates.includes('id="'+proof.task+'"'),'Reviewer action must land in the decision gates');
    const [direct]=documentLinks(chain,'dmx-ipo-liquidity.html');
    const ui=openInlineViewer(html,direct);
    await ui.loaded(proof.label);
    expectCell(ui,{file:evidenceFile,sheet:proof.sheet,cell:proof.cell,value:proof.value,formula:proof.formula,path});
  }
}

async function verifyCitationHistory(html){
  const route=exampleLinks.find(u=>u.searchParams.get('cell')==='C34');
  assert.ok(route,'Exact treasury threshold review link');
  const url=new URL(route);
  url.hash='grid';
  const ui=openInlineViewer(html,url);
  const expectThreshold=view=>expectCell(view,{...savedTreasury.C34,file:treasuryFile,
    sheet:'Treasury Stress',cell:'C34',path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C34'});
  await ui.loaded('Treasury Stress · 1 / 2');
  expectThreshold(ui);
  const refresh=openInlineViewer(html,new URL(ui.location.href));
  await refresh.loaded('Treasury Stress · 1 / 2');
  expectThreshold(refresh);

  ui.switchBook('evidence');
  await ui.loaded('Review · 1 / 7');
  noSelection(ui);
  assert.equal(new URL(ui.location.href).hash,'#grid','Keep the page fragment on book switch');
  assert.equal(ui.travel(-1),true,'Back must reach the original saved threshold citation');
  await ui.loaded('Treasury Stress · 1 / 2');
  assert.equal(ui.location.href,url.href,'History must keep the original exact URL');
  expectThreshold(ui);

  assert.equal(ui.travel(1),true,'Forward must reach the new workbook');
  await ui.loaded('Review · 1 / 7');
  noSelection(ui);
  const forwardRefresh=openInlineViewer(html,new URL(ui.location.href));
  await forwardRefresh.loaded('Review · 1 / 7');
  noSelection(forwardRefresh);

  const quick=openInlineViewer(html,url);
  await quick.loaded('Treasury Stress · 1 / 2');
  quick.switchBook('evidence'); // Start decoding the other workbook; do not await it.
  assert.equal(quick.travel(-1),true);
  assert.equal(quick.travel(1),true);
  assert.equal(quick.travel(-1),true);
  await quick.settleDecodes();
  await quick.loaded('Treasury Stress · 1 / 2');
  assert.equal(quick.location.href,url.href,'Rapid Back/Forward must retain the last chosen history entry');
  expectThreshold(quick);
}

async function verifySelectedCellFocus(html){
  assert.match(html,/<button type="button" id="focus-selected">Focus selected cell<\/button>/,
    'Selected-cell focus control must be a native keyboard button');
  const formula=openInlineViewer(html,new URL('?sheet=Cash%20and%20Debt&cell=C9',entry));
  await formula.loaded('Cash and Debt · 3 / 7');
  const source=expectCell(formula,{file:evidenceFile,sheet:'Cash and Debt',cell:'C9',
    value:'5,359.013',formula:"='Sources'!C19/1000000000",path:'./dmx-workbook.html?sheet=Cash%20and%20Debt&cell=C9'});
  const sourceLink=formula.n('direct-saved-input').children.filter(el=>el.tag==='a')[1];
  assert.equal(formula.focused,undefined,'Opening a formula citation should not steal focus');
  formula.n('focus-selected').focus();
  formula.n('focus-selected').events.click();
  assert.equal(formula.focused,formula.cell('C9'),'Focus button must reach the actual selected grid cell');
  assert.equal(formula.location.href,source.href,'Focus cannot mutate a citation URL');
  formula.tab(0);
  noSelection(formula);
  formula.n('focus-selected').focus();
  formula.n('focus-selected').events.click();
  assert.equal(formula.focused,formula.n('focus-selected'),'Cleared selection cannot focus a stale grid cell');

  const threshold=openInlineViewer(html,exampleLinks.find(url=>url.searchParams.get('cell')==='C34'));
  await threshold.loaded('Treasury Stress · 1 / 2');
  expectCell(threshold,{...savedTreasury.C34,file:treasuryFile,sheet:'Treasury Stress',cell:'C34',
    path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C34'});
  threshold.n('focus-selected').events.click();
  assert.equal(threshold.focused,threshold.cell('C34'),'Treasury formulas focus their own sheet’s grid cell');

  const register=openInlineViewer(html,new URL(sourceLink.href,entry));
  await register.loaded('Sources · 6 / 7');
  assert.equal(register.n('address').textContent,'E61');
  assert.equal(register.focused,undefined,'Opening a register citation should not steal focus');
  const link=register.cell('E61').children[0];
  assert.equal(link.target,'_blank','Keep original workbook open in a separate tab when opening its filing');
  assert.match(link.href,/\.pdf#page=5$/);
  register.n('focus-selected').focus();
  register.n('focus-selected').events.click();
  assert.equal(register.focused,link,'A selected source must focus the actual PDF link, not the cell behind it');
}

async function verifyFilingDownloadFallback(html){
  const local=new URL('file:///checkout/deals-work-sample/web/dmx-workbook.html?sheet=IPO%20Bridge&cell=C21');
  const badEmbedded=html.replace(/(<script id="book" type="application\/octet-stream">)[^<]+/,'$1'+Buffer.from('not an XLSX archive').toString('base64'));
  const badGrid=html.replace(/(<script id="data" type="application\/octet-stream">)[^<]+/,'$1!');
  for(const [page,blobAllowed,loaded] of [
    [html,false,'IPO Bridge · 2 / 7'],
    [badEmbedded,true,'IPO Bridge · 2 / 7'],
    [badGrid,false,'Workbook preview unavailable'],
  ]){
    const ui=openInlineViewer(page,local,'unavailable',blobAllowed);
    await ui.loaded(loaded);
    if(loaded==='Workbook preview unavailable')noSelection(ui);
    ui.n('download').click();
    assert.equal(ui.downloaded.length,1,'Archive fallback must initiate exactly one download');
    const file=ui.downloaded[0];
    assert.equal(file.download,evidenceFile);
    assert.equal(new URL(file.href,local).href,
      'file:///checkout/deals-work-sample/'+evidenceFile,'Use the matching sibling XLSX, not a live URL');
    assert.equal(ui.blobs.size,0,'Do not start an unsupported or malformed embedded download');
  }
}

async function verifyFormulaCopy(html){
  assert.ok(html.includes('<button type="button" id="copy-formula" hidden>Copy formula</button>'),
    'A separate formula copy control must not alias the Excel reference');
  const spec=new URL('?book=treasury&sheet=Treasury%20Stress&cell=C7',entry);
  const exact=`=IF(COUNT('Filed Inputs'!C6,'Filed Inputs'!C8:C10)<>4,"Sources missing",IF('Filed Inputs'!C9<=0,"Invalid sources",IF(COUNTBLANK(C9:C12)>0,"Missing input",IF(COUNT(C9:C12)<>4,"Invalid input",IF(AND(OR(C9=30,C9=60,C9=90),C10>=0,C10<=1,C10=ROUND(C10,4),C11>=0,C11<=1,C11=ROUND(C11,4),C12>=0,C12<=100000,C12=ROUND(C12,3)),"Ready","Invalid input")))))`;
  assert.equal(exact.length,346);
  const ok=openInlineViewer(html,spec);
  await ok.loaded('Treasury Stress · 1 / 2');
  assert.equal(ok.n('saved-display').textContent,'Saved display: Ready');
  assert.equal(ok.n('copy-formula').hidden,false);
  await ok.copyFormula();
  assert.deepEqual(ok.copies,[exact],'Formula copy must preserve the full native string, not a reference or cached value');
  assert.equal(ok.n('reference-status').textContent,'Formula copied.');
  await ok.copy();
  assert.deepEqual(ok.copies,[exact,cite(treasuryFile,'Treasury Stress','C7')]);
  ok.clickCell('C9');
  assert.equal(ok.n('copy-formula').hidden,true,'Raw value must not be offered as a formula');
  await ok.copyFormula();
  assert.equal(ok.copies.length,2);
  ok.clickCell('D9');
  assert.equal(ok.n('copy-formula').hidden,true,'A blank cell has no formula to copy');
  ok.tab(1);
  assert.equal(ok.n('copy-formula').hidden,true,'Changing sheets must clear the old formula action');

  for(const mode of ['unavailable','denied']){
    const manual=openInlineViewer(html,spec,mode);
    await manual.loaded('Treasury Stress · 1 / 2');
    await manual.copyFormula();
    assert.equal(manual.focused,manual.n('formula'));
    assert.equal(manual.manualFormula,exact,'Manual fallback must select the same complete formula');
  }
  const pending=openInlineViewer(html,spec,'pending');
  await pending.loaded('Treasury Stress · 1 / 2');
  const old=pending.copyFormula();
  pending.tab(1);
  pending.resolveClipboard();
  await old;
  assert.equal(pending.n('copy-formula').hidden,true);
  assert.equal(pending.n('reference-status').textContent,'','Completed clipboard write must not announce the old formula on a new sheet');
}

async function verifyDepartingSelection(html){
  const initial=new URL(filingLink);
  initial.searchParams.set('lang','vi');
  initial.searchParams.set('custom','review + support');
  initial.hash='grid';
  const ui=openInlineViewer(html,initial);
  await ui.loaded('IPO Bridge · 2 / 7');
  ui.tab(3);
  await ui.loaded('Cash Conversion · 4 / 7');
  ui.n('find').value='C23';
  ui.n('find').events.input();
  ui.n('next').click();
  const tax={file:evidenceFile,sheet:'Cash Conversion',cell:'C23',value:'(2,040.329)',
    formula:"='Sources'!C45/1000000000",path:'./dmx-workbook.html?sheet=Cash%20Conversion&cell=C23'};
  expectCell(ui,tax);
  assert.equal(ui.location.href,initial.href,'Find and worksheet tabs must not rewrite the live URL');
  const noCrossBookSelection=book=>{
    const route=new URL(ui.location.href);
    assert.deepEqual([route.searchParams.get('book'),route.searchParams.get('sheet'),route.searchParams.get('cell')],
      [book,null,null],'A new workbook entry must not reuse the departing sheet or cell');
    assert.deepEqual([route.searchParams.get('lang'),route.searchParams.get('custom'),route.hash],['vi','review + support','#grid']);
    noSelection(ui);
    return route.href;
  };
  ui.switchBook('treasury');
  await ui.loaded('Treasury Stress · 1 / 2');
  const treasury=noCrossBookSelection('treasury');
  assert.equal(ui.travel(-1),true);
  const restored=new URL(ui.location.href);
  assert.equal(restored.searchParams.get('sheet'),'Cash Conversion','Back must restore the last reviewed sheet');
  assert.equal(restored.searchParams.get('cell'),'C23','Back must restore the last reviewed cell');
  assert.deepEqual([restored.searchParams.get('lang'),restored.searchParams.get('custom'),restored.hash],['vi','review + support','#grid']);
  await ui.loaded('Cash Conversion · 4 / 7');
  expectCell(ui,tax);
  assert.equal(ui.travel(1),true);
  await ui.loaded('Treasury Stress · 1 / 2');
  assert.equal(noCrossBookSelection('treasury'),treasury);
  ui.tab(1);
  assert.equal(ui.location.href,treasury,'An uncommitted sheet-only change keeps the existing route');
  ui.switchBook('evidence');
  await ui.loaded('Review · 1 / 7');
  noCrossBookSelection(null);
  assert.equal(ui.travel(-1),true);
  await ui.loaded('Filed Inputs · 2 / 2');
  const emptySheet=new URL(ui.location.href);
  assert.equal(emptySheet.searchParams.get('sheet'),'Filed Inputs');
  assert.equal(emptySheet.searchParams.get('cell'),null,'Do not reintroduce a previous cell after a sheet-only selection');
  assert.equal(ui.n('formula').textContent,'Select any cell to inspect it.');
  noSelection(ui);

  const fresh=openInlineViewer(html,initial);
  await fresh.loaded('IPO Bridge · 2 / 7');
  expectCell(fresh,{...signedHandoffs[1],file:evidenceFile,path:'./dmx-workbook.html?sheet=IPO%20Bridge&cell=C21'});
}

async function verifyDepartureToLocalCompanion(html){
  const probes=[
    {id:'open-local-briefing',link:'./dmx-ipo-liquidity.html#evidence',book:null,
     sheet:'IPO Bridge',cell:'C21',reviewIndex:2,reviewSheet:'Cash and Debt',reviewCell:'C12',page:'Cash and Debt · 3 / 7'},
    {id:'open-browser-scenario',link:'./dmx-treasury-stress.html',book:'treasury',
     sheet:'Treasury Stress',cell:'C34',reviewIndex:1,reviewSheet:'Filed Inputs',reviewCell:'C9',page:'Filed Inputs · 2 / 2'},
  ];
  for(const p of probes){
    assert.ok(html.includes('id="'+p.id+'" href="'+p.link+'"'),'The supported local exit stays a native anchor');
    const route=new URL('?sheet='+encodeURIComponent(p.sheet)+'&cell='+p.cell+'&tag=review+path#grid',entry);
    if(p.book)route.searchParams.set('book',p.book);
    const ui=openInlineViewer(html,route,'available',true,{state:{preserve:'state'}});
    await ui.loaded(p.book?'Treasury Stress · 1 / 2':'IPO Bridge · 2 / 7');
    const link=ui.n(p.id);
    link.setAttribute('href',p.link);
    function click(flags={}){
      let revoked=false;
      link.events.click({currentTarget:link,button:0,defaultPrevented:false,preventDefault(){revoked=true;},...flags});
      assert.equal(revoked,false,'Keep navigation native even if departure is not recorded');
      return new URL(ui.location.href);
    }
    assert.equal(click().href,route.href,'An unchanged citation needs no new history state');
    ui.tab(p.reviewIndex);
    await ui.loaded(p.page);
    ui.clickCell(p.reviewCell);
    for(const modifiers of [{ctrlKey:true},{altKey:true},{metaKey:true},{shiftKey:true},{button:1},{defaultPrevented:true}]){
      assert.equal(click(modifiers).href,route.href,'Modified/cancelled exits must not rewrite the current entry');
    }
    for(const [key,value] of [['target','_blank'],['download',''],['href','https://case.invalid/elsewhere']]){
      link.setAttribute(key,value);
      assert.equal(click().href,route.href,'New-tab, download and external targets do not commit selection');
      link.removeAttribute(key);
      link.setAttribute('href',p.link);
    }
    const after=click();
    assert.deepEqual([after.searchParams.get('book'),after.searchParams.get('sheet'),after.searchParams.get('cell')],
      [p.book,p.reviewSheet,p.reviewCell],'Leaving for a local companion preserves the last inspected proof for Back');
    assert.equal(after.searchParams.get('tag'),'review path');
    assert.equal(after.hash,route.hash);
    assert.deepEqual(ui.history.state,{preserve:'state'},'Do not add proof focus storage for the local exits');
  }
}

async function verifyWorksheetNames(html){
  assert.match(html,/<div id="worksheet-panel" role="tabpanel" aria-labelledby="active">/,
    'Selected worksheets require a named tab panel');
  assert.match(html,/<div class="grid" id="grid" role="region" tabindex="0" aria-labelledby="active"(?: aria-describedby="grid-keyboard")?>/,
    'Scrollable worksheet must reference the visible sheet heading');
  const ui=openInlineViewer(html,filingLink);
  function assertNames(view,label,name,index){
    const panel=view.n('worksheet-panel');
    assert.equal(view.n('active').textContent,label,'Visible worksheet heading');
    const tabs=view.n('tabs').children;
    const id=tabs[index].id;
    assert.ok(id,'Worksheet tab must have an id');
    assert.equal(new Set(tabs.map(b=>b.id)).size,tabs.length,'Worksheet tab ids must be unique');
    assert.ok(tabs.every(b=>b.attrs['aria-controls']===panel.id),'Every worksheet tab controls its displayed panel');
    assert.equal(tabs[index].textContent,name,'Selected worksheet tab text');
    assert.equal(panel.attrs['aria-labelledby'],id,'Worksheet panel must be labelled by the current tab');
    assert.equal(view.n('grid').children[0].attrs['aria-labelledby'],'active','Rendered worksheet table must reference its current heading');
    assert.deepEqual(tabs.filter(b=>b.attrs['aria-selected']==='true').map(b=>b.textContent),[name]);
  }
  await ui.loaded('IPO Bridge · 2 / 7');
  assertNames(ui,'IPO Bridge · 2 / 7','IPO Bridge',1);
  ui.n('tabs').children[1].focus();
  ui.n('tabs').onkeydown({key:'ArrowRight',preventDefault(){}});
  assertNames(ui,'Cash and Debt · 3 / 7','Cash and Debt',2);
  assert.equal(ui.focused,ui.n('tabs').children[2],'Worksheet arrow key retains focus on the active tab');
  ui.switchBook('treasury');
  assert.equal(ui.n('worksheet-panel').attrs['aria-labelledby'],'active','Opening preview must not reference a removed tab');
  await ui.loaded('Treasury Stress · 1 / 2');
  assertNames(ui,'Treasury Stress · 1 / 2','Treasury Stress',0);
  ui.n('tabs').children[0].focus();
  ui.n('tabs').onkeydown({key:'End',preventDefault(){}});
  assertNames(ui,'Filed Inputs · 2 / 2','Filed Inputs',1);
  assert.equal(ui.focused,ui.n('tabs').children[1],'Treasury arrow navigation keeps the current tab focused');

  const direct=openInlineViewer(html,new URL('?book=treasury&sheet=Treasury%20Stress&cell=C34',entry));
  await direct.loaded('Treasury Stress · 1 / 2');
  assertNames(direct,'Treasury Stress · 1 / 2','Treasury Stress',0);
  assert.equal(direct.n('address').textContent,'C34','Exact Treasury citation stays selected');

  for(const [book,sheet,index,cell,expected] of [
    ['evidence','Sources',5,'C52','1,267,722,000'],
    ['treasury','Filed Inputs',1,'C9','22,380,763,555,101'],
  ]){
    const exact=new URL('?book='+book+'&sheet='+encodeURIComponent(sheet)+'&cell='+cell,entry);
    const view=openInlineViewer(html,exact);
    const label=sheet+' · '+(index+1)+' / '+(book==='evidence'?7:2);
    await view.loaded(label);
    const activeTab=view.n('tabs').children[index];
    activeTab.focus();
    for(const [key,flag] of [['Home','ctrlKey'],['End','metaKey'],['ArrowLeft','altKey'],
      ['ArrowRight','shiftKey'],['ArrowLeft','defaultPrevented']]){
      let consumed=false;
      view.n('tabs').onkeydown({key,[flag]:true,preventDefault(){consumed=true;}});
      assert.equal(consumed,false,'Modified or already handled worksheet keys must not be consumed');
      assertNames(view,label,sheet,index);
      assert.equal(view.focused,activeTab);
      assert.equal(view.n('address').textContent,cell,'Modified worksheet keys preserve the evidence cell');
      assert.equal(view.n('formula').textContent,expected);
      assert.equal(view.location.href,exact.href);
    }
    view.n('tabs').onkeydown({key:'Home',preventDefault(){}});
    assertNames(view,book==='evidence'?'Review · 1 / 7':'Treasury Stress · 1 / 2',
      book==='evidence'?'Review':'Treasury Stress',0);
    assert.equal(view.focused,view.n('tabs').children[0],'Plain Home retains worksheet tab navigation');
  }

  const invalid=openInlineViewer(html,new URL('?sheet=Not%20a%20sheet&cell=C34',entry));
  await invalid.loaded('Review · 1 / 7');
  assertNames(invalid,'Review · 1 / 7','Review',0);
  noSelection(invalid);
}

async function verifyAmbiguousCitations(html){
  async function blocked(url,book,view=openInlineViewer(html,url),reason=/This link repeats/){
    await view.settleDecodes();
    assert.equal(view.n('citation-issue').hidden,false,'Ambiguous citation must show the specific warning');
    assert.match(view.n('citation-issue-text').textContent,reason);
    assert.equal(view.n('active').textContent,'Saved citation not opened','Invalid route cannot label a substitute worksheet');
    assert.equal(view.n('book-mode').value,book??'','Ambiguous workbook must not pick an arbitrary download');
    assert.equal(view.n('book-picker').hidden,book===null);
    for(const layer of ['mode','guide','legend','footer']){
      assert.equal(view.n('evidence-'+layer).hidden,book!=='evidence');
      assert.equal(view.n('treasury-'+layer).hidden,book!=='treasury');
    }
    assert.equal(view.n('grid').children.length,0,'Ambiguous citation must not display a substitute grid');
    assert.equal(view.n('tabs').children.length,0);
    assert.equal(view.n('address').textContent,'Cell','Old selected address must clear');
    assert.equal(view.n('saved-display').hidden,true,'Old saved amount must clear');
    assert.equal(view.n('direct-saved-input').hidden,true,'Old saved evidence anchor must clear');
    noSelection(view);
    const retry=new URL(view.n('citation-retry').attrs.href,url);
    assert.equal(retry.searchParams.get('book'),book==='treasury'?'treasury':null);
    for(const key of ['sheet','cell'])assert.equal(retry.searchParams.has(key),false);
    assert.deepEqual(retry.searchParams.getAll('tag'),url.searchParams.getAll('tag'),'Only citation keys are removed');
    assert.equal(retry.hash,url.hash);
    assert.equal(view.location.href,url.href,'Do not rewrite the original ambiguous URL');
    return view;
  }
  for(const query of [
    '?book=evidence&book=treasury&sheet=Cash%20and%20Debt&sheet=Filed%20Inputs&cell=C9',
    '?book=treasury&book=evidence&sheet=Filed%20Inputs&sheet=Cash%20and%20Debt&cell=C9',
    '?book=&book=treasury&sheet=Filed%20Inputs&cell=C9',
    '?book=treasury&book=treasury&sheet=Treasury%20Stress&cell=C34',
  ])await blocked(new URL(query,entry),null);
  await blocked(new URL('?sheet=Cash%20and%20Debt&cell=C9&cell=C10',entry),'evidence');
  const foreignWorksheet=/The requested worksheet is not in this saved workbook/;
  for(const [book,sheet,address] of [['treasury','Sources','C21'],['evidence','Filed Inputs','C9'],
    ['treasury','IPO Bridge','C21'],['evidence','Treasury Stress','C29']]){
    for(const cell of [address,'']){
      const query=new URLSearchParams({book,sheet});
      if(cell)query.set('cell',cell);
      query.append('tag','p');query.append('tag','q');
      const url=new URL('?'+query+'#source',entry);
      const view=await blocked(url,book,undefined,foreignWorksheet);
      assert.equal(view.n('formula').textContent,'Open an unambiguous link to inspect a saved cell.');
      const retry=new URL(view.n('citation-retry').attrs.href,url);
      const restored=openInlineViewer(html,retry);
      await restored.loaded(book==='treasury'?'Treasury Stress · 1 / 2':'Review · 1 / 7');
      assert.equal(restored.n('citation-issue').hidden,true,'Recovery must be an explicit, same-workbook action');
      noSelection(restored);
    }
  }
  const missingWorksheet=/This cell citation needs a worksheet/;
  for(const [scope,book] of [['','evidence'],['book=evidence&','evidence'],['book=treasury&','treasury']]){
    for(const blank of ['','sheet=&','sheet=%20&']){
      const url=new URL('?'+scope+blank+'cell=C9&tag=p&tag=q#grid',entry);
      const view=await blocked(url,book,undefined,missingWorksheet);
      const retry=new URL(view.n('citation-retry').attrs.href,url);
      const recovered=openInlineViewer(html,retry);
      await recovered.loaded(book==='treasury'?'Treasury Stress · 1 / 2':'Review · 1 / 7');
      assert.equal(recovered.n('citation-issue').hidden,true);
      noSelection(recovered);
    }
  }
  for(const [query,title] of [['?sheet=Cash%20and%20Debt','Cash and Debt · 3 / 7'],
    ['?book=treasury&sheet=Filed%20Inputs','Filed Inputs · 2 / 2']]){
    const view=openInlineViewer(html,new URL(query,entry));
    await view.loaded(title);
    assert.equal(view.n('citation-issue').hidden,true,'Sheet-only bookmarks are not cell citations');
    noSelection(view);
  }
  const prior=new URL('?book=treasury&sheet=Filed%20Inputs&sheet=Treasury%20Stress&cell=C9&tag=p&tag=q#grid',entry);
  const ui=await blocked(prior,'treasury');
  ui.switchBook('evidence');
  await ui.loaded('Review · 1 / 7');
  assert.equal(ui.n('citation-issue').hidden,true,'A deliberate mode switch must clear the warning');
  ui.tab(1);
  ui.clickCell('C21');
  assert.equal(ui.n('direct-saved-input').hidden,false,'Test begins with a real evidence anchor');
  assert.equal(ui.travel(-1),true);
  await blocked(prior,'treasury',ui);
  assert.equal(ui.travel(1),true);
  await ui.loaded('Review · 1 / 7');
  noSelection(ui);

  const unsupported=/This link names an unsupported workbook/;
  for(const scope of ['book=treasur','book=treasury%20','book=TREASURY','book=filing','book=','book']){
    const url=new URL('?'+scope+'&sheet=Cash%20and%20Debt&cell=C12&tag=p&tag=q#grid',entry);
    await blocked(url,null,undefined,unsupported);
  }

  for(const scope of ['','book=evidence&']){
    const route=new URL('?'+scope+'sheet=Cash%20and%20Debt&cell=C12',entry);
    const filing=openInlineViewer(html,route);
    await filing.loaded('Cash and Debt · 3 / 7');
    assert.equal(filing.n('citation-issue').hidden,true);
    expectCell(filing,{file:evidenceFile,sheet:'Cash and Debt',cell:'C12',value:'22,380.764',
      formula:"='Sources'!C21/1000000000",path:'./dmx-workbook.html?sheet=Cash%20and%20Debt&cell=C12'});
    assert.equal(filing.location.href,route.href,'An explicit valid filing scope is not rewritten');
  }
  const treasury=openInlineViewer(html,new URL('?book=treasury&sheet=Treasury%20Stress&cell=C34',entry));
  await treasury.loaded('Treasury Stress · 1 / 2');
  expectCell(treasury,{...savedTreasury.C34,file:treasuryFile,sheet:'Treasury Stress',cell:'C34',
    path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C34'});
}

async function verifySourceMeasureUnits(html){
  const sources=openInlineViewer(html,new URL('?sheet=Sources&cell=C45',entry));
  await sources.loaded('Sources · 6 / 7');
  assert.match(sources.n('evidence-units').textContent,/original units in column E/,
    'Sources must not show the general VND bn legend');
  function assertUnit(addr,raw,unit){
    assert.equal(sources.n('address').textContent,addr);
    assert.equal(sources.n('formula').textContent,raw,'Unit annotation must not change saved cell text');
    assert.equal(sources.n('saved-display').hidden,!unit,'Only supported numeric source rows display a unit');
    assert.equal(sources.n('saved-display').textContent,unit?'Unit: '+unit:'','Unit must match native column E');
  }
  assertUnit('C45','(2,040,328,511,069)','VND');
  for(const [addr,raw,unit] of [['D45','(1,277,148,937,407)','VND'],['C9','166,438,500','shares'],
      ['C8','80,000','VND per share'],['C50','45.0%','%'],['C7','Current',''],['D9','(blank)',''],
      ['C61','30 Sep 2026',''],['E65','Open source',''],['C54','(blank)','']]){
    sources.clickCell(addr);
    assertUnit(addr,raw,unit);
  }
  sources.tab(3);
  await sources.loaded('Cash Conversion · 4 / 7');
  assert.equal(sources.n('evidence-units').textContent,'Amounts in VND bn unless noted.',
    'Going back to a summary sheet restores its amounts convention');
  sources.clickCell('C23');
  assert.equal(sources.n('saved-display').textContent,'Saved display: (2,040.329)','Summary formula must keep its scaled display');
  sources.switchBook('treasury');
  await sources.loaded('Treasury Stress · 1 / 2');
  assert.equal(sources.n('evidence-legend').hidden,true);
  sources.tab(1);
  sources.clickCell('C9');
  assert.equal(sources.n('saved-display').hidden,true,'Filing source unit must not leak into the companion book');
}

async function verifyIpoOperandUnits(html){
  const origin=new URL('?sheet=IPO%20Bridge&cell=C9',entry);
  const ui=openInlineViewer(html,origin);
  await ui.loaded('IPO Bridge · 2 / 7');
  const path=cell=>'./dmx-workbook.html?sheet=IPO%20Bridge&cell='+cell;
  for(const [cell,value,input,unit] of [['C9','166,438,500','C9','shares'],['C10','80,000','C8','VND/share']]){
    ui.clickCell(cell);
    expectCell(ui,{file:evidenceFile,sheet:'IPO Bridge',cell,value,formula:"='Sources'!"+input,path:path(cell)});
    assert.equal(ui.n('saved-display').textContent,'Saved display: '+value+' · Unit: '+unit,
      'IPO Bridge non-billion operand must show its exact native unit');
    assert.ok(ui.n('direct-saved-input').children.some(a=>a?.href==='./dmx-workbook.html?sheet=Sources&cell='+input));
    const find=ui.n('find');
    find.value=value;find.events.input();
    assert.equal(ui.n('matches').textContent,'1 match','Grouped search remains unchanged for non-VND operands');
    ui.n('next').click();
    assert.equal(ui.n('address').textContent,cell);
    find.value=value.replaceAll(',','');find.events.input();
    assert.equal(ui.n('matches').textContent,'0 matches','Do not apply whole-VND search rules to quantity or per-share price');
  }
  ui.clickCell('C11');
  expectCell(ui,{file:evidenceFile,sheet:'IPO Bridge',cell:'C11',value:'13,315.080',formula:'=C9*C10/1000000000',path:path('C11')});
  assert.equal(ui.n('saved-display').textContent,'Saved display: 13,315.080','Do not relabel gross proceeds as a price or quantity');
}

async function verifyReturnFromWorksheet(html){
  assert.match(html,/<p id="grid-keyboard" class="grid-keyboard" hidden>Arrow keys select adjacent cells\. Press Esc in the worksheet to return to its tab\.<\/p>/,
    'Grid keyboard return needs a visible instruction');
  assert.match(html,/<div class="grid" id="grid" role="region" tabindex="0" aria-labelledby="active" aria-describedby="grid-keyboard">/,
    'Grid must expose the keyboard hint as its description');
  const original=new URL('?sheet=Sources&cell=E79#grid',entry);
  const ui=openInlineViewer(html,original);
  await ui.loaded('Sources · 6 / 7');
  const grid=ui.n('grid'), tabs=ui.n('tabs'), tab=tabs.children[5];
  assert.equal(ui.n('grid-keyboard').hidden,false,'A loaded worksheet keeps the keyboard hint visible');
  const saved=ui.n('cell-reference-text').value;
  const anchor=ui.cell('E79').children[0];
  ui.n('focus-selected').events.click();
  assert.equal(ui.focused,anchor,'Test begins with the actual long-sheet PDF link');
  const dispatch=(key,{editable=false,modified={},claimed=false}={})=>{
    let blocked=false;
    grid.events.keydown({key,...modified,defaultPrevented:claimed,
      target:{closest:selector=>selector==='a'?null:editable?{}:null},
      preventDefault(){blocked=true;}});
    return blocked;
  };
  for(const key of ['altKey','ctrlKey','metaKey','shiftKey']){
    assert.equal(dispatch('Escape',{modified:{[key]:true}}),false,'Modified Escape is not the worksheet shortcut');
    assert.equal(ui.focused,anchor);
  }
  assert.equal(dispatch('Escape',{editable:true}),false,'Editables keep their own Escape');
  assert.equal(dispatch('Escape',{claimed:true}),false,'Do not override earlier Escape handlers');
  assert.equal(dispatch('Tab',{modified:{shiftKey:true}}),false,'Reverse Tab stays a native action');
  const find=ui.n('find');find.focus();
  find.events.keydown({key:'Escape',preventDefault(){assert.fail('Worksheet must not block native search Escape');}});
  assert.equal(ui.focused,find,'Escape in Find is not the grid shortcut');
  ui.n('focus-selected').events.click();

  assert.equal(dispatch('Escape'),true,'Unmodified Escape in the grid must return to the active worksheet tab');
  assert.equal(ui.focused,tab,'Escape focuses the current worksheet tab, not the page top or first sheet');
  assert.equal(tab.scrollOptions?.block,'nearest','Active tab must be brought into view');
  assert.equal(ui.n('address').textContent,'E79','Returning to tabs preserves the selected address');
  assert.equal(ui.n('formula').textContent,'Open source','Returning to tabs preserves the saved value');
  assert.equal(ui.n('cell-reference-text').value,saved,'Returning to tabs preserves the exact evidence citation');
  assert.equal(ui.location.href,original.href,'Returning to tabs must not navigate or rewrite the hash');
  assert.equal(ui.downloaded.length,0,'Returning to tabs does not activate the PDF or download');
  assert.equal(tab.attrs['aria-selected'],'true');
  tabs.onkeydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(ui.focused,tabs.children[6],'Sheet navigation immediately works from the returned focus');

  const empty=openInlineViewer(html,new URL('?book=treasury&cell=C34&cell=C33',entry));
  assert.equal(empty.n('grid-keyboard').hidden,true,'A rejected citation cannot advertise grid shortcuts');
}

async function verifyDepartureThroughSavedInput(html){
  const proof=hrefs(brief).find(h=>h.includes('sheet=Cash%20and%20Debt&cell=C9'));
  assert.ok(proof,'Brief must still provide the exact starting proof for the source-link round trip');
  const prior=new URL(proof,entry);
  prior.searchParams.set('review','pinned + local');
  prior.hash='grid';
  async function visit(url,sheet){
    const page=openInlineViewer(html,url); await page.loaded(sheet); return page;
  }
  function sourceAnchor(page,caption){
    const a=page.n('direct-saved-input').children.find(c=>c?.tag==='a'&&c.textContent.startsWith(caption));
    assert.ok(a,caption+' remains a native anchor');
    assert.equal(a.target,undefined,'Internal saved-source link stays same-tab by default');
    return a;
  }
  function plainClick(link,overrides={}){
    let prevented=false;
    link.events.click?.({button:0,defaultPrevented:false,...overrides,
      preventDefault(){prevented=true;}});
    assert.equal(prevented,false,'Do not intercept native navigation or modifiers');
  }

  const original=await visit(prior,'Cash and Debt · 3 / 7');
  original.clickCell('C10');
  assert.equal(original.location.href,prior.href,'Cell inspection alone must not rewrite the original link');
  const link=sourceAnchor(original,'Sources!C26 · Short-term debt');
  const forward=new URL(link.href,prior);
  for(const guarded of [{button:1},{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{defaultPrevented:true}]){
    plainClick(link,guarded);
    assert.equal(original.location.href,prior.href,'Modified, middle and cancelled clicks must not write browser history');
  }
  plainClick(link);
  const departing=new URL(original.location.href);
  assert.equal(departing.searchParams.get('cell'),'C10','Following an internal input must preserve the just-reviewed cell for Back/reload');
  assert.equal(departing.searchParams.get('sheet'),'Cash and Debt');
  assert.equal(departing.searchParams.get('review'),'pinned + local');
  assert.equal(departing.hash,'#grid');
  assert.equal(new URL(link.href,prior).href,forward.href,'Native destination href stays exact');
  const receiving=await visit(forward,'Sources · 6 / 7');
  assert.equal(receiving.n('cell-reference-text').value,cite(evidenceFile,'Sources','C26'));
  const official=receiving.cell('E62').children[0];
  assert.equal(official.events.click,undefined,'PDF anchors must not join viewer history logic');
  assert.equal(official.target,'_blank');
  assert.equal(receiving.location.href,forward.href);
  const returned=await visit(departing,'Cash and Debt · 3 / 7');
  assert.equal(returned.n('formula').textContent,"='Sources'!C26/1000000000");
  assert.equal(returned.n('cell-reference-text').value,cite(evidenceFile,'Cash and Debt','C10'));
  assert.equal((await visit(forward,'Sources · 6 / 7')).n('address').textContent,'C26');
  const cold=await visit(prior,'Cash and Debt · 3 / 7');
  assert.equal(cold.n('address').textContent,'C9','Fresh briefing URL stays at the originally cited cash cell');
  plainClick(sourceAnchor(cold,'Sources!C19 · Cash and equivalents'));
  assert.equal(cold.location.href,prior.href,'A source link from the original anchor must not replace history');

  const treasuryStart=new URL('?book=treasury&sheet=Treasury%20Stress&cell=C34#grid',entry);
  const treasury=await visit(treasuryStart,'Treasury Stress · 1 / 2');
  treasury.clickCell('C17');
  const input=sourceAnchor(treasury,'Filed Inputs!C8');
  plainClick(input);
  const treasuryPrior=new URL(treasury.location.href);
  assert.equal(treasuryPrior.searchParams.get('book'),'treasury');
  assert.equal(treasuryPrior.searchParams.get('cell'),'C17');
  assert.equal(treasuryPrior.hash,'#grid');
  const tInput=await visit(new URL(input.href,treasuryStart),'Filed Inputs · 2 / 2');
  assert.equal(tInput.n('cell-reference-text').value,cite(treasuryFile,'Filed Inputs','C8'));
  const tReturned=await visit(treasuryPrior,'Treasury Stress · 1 / 2');
  assert.equal(tReturned.n('cell-reference-text').value,cite(treasuryFile,'Treasury Stress','C17'));
}

async function verifyTreasuryFilingCrossLinks(html){
  const archived=new URL('file:///extracted/DMX-draft/deals-work-sample/web/dmx-workbook.html');
  const matches=[
    ['F8','C19','5,359,013,211,593','5'],
    ['F9','C21','22,380,763,555,101','25'],
    ['F10','C26','21,722,445,840,700','7'],
  ];
  const treasury=new URL('?book=treasury&sheet=Filed%20Inputs&cell=F8',archived);
  const ui=openInlineViewer(html,treasury);
  await ui.loaded('Filed Inputs · 2 / 2');
  for(const [at,source,raw,pdfPage] of matches){
    const address=at.slice(1), literal='Sources!'+source;
    ui.clickCell(at);
    expectCell(ui,{file:treasuryFile,sheet:'Filed Inputs',cell:at,value:literal,
      path:'./dmx-workbook.html?book=treasury&sheet=Filed%20Inputs&cell='+at});
    const a=ui.cell(at).children.find(el=>el.tag==='a');
    assert.equal(a?.href,'./dmx-workbook.html?sheet=Sources&cell='+source,
      'Treasury evidence literal must link to the exact filing cell');
    assert.equal(a.textContent,literal,'Keep native cross-reference text');
    assert.match(a.attrs['aria-label'],/in the filing workpaper \(opens in a new tab\)/);
    assert.equal(a.target,'_blank');
    assert.equal(a.rel,'noopener noreferrer');
    assert.equal(a.events.click,undefined,'Do not alter the source tab history for a new-tab link');
    assert.equal(ui.cell('C'+address).dataset.val,raw);
    assert.match(ui.cell('E'+address).children[0].href,new RegExp('\\.pdf#page='+pdfPage+'$'),
      'Preserve the native signed PDF hyperlink next to the cross-reference');
    const filing=openInlineViewer(html,new URL(a.href,treasury));
    await filing.loaded('Sources · 6 / 7');
    expectCell(filing,{file:evidenceFile,sheet:'Sources',cell:source,value:raw,path:a.href});
    assert.equal(filing.n('saved-display').textContent,'Unit: VND');
  }
  assert.equal(ui.location.href,treasury.href,'Selecting cross-reference cells does not rewrite the source tab');
}
async function verifyFrozenJulyLocalFallback(html){
  const proof='https://github.com/susayold/mwg-dmx-ipo-valuation/blob/43975feee47b9a68fabe67e63b847df0722c9ce2/model/MWG_DMX_IPO_SOTP_Model.xlsx';
  const path='./dmx-workbook.html?sheet=Sources&cell=E71';
  const evidence=openInlineViewer(html,new URL(path,entry));
  await evidence.loaded('Sources · 6 / 7');
  expectCell(evidence,{file:evidenceFile,sheet:'Sources',cell:'E71',value:'Open source',path});
  const trace=evidence.n('direct-saved-input');
  assert.equal(trace.hidden,false,'Frozen July evidence must offer its offline full-checkout model');
  const links=trace.children.filter(x=>x?.tag==='a');
  assert.deepEqual(links.map(x=>x.href),['../../model/MWG_DMX_IPO_SOTP_Model.xlsx',proof]);
  assert.equal(links[0].attrs.download,'MWG_DMX_IPO_SOTP_Model.xlsx');
  assert.match(links[0].textContent,/full checkout/);
  assert.match(trace.children.filter(x=>typeof x==='string').join(' '),/not included in a case-only copy/);
  const prose=trace.children.filter(x=>typeof x==='string').join(' ');
  const advertised=/Verify SHA-256: ([a-f0-9]{64})\./.exec(prose)?.[1];
  assert.equal(advertised,'5bd8cd822fdb2a1192fb21e5cece94da797cc4b979d05feed7131d6536d6d11d');
  const local=resolve(base,'web',links[0].href);
  const packageFile=resolve(base,'..','package.json');
  const fullCheckout=existsSync(packageFile)&&JSON.parse(read(packageFile)).name==='mwg-dmx-ipo-valuation';
  if(fullCheckout||existsSync(local)){
    assert.ok(existsSync(local),'Full repository is missing the frozen July model');
    assert.equal(hash(readFileSync(local)),advertised,'Frozen July model bytes must match the advertised immutable digest');
  }else{
    console.log('SKIP: frozen July binary hash needs the full repository; this case-only copy has no model file.');
  }
  assert.equal(links[1].target,'_blank');assert.equal(links[1].rel,'noopener noreferrer');
  assert.equal(evidence.cell('E71').children[0]?.href,proof,'Preserve the native frozen source-register link');
  evidence.clickCell('E70');
  assert.equal(trace.hidden,true,'Do not attach a valuation download to neighboring filings');
  assert.deepEqual(trace.children,[]);
}
async function verifyAlteredFrozenJulyEvidenceStaysInert(){
  const re=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const original=viewer.match(re)?.[1];assert.ok(original);
  for(const [cell,value] of [['B71','IPO'],['C71','30 Sep 2026'],['D71','Refreshed valuation'],
    ['G71','https://github.com/susayold/mwg-dmx-ipo-valuation/blob/main/model/MWG_DMX_IPO_SOTP_Model.xlsx']]){
    const snapshot=JSON.parse(gunzipSync(Buffer.from(original,'base64')));
    snapshot.sheets.find(s=>s.name==='Sources').rows.find(r=>r[0]===71)[1].find(c=>c[0]===cell)[1]=value;
    const mutant=viewer.replace(original,gzipSync(JSON.stringify(snapshot)).toString('base64'));
    const ui=openInlineViewer(mutant,new URL('?sheet=Sources&cell=E71',entry));
    await ui.loaded('Sources · 6 / 7');
    assert.equal(ui.n('direct-saved-input').hidden,true,'No stale frozen model route on changed '+cell);
  }
}
async function verifyShareCountNotePage(html){
  const pdf='https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf';
  const path=new URL('file:///extracted/DMX-draft/deals-work-sample/web/dmx-workbook.html?sheet=Sources&cell=C52');
  const filing=openInlineViewer(html,path);
  await filing.loaded('Sources · 6 / 7');
  const inspect=(at,value)=>{
    expectCell(filing,{file:evidenceFile,sheet:'Sources',cell:at,value,
      path:'./dmx-workbook.html?sheet=Sources&cell='+at});
    assert.equal(filing.n('saved-display').textContent,'Unit: shares');
    const evidence=filing.n('direct-saved-input');
    const note=evidence.children.find(e=>e?.tag==='a');
    assert.equal(evidence.hidden,false,'Share counts must expose the exact signed Note 23.2 page');
    assert.equal(note?.href,pdf+'#page=37','Consolidated PDF physical page, not a company-only report');
    assert.equal(note.textContent,'Signed Note 23.2 (PDF p. 37)');
    assert.equal(note.target,'_blank');assert.equal(note.rel,'noopener noreferrer');
    assert.equal(note.events.click,undefined,'External filing leaves the workbook history untouched');
  };
  inspect('C52','1,267,722,000');
  filing.clickCell('C53');
  inspect('C53','1,101,283,500');
  filing.clickCell('C9');
  assert.equal(filing.n('direct-saved-input').hidden,true,'IPO shares stay separate from Note 23.2 counts');
  assert.deepEqual(filing.n('direct-saved-input').children,[]);
  assert.equal(filing.cell('E67').children[0]?.href,pdf,
    'The original generic NOTES register still opens the whole filing');
  filing.clickCell('C52');
  inspect('C52','1,267,722,000');
}
async function verifyLeaseCommitmentNotePage(html){
  const pdf='https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf';
  for(const [column,value,period] of [['C','10,590,418,502,488','30 Sep 2026'],['D','10,310,012,088,710','Opening balance']]){
    const address=column+'30',path='./dmx-workbook.html?sheet=Sources&cell='+address;
    const ui=openInlineViewer(html,new URL(path,entry));
    await ui.loaded('Sources · 6 / 7');
    expectCell(ui,{file:evidenceFile,sheet:'Sources',cell:address,value,path});
    assert.equal(ui.n('saved-display').textContent,'Unit: VND');
    const evidence=ui.n('direct-saved-input'), note=evidence.children.find(e=>e?.tag==='a');
    assert.equal(evidence.hidden,false,'Lease commitments must expose the exact signed consolidated Note 35 page');
    assert.equal(evidence.children[0],period+' · Undiscounted lease commitments, not bank debt: ');
    assert.equal(note.href,'https://staticfile.hsx.vn/Uploads/UploadDocuments/2508847/20261028%20-%20DMX%20-%20BCTC%20hop%20nhat%20Quy%203.2026%20V%20-%20Esign.pdf#page=49');
    assert.equal(note.textContent,'Signed consolidated Note 35 on HOSE (PDF p. 49, printed p. 47)');
    assert.match(note.attrs['aria-label'],/opens in a new tab/);
    assert.equal(note.target,'_blank');assert.equal(note.rel,'noopener noreferrer');
    assert.equal(note.events.click,undefined);
    await ui.copy();assert.deepEqual(ui.copies,[cite(evidenceFile,'Sources',address)]);
    assert.equal(ui.cell('E67').children[0]?.href,pdf,'Preserve the unmodified native general NOTES register');
    ui.clickCell('C29');assert.equal(evidence.hidden,true,'Do not borrow the lease citation on neighboring cells');
    assert.deepEqual(evidence.children,[]);
  }
}
async function verifyAlteredLeaseMetadataStaysInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const original=viewer.match(packet)?.[1];assert.ok(original,'Filing packet missing');
  for(const [row,address,value] of [[30,'E30','VND bn'],[30,'G30','Note 35, lease liability'],
    [30,'C30','10,590,418,502,489'],[30,'D30','10,310,012,088,711'],
    [67,'C67','30 Jun 2026'],[67,'D67','DMX separate accounts'],[67,'G67','https://cdnv2-tmdt.dmx.vn/other-filing.pdf']]){
    const payload=JSON.parse(gunzipSync(Buffer.from(original,'base64')));
    payload.sheets.find(s=>s.name==='Sources').rows.find(r=>r[0]===row)[1]
      .find(c=>c[0]===address)[1]=value;
    const mutant=viewer.replace(original,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(mutant,new URL('?sheet=Sources&cell=C30',entry));
    await ui.loaded('Sources · 6 / 7');
    assert.equal(ui.n('direct-saved-input').hidden,true,'Do not use Note 35 with changed saved lease/filing metadata '+address);
    assert.deepEqual(ui.n('direct-saved-input').children,[]);
  }
}
async function verifyReviewCalculationProof(html){
  const review=openInlineViewer(html,new URL('?sheet=Review&cell=C11',entry));
  await review.loaded('Review · 1 / 7');
  const trace=review.n('direct-saved-input');
  for(const [cell,sheet,address,value,label] of [
    ['C9','IPO Bridge','C11','13,315.080','Gross issue proceeds'],
    ['C10','IPO Bridge','C16','13,215.080','Planned proceeds for debt'],
    ['C11','IPO Bridge','C21','13,161.875','Cash from issuing shares (CFS 31)'],
    ['C12','IPO Bridge','C28','13,206.647','Reported used for debt repayment'],
    ['C15','Cash and Debt','C9','5,359.013','Cash and cash equivalents'],
    ['C16','Cash and Debt','C10','21,722.446','Short-term debt'],
    ['C17','Cash Conversion','C14','19.0%','CFO / net profit after tax'],
  ]){
    review.clickCell(cell);
    expectCell(review,{file:evidenceFile,sheet:'Review',cell,value,formula:"='"+sheet+"'!"+address,
      path:'./dmx-workbook.html?sheet=Review&cell='+cell});
    assert.equal(trace.hidden,false,'Review summary must open its saved worksheet calculation at '+cell);
    assert.deepEqual(trace.children.map(x=>x?.tag==='a'?[x.href,x.textContent]:x),[
      'Saved workbook calculation (no recalculation): ',
      ['./dmx-workbook.html?sheet='+encodeURIComponent(sheet)+'&cell='+address,sheet+'!'+address+' · '+label],
    ]);
    assert.equal(typeof trace.children[1].events.click,'function','Keep native same-workbook history and focus handling');
  }
  review.clickCell('D22');
  assert.equal(review.n('formula').textContent,'WITHHELD');
  assert.equal(trace.hidden,true,'Do not infer a valuation proof for a withheld output');
  assert.deepEqual(trace.children,[]);
}

async function verifyAlteredReviewCalculationsStayInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(packet)?.[1];assert.ok(stock);
  for(const [sheet,row,address,part,replacement] of [
    ['Review',11,'C11',2,"='IPO Bridge'!C28"],
    ['IPO Bridge',21,'C21',0,'D21'],
    ['IPO Bridge',21,'C21',1,'13,161.876'],
    ['IPO Bridge',21,'C21',2,''],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    payload.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===row)[1].find(c=>c[0]===address)[part]=replacement;
    const modified=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const review=openInlineViewer(modified,new URL('?sheet=Review&cell=C11',entry));
    await review.loaded('Review · 1 / 7');
    assert.equal(review.n('address').textContent,'C11');
    assert.equal(review.n('direct-saved-input').hidden,true,'Changed Review proof must stay inert: '+sheet+'!'+address);
  }
}

async function verifyOpeningReclassificationProof(html){
  const opening=openInlineViewer(html,new URL('?sheet=Sources&cell=D20',entry));
  await opening.loaded('Sources · 6 / 7');
  expectCell(opening,{file:evidenceFile,sheet:'Sources',cell:'D20',value:'25,246,515,124,040',
    path:'./dmx-workbook.html?sheet=Sources&cell=D20'});
  assert.equal(opening.n('saved-display').textContent,'Unit: VND');
  const trace=opening.n('direct-saved-input');
  assert.equal(trace.hidden,false,'Reclassified opening investment must expose its separate signed Note 36 proof');
  assert.equal(trace.children[0],'Reclassified 2026 opening balance; not the June balance or a cash flow. ');
  const note=trace.children.find(x=>x?.tag==='a');
  assert.equal(note?.href,'https://staticfile.hsx.vn/Uploads/UploadDocuments/2508847/20261028%20-%20DMX%20-%20BCTC%20hop%20nhat%20Quy%203.2026%20V%20-%20Esign.pdf#page=49');
  assert.match(note.textContent,/Signed consolidated Note 36.*printed p\. 47/);
  assert.equal(note.target,'_blank');assert.equal(note.rel,'noopener noreferrer');
  assert.match(opening.cell('E61').children[0]?.href,/82b2fe1d541c25fd1fa2e939988dc70f\.pdf#page=5$/,
    'Filed balance-sheet register must not be replaced');
  for(const address of ['C20','D21','D22','D23']){
    opening.clickCell(address);
    assert.equal(trace.hidden,true,'Opening total proof must not leak to '+address);
    assert.deepEqual(trace.children,[]);
  }
  assert.match(opening.n('saved-display').textContent,/213\.479bn to finance companies/,
    'Preserve the separate opening-lending proof at D23');
}

async function verifyAlteredOpeningReclassificationProofStaysInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(packet)?.[1];assert.ok(stock);
  for(const [address,part,replacement] of [
    ['B20',1,'Reported cash'], ['D20',1,'25,246,515,124,041'], ['D20',2,'=C20'],
    ['E20',1,'VND bn'], ['F20',1,'INV'], ['G20',1,'June balance'],
    ['C61',1,'30 Sep 2025'], ['G61',1,'https://www.dmx.vn/filing.pdf#page=5'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const cells=payload.sheets.find(s=>s.name==='Sources').rows.find(r=>r[0]===Number(address.slice(1)))[1];
    cells.find(c=>c[0]===address)[part]=replacement;
    const mutated=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const view=openInlineViewer(mutated,new URL('?sheet=Sources&cell=D20',entry));
    await view.loaded('Sources · 6 / 7');
    assert.equal(view.n('address').textContent,'D20');
    assert.equal(view.n('direct-saved-input').hidden,true,'Do not infer Note 36 from changed '+address);
  }
}

async function verifyEquityNoteProof(html){
  const ui=openInlineViewer(html,new URL('?sheet=IPO%20Bridge&cell=C22',entry));
  await ui.loaded('IPO Bridge · 2 / 7');
  expectCell(ui,{file:evidenceFile,sheet:'IPO Bridge',cell:'C22',value:'13,161.875',formula:'=SUM(C19:C20)',
    path:'./dmx-workbook.html?sheet=IPO%20Bridge&cell=C22'});
  const trace=ui.n('direct-saved-input');
  assert.equal(trace.hidden,false,'Calculated equity uplift must expose its separate signed Note 23.1 proof');
  const [capital,premium,note]=trace.children.filter(x=>x?.tag==='a');
  assert.deepEqual([capital?.href,premium?.href],[
    './dmx-workbook.html?sheet=Sources&cell=C14','./dmx-workbook.html?sheet=Sources&cell=C15']);
  assert.match(capital.textContent,/Increase in share capital/);
  assert.match(premium.textContent,/Increase in share premium/);
  assert.ok([capital,premium].every(a=>typeof a.events.click==='function'),'Keep same-workbook proof focus and Back');
  assert.equal(note?.href,'https://staticfile.hsx.vn/Uploads/UploadDocuments/2508847/20261028%20-%20DMX%20-%20BCTC%20hop%20nhat%20Quy%203.2026%20V%20-%20Esign.pdf#page=37');
  assert.equal(note.target,'_blank');assert.equal(note.rel,'noopener noreferrer');
  assert.match(trace.children.at(-1),/Separate from CFS code 31; not proof of cash settlement/);
  for(const [address,raw] of [['C14','1,664,385,000,000'],['C15','11,497,490,296,000']]){
    const proof=openInlineViewer(html,new URL('?sheet=Sources&cell='+address,entry));
    await proof.loaded('Sources · 6 / 7');
    assert.equal(proof.cell(address).dataset.val,raw);
    assert.equal(proof.n('saved-display').textContent,'Unit: VND');
  }
  ui.clickCell('C21');
  assert.equal(ui.n('direct-saved-input').children.find(x=>x?.tag==='a')?.href,'./dmx-workbook.html?sheet=Sources&cell=C13',
    'Financing cash flow must still use its own signed line');
  assert.equal(ui.n('direct-saved-input').children.some(x=>x?.href===note.href),false,'No stale equity proof on CFS 31');
}

async function verifyAlteredEquityProofStaysInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(packet)?.[1];assert.ok(stock);
  for(const [sheet,address,part,replacement] of [
    ['IPO Bridge','B18',1,'Parent-company standalone notes'],
    ['IPO Bridge','C22',2,'=C21'],
    ['IPO Bridge','C19',2,"='Sources'!C13/1000000000"],
    ['Sources','C14',1,'1,664,385,000,001'],
    ['Sources','C15',2,'=C13'],
    ['Sources','E15',1,'VND bn'],
    ['Sources','F15',1,'CF-FIN'],
    ['Sources','G67',1,'https://www.dmx.vn/other-filing'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const row=payload.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===Number(address.slice(1)))[1];
    row.find(c=>c[0]===address)[part]=replacement;
    const mutated=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(mutated,new URL('?sheet=IPO%20Bridge&cell=C22',entry));
    await ui.loaded('IPO Bridge · 2 / 7');
    assert.equal(ui.n('address').textContent,'C22');
    assert.equal(ui.n('direct-saved-input').hidden,true,'Do not infer signed equity-note proof from changed '+sheet+'!'+address);
  }
}

async function verifyCashFlowTieOut(html){
  const ui=openInlineViewer(html,new URL('?sheet=Cash%20Conversion&cell=C24',entry));
  await ui.loaded('Cash Conversion · 4 / 7');
  for(const [col,period,shown,raw,check] of [
    ['C','9M 2026','1,465.063','1,465,062,854,646','C18'],
    ['D','9M 2025','4,947.012','4,947,011,802,763','C19'],
  ]){
    const address=col+'24', source=col+'31';
    ui.clickCell(address);
    expectCell(ui,{file:evidenceFile,sheet:'Cash Conversion',cell:address,value:shown,
      formula:'='+col+'16+'+col+'21+SUM('+col+'22:'+col+'23)',path:'./dmx-workbook.html?sheet=Cash%20Conversion&cell='+address});
    const trace=ui.n('direct-saved-input'), [reported,independent]=trace.children.filter(x=>x?.tag==='a');
    assert.equal(trace.hidden,false,'Calculated CFO must expose its independent same-period filing and check at '+address);
    assert.equal(trace.children[0],period+' CFO tie-out (no recalculation): ');
    assert.deepEqual([reported.href,reported.textContent],[
      './dmx-workbook.html?sheet=Sources&cell='+source,'Sources!'+source+' · Reported CFS code 20 (whole VND)']);
    assert.deepEqual([independent.href,independent.textContent],[
      './dmx-workbook.html?sheet=Checks&cell='+check,'Checks!'+check+' · Saved reconciliation difference (VND bn)']);
    assert.ok([reported,independent].every(x=>typeof x.events.click==='function'),'Keep standard native Back and keyboard proof behavior');
    const reportedView=openInlineViewer(html,new URL(reported.href,entry));
    await reportedView.loaded('Sources · 6 / 7');
    assert.equal(reportedView.cell(source).dataset.val,raw);
    assert.equal(reportedView.n('saved-display').textContent,'Unit: VND');
    const checks=openInlineViewer(html,new URL(independent.href,entry));
    await checks.loaded('Checks · 7 / 7');
    assert.equal(checks.cell(check).dataset.val,'0.000000');
    assert.equal(checks.n('formula').textContent,"='Cash Conversion'!"+address+"-'Sources'!"+source+'/1000000000');
  }
  ui.clickCell('D23');
  assert.equal(ui.n('direct-saved-input').children.find(x=>x?.tag==='a')?.href,'./dmx-workbook.html?sheet=Sources&cell=D45');
  ui.clickCell('D31');
  assert.equal(ui.n('direct-saved-input').hidden,true,'Never attach cash-flow proof to trade NWC stock');
}

async function verifyAlteredCashFlowTieOutStaysInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(packet)?.[1];assert.ok(stock);
  for(const [sheet,address,part,replacement,selected] of [
    ['Cash Conversion','D8',1,'Quarter-end opening','D24'],
    ['Cash Conversion','C24',2,'=C16+C21','C24'],
    ['Sources','B31',1,'Net financing cash flow (CFS 40)','C24'],
    ['Sources','F31',1,'CF-FIN','D24'],
    ['Sources','D31',1,'','D24'],
    ['Sources','C31',2,'=B31','C24'],
    ['Checks','C19',2,"='Cash Conversion'!D24-'Sources'!C31/1000000000",'D24'],
    ['Checks','E18',1,'Independent CFS 40','C24'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const cells=payload.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===Number(address.slice(1)))[1];
    cells.find(c=>c[0]===address)[part]=replacement;
    const mutated=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(mutated,new URL('?sheet=Cash%20Conversion&cell='+selected,entry));
    await ui.loaded('Cash Conversion · 4 / 7');
    assert.equal(ui.n('address').textContent,selected);
    assert.equal(ui.n('direct-saved-input').hidden,true,'CFO evidence must stay inert on changed '+sheet+'!'+address);
  }
}

async function verifyShareRollForwardProof(html){
  const url=new URL('?sheet=Checks&cell=C20',entry);
  const check=openInlineViewer(html,url);
  await check.loaded('Checks · 7 / 7');
  expectCell(check,{file:evidenceFile,sheet:'Checks',cell:'C20',value:'0.000000',
    formula:"='Sources'!C53+'Sources'!C9-'Sources'!C52",path:'./dmx-workbook.html?sheet=Checks&cell=C20'});
  const trace=check.n('direct-saved-input');
  assert.equal(trace.hidden,false,'Outstanding-share proof must expose its three cited operands');
  assert.match(trace.children[0],/not diluted; no recalculation/);
  assert.deepEqual(trace.children.filter(e=>e?.tag==='a').map(a=>[a.href,a.textContent]),[
    ['./dmx-workbook.html?sheet=Sources&cell=C53','Sources!C53 · Pre-IPO reported shares'],
    ['./dmx-workbook.html?sheet=Sources&cell=C9','Sources!C9 · New shares actually allocated'],
    ['./dmx-workbook.html?sheet=Sources&cell=C52','Sources!C52 · Post-IPO shares at 30 Sep'],
  ]);
  assert.ok(trace.children.filter(e=>e?.tag==='a').every(a=>a.events.click),'Internal evidence retains navigation and focus restoration');
  check.clickCell('C19');
  assert.equal(trace.hidden,true,'Do not extend provenance to other check formulas');
  assert.deepEqual(trace.children,[]);
}

async function verifyAlteredIpoUnitsStayInert(){
  const pattern=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(pattern)?.[1];
  assert.ok(stock);
  for(const [sheet,row,address,part,bad,selection,value] of [
    ['IPO Bridge',9,'C9',2,"='Sources'!C8",'C9','166,438,500'],
    ['IPO Bridge',10,'B10',1,'Gross issue amount','C10','80,000'],
    ['Sources',8,'E8',1,'VND','C10','80,000'],
    ['Sources',9,'C9',1,'166,438,501','C9','166,438,500'],
  ]){
    const snapshot=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    snapshot.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===row)[1].find(c=>c[0]===address)[part]=bad;
    const draft=viewer.replace(stock,gzipSync(JSON.stringify(snapshot)).toString('base64'));
    const ui=openInlineViewer(draft,new URL('?sheet=IPO%20Bridge&cell='+selection,entry));
    await ui.loaded('IPO Bridge · 2 / 7');
    assert.equal(ui.n('saved-display').textContent,'Saved display: '+value,'Do not infer a unit from changed '+sheet+'!'+address);
  }
}
async function verifyAlteredShareRollForwardStaysInert(){
  const pattern=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const packet=viewer.match(pattern)?.[1];
  assert.ok(packet);
  const url=new URL('?sheet=Checks&cell=C20',entry);
  const mutations=[
    ['Checks',20,'C20',2,"='Sources'!C53+'Sources'!C10-'Sources'!C52"],
    ['Checks',20,'E20',1,'Fully diluted shares'],
    ['Sources',9,'G9',1,'Maximum offered'],
    ['Sources',52,'E52',1,'VND'],
    ['Sources',53,'C53',1,''],
  ];
  for(const [sheet,row,cell,part,value] of mutations){
    const payload=JSON.parse(gunzipSync(Buffer.from(packet,'base64')));
    payload.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===row)[1].find(c=>c[0]===cell)[part]=value;
    const draft=viewer.replace(packet,gzipSync(JSON.stringify(payload)).toString('base64'));
    const bad=openInlineViewer(draft,url);
    await bad.loaded('Checks · 7 / 7');
    assert.equal(bad.n('direct-saved-input').hidden,true,'No synthetic links with changed '+sheet+'!'+cell);
    assert.deepEqual(bad.n('direct-saved-input').children,[]);
  }
}
async function verifyAlteredShareMetadataStaysInert(){
  const pattern=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stored=viewer.match(pattern)?.[1];
  assert.ok(stored);
  for(const [address,value] of [['C52',''],['E52','VND'],['F52','IPO'],['G52','Note 23.1']]){
    const data=JSON.parse(gunzipSync(Buffer.from(stored,'base64')).toString('utf8'));
    data.sheets.find(t=>t.name==='Sources').rows.find(r=>r[0]===52)[1]
      .find(c=>c[0]===address)[1]=value;
    const mutated=viewer.replace(stored,gzipSync(JSON.stringify(data)).toString('base64'));
    const bad=openInlineViewer(mutated,new URL('?sheet=Sources&cell=C52',entry));
    await bad.loaded('Sources · 6 / 7');
    assert.equal(bad.n('direct-saved-input').hidden,true,'Do not add a note link to changed source metadata: '+address);
  }
}
async function verifyTreasuryProofUnits(html){
  const url=new URL('file:///extracted/DMX-draft/deals-work-sample/web/dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C29');
  const ui=openInlineViewer(html,url);
  await ui.loaded('Treasury Stress · 1 / 2');
  expectCell(ui,{file:treasuryFile,sheet:'Treasury Stress',cell:'C29',value:savedTreasury.C29.value,
    formula:savedTreasury.C29.formula,path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C29'});
  assert.equal(ui.n('saved-display').textContent,'Saved display: 331,057,535,528 · Unit: VND',
    'Treasury headroom proof must expose its native whole-VND unit without the section heading');
  for(const [cell,value,precedent] of [['F6','331.058','C29'],['F7','7,502.210','C31']]){
    const path='./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell='+cell;
    const summary=openInlineViewer(html,new URL(path,url));
    await summary.loaded('Treasury Stress · 1 / 2');
    const formula='=IF($C$7="Ready",'+precedent+'/1000000000,"")';
    expectCell(summary,{file:treasuryFile,sheet:'Treasury Stress',cell,value,formula,path});
    assert.equal(summary.n('saved-display').textContent,'Saved display: '+value+' · Unit: VND bn',
      'Treasury saved summary must distinguish VND bn from its whole-VND formula input');
  }
  ui.clickCell('C31');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 7,502,209,708,757 · Unit: VND',
    'The native B31 label identifies the minimum deposit amount as whole VND, unlike its summary');
  ui.clickCell('F8');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 33.53%',
    'Do not label the adjacent summary percentage as VND bn');
  ui.clickCell('C12');
  assert.equal(ui.n('formula').textContent,'2,000.000');
  assert.equal(ui.n('saved-display').textContent,'Unit: VND bn','Editable floor uses a different native scale');
  ui.clickCell('C34');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 33.53%','Do not apply the cash unit to the percentage');
  ui.clickCell('C28');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 13,192,280,455,878','Do not label neighboring rows by position');
}
async function verifyNativeTreasuryUnitVariants(){
  const packet=/<script id="treasury-data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(packet)?.[1];
  assert.ok(stock);
  const cases=[
    [24,'B24','Modeled cash bridge','Saved display: 331,057,535,528'],
    [29,'C29','','Saved display: (no displayed value)'],
    [29,'C29','0','Saved display: 0 · Unit: VND'],
    [31,'B31','Minimum deposit amount','Saved display: 7,502,209,708,757','C31'],
    [31,'C31','=IF($C$7="Ready",MAX(0,SUM(C26:C27)-C17)/1000000000,"")','Saved display: 7,502,209,708,757','C31',2],
    [6,'E6','Headroom / (gap)','Saved display: 331.058','F6'],
    [7,'E7','Minimum deposits required','Saved display: 7,502.210','F7'],
    [7,'F7','','Saved display: (no displayed value)','F7'],
    [6,'F6','=IF($C$7="Ready",C29,"")','Saved display: 331.058','F6',2],
  ];
  for(const [row,cell,v,expected,selection='C29',part=1] of cases){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')).toString('utf8'));
    const changed=payload.sheets.find(s=>s.name==='Treasury Stress').rows.find(r=>r[0]===row)[1].find(c=>c[0]===cell);
    changed[part]=v;
    const draft=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(draft,new URL('?book=treasury&sheet=Treasury%20Stress&cell='+selection,entry));
    await ui.loaded('Treasury Stress · 1 / 2');
    assert.equal(ui.n('saved-display').textContent,expected,'Treasury unit handling for '+cell+' '+String(v));
  }
}
async function verifyColdProofFocus(html){
  const url=new URL('?sheet=Cash%20and%20Debt&cell=C12&review=note5#grid',entry);
  const open=(type='navigate',state={review:'keep'},focus='body')=>
    openInlineViewer(html,url,'available',true,{type,state,focus});
  const links=ui=>ui.n('direct-saved-input').children.filter(x=>x?.tag==='a');
  const activate=(anchor,detail,patch={})=>{
    anchor.focus();
    anchor.events.click({button:0,defaultPrevented:false,currentTarget:anchor,detail,...patch});
  };
  for(const i of [0,1]){
    const source=open();
    await source.loaded('Cash and Debt · 3 / 7');
    const link=links(source)[i];
    assert.ok(link&&link.href.endsWith(i===0?'cell=C21':'cell=E68'),'Both exact Note 5 proof links exist');
    activate(link,1);
    assert.equal(source.history.state.dmxProofReturn,undefined,'Pointer proof does not create a keyboard return');
    activate(link,0,{ctrlKey:true});
    assert.equal(source.history.state.dmxProofReturn,undefined,'Modified key activation does not create a return');
    activate(link,0);
    const state=source.history.state;
    assert.equal(state.dmxProofReturn?.href,link.href,'Only exact keyboard proof records its return anchor');
    assert.equal(source.location.href,url.href,'Recording focus must not rewrite the current URL');
    assert.equal(state.review,'keep','Existing history state survives');
    const returned=open('back_forward',state);
    await returned.loaded('Cash and Debt · 3 / 7');
    assert.equal(returned.focused,links(returned)[i],'Exact cold Back restores the initiating proof anchor');
    assert.equal(returned.n('address').textContent,'C12');
    assert.equal(returned.history.state.dmxProofReturn,undefined,'A return marker is consumed once');
    assert.equal(returned.history.state.review,'keep');
    for(const [type,marker,focus] of [
      ['navigate',state,'body'],['reload',state,'body'],['back_forward',state,'find'],
      ['back_forward',{dmxProofReturn:{...state.dmxProofReturn,cell:'C11'}},'body'],
    ]){
      const other=open(type,marker,focus);
      await other.loaded('Cash and Debt · 3 / 7');
      assert.equal(other.focused,other.n(focus),'A direct/reload/stale route or user focus must not be hijacked');
    }
  }
}
async function verifyWorksheetArrows(html){
  const url=new URL('?sheet=Cash%20Conversion&cell=C18',entry);
  const ui=openInlineViewer(html,url);
  await ui.loaded('Cash Conversion · 4 / 7');
  const grid=ui.n('grid');
  const move=(target,from,key,flags={})=>{
    let stopped=false;
    target.closest=selector=>selector==='td'?from:null;
    grid.events.keydown({target,key,preventDefault(){stopped=true;},...flags});
    return stopped;
  };
  const path=cell=>'./dmx-workbook.html?sheet=Cash%20Conversion&cell='+cell;
  const select=(cell,source,value)=>expectCell(ui,{file:evidenceFile,sheet:'Cash Conversion',cell,value,
    formula:"='Sources'!"+source+"/1000000000",path:path(cell)});
  const c18=ui.cell('C18');
  c18.focus();
  select('C18','C41','(6,757.022)');
  assert.equal(move(c18,c18,'ArrowDown',{ctrlKey:true}),false);
  assert.equal(move(ui.n('grid'),null,'ArrowDown'),false,'Grid itself must keep native scrolling');
  assert.equal(move(ui.n('inside-proof-link'),c18,'ArrowDown'),false,'A nested link must keep native keyboard behavior');
  assert.equal(move(c18,c18,'PageDown'),false,'PageDown remains native');
  assert.equal(move(c18,c18,'ArrowDown'),true,'Arrow selects an adjacent saved cell instead of only scrolling');
  select('C19','C42','3,062.601');
  const c19=ui.cell('C19');
  assert.equal(ui.focused,c19,'Logical selection and viewport focus must agree');
  assert.deepEqual(Object.entries(c19.scrollOptions),[['block','nearest'],['inline','nearest']]);
  assert.equal(ui.location.href,url.href,'Worksheet arrows do not write history');
  assert.equal(move(c19,c19,'ArrowRight'),true);
  select('D19','D42','5,598.412');
  await ui.copyFormula();
  assert.deepEqual(ui.copies,["='Sources'!D42/1000000000"],'Copy follows the arrow-selected exact formula');
  const d19=ui.cell('D19');
  assert.equal(move(d19,d19,'ArrowLeft'),true);
  assert.equal(move(c19,c19,'ArrowUp'),true);
  select('C18','C41','(6,757.022)');
  assert.equal(move(c18,c18,'ArrowDown',{defaultPrevented:true}),false);
}
async function verifySourcePointerSelection(html){
  for(const [book,sheet,initial,adjacent] of [
    ['evidence','Sources','E65','E66'],['treasury','Filed Inputs','F8','F9'],
  ]){
    const url=new URL('?book='+book+'&sheet='+encodeURIComponent(sheet)+'&cell='+initial,entry);
    const view=openInlineViewer(html,url);
    await view.loaded(book==='evidence'?'Sources · 6 / 7':'Filed Inputs · 2 / 2');
    const selected=view.cell(initial), cell=view.cell(adjacent), link=cell.children[0];
    assert.ok(link?.href,'Adjacent cell contains an actual source anchor');
    const originalValue=selected.dataset.val;
    const originalReference=view.n('cell-reference-text').value;
    const reopen=view.n('reopen-cell').attrs.href;
    function click(flags={}){
      let canceled=false;
      link.closest=selector=>selector==='a[href]'?link:selector==='td'?cell:null;
      view.n('grid').events.click({target:link,defaultPrevented:false,button:0,preventDefault(){canceled=true;},...flags});
      assert.equal(canceled,false,'Source anchor default behavior is never canceled');
    }
    for(const flags of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},{button:1},{defaultPrevented:true}]){
      click(flags);
      assert.equal(view.n('address').textContent,initial,'A modified source gesture must preserve the inspected evidence');
      assert.equal(view.n('formula').textContent,originalValue);
      assert.equal(view.n('cell-reference-text').value,originalReference);
      assert.equal(view.n('reopen-cell').attrs.href,reopen);
      assert.equal(view.location.href,url.href);
    }
    click();
    assert.equal(view.n('address').textContent,adjacent,'Plain source clicks still inspect the clicked cell');
    assert.equal(view.n('formula').textContent,cell.dataset.val);
  }
}

async function verifyPlainGridActivation(html){
  const url=new URL('?sheet=Sources&cell=C52',entry);
  const view=openInlineViewer(html,url);
  await view.loaded('Sources · 6 / 7');
  const grid=view.n('grid'), focused=view.cell('D52');
  const keydown=(target,key,flags={},link=null)=>{
    let consumed=false;
    target.closest=selector=>selector==='td'?focused:selector==='a'?link:null;
    grid.events.keydown({target,key,preventDefault(){consumed=true;},...flags});
    return consumed;
  };
  focused.focus();
  for(const [key,flag] of [[' ','shiftKey'],['Enter','ctrlKey'],['Enter','metaKey'],[' ','altKey'],[' ','defaultPrevented']]){
    assert.equal(keydown(focused,key,{[flag]:true}),false,'Modified grid activation must not consume or change proof');
    assert.equal(view.n('address').textContent,'C52');
    assert.equal(view.n('formula').textContent,'1,267,722,000');
    assert.match(view.n('direct-saved-input').children.find(a=>a?.tag==='a').href,/#page=37$/);
    assert.equal(view.focused,focused,'A page shortcut does not move grid focus');
    assert.equal(view.location.href,url.href);
  }
  const sourceLink=view.n('focused-source-link');
  assert.equal(keydown(sourceLink,'Enter',{},sourceLink),false,'Nested source links keep native activation');
  for(const key of ['Enter',' ']){
    view.clickCell('C52');
    assert.equal(keydown(focused,key),true,'Plain grid activation still inspects the focused cell');
    assert.equal(view.n('address').textContent,'D52');
    assert.equal(view.n('formula').textContent,'(blank)');
  }
}

async function verifyCashTieZero(html){
  const route=cell=>new URL('?sheet=Cash%20and%20Debt&cell='+cell,entry);
  const formula=(sheet,cell,payload=html)=>openInlineViewer(payload,sheet==='debt'?route(cell):
    new URL('?sheet=Checks&cell='+cell,entry));
  const zero=formula('debt','C35');
  await zero.loaded('Cash and Debt · 3 / 7');
  assert.equal(zero.n('saved-display').textContent,'Saved display: – · Saved numeric value: 0',
    'Only the pinned cash-tie zero is disclosed without changing its accounting display');
  assert.equal(zero.n('formula').textContent,'=IF(ABS(C9-C32)<0.000001,0,"Check cash tie")');
  const blank=formula('debt','C36');
  await blank.loaded('Cash and Debt · 3 / 7');
  assert.equal(blank.n('formula').textContent,'(blank)');
  assert.equal(blank.n('saved-display').hidden,true,'Withheld adjacent amount is not zero');
  assert.equal(blank.cell('D36').dataset.val,'WITHHELD');
  const other=formula('checks','C17');
  await other.loaded('Checks · 7 / 7');
  assert.doesNotMatch(other.n('saved-display').textContent,/Saved numeric value/);
}
async function verifyFindViewport(html){
  const ui=openInlineViewer(html,new URL('?sheet=Sources',entry));
  await ui.loaded('Sources · 6 / 7');
  const toolbar=ui.n('sheet-toolbar'), find=ui.n('find'), next=ui.n('next');
  toolbar.bounds={top:120,bottom:160};
  ui.n('grid').bounds={top:300,bottom:700};
  ui.cell('E71').bounds={top:2600,bottom:2650};
  find.focus();find.value='E71';find.events.input();
  const event={key:'Enter',defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};
  find.events.keydown(event);
  assert.equal(event.defaultPrevented,true);
  assert.equal(ui.focused,find,'Find Enter must keep the reviewer’s keyboard focus');
  assert.equal(ui.n('address').textContent,'E71');
  assert.equal(ui.cell('E71').scrollOptions?.container,'nearest','Scroll the search result inside the worksheet, not the document');
  assert.equal(ui.cell('E71').scrollOptions?.block,'start','A far evidence row should be revealed near the top');
  assert.equal(toolbar.scrollOptions?.block,'start','Recover the viewport at the toolbar, not the evidence row');
  toolboxReset();
  ui.cell('D49').bounds={top:320,bottom:350};
  find.value='D49';find.events.input();next.focus();next.click();
  assert.equal(ui.focused,next,'Pointer/keyboard Next must not steal focus');
  assert.equal(ui.n('address').textContent,'D49');
  assert.equal(ui.cell('D49').scrollOptions?.block,'nearest','A visible result does not need a top jump');
  assert.equal(toolbar.scrollOptions,undefined,'Visible Find and result do not need a document jump');
  function toolboxReset(){delete toolbar.scrollOptions;}
}
async function verifyWholeVndFind(html){
  const filing=openInlineViewer(html,new URL('?sheet=Sources',entry));
  const treasury=openInlineViewer(html,new URL('?book=treasury&sheet=Filed%20Inputs',entry));
  await filing.loaded('Sources · 6 / 7');
  await treasury.loaded('Filed Inputs · 2 / 2');
  function search(ui,text){
    const input=ui.n('find');
    input.value=text;
    input.events.input();
    return ui.n('matches').textContent;
  }
  function enter(ui,address,display){
    let prevented=false;
    ui.n('find').events.keydown({key:'Enter',preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
    assert.equal(ui.n('address').textContent,address);
    assert.equal(ui.n('formula').textContent,display);
  }
  for(const [ui,cell] of [[filing,'C21'],[treasury,'C9']]){
    const displayed='22,380,763,555,101';
    assert.equal(search(ui,'22380763555101'),'1 match','Ungrouped whole-VND search must find the exact signed amount');
    enter(ui,cell,displayed);
    assert.equal(search(ui,displayed),'1 match','Grouped literal amount remains searchable');
    enter(ui,cell,displayed);
    for(const bad of ['2238076355510','22.380.763.555.101','22380763555.101','22380763555101%']){
      assert.equal(search(ui,bad),'0 matches','Do not normalize prefixes, other grouping, scale or rates');
      enter(ui,cell,displayed);
    }
  }
  assert.equal(search(filing,'13315080000000'),'2 matches','Both identical June escrow inputs remain discoverable');
  enter(filing,'C10','13,315,080,000,000');
  enter(filing,'C18','13,315,080,000,000');
  enter(filing,'C10','13,315,080,000,000');
  assert.equal(search(filing,'2040328511069'),'0 matches','An unsigned amount must not match a signed outflow');
  assert.equal(search(filing,'-2040328511069'),'1 match','Search preserves the numeric sign of an accounting display');
  enter(filing,'C45','(2,040,328,511,069)');
  assert.match(search(filing,'C21'),/^[1-9]/);
  enter(filing,'C21','22,380,763,555,101');
  assert.match(search(filing,'short-term time deposits'),/^[1-9]/,'Existing free-text search remains');
  enter(filing,'B21','Short-term time deposits');
  filing.tab(2);
  await filing.loaded('Cash and Debt · 3 / 7');
  assert.equal(search(filing,'22380763555101'),'0 matches','Never cross the selected sheet or reinterpret VND bn');
  assert.equal(filing.n('address').textContent,'Cell');
}

async function verifyAlternateSourcePeriods(html){
  for(const [cell,value,display] of [
    ['D42','5,598,412,163,235','Unit: VND · Period: 9M 2025 comparative cash flow'],
    ['D49','9,701,594,456,166','Unit: VND · Period: 2026 opening balance (not cash flow)'],
    ['D21','14,052,217,186,323','Unit: VND'],
    ['C42','3,062,601,350,266','Unit: VND'],
  ]){
    const ui=openInlineViewer(html,new URL('?sheet=Sources&cell='+cell,entry));
    await ui.loaded('Sources · 6 / 7');
    expectCell(ui,{file:evidenceFile,sheet:'Sources',cell,value,path:'./dmx-workbook.html?sheet=Sources&cell='+cell});
    assert.equal(ui.n('saved-display').textContent,display,'Only the two verified alternate source periods are explicit');
  }
}
async function verifyFocusedCellContext(html){
  const evidence=openInlineViewer(html,new URL('?sheet=Sources&cell=C49',entry));
  await evidence.loaded('Sources · 6 / 7');
  const expect=(ui,address,value,description)=>{
    assert.equal(ui.n('formula').textContent,value,'Keep the accessible cell amount unchanged');
    assert.equal(ui.cell(address).attrs['aria-describedby'],'cell-accessible-context',
      'The active native amount must expose its scoped evidence description');
    assert.equal(ui.n('cell-accessible-context').textContent,description);
  };
  expect(evidence,'C49','11,578,501,410,187','Trade payables, BS 311 · Unit: VND · Period: 30 Sep 2026 closing balance (not cash flow)');
  evidence.clickCell('D49');
  assert.equal(evidence.cell('C49').attrs['aria-describedby'],undefined,'No description tied to the prior active amount');
  expect(evidence,'D49','9,701,594,456,166','Trade payables, BS 311 · Unit: VND · Period: 2026 opening balance (not cash flow)');
  evidence.clickCell('D42');
  assert.equal(evidence.cell('D49').attrs['aria-describedby'],undefined);
  expect(evidence,'D42','5,598,412,163,235','Payables cash effect (CFS 11) · Unit: VND · Period: 9M 2025 comparative cash flow');
  evidence.clickCell('D50');
  assert.equal(evidence.cell('D42').attrs['aria-describedby'],undefined);
  assert.equal(evidence.cell('D50').attrs['aria-describedby'],undefined,'Do not describe a blank like an amount');
  assert.equal(evidence.n('cell-accessible-context').textContent,'');
  const treasury=openInlineViewer(html,new URL('?book=treasury&sheet=Filed%20Inputs&cell=C9',entry));
  await treasury.loaded('Filed Inputs · 2 / 2');
  expect(treasury,'C9','22,380,763,555,101','Short-term bank time deposits only · Unit: VND · Period: 30 Sep 2026');
  treasury.clickCell('D9');
  assert.equal(treasury.cell('C9').attrs['aria-describedby'],undefined);
  assert.equal(treasury.cell('D9').attrs['aria-describedby'],undefined,'No amounts or date bleed to the native source-label cell');
  assert.equal(treasury.n('cell-accessible-context').textContent,'');
  treasury.tab(0);
  assert.equal(treasury.n('cell-accessible-context').textContent,'');
}

async function verifyJulyPlanProof(html){
  const signed='https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/4d/fa/4dfa46ec924cbb67faaf0176b3470c8b.pdf#page=2';
  const scoped=[
    ['IPO Bridge','C15','100.000',"='Sources'!C11/1000000000",'C11'],
    ['IPO Bridge','C16','13,215.080','=C14-C15','C12'],
    ['Sources','C11','100,000,000,000',null,null],
    ['Sources','C12','13,215,080,000,000',null,null],
  ];
  for(const [sheet,cell,value,formula,raw] of scoped){
    const ui=openInlineViewer(html,new URL('?sheet='+encodeURIComponent(sheet)+'&cell='+cell,entry));
    await ui.loaded(sheet+(raw?' · 2 / 7':' · 6 / 7'));
    expectCell(ui,{file:evidenceFile,sheet,cell,value,formula,path:'./dmx-workbook.html?sheet='+encodeURIComponent(sheet)+'&cell='+cell});
    const line=ui.n('direct-saved-input');
    const links=line.children.filter(c=>c?.tag==='a');
    assert.equal(line.hidden,false,'Exact July plan must show its evidence');
    assert.deepEqual([...links].map(c=>c.href),raw?['./dmx-workbook.html?sheet=Sources&cell='+raw,signed]:[signed],'Exact July plan must land at its signed plan section, not the October comparison');
    assert.match(line.children.filter(c=>typeof c==='string').join(' '),/Estimate and planned use, not October reported amounts or bank payment dates/);
    assert.equal(links.at(-1).target,'_blank');
    assert.equal(links.at(-1).rel,'noopener noreferrer');
  }
  for(const [cell,source,register] of [['C21','C13','E66'],['C27','C16','E60'],['C28','C17','E60']]){
    const ui=openInlineViewer(html,new URL('?sheet=IPO%20Bridge&cell='+cell,entry));
    await ui.loaded('IPO Bridge · 2 / 7');
    const links=ui.n('direct-saved-input').children.filter(c=>c?.tag==='a');
    assert.deepEqual([...links].map(c=>c.href),[source,register].map(addr=>'./dmx-workbook.html?sheet=Sources&cell='+addr),'September and October must keep their own source register routes');
  }
  for(const [cell,page] of [['E60',3],['E66',11]]){
    const ui=openInlineViewer(html,new URL('?sheet=Sources&cell='+cell,entry));
    await ui.loaded('Sources · 6 / 7');
    assert.equal(new URL(ui.cell(cell).querySelector('a[href]').href).hash,'#page='+page);
  }
}
async function verifyAlteredJulyPlanProofStaysInert(html){
  const packet=html.match(/<script id="data"[^>]*>([^<]+)<\/script>/)?.[1];
  assert.ok(packet);
  for(const [sheet,row,field,part,value,target] of [
    ['Sources',11,'C11',1,'108,432,940,000','C15'],
    ['Sources',11,'G11',1,'23 Oct actual','C15'],
    ['Sources',11,'F11',1,'IPO','C15'],
    ['Sources',59,'B59',1,'USE','C15'],
    ['Sources',12,'E12',1,'VND bn','C16'],
    ['Sources',60,'C60',1,'30 Sep 2026','C16'],
    ['Sources',60,'G60',1,'https://example.invalid/use.pdf#page=3','C16'],
    ['IPO Bridge',13,'B13',1,'23 October use-of-proceeds report','C16'],
    ['IPO Bridge',16,'C16',2,'=C28','C16'],
  ]){
    const native=JSON.parse(gunzipSync(Buffer.from(packet,'base64')).toString('utf8'));
    native.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===row)[1].find(c=>c[0]===field)[part]=value;
    const mutant=html.replace(packet,gzipSync(JSON.stringify(native)).toString('base64'));
    const ui=openInlineViewer(mutant,new URL('?sheet=IPO%20Bridge&cell='+target,entry));
    await ui.loaded('IPO Bridge · 2 / 7');
    assert.equal(ui.n('address').textContent,target,'Keep the underlying archived cell selectable even without trusted July lineage');
    assert.equal(ui.n('direct-saved-input').children.some(c=>c?.tag==='a'&&c.textContent.startsWith('Signed report: 7 July Board plan')),false,'Do not assign a signed July plan role when exact metadata or formulas differ: '+field);
  }
}

async function verifyIpoCrossBasisCautions(html){
  const ui=openInlineViewer(html,new URL('?sheet=IPO%20Bridge&cell=C30',entry));
  await ui.loaded('IPO Bridge · 2 / 7');
  for(const [address,value,formula,caption,status,caution] of [
    ['C23','(53.205)','=C21-C16','Statement cash less July estimate','Comparison','A cross-basis comparison, not a confirmed expense category.'],
    ['C30','44.772','=C28-C21','October debt allocation less September CFS cash','Not a plug','Compare bases only. Reconciliation requires bank/GL and issuer support.'],
    ['C31','(153.205)','=C21-C11','Statement cash vs gross proceeds','Not a cost','Do not infer total issuance costs from this comparison.'],
  ]){
    ui.clickCell(address);
    expectCell(ui,{file:evidenceFile,sheet:'IPO Bridge',cell:address,value,formula,
      path:'./dmx-workbook.html?sheet=IPO%20Bridge&cell='+address});
    const qualifiers=' · Unit: VND bn · '+status+' · '+caution;
    assert.equal(ui.n('saved-display').textContent,'Saved display: '+value+qualifiers,
      'Detached IPO comparison must retain its native reporting-basis caution at '+address);
    assert.equal(ui.n('print-context').textContent,caption+qualifiers);
    assert.equal(ui.n('cell-accessible-context').textContent,caption+qualifiers);
    assert.equal(ui.n('print-saved-value').textContent,'Saved display: '+value);
    assert.equal(ui.n('saved-display').getAttribute('data-print-basis'),'','The caution is printed once');
  }
  ui.clickCell('C21');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 13,161.875','Do not describe the reported filing number as a residual');
  assert.equal(ui.n('print-context').hidden,true);
  assert.equal(ui.n('print-saved-value').hidden,true);
  assert.equal(ui.cell('C31').attrs['aria-describedby'],undefined,'Remove the departing comparison description');
  assert.equal(ui.n('direct-saved-input').children.find(x=>x?.tag==='a')?.href,
    './dmx-workbook.html?sheet=Sources&cell=C13');
}

async function verifyAlteredIpoCrossBasisCautionsStayInert(){
  const pattern=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(pattern)?.[1];assert.ok(stock);
  for(const [address,part,replacement,selected] of [
    ['B5',1,'Whole VND','C30'], ['C23',2,'=C16-C21','C23'], ['B30',1,'Confirmed cash available','C30'],
    ['D30',1,'Plug','C30'], ['E31',1,'Confirmed issuance costs','C31'], ['C31',1,'','C31'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const row=payload.sheets.find(s=>s.name==='IPO Bridge').rows.find(r=>r[0]===Number(address.slice(1)))[1];
    row.find(c=>c[0]===address)[part]=replacement;
    const mutated=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(mutated,new URL('?sheet=IPO%20Bridge&cell='+selected,entry));
    await ui.loaded('IPO Bridge · 2 / 7');
    assert.equal(ui.n('address').textContent,selected);
    assert.equal(ui.n('print-context').hidden,true,'Do not infer an IPO caution from changed native '+address);
    assert.equal(ui.n('print-saved-value').hidden,true);
    assert.equal(ui.n('saved-display').getAttribute('data-print-basis'),null);
  }
}

async function verifyInventoryFlowBasis(html){
  const note='Consolidated CFS 10 (signed PDF p. 10, printed p. 8). An inventory cash-flow adjustment, not a stock balance, purchase total or supplier payment.';
  for(const [column,value,period] of [
    ['C','(6,757,022,425,953)','9M 2026 cash flow'],
    ['D','(2,425,971,868,222)','9M 2025 comparative cash flow (not an opening balance)'],
  ]){
    const cell=column+'41';
    const model=openInlineViewer(html,new URL('?sheet=Cash%20Conversion&cell='+column+'18',entry));
    await model.loaded('Cash Conversion · 4 / 7');
    assert.equal(model.n('formula').textContent,"='Sources'!"+cell+'/1000000000');
    assert.deepEqual(model.n('direct-saved-input').children.filter(x=>x?.tag==='a').map(x=>x.href),
      ['./dmx-workbook.html?sheet=Sources&cell='+cell,'./dmx-workbook.html?sheet=Sources&cell=E65']);
    const ui=openInlineViewer(html,new URL('?sheet=Sources&cell='+cell,entry));
    await ui.loaded('Sources · 6 / 7');
    expectCell(ui,{file:evidenceFile,sheet:'Sources',cell,value,path:'./dmx-workbook.html?sheet=Sources&cell='+cell});
    const expected='Inventory cash effect (CFS 10) · Unit: VND · Period: '+period+' · '+note;
    assert.equal(ui.n('print-context').textContent,expected,'Detached inventory flow preserves filing period at '+cell);
    assert.equal(ui.n('cell-accessible-context').textContent,expected);
    assert.equal(ui.n('saved-display').textContent,'Unit: VND · Period: '+period+' · '+note);
    ui.clickCell(column+'40');
    assert.equal(ui.n('print-context').textContent,'Receivables cash effect (CFS 09)','Adjacent raw scope remains unmodified');
  }
}

async function verifyAlteredInventoryFlowBasisStaysInert(){
  const stock=viewer.match(/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/)?.[1];
  assert.ok(stock);
  for(const [address,part,bad] of [
    ['D41',1,'(2,400,000,000,000)'],['D41',2,'=0'],
    ['F41',1,'BS-A'],['G65',1,'https://cdnv2-tmdt.dmx.vn/filing.pdf#page=11'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const cell=payload.sheets.find(s=>s.name==='Sources').rows.find(r=>r[0]===Number(address.slice(1)))[1].find(c=>c[0]===address);
    cell[part]=bad;
    const altered=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(altered,new URL('?sheet=Sources&cell=D41',entry));
    await ui.loaded('Sources · 6 / 7');
    assert.equal(ui.n('print-context').textContent,'Inventory cash effect (CFS 10)','Do not backfill unverified filing period: '+address);
    assert.doesNotMatch(ui.n('saved-display').textContent,/comparative cash flow|signed PDF p\. 10/);
  }
}

async function verifyTradeStockBasis(html){
  const ui=openInlineViewer(html,new URL('?sheet=Cash%20Conversion&cell=D31',entry));
  await ui.loaded('Cash Conversion · 4 / 7');
  const note='Reported quarter-end stocks. Not a target peg or a replacement for cash-flow WC.';
  for(const [address,label,value,formula] of [
    ['D31','Trade NWC proxy','13,452.072','=SUM(D28:D29)-D30'],
    ['C31','Trade NWC proxy','18,167.653','=SUM(C28:C29)-C30'],
    ['D30','Trade payables','9,701.594',"='Sources'!D49/1000000000"],
    ['C30','Trade payables','11,578.501',"='Sources'!C49/1000000000"],
    ['D29','Net inventory','22,759.102',"='Sources'!D48/1000000000"],
    ['C29','Net inventory','29,349.905',"='Sources'!C48/1000000000"],
    ['D28','Trade receivables','394.564',"='Sources'!D47/1000000000"],
    ['C28','Trade receivables','396.249',"='Sources'!C47/1000000000"],
  ]){
    ui.clickCell(address);
    const period=address[0]==='C'?'30 Sep 2026 closing balance (stock, not cash flow)':'2026 opening balance (stock, not cash flow)';
    const basis=' · Unit: VND bn · Period: '+period+(address.endsWith('31')?' · '+note:'');
    expectCell(ui,{file:evidenceFile,sheet:'Cash Conversion',cell:address,value,formula,
      path:'./dmx-workbook.html?sheet=Cash%20Conversion&cell='+address});
    assert.equal(ui.n('saved-display').textContent,'Saved display: '+value+basis,
      'Detached trade stock keeps its native unit and period at '+address);
    assert.equal(ui.n('print-context').textContent,label+basis,'Trade-stock print cannot lose its opening/closing basis');
    assert.equal(ui.n('print-saved-value').textContent,'Saved display: '+value,'Print the untouched value separately from scope');
    assert.equal(ui.n('print-saved-value').hidden,false);
    assert.equal(ui.n('saved-display').getAttribute('data-print-basis'),'','Do not print the same scope twice');
    assert.equal(ui.n('cell-accessible-context').textContent,label+basis);
  }
  ui.clickCell('D30');
  const originalSource=ui.n('direct-saved-input').children.find(x=>x?.tag==='a');
  assert.equal(originalSource?.href,'./dmx-workbook.html?sheet=Sources&cell=D49','Original opening stock source remains exact');
  ui.clickCell('D19');
  assert.equal(ui.n('saved-display').textContent,'Saved display: 5,598.412');
  assert.equal(ui.n('print-context').textContent,'Payables cash effect · Period: 9M 2025','Upper comparative remains a cash flow');
  assert.equal(ui.n('print-saved-value').hidden,true);
  assert.equal(ui.n('saved-display').getAttribute('data-print-basis'),null,'Do not hide the ordinary printed amount');
  assert.equal(ui.n('cell-accessible-context').textContent,'Payables cash effect · Period: 9M 2025');
  assert.equal(ui.cell('D30').attrs['aria-describedby'],undefined,'Do not keep an old stock description');
  ui.clickCell('E30');
  assert.equal(ui.n('saved-display').hidden,true,'A blank lower cell does not acquire a stock unit');
}

async function verifyAlteredTradeStockMetadataStaysInert(){
  const pattern=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const stock=viewer.match(pattern)?.[1];assert.ok(stock);
  for(const [address,part,bad,selected] of [
    ['B5',1,'Unscaled VND','D31'],['B26',1,'Receipts after the date','D31'],
    ['C27',1,'30 Sep 2025','C31'],['D27',1,'9M 2025','D31'],
    ['B31',1,'Target peg','D31'],['D31',2,'=SUM(D28:D29)+D30','D31'],
    ['D30',2,"='Sources'!C49/1000000000",'D30'],['E31',1,'Target peg approved','D31'],
  ]){
    const payload=JSON.parse(gunzipSync(Buffer.from(stock,'base64')));
    const cell=payload.sheets.find(s=>s.name==='Cash Conversion').rows.find(r=>r[0]===Number(address.slice(1)))[1].find(c=>c[0]===address);
    cell[part]=bad;
    const mutated=viewer.replace(stock,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(mutated,new URL('?sheet=Cash%20Conversion&cell='+selected,entry));
    await ui.loaded('Cash Conversion · 4 / 7');
    assert.doesNotMatch(ui.n('saved-display').textContent,/Not a target peg/,'Do not infer the caveat from changed '+address);
    if(address!=='E31')assert.doesNotMatch(ui.n('saved-display').textContent,/stock, not cash flow/,
      'Do not infer a stock date/units from changed '+address);
  }
}
async function verifyPrintEvidenceScope(html){
  assert.match(html,/@media print\{\s*\.print-only:not\(\[hidden\]\)\{display:block\}\s*#saved-display\[data-print-basis\]\{display:none\}\s*#grid,\.grid-keyboard,/,
    'Printing must omit the clipped workbook viewport and expose selected print evidence');
  assert.match(html,/This printout shows only the selected saved cell, if any\./,
    'The printout must not represent itself as a full worksheet');
  const cases=[
    ['?sheet=Sources&cell=D49','Sources · 6 / 7','Sources','D49','Trade payables, BS 311',evidenceFile],
    ['?sheet=Cash%20Conversion&cell=C10','Cash Conversion · 4 / 7','Cash Conversion','C10','Net profit after tax · Period: 9M 2026',evidenceFile],
    ['?sheet=Cash%20and%20Debt&cell=C18','Cash and Debt · 3 / 7','Cash and Debt','C18','Operating lease commitments · Period: 30 Sep 2026',evidenceFile],
    ['?book=treasury&sheet=Filed%20Inputs&cell=C9','Filed Inputs · 2 / 2','Filed Inputs','C9','Short-term bank time deposits only · Unit: VND · Period: 30 Sep 2026',treasuryFile],
  ];
  for(const [query,name,sheet,cell,label,file] of cases){
    const ui=openInlineViewer(html,new URL(query,entry));
    await ui.loaded(name);
    assert.equal(ui.n('print-context').textContent,label,'Print caption uses exact native row metadata');
    assert.equal(ui.n('print-context').hidden,false);
    assert.equal(ui.n('print-reference').textContent,cite(file,sheet,cell),'Print must include the complete cited workbook and cell');
    assert.equal(ui.n('print-cell-source').hidden,true);
    if(file===treasuryFile){
      ui.clickCell('E9');
      assert.equal(ui.n('print-context').hidden,true);
      assert.equal(ui.n('print-cell-source').hidden,false);
      assert.equal(ui.n('print-cell-source').href,ui.cell('E9').children[0]?.href);
      assert.equal(ui.n('print-reference').textContent,cite(file,sheet,'E9'));
    }
    ui.tab(0);
    assert.equal(ui.n('print-context').hidden,true,'Prevent a stale print amount caption after changing sheets');
    assert.equal(ui.n('print-reference').textContent,'','Prevent a stale print citation after changing sheets');
    assert.equal(ui.n('print-cell-source').hidden,true,'Prevent a stale print source after changing sheets');
  }
}
async function verify(html){
  await verifyWorksheetNames(html);
  verifyPublicDownloadTargets(html);
  verifyOfflineFilingBrief(html);
  await verifyFilingDownloadFallback(html);
  await verifySignedHandoffs(html);
  const asFiled=openInlineViewer(html,filingLink);
  await asFiled.loaded('IPO Bridge · 2 / 7');
  expectCell(asFiled,{file:evidenceFile,sheet:'IPO Bridge',cell:'C21',value:'13,161.875',
    formula:formulaDatedIssue,path:'./dmx-workbook.html?sheet=IPO%20Bridge&cell=C21'});
  await asFiled.copy();
  assert.deepEqual(asFiled.copies,[cite(evidenceFile,'IPO Bridge','C21')]);
  assert.equal(asFiled.n('reference-status').textContent,'Reference copied.');
  asFiled.n('download').click();
  assert.equal(asFiled.downloaded.length,1,'Embedded download must not also trigger the archive link');
  assert.equal(asFiled.downloaded[0]?.download,evidenceFile,'Evidence download name');
  const blob=asFiled.blobs.get(asFiled.downloaded[0]?.href);
  assert.ok(blob,'Evidence XLSX must be served from the actual Blob');
  assert.equal(hash(Buffer.from(await blob.arrayBuffer())),evidenceSha,'Evidence embedded download bytes');

  asFiled.tab(2);
  noSelection(asFiled);
  asFiled.clickCell('C9');
  expectCell(asFiled,{file:evidenceFile,sheet:'Cash and Debt',cell:'C9',value:'5,359.013',
    formula:"='Sources'!C19/1000000000",path:'./dmx-workbook.html?sheet=Cash%20and%20Debt&cell=C9'});
  asFiled.tab(5);
  await asFiled.loaded('Sources · 6 / 7');
  for(let row=59;row<=80;row++){
    const link=asFiled.cell('E'+row).children[0];
    const stored=asFiled.cell('G'+row).dataset.val;
    assert.equal(link?.tag,'a','Filing source register link E'+row+' must be actionable');
    assert.equal(link.href,new URL(stored).href,'Filing source register target E'+row);
    assert.equal(link.target,'_blank','Filing source register should open separately');
    assert.equal(link.rel,'noopener noreferrer','Filing source register external link isolation');
    assert.equal(link.attrs['aria-label'],'Open source: '+asFiled.cell('D'+row).dataset.val,
      'Filing source register link should name the document');
  }
  assert.equal(asFiled.cell('E8').children.length,0,'Unit label must not become a link');
  assert.match(asFiled.cell('E60').children[0].href,/4dfa46ec924cbb67faaf0176b3470c8b\.pdf#page=3$/);
  assert.match(asFiled.cell('E65').children[0].href,/82b2fe1d541c25fd1fa2e939988dc70f\.pdf#page=10$/);
  assert.match(asFiled.cell('E68').children[0].href,/82b2fe1d541c25fd1fa2e939988dc70f\.pdf#page=25$/);
  asFiled.clickCell('E65');
  expectCell(asFiled,{file:evidenceFile,sheet:'Sources',cell:'E65',value:'Open source',
    path:'./dmx-workbook.html?sheet=Sources&cell=E65'});
  asFiled.switchBook('treasury');
  noSelection(asFiled);
  await asFiled.loaded('Treasury Stress · 1 / 2');
  asFiled.clickCell('C9');
  expectCell(asFiled,{file:treasuryFile,sheet:'Treasury Stress',cell:'C9',value:'30',
    path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell=C9'});
  assert.match(asFiled.n('reference-context').textContent,/^Treasury scenario workbook:/);
  asFiled.tab(1);
  noSelection(asFiled);
  asFiled.clickCell('C9');
  const inputs={file:treasuryFile,sheet:'Filed Inputs',cell:'C9',value:'22,380,763,555,101',
    path:'./dmx-workbook.html?book=treasury&sheet=Filed%20Inputs&cell=C9'};
  const reopen=expectCell(asFiled,inputs);
  const exactReopen=openInlineViewer(html,reopen);
  await exactReopen.loaded('Filed Inputs · 2 / 2');
  expectCell(exactReopen,inputs);
  assert.match(exactReopen.cell('E9').children[0]?.href??'',/\.pdf#page=25$/,'Note 5 source link');
  // Reopening a relative cell link from an extracted checkout must not go to the web.
  const local=new URL(inputs.path,'file:///checkout/deals-work-sample/web/dmx-workbook.html');
  const localUI=openInlineViewer(html,local,'unavailable');
  await localUI.loaded('Filed Inputs · 2 / 2');
  assert.equal(expectCell(localUI,inputs).protocol,'file:');
  assert.equal(localUI.n('copy-reference').disabled,true);
  assert.match(localUI.n('reference-status').textContent,/copy the reference manually/);

  for(const url of exampleLinks){
    const cell=url.searchParams.get('cell');
    const sharedURL=new URL(url);
    sharedURL.searchParams.set('eligible','20');
    sharedURL.searchParams.set('horizon','60');
    const saved=openInlineViewer(html,sharedURL,'denied');
    await saved.loaded('Treasury Stress · 1 / 2');
    expectCell(saved,{...savedTreasury[cell],file:treasuryFile,sheet:'Treasury Stress',cell,
      path:'./dmx-workbook.html?book=treasury&sheet=Treasury%20Stress&cell='+cell});
    assert.equal(saved.cell('C11').dataset.val,'35.00%','Browser assumptions must never leak into saved workbook');
    assert.equal(saved.cell('C5').dataset.val,'HOLD','Saved scenario is not payment evidence');
    await saved.copy();
    assert.equal(saved.n('cell-reference-text').selected,true);
    assert.match(saved.n('reference-status').textContent,/selected for manual copy/);
  }

  const pending=openInlineViewer(html,filingLink,'pending');
  await pending.loaded('IPO Bridge · 2 / 7');
  const oldCopy=pending.copy();
  pending.switchBook('treasury');
  await pending.loaded('Treasury Stress · 1 / 2');
  pending.resolveClipboard();
  await oldCopy;
  noSelection(pending);
  await verifyCitationHistory(html);
  await verifySelectedCellFocus(html);
  await verifyFormulaCopy(html);
  await verifyDepartingSelection(html);
  await verifyDepartureToLocalCompanion(html);
  await verifyAmbiguousCitations(html);
  await verifySourceMeasureUnits(html);
  await verifyIpoOperandUnits(html);
  await verifyReturnFromWorksheet(html);
  await verifyDepartureThroughSavedInput(html);
  await verifyColdProofFocus(html);
  await verifyWorksheetArrows(html);
  await verifyPlainGridActivation(html);
  await verifySourcePointerSelection(html);
  await verifyCashTieZero(html);
  await verifyAlternateSourcePeriods(html);
  await verifyWholeVndFind(html);
  await verifyFindViewport(html);
}

await verify(viewer);
await verifyCashFlowTieOut(viewer);
await verifyEquityNoteProof(viewer);
await verifyOpeningReclassificationProof(viewer);
await verifyIpoCrossBasisCautions(viewer);
await verifyJulyPlanProof(viewer);
await verifyPrintEvidenceScope(viewer);
await verifyFocusedCellContext(viewer);
await verifyTradeStockBasis(viewer);
await verifyInventoryFlowBasis(viewer);
await verifyShareCountNotePage(viewer);
await verifyFrozenJulyLocalFallback(viewer);
await verifyLeaseCommitmentNotePage(viewer);
await verifyShareRollForwardProof(viewer);
await verifyReviewCalculationProof(viewer);
await verifyTreasuryProofUnits(viewer);
await verifyTreasuryFilingCrossLinks(viewer);
async function verifyOutOfScopeTreasuryLiteralsStayInert(){
  const packet=/<script id="treasury-data" type="application\/octet-stream">([^<]+)<\/script>/;
  const original=viewer.match(packet)?.[1];
  assert.ok(original,'Treasury packet missing');
  const altered=[
    ['Filed Inputs',8,'F8','Sources!C21',''],
    ['Filed Inputs',9,'F9','https://example.invalid/',''],
    ['Filed Inputs',10,'F10','Sources!C26','=A1'],
    ['Filed Inputs',8,'C8','Sources!C19',''],
    ['Treasury Stress',8,'F8','Sources!C19',''],
  ];
  for(const [sheet,row,address,literal,formula] of altered){
    const payload=JSON.parse(gunzipSync(Buffer.from(original,'base64')).toString('utf8'));
    const cell=payload.sheets.find(s=>s.name===sheet).rows.find(r=>r[0]===row)[1].find(c=>c[0]===address);
    assert.ok(cell,'Expected native probe cell '+sheet+'!'+address);
    cell[1]=literal;cell[2]=formula;
    const mutated=viewer.replace(original,gzipSync(JSON.stringify(payload)).toString('base64'));
    const route=new URL('?book=treasury&sheet='+encodeURIComponent(sheet)+'&cell='+address,entry);
    const ui=openInlineViewer(mutated,route);
    await ui.loaded(sheet+(sheet==='Filed Inputs'?' · 2 / 2':' · 1 / 2'));
    assert.equal(ui.cell(address).children.some(c=>c.tag==='a'),false,
      'Unexpected proof link for '+sheet+'!'+address+' = '+literal);
  }
}
async function verifyUnsafeFilingLinksStayInert(){
  const packet=/<script id="data" type="application\/octet-stream">([^<]+)<\/script>/;
  const evidence=viewer.match(packet)?.[1];
  assert.ok(evidence,'Evidence packet missing');
  const invalid=[
    'https://example.invalid/foreign.pdf#page=10',
    'https://cdnv2-tmdt.dmx.vn.example.invalid/foreign.pdf#page=10',
    'https://viewer@cdnv2-tmdt.dmx.vn/foreign.pdf#page=10',
    'http://cdnv2-tmdt.dmx.vn/foreign.pdf#page=10',
    'https://cdnv2-tmdt.dmx.vn/filing.pdf#page=0',
    'https://www.dmx.vn/news/#page=10',
    'https://cdnv2-tmdt.dmx.vn/filing.pdf#page=10&other=1',
    'javascript:alert(1)',
    '',
  ];
  const url=new URL('?sheet=Sources&cell=E65',entry);
  for(const raw of invalid){
    const payload=JSON.parse(gunzipSync(Buffer.from(evidence,'base64')).toString('utf8'));
    payload.sheets.find(sheet=>sheet.name==='Sources').rows
      .find(row=>row[0]===65)[1].find(cell=>cell[0]==='G65')[1]=raw;
    const modified=viewer.replace(evidence,gzipSync(JSON.stringify(payload)).toString('base64'));
    const ui=openInlineViewer(modified,url);
    await ui.loaded('Sources · 6 / 7');
    assert.equal(ui.cell('E65').children.length,0,'Out-of-scope source must stay inert: '+raw);
    assert.equal(ui.cell('E65').dataset.val,'Open source','Stored display unchanged');
  }
}
const probes=[
  ['inert filing links', "sourceRegisterLink(sheet.name,addr,val,row[1])", "null", /must be actionable/],
  ['lost workbook in reopen link',"(treasury?'book=treasury&':'')","''",/Reopen URL/],
  ['stale citation on switch',"currentSheet='';setCellReference('');","currentSheet='';",/Stale cell reference/],
  ['book switch overwrites citation history','history.pushState(null,\'\',url)','history.replaceState(null,\'\',url)',/Back must reach the original saved threshold citation/],
  ['missing URL restore', "window.addEventListener('popstate',openSavedLocation);", '', /Viewer rendered wrong sheet/],
  ['inaccessible focus control','<button type="button" id="focus-selected">','<span id="focus-selected">',/Selected-cell focus control must be a native keyboard button/],
  ['focus misses the filing link',"sel.querySelector('a[href]')??sel",'sel',/A selected source must focus the actual PDF link/],
  ['copy wrong formula text',"await navigator.clipboard.writeText(formula)","await navigator.clipboard.writeText(sel.dataset.val)",/Formula copy must preserve/],
  ['missing manual formula selection','selection.selectAllChildren(bar);','selection.selectAllChildren(status);',/Manual fallback must select/],
  ['lost departing selection','history.replaceState(history.state,\'\',prior);','/* no departing selection */',/Back must restore the last reviewed sheet/],
  ['conflicting workbook selects a fallback',"if(scopes.length>1)","if(false)",/Ambiguous citation must show the specific warning|Ambiguous workbook must not pick an arbitrary download/],
  ['ambiguous worksheet renders a default grid',"if(issue)return;","if(ambiguousBook)return;",/Invalid route cannot label a substitute worksheet/],
  ['internal input loses its source selection',"a.addEventListener('click',rememberInputDeparture);",'',
    /Following an internal input must preserve the just-reviewed cell/],
  ['modified internal link rewrites current history',"event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;\n // Leave the anchor",
    "event.button!==0)return;\n // Leave the anchor",/Modified, middle and cancelled clicks must not write browser history/],
  ['worksheet tab consumes modifier keys',
    "e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)",
    "!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)",/Modified or already handled worksheet keys/],
  ['no Escape return from grid',"if(e.key==='Escape'&&!e.defaultPrevented", "if(false&&e.key==='Escape'&&!e.defaultPrevented",
    /Unmodified Escape in the grid must return/],
  ['return leaves worksheet tab outside viewport',"activeTab.scrollIntoView({block:'nearest',inline:'nearest'});", '',
    /Active tab must be brought into view/],
  ['missing source unit in inspector',"td.dataset.unit=sourceUnit;","td.dataset.unit='';",/Only supported numeric source rows display a unit/],
  ['wrong source amount scale legend','Source amounts use original units in column E.','Amounts in VND bn unless noted.',
    /Sources must not show the general VND bn legend/],
  ['untitled worksheet table',"table.setAttribute('aria-labelledby','active');",'',/Rendered worksheet table must reference its current heading/],
  ['stale worksheet panel label',"panel.setAttribute('aria-labelledby',tabs.children[i].id);","panel.setAttribute('aria-labelledby',tabs.children[0].id);",
    /Worksheet panel must be labelled by the current tab/],
  ['filing briefing is network-only','href="./dmx-ipo-liquidity.html#evidence"',
    'href="https://case.invalid/guide"',/Filing mode must link to the bundled source briefing/],
  ['wrong filing fallback','id="download" href="../'+evidenceFile+'"','id="download" href="../'+treasuryFile+'"',/Filing archive download target/],
  ['no-JavaScript shows the filing mode','#evidence-mode,#treasury-mode,main{display:none}',
    '#treasury-mode,main{display:none}',/hide mode-specific headings/],
  ['no-JavaScript sensitivity silently downloads filing','href="../'+treasuryFile+'" download>Download editable treasury sensitivity XLSX',
    'href="../'+evidenceFile+'" download>Download editable treasury sensitivity XLSX',/visibly distinguish the two exact sibling workbooks/],
  ['duplicate embedded and archive downloads','  event.preventDefault();\n }catch{/* Leave the archive','  /* Do not cancel */\n }catch{/* Leave the archive',/Embedded download must not also trigger/],
  ['lost cold keyboard return'," link.focus({preventScroll:true});\n}\n// BFCache"," /* no cold focus */\n}\n// BFCache",/Exact cold Back restores the initiating proof anchor/],
  ['unknown explicit workbook silently falls back',
    "if(scope!==undefined&&scope!=='evidence'&&scope!=='treasury'){",
    "if(false&&scope!==undefined&&scope!=='evidence'&&scope!=='treasury'){",/Ambiguous citation must show the specific warning/],
  ['foreign worksheet silently falls back to another saved grid',
    "if(initial<0&&(isTreasury?evidenceSheets:treasurySheets).has(requested)){",
    "if(false&&initial<0&&(isTreasury?evidenceSheets:treasurySheets).has(requested)){",
    /Ambiguous citation must show the specific warning/],
  ['cell without a worksheet takes the same address on the first tab',
    "if(view.has('cell')&&!sheet?.trim()){",
    "if(false&&view.has('cell')&&!sheet?.trim()){",/Ambiguous citation must show the specific warning/],
  ['local companion exit forgets selected proof',
    "try{rememberDepartingSelection(location.href);}catch{/* Keep native navigation. */}",
    "/* no local departure state */",/Leaving for a local companion preserves the last inspected proof/],
  ['modified source pointer click replaces selected proof',
    "if(e.target.closest('a[href]')&&(e.defaultPrevented||e.button!==0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey))return;",
    "/* do not preserve the active source */",/A modified source gesture must preserve/],
  ['grid activation consumes modifier keys',
    "!e.defaultPrevented&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&\n    !e.target.closest('a')",
    "!e.target.closest('a')",/Modified grid activation must not consume/],
  ['worksheet arrows scroll without selecting',
    "if(next?.tabIndex>=0){e.preventDefault();choose(next,true,true);}",
    "if(false&&next?.tabIndex>=0){e.preventDefault();choose(next,true,true);}",/Arrow selects an adjacent saved cell/],
  ['lost pinned accounting zero note',"cashTieZero?'Saved numeric value: 0':'","false?'Saved numeric value: 0':'",/Only the pinned cash-tie zero/],
  ['ungrouped signed amount is not searchable',"(wholeVnd&&exactWholeVnd(c,wholeVnd))","false",/Ungrouped whole-VND search/],
  ['IPO proof omits non-billion units',"td.dataset.unit=spec.unit;","td.dataset.unit='';",/IPO Bridge non-billion operand/],
  ['lost alternate source period',"td?.dataset.period?'Period: '","false?'Period: '",/Only the two verified alternate source periods/],
  ['wrong primary XLSX','href="../'+treasuryFile+'" download>Download editable treasury XLSX',
    'href="../'+evidenceFile+'" download>Download editable treasury XLSX',/Treasury primary download target/],
];
if(options['self-test']){
  await verifyUnsafeFilingLinksStayInert();
  await verifyAlteredFrozenJulyEvidenceStaysInert();
  await verifyOutOfScopeTreasuryLiteralsStayInert();
  await verifyAlteredShareMetadataStaysInert();
  await verifyAlteredLeaseMetadataStaysInert();
  await verifyAlteredShareRollForwardStaysInert();
  await verifyAlteredReviewCalculationsStayInert();
  await verifyAlteredTradeStockMetadataStaysInert();
  await verifyAlteredInventoryFlowBasisStaysInert();
  await verifyAlteredIpoUnitsStayInert();
  await verifyAlteredIpoCrossBasisCautionsStayInert();
  await verifyAlteredJulyPlanProofStaysInert(viewer);
  await verifyAlteredCashFlowTieOutStaysInert();
  await verifyAlteredEquityProofStaysInert();
  await verifyAlteredOpeningReclassificationProofStaysInert();
  await verifyNativeTreasuryUnitVariants();
  for(const [label,before,after,error] of probes){
    const mutant=viewer.replace(before,after);
    assert.notEqual(mutant,viewer,'Mutation not applied: '+label);
    await assert.rejects(()=>verify(mutant),error,label);
  }
}
console.log('PASS: Exact July plan scope, signed opening reclassification, separate signed IPO equity components, period-matched CFO filing and reconciliation links, exact IPO cross-basis caller cautions, exact trade stock period/scale, exact Review-to-calculation links, Find viewport containment, frozen July full-checkout fallback, exact focused-cell evidence context, exact selected-cell print scope, signed evidence-to-action paths, document entry links, offline filing briefing and three Treasury filing cross-links and exact Notes 23.2 and 35 links, native Treasury proof units, both exact XLSX downloads and archive fallback, switching/reopen/history of last reviewed sheet/clipboard, keyboard cell movement, source and cold return focus, exact formula copy, ambiguous and unsupported citation gating, 22 filing source links and saved scenario isolation'
  +(options['self-test']?' (9 rejected July plan mismatches, 39 regression probes, 9 rejected source URLs, 4 rejected frozen July metadata cases, 5 rejected Treasury literals, 4 rejected share metadata entries, 7 rejected lease metadata entries, 5 rejected roll-forward mutations, 4 rejected Review-proof mutations, 8 rejected trade-stock provenance mutations, 4 rejected IPO unit mutations, 6 rejected IPO-basis mutations, 8 rejected CFO tie-out mutations, 8 rejected equity-note mutations, 8 rejected opening-reclassification mutations and 9 Treasury unit variants).':'.'));
