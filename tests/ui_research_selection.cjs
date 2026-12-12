// Public, fictional Price history and Saved research integration controls.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash}=require('node:crypto');
const dates=['2001-02-01','2001-02-02','2001-02-03','2001-02-04'];
const value=x=>({status:'OK',value:String(x),reason:null});
const allowed={technical:'PASS',product:'PASS',financial:'SUPPORTED_WITH_LIMITS',financial_evidence:{status:'ASSESSED_WITH_LIMITS',reason:null},reviews:[]};
const denied={...allowed,financial:'NOT_SUPPORTED'};
const ledger={net_return:value(0),cash:'12',exposure:null,cumulative_flat_fees:'0',cumulative_bps_fees:'0',positions:{}};
const leg=(id,role,values)=>({id,role,label:id,unit:'USD',values:values.map(value),ledger:[ledger,ledger]});
function fixture(n){
  const metrics=[['sharpe_252_rf0','Sharpe','ratio',0.71],['max_drawdown','Drawdown','fraction',-0.08],['net_cagr_act36525','Annualized','fraction',0.13]].map(([id,label,unit,n])=>({id,label,unit,values:{s:value(n),b:value(0)}}));
  const record={schema_version:'polar.research-result/1',question:{id:'fiction-'+n,label:'Fictional TEST '+n,summary:'Invented'},grid:dates.slice(1,3).map(d=>d+'T00:00:00Z'),series:[leg('s','STRATEGY',[100,125]),leg('b','BENCHMARK',[100,110])],primary_benchmark_id:'b',metrics,costs:[{id:'fiction-fee',label:'Fictional fee',unit:'USD',values:{s:value(0),b:value(0)}}],comparisons:[],criteria:[],limitations:[{code:'FICTION',text:'Invented',scope:'ALL'}],provenance:[{role:'fiction',id:'invented',sha256:'e'.repeat(64)}],bindings:{},basis:{currency:'USD',frequency:'DAILY',timezone:'UTC',wealth_basis:'NET',cost_basis:'NET'}};
  const hash=createHash('sha256').update(JSON.stringify(record)).digest('hex'), id='research-'+hash;
  const detail=assessment=>({schema_version:'polar.research-detail/1',record,result_id:id,content_sha256:hash,assessment});
  const item=assessment=>({result_id:id,content_sha256:hash,assessment,question:record.question,bindings:record.bindings,basis:record.basis,result_schema_version:record.schema_version,summary:{strategy_label:'s',row_metrics:Object.fromEntries(['sharpe','drawdown','annualized'].map((key,i)=>[key,{label:metrics[i].label,unit:metrics[i].unit,point:metrics[i].values.s}]))}});
  return {detail,item,id};
}
function harness(size=11){
  const entries=Array.from({length:size},(_,i)=>fixture(i)), byId=new Map(entries.map(x=>[x.id,x])), requests=[];
  let catalogAssessment=allowed,detailAssessment=allowed,gate=null,offline=false,revision='a';
  class El {
    constructor(t){this.tagName=t.toUpperCase();this.children=[];this.dataset={};this.style={};this.classList={add(){}};this.scrollTop=this.scrollLeft=0;this.attrs={};}
    append(...xs){for(const x of xs){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(e=>e!==x);x.parentElement=this;this.children.push(x)}}
    appendChild(x){this.append(x);return x;}
    before(x){x.parentElement=this.parentElement;this.parentElement.children.splice(this.parentElement.children.indexOf(this),0,x);}
    replaceChildren(){for(const x of this.children)x.parentElement=null;this.children=[];}
    get options(){return this.children;}
    setAttribute(k,v){this.attrs[k]=v;}
    getAttribute(k){return this.attrs[k];}
    addEventListener(){}
    walk(){return this.children.flatMap(c=>[c,...(c.walk?.()||[])]);}
    contains(e){return e===this||this.walk().includes(e);}
    querySelector(s){return this.querySelectorAll(s)[0]||null;}
    querySelectorAll(s){return this.walk().filter(x=>s==='*'||(s[0]==='#'?x.id===s.slice(1):s[0]==='.'?x.className===s.slice(1):x.tagName===s.toUpperCase()));}
  }
  const root=new El('html'), list=new El('div'), savedRoot=new El('main'), workspace=new El('main');
  const labeled=new Map(); for(const s of ['#sort-label','.list-heading p','.table-head','#runs-page','#runs-prev','#runs-next','#status','#chart-stage']){const el=root.appendChild(new El('div'));if(s.startsWith('#'))el.id=s.slice(1);labeled.set(s,el);}
  list.id='strategy-list';root.append(list,savedRoot,workspace);
  const doc={activeElement:null,documentElement:root,createElement:t=>new El(t),createTextNode:t=>({textContent:t}),querySelector:s=>labeled.get(s)||root.querySelector(s),querySelectorAll:s=>root.querySelectorAll(s),getElementById:id=>root.querySelector('#'+id),addEventListener(){},removeEventListener(){}};
  async function fetch(path){
    requests.push(path);
    const url=new URL(path,'https://fiction.invalid');
    const respond=body=>({ok:true,json:async()=>structuredClone(body)});
    if(url.pathname==='/v1/research/results'){
      const offset=Number(url.searchParams.get('offset'));return respond({schema_version:'polar.research-catalog/1',items:entries.slice(offset,offset+10).map(x=>x.item(catalogAssessment)),limit:10,offset,total:size,next_offset:offset+10<size?offset+10:null});
    }
    if(url.pathname==='/v1/research/revision')return respond({schema_version:'polar.research-revision/1',revision:revision.repeat(64),result_count:size,assessment_count:0});
    const found=byId.get(url.pathname.split('/').at(-1));assert.ok(found,path);
    if(gate)await gate;
    if(offline)throw Error('OFFLINE_FIXTURE');
    return respond(found.detail(detailAssessment));
  }
  const stage={doc,root,list,savedRoot,workspace,entries,requests,detailReads:()=>requests.filter(x=>x.startsWith('/v1/research/results/')).length, assessments:(cat,detail)=>{catalogAssessment=cat;detailAssessment=detail;},rev:x=>{revision=x},hold:()=>{let release;gate=new Promise(r=>{release=r});return ()=>{gate=null;release();};},offline:x=>{offline=x}};
  const box=vm.createContext({AbortSignal,AbortController,fetch,document:doc,window:{addEventListener(){},removeEventListener(){}},ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},queueMicrotask,requestAnimationFrame:()=>1,cancelAnimationFrame(){},getComputedStyle:()=>({getPropertyValue:()=>''}),setTimeout:()=>1,clearTimeout(){},restoredControls:()=>({lo:0,hi:3,rangeId:'1M',cursorSource:'assetClose'}),createHistoryClient:()=>({}),createLatestLoader:()=>({}),sessionStorage:{setItem(){}},bars:dates.map((time,i)=>({time,open:String(19+i),high:String(22+i),low:String(17+i),close:String(20+i),price_status:'OBSERVED'})),list,savedRoot,workspace});
  const run=s=>vm.runInContext(s,box);stage.run=run;
  stage.comparisons=[];box.comparisons=stage.comparisons;
  for(const file of ['chart-ui.js','research.js','research-ui.js','app.js'])run(fs.readFileSync(path.join(__dirname,'../src/polar/web',file),'utf8').replace(/\nif\(typeof module==='undefined'\)boot\(\);\nelse module.exports=\{loadSelection,boot\};\s*$/,'\n'));
  run(`keepScroll=fn=>fn(); renderRows=()=>{list.replaceChildren();renderMainResearch(list);}; renderAll=renderRows; syncToolbar=renderChart=drawMeasurement=loadExecutions=cancelGesture=()=>{};
    mainResearchClient=createResearchClient(fetch); view.bars=bars; historyContext={revision:{dataset_revision:'fiction'},instrument:{instrument_id:'fiction-ticker'}};
    researchWorkspace=createResearchWorkspace({root:savedRoot,historyWorkspace:workspace,fetcher:fetch,onToggle(){},onCompare:detail=>comparisons.push(detail)}); workspace.before(researchWorkspace.navigation);`);
  return stage;
}
function button(h,id){const node=h.doc.getElementById(id);assert.ok(node,id);return node;}
function pin(h){return h.run('JSON.stringify([historyContext.instrument.instrument_id,view.bars,state.lo,state.hi,state.rangeId,state.cursorSource,mainResearchSelection])');}
async function until(yes){for(let i=0;i<100&&!yes();i++)await new Promise(r=>setImmediate(r));assert.ok(yes());}

test('summary-only paging, pending rendered Compare, exact native model, warm cross-view reuse',async()=>{
  const h=harness(); await h.run('loadMainResearch()');
  assert.deepEqual(h.requests,['/v1/research/results?limit=10&offset=0','/v1/research/results?limit=10&offset=10']);
  assert.deepEqual(h.list.querySelector('ARTICLE').children.filter(n=>n.dataset.metric).map(n=>n.textContent),['0.71','−8.00%','13.00%']);
  const id=h.entries[0].id, before=pin(h), release=h.hold();
  const clicked=button(h,'main-compare-'+id).onclick();assert.equal(h.detailReads(),1);assert.equal(pin(h),before);
  release();await clicked;
  const comparison=JSON.parse(h.run('JSON.stringify(getMainComparison())'));
  assert.equal(comparison.resultId,id);assert.deepEqual(comparison.strategyIndex,[null,100,125,null]);assert.deepEqual(comparison.benchmarkRaw,[null,'100','110',null]);
  assert.deepEqual(JSON.parse(pin(h)).slice(0,2),JSON.parse(before).slice(0,2));
  const after=pin(h);await button(h,'saved-workspace').onclick();assert.equal(h.detailReads(),1);assert.equal(pin(h),after);
  await h.run('researchWorkspace.refresh()');assert.equal(h.detailReads(),1);assert.equal(pin(h),after);
});

test('same immutable result, detail assessment changes during cold main click',async()=>{
  const h=harness(1);await h.run('loadMainResearch()');const before=pin(h),release=h.hold();
  const click=button(h,'main-compare-'+h.entries[0].id).onclick();h.assessments(allowed,denied);release();await click;
  assert.equal(h.detailReads(),1);assert.equal(pin(h),before);assert.equal(h.run('getMainComparison()'),null);assert.match(button(h,'status').textContent,/RESEARCH_ASSESSMENT_CHANGED/);
});

test('a single selected-detail transport failure must not acknowledge the automatic revision while Saved still shows a superseded conclusion',async()=>{
  const h=harness(1);await h.run('loadMainResearch()');await button(h,'main-compare-'+h.entries[0].id).onclick();await button(h,'saved-workspace').onclick();
  const old=pin(h);assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Supported within stated limits');
  h.run('initAutomaticResearch()');await until(()=>h.requests.filter(x=>x.endsWith('/revision')).length===2);
  await new Promise(r=>setImmediate(r));
  h.rev('b');h.assessments(denied,denied);h.offline(true);await h.run('autoResearchWatcher.check()');
  const afterFailure={overlay:h.run('getMainComparison()?.usable??false'), conclusion:h.savedRoot.querySelector('.research-conclusion').textContent, compareDisabled:button(h,'research-compare-main').disabled, reads:h.detailReads(), diagnostic:h.run('autoResearchError')};
  assert.equal(pin(h),old);
  assert.equal(afterFailure.overlay,false);
  assert.equal(afterFailure.conclusion,'Assessment unverified');
  assert.equal(afterFailure.compareDisabled,true);
  h.offline(false);await h.run('autoResearchWatcher.check()');await h.run('autoResearchWatcher.check()');
  const afterRecovery={overlay:h.run('getMainComparison()?.usable??false'), conclusion:h.savedRoot.querySelector('.research-conclusion').textContent, reads:h.detailReads()};
  assert.equal(afterRecovery.conclusion,'Point claim not supported');
  assert.ok(afterRecovery.reads>afterFailure.reads);
});

test('reopen previously visited Saved research after a new assessment was discovered while hidden',async()=>{
  const h=harness(1);await h.run('loadMainResearch()');await button(h,'saved-workspace').onclick();
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Supported within stated limits');
  button(h,'price-workspace').onclick();
  h.run('initAutomaticResearch()');await until(()=>h.requests.filter(x=>x.endsWith('/revision')).length===2);
  await new Promise(r=>setImmediate(r));
  h.assessments(denied,denied);h.rev('b');await h.run('autoResearchWatcher.check()');
  const count=h.detailReads();
  const reopen=button(h,'saved-workspace').onclick();
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Assessment unverified');
  assert.equal(button(h,'research-compare-main').disabled,true);
  await reopen;
  assert.equal(h.detailReads(),count+1);
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Point claim not supported');
});

test('failed manual detail refresh preserves the record and removes the stale review action',async()=>{
  const h=harness(1);
  await button(h,'saved-workspace').onclick();
  const resultId=h.entries[0].id;
  h.assessments(denied,denied);
  h.offline(true);

  await h.run('researchWorkspace.refresh()');
  assert.equal(h.savedRoot.dataset.renderedResult,resultId);
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Assessment unverified');
  assert.equal(button(h,'research-compare-main').disabled,true);

  h.offline(false);
  await h.run('researchWorkspace.refresh()');
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Point claim not supported');
});

test('pending automatic assessment refresh disables current and retained Compare actions',async()=>{
  const h=harness(1);await h.run('loadMainResearch()');await button(h,'saved-workspace').onclick();
  const previousCompare=button(h,'research-compare-main');
  assert.equal(previousCompare.disabled,false);
  h.run('initAutomaticResearch()');await until(()=>h.requests.filter(x=>x.endsWith('/revision')).length===2);
  await new Promise(r=>setImmediate(r));

  const reads=h.detailReads(),release=h.hold();
  h.rev('b');h.assessments(denied,denied);
  const poll=h.run('autoResearchWatcher.check()');
  try{
    await until(()=>h.detailReads()>reads);
    assert.equal(h.savedRoot.dataset.renderedResult,h.entries[0].id);
    assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Assessment unverified');
    const pendingCompare=button(h,'research-compare-main');
    assert.equal(pendingCompare.disabled,true);
    previousCompare.onclick();
    pendingCompare.onclick();
    assert.equal(h.comparisons.length,0);
  }finally{
    release();
    await poll;
  }
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Point claim not supported');
  button(h,'research-compare-main').onclick();
  assert.deepEqual(h.comparisons.map(detail=>detail.assessment.financial),['NOT_SUPPORTED']);
  previousCompare.onclick();
  assert.equal(h.comparisons.length,1);
});

test('an abandoned refresh revalidates Saved if the revision returns to its previous value',async()=>{
  const h=harness(1);await h.run('loadMainResearch()');await button(h,'saved-workspace').onclick();
  h.run('initAutomaticResearch()');await until(()=>h.requests.filter(x=>x.endsWith('/revision')).length===2);
  await new Promise(r=>setImmediate(r));

  const reads=h.detailReads(),release=h.hold();
  h.rev('b');h.assessments(denied,denied);
  const poll=h.run('autoResearchWatcher.check()');
  try{
    await until(()=>h.detailReads()>reads);
    assert.equal(button(h,'research-compare-main').disabled,true);
    h.rev('a');h.assessments(allowed,allowed);
  }finally{
    release();
    await poll;
  }
  await h.run('autoResearchWatcher.check()');
  assert.equal(h.savedRoot.querySelector('.research-conclusion').textContent,'Supported within stated limits');
  assert.equal(button(h,'research-compare-main').disabled,false);
});
