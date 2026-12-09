// Saved research transport. Wire-v1.1: display supplied records, never calculate finance.
'use strict';
const RESEARCH_DECIMAL=/^-?(?:0|[1-9][0-9]{0,255})(?:\.[0-9]{1,4096})?$/;
const RESEARCH_ID=/^research-([a-f0-9]{64})$/;
function researchRequire(ok,code='RESEARCH_RESPONSE_INVALID'){if(!ok)throw new Error(code);}
function researchSameEvidence(x,y){return x===y||!!x&&!!y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)&&Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.hasOwn(y,k)&&researchSameEvidence(x[k],y[k]));}
function researchValue(v){return !!v&&['OK','UNAVAILABLE','INVALID','NOT_APPLICABLE','NOT_RUN'].includes(v.status)&&(v.status==='OK'?typeof v.value==='string'&&RESEARCH_DECIMAL.test(v.value)&&v.reason===null:v.value===null&&typeof v.reason==='string'&&v.reason.length>0);}
function researchIdentity(item){researchRequire(RESEARCH_ID.test(item?.result_id)&&item.result_id.slice(9)===item.content_sha256,'RESEARCH_IDENTITY_MISMATCH');}
function researchReviewProvenanceLabel(review){
  return review.provenance_status==='VERIFIED_NATIVE_DECISION'?'Server-verified native decision':'UNKNOWN · recorded external assessment; claimed reviewer identity does not establish native trust';
}
function researchFinancialLabel(a){return 'Recorded financial: '+researchReadable(a.financial)+(a.native_review?' · Native financial: '+researchReadable(a.native_review.financial):' · Native provenance UNKNOWN');}
function researchAssessmentText(a){
  const recorded='Recorded assessments: Technical '+a.technical+' · Product '+a.product+' · Financial '+a.financial+' · Evidence '+a.financial_evidence.status+(a.financial_evidence.reason?' / '+a.financial_evidence.reason:'');
  const n=a.native_review;
  return recorded+(n?' | Server-verified native review: Technical '+n.technical+' · Product '+n.product+' · Financial '+n.financial:' | Native review provenance: UNKNOWN (legacy reader response)');
}
function researchAssessment(a,resultId,hash,bindings){
  const dimensions={technical:['NOT_REVIEWED','PASS','FAIL','HOLD'],product:['NOT_REVIEWED','PASS','FAIL','HOLD'],financial:['NOT_REVIEWED','SUPPORTED_WITH_LIMITS','NOT_SUPPORTED','INDETERMINATE']};
  researchRequire(a&&Object.entries(dimensions).every(([key,values])=>values.includes(a[key]))&&Array.isArray(a.reviews),'RESEARCH_ASSESSMENT_INVALID');
  researchRequire(a.financial_evidence&&['NOT_RUN','INVALID','INSUFFICIENT_EVIDENCE','ASSESSED_WITH_LIMITS'].includes(a.financial_evidence.status)&&(a.financial_evidence.reason===null||typeof a.financial_evidence.reason==='string'),'RESEARCH_ASSESSMENT_INVALID');
  const same=researchSameEvidence;
  for(const review of a.reviews){
    researchRequire(review.schema_version==='polar.research-review/1'&&review.result_id===resultId&&review.content_sha256===hash,'RESEARCH_REVIEW_IDENTITY_MISMATCH');
    researchRequire(review.provenance_status===undefined||['LEGACY_EXTERNAL_UNKNOWN','VERIFIED_NATIVE_DECISION'].includes(review.provenance_status),'RESEARCH_REVIEW_PROVENANCE_INVALID');
    if(review.provenance_status==='VERIFIED_NATIVE_DECISION'){
      const p=review.native_provenance;
      researchRequire(p?.schema_version==='polar.native-review-provenance/1'&&p.result_id===resultId&&p.content_sha256===hash&&p.identity_provenance==='transport:v1'&&typeof p.decision_ref==='string'&&/^qitem-[A-Za-z0-9_-]+#[0-9]+$/.test(p.decision_ref)&&typeof p.validator_session==='string'&&typeof p.claimed_generation==='string'&&Number.isSafeInteger(p.claim_transition)&&Number.isSafeInteger(p.terminal_transition)&&p.terminal_transition>p.claim_transition&&Array.isArray(p.author_sessions)&&p.author_sessions.length>0&&!p.author_sessions.includes(p.validator_session)&&/^[a-f0-9]{64}$/.test(p.decision_sha256)&&same(p.bindings,bindings)&&review.reference?.role==='verified_native_decision'&&p.decision_ref.split('#')[0]===review.reference.id&&/^[a-f0-9]{64}$/.test(review.reference.sha256),'RESEARCH_NATIVE_PROOF_INVALID');
    }
  }
  if(a.native_review!==undefined){
    researchRequire(a.native_review&&Object.entries(dimensions).every(([key,values])=>values.includes(a.native_review[key])),'RESEARCH_NATIVE_ASSESSMENT_INVALID');
    for(const key of Object.keys(dimensions))if(a.native_review[key]!=='NOT_REVIEWED')researchRequire(a.reviews.some(r=>r.provenance_status==='VERIFIED_NATIVE_DECISION'&&r.scope===key.toUpperCase()&&r.verdict===a.native_review[key]),'RESEARCH_NATIVE_ASSESSMENT_UNBOUND');
  }
}
const RESEARCH_DESCRIPTION_BINDINGS=['protocol_id','protocol_sha256','data_revision','data_sha256','code_revision','evaluator_revision','runtime_id','producer_id','candidate_id','experiment_id','config_sha256'];
function researchIsDescription(record){return record?.schema_version==='polar.research-description/1';}
function validateResearchDescription(r){
  const keys=['schema_version','question','bindings','basis','observations','limitations','provenance','evidence_level','financial_claim','criteria','point_interpretation'];
  const text=v=>typeof v==='string'&&v.length>0,hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  const exact=(value,fields)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));
  researchRequire(exact(r,keys),'RESEARCH_DESCRIPTION_FIELDS_INVALID');
  researchRequire(exact(r.question,['id','label','summary'])&&exact(r.bindings,RESEARCH_DESCRIPTION_BINDINGS)&&exact(r.basis,['kind','investor_metrics','portfolio_series','orders']),'RESEARCH_DESCRIPTION_FIELDS_INVALID');
  for(const [key,fields]of [['observations',['id','label','status','description']],['limitations',['code','text','scope']],['provenance',['role','id','sha256']],['criteria',['id','description','status','reason']]])researchRequire(Array.isArray(r[key])&&r[key].every(value=>exact(value,fields)),'RESEARCH_DESCRIPTION_FIELDS_INVALID');
  researchRequire(text(r.question?.id)&&text(r.question?.label)&&text(r.question?.summary),'RESEARCH_DESCRIPTION_QUESTION_INVALID');
  researchRequire(r.basis?.kind==='PROSPECTIVE_DESCRIPTIVE'&&['investor_metrics','portfolio_series','orders'].every(k=>r.basis[k]==='NOT_APPLICABLE')&&Object.keys(r.basis).length===4,'RESEARCH_DESCRIPTION_BASIS_INVALID');
  const b=r.bindings;
  researchRequire(b&&['protocol_id','data_revision','producer_id'].every(k=>text(b[k]))&&['protocol_sha256','data_sha256'].every(k=>hash(b[k]))&&['code_revision','evaluator_revision'].every(k=>Object.hasOwn(b,k)&&(b[k]===null||/^[a-f0-9]{40}$/.test(b[k])))&&Object.hasOwn(b,'runtime_id')&&(b.runtime_id===null||/^sha256:[a-f0-9]{64}$/.test(b.runtime_id))&&Object.hasOwn(b,'candidate_id')&&(b.candidate_id===null||text(b.candidate_id))&&Object.hasOwn(b,'experiment_id')&&(b.experiment_id===null||text(b.experiment_id))&&Object.hasOwn(b,'config_sha256')&&(b.config_sha256===null||hash(b.config_sha256)),'RESEARCH_DESCRIPTION_BINDINGS_INVALID');
  researchRequire(Array.isArray(r.observations)&&r.observations.length>=1&&r.observations.length<=20&&new Set(r.observations.map(o=>o.id)).size===r.observations.length&&r.observations.every(o=>text(o.id)&&text(o.label)&&text(o.description)&&['PASS','FAIL','INCOMPLETE','NOT_RUN','UNAVAILABLE'].includes(o.status)),'RESEARCH_DESCRIPTION_OBSERVATIONS_INVALID');
  researchRequire(Array.isArray(r.limitations)&&r.limitations.length>0&&r.limitations.every(l=>text(l.code)&&text(l.scope)&&text(l.text))&&Array.isArray(r.provenance)&&r.provenance.length>0&&r.provenance.every(p=>text(p.role)&&text(p.id)&&hash(p.sha256)),'RESEARCH_DESCRIPTION_PROVENANCE_INVALID');
  researchRequire(['INVENTED_CONTROL','RETAINED_DESCRIPTIVE'].includes(r.evidence_level)&&text(r.financial_claim)&&text(r.point_interpretation)&&Array.isArray(r.criteria)&&r.criteria.every(c=>text(c.id)&&text(c.description)&&['MET','NOT_MET','UNAVAILABLE'].includes(c.status)&&(c.reason===null||text(c.reason))),'RESEARCH_DESCRIPTION_METADATA_INVALID');
  return r;
}
function validateResearchDetail(body,expected){
  researchRequire(body?.schema_version==='polar.research-detail/1');researchIdentity(body);
  researchRequire(body.result_id===expected.result_id&&body.content_sha256===expected.content_sha256,'RESEARCH_SELECTION_MISMATCH');
  const r=body.record;if(researchIsDescription(r)){validateResearchDescription(r);researchAssessment(body.assessment,body.result_id,body.content_sha256,r.bindings);return body;}researchRequire(r?.schema_version==='polar.research-result/1'&&typeof r.question?.label==='string'&&typeof r.question.summary==='string');
  researchRequire(Array.isArray(r.grid)&&r.grid.length>0&&r.grid.length<=10000&&r.grid.every((d,i)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(d)&&Number.isFinite(Date.parse(d))&&(!i||d>r.grid[i-1])),'RESEARCH_GRID_INVALID');
  researchRequire(Array.isArray(r.series)&&r.series.length>=2&&r.series.length<=5&&new Set(r.series.map(s=>s.id)).size===r.series.length,'RESEARCH_SERIES_INVALID');
  researchRequire(r.series.filter(s=>s.role==='STRATEGY').length===1&&r.series.some(s=>s.id===r.primary_benchmark_id&&s.role==='BENCHMARK'),'RESEARCH_ROLES_INVALID');
  for(const leg of r.series){
    researchRequire(['STRATEGY','BENCHMARK','CONTROL'].includes(leg.role)&&typeof leg.label==='string'&&leg.unit==='USD'&&leg.values?.length===r.grid.length&&leg.values.every(researchValue)&&leg.ledger?.length===r.grid.length,'RESEARCH_SERIES_INVALID');
    for(const point of leg.ledger)researchRequire(researchValue(point.net_return)&&['cash','exposure','cumulative_flat_fees','cumulative_bps_fees'].every(k=>point[k]===null||typeof point[k]==='string'&&RESEARCH_DECIMAL.test(point[k]))&&point.positions&&Object.values(point.positions).every(n=>Number.isInteger(n)&&n>=0),'RESEARCH_LEDGER_INVALID');
  }
  const ids=r.series.map(s=>s.id);
  for(const key of ['metrics','costs']){
    researchRequire(Array.isArray(r[key])&&r[key].length>0);
    for(const row of r[key])researchRequire(typeof row.id==='string'&&typeof row.label==='string'&&typeof row.unit==='string'&&row.values&&ids.every(id=>researchValue(row.values[id]))&&Object.keys(row.values).every(id=>ids.includes(id)),'RESEARCH_METRIC_INVALID');
  }
  researchRequire(Array.isArray(r.comparisons)&&r.comparisons.every(c=>ids.includes(c.left_id)&&ids.includes(c.right_id)&&r.metrics.some(m=>m.id===c.metric_id)&&researchValue(c.result)),'RESEARCH_COMPARISON_INVALID');
  researchRequire(Array.isArray(r.criteria)&&r.criteria.every(c=>['MET','NOT_MET','UNAVAILABLE'].includes(c.status))&&Array.isArray(r.limitations)&&r.limitations.length>0&&Array.isArray(r.provenance)&&r.provenance.length>0&&r.bindings&&r.basis,'RESEARCH_METADATA_INVALID');
  researchAssessment(body.assessment,body.result_id,body.content_sha256,r.bindings);return body;
}
function validateResearchCatalog(body,offset){
  researchRequire(body?.schema_version==='polar.research-catalog/1'&&Array.isArray(body.items)&&body.items.length<=10&&body.offset===offset&&body.limit===10&&Number.isInteger(body.total)&&body.total>=body.items.length&&(!body.items.length||body.total>=offset+body.items.length)&&(body.next_offset===null||body.next_offset===offset+body.items.length&&body.next_offset>offset&&body.next_offset<=4096),'RESEARCH_CATALOG_INVALID');
  const seen=new Set();for(const item of body.items){researchIdentity(item);researchRequire(!seen.has(item.result_id)&&typeof item.question?.label==='string'&&typeof item.question?.summary==='string'&&item.bindings&&item.basis,'RESEARCH_CATALOG_INVALID');researchRequire(item.result_schema_version===undefined||['polar.research-result/1','polar.research-description/1'].includes(item.result_schema_version),'RESEARCH_RESULT_SCHEMA_INVALID');seen.add(item.result_id);researchAssessment(item.assessment,item.result_id,item.content_sha256,item.bindings);
    if(item.summary!==undefined){
      const s=item.summary,keys=['sharpe','drawdown','annualized'];
      researchRequire(s&&(s.strategy_label===null||typeof s.strategy_label==='string')&&s.row_metrics&&keys.every(key=>{
        const metric=s.row_metrics[key];return metric===null||metric&&typeof metric.label==='string'&&typeof metric.unit==='string'&&researchValue(metric.point);
      }),'RESEARCH_CATALOG_SUMMARY_INVALID');
    }
  }return body;
}
// Share validated detail envelopes, never substitute a caller's possibly stale assessment.
const researchDetailCaches=new WeakMap();
function createResearchClient(fetcher){
  let serial=0,controller;
  if(!researchDetailCaches.has(fetcher))researchDetailCaches.set(fetcher,{cache:new Map()});
  const {cache}=researchDetailCaches.get(fetcher);
  // In-flight entries stay shared. Only the three newest settled payloads are retained.
  function trimDetails(){
    const settled=[...cache].filter(([,entry])=>!entry.pending);
    for(const [key] of settled.slice(0,Math.max(0,settled.length-3)))cache.delete(key);
  }
  async function loadDetail(item,force=false){
    researchIdentity(item);
    const key=item.content_sha256;
    let entry=cache.get(key);
    if(!entry?.pending&&(force||!entry?.detail||!researchSameEvidence(entry.detail.assessment,item.assessment))){
      entry={detail:entry?.detail,pending:null};
      const current=entry;
      current.pending=(async()=>{
        // A view may cancel its own catalog/navigation, not a shared detail read.
        const response=await fetcher('/v1/research/results/'+encodeURIComponent(item.result_id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(30000)});
        let body;try{body=await response.json();}catch{throw Error('RESEARCH_RESPONSE_INVALID');}
        if(!response.ok){const code=body?.code||body?.detail?.code;throw Error(typeof code==='string'&&/^[A-Z0-9_]+$/.test(code)?code:'RESEARCH_HTTP_'+response.status);}
        current.detail=validateResearchDetail(body,item);
        return current.detail;
      })().finally(()=>{current.pending=null;trimDetails();});
    }
    cache.delete(key);cache.set(key,entry);
    return entry.pending||entry.detail;
  }
  return {detail:loadDetail,cancel(){serial++;controller?.abort();},async load(offset=0,selection=null,{includeDetails=false,selectionItem=null,catalogOnly=false,onCatalog}={}){
    researchRequire(Number.isInteger(offset)&&offset>=0&&offset<=4096,'RESEARCH_PAGE_INVALID');
    const ticket=++serial;controller?.abort();const own=new AbortController();controller=own;
    async function read(url){
      let response;try{response=await fetcher(url,{signal:own.signal,cache:'no-store',credentials:'same-origin'});}catch{throw new Error('RESEARCH_API_UNAVAILABLE');}
      let body;try{body=await response.json();}catch{throw new Error('RESEARCH_RESPONSE_INVALID');}
      if(!response.ok){const code=body?.code||body?.detail?.code;throw new Error(typeof code==='string'&&/^[A-Z0-9_]+$/.test(code)?code:'RESEARCH_HTTP_'+response.status);}
      return body;
    }
    try{
      const catalog=validateResearchCatalog(await read('/v1/research/results?limit=10&offset='+offset),offset);if(ticket!==serial)return null;
      onCatalog?.(catalog);
      const selected=selection?(catalog.items.find(i=>i.result_id===selection)||(selectionItem?.result_id===selection?selectionItem:null)):catalog.items[0];
      const currentItem=selected&&catalog.items.find(i=>i.result_id===selected.result_id);
      researchRequire(!selection||selected,'RESEARCH_SELECTION_NOT_ON_PAGE');
      const details=includeDetails?[]:null;
      if(includeDetails)for(const item of catalog.items){if(ticket!==serial)return null;details.push(validateResearchDetail(await read('/v1/research/results/'+encodeURIComponent(item.result_id)),item));}
      // An off-page navigation pin identifies immutable content, not the current assessment.
      const detail=!catalogOnly&&selected?((currentItem&&details)?details.find(d=>d.result_id===selected.result_id):await loadDetail(selected,!currentItem)):null;
      if(ticket!==serial)return null;return {catalog,detail,...(includeDetails?{details}:{} )};
    }catch(error){if(ticket!==serial)return null;throw error;}
  }};
}
// Browser-local revision watcher. Reads only; no producer, financial or publication work.
function validateResearchRevision(body){
  researchRequire(body?.schema_version==='polar.research-revision/1'&&typeof body.revision==='string'&&/^[a-f0-9]{64}$/.test(body.revision)&&['result_count','assessment_count'].every(k=>Number.isSafeInteger(body[k])&&body[k]>=0),'RESEARCH_REVISION_INVALID');return body;
}
function createResearchRevisionWatcher({fetcher,prepare,commit,onStatus=()=>{},onCancel=()=>{},document:doc=globalThis.document,window:win=globalThis.window,setTimer=setTimeout,clearTimer=clearTimeout,interval=5000}){
  let timer=null,busy=null,controller=null,epoch=0,started=false,suspended=false,again=false,applied=null,status=null;
  const visible=()=>started&&!suspended&&!doc?.hidden;
  const report=error=>{if(status!==error){status=error;onStatus(error);}};
  const unschedule=()=>{if(timer!==null)clearTimer(timer);timer=null;};
  const cancel=()=>{epoch++;unschedule();controller?.abort();onCancel();again=false;};
  async function read(signal){const response=await fetcher('/v1/research/revision',{method:'GET',cache:'no-store',credentials:'same-origin',signal});if(!response.ok)throw Error('RESEARCH_REVISION_HTTP_'+response.status);return validateResearchRevision(await response.json());}
  function schedule(delay=interval){unschedule();if(visible())timer=setTimer(()=>{timer=null;check();},delay);}
  function check(){
    if(!visible())return Promise.resolve();if(busy){again=true;return busy;}unschedule();const ownEpoch=epoch;controller=new AbortController();const signal=controller.signal,current=()=>visible()&&ownEpoch===epoch&&!signal.aborted;
    busy=(async()=>{try{
      const before=await read(signal);if(!current())return;if(before.revision===applied?.revision){researchRequire(before.result_count===applied.result_count&&before.assessment_count===applied.assessment_count,'RESEARCH_REVISION_IDENTITY_MISMATCH');report(null);return;}
      // Preparation can invalidate visible evidence. Revalidate even if the old revision returns.
      applied=null;
      const prepared=await prepare(current);if(!current()||!prepared)return;
      const after=await read(signal);if(!current())return;if(before.revision!==after.revision){again=true;return;}
      researchRequire(before.result_count===after.result_count&&before.assessment_count===after.assessment_count,'RESEARCH_REVISION_IDENTITY_MISMATCH');researchRequire(prepared.catalog?.total===after.result_count,'RESEARCH_REVISION_CATALOG_MISMATCH');
      if(await commit(prepared,current)!==false&&current())applied=after;
      if(current())report(null);
    }catch(error){if(current())report(/^[A-Z0-9_]+$/.test(error.message)?error.message:'RESEARCH_REVISION_UNAVAILABLE');}
    finally{busy=null;if(visible()){const delay=again?0:interval;again=false;schedule(delay);}}})();return busy;
  }
  const visibility=()=>{if(doc.hidden)cancel();else check();},focus=()=>check(),hide=()=>{suspended=true;cancel();},show=()=>{suspended=false;check();};
  const bindings=()=>[[doc,'visibilitychange',visibility],[win,'focus',focus],[win,'pagehide',hide],[win,'pageshow',show],[win,'unload',destroy]];
  function start(){if(started)return;started=true;for(const [target,event,handler]of bindings())target?.addEventListener(event,handler);check();}
  function destroy(){if(!started)return;started=false;cancel();for(const [target,event,handler]of bindings())target?.removeEventListener(event,handler);}
  return {start,check,destroy};
}
// Restore view-local native state after a changed assessment requires DOM reconstruction.
function withResearchDOMState(root,render){
  const doc=root?.ownerDocument;if(!doc)return render();
  const path=node=>{const out=[];for(let n=node;n&&n!==root;n=n.parentElement){if(!n.parentElement)return null;out.unshift([...n.parentElement.children].indexOf(n));}return out;};
  const resolve=indices=>indices?.reduce((node,index)=>node?.children[index],root);
  const active=root.contains(doc.activeElement)?doc.activeElement:null,focus=active?{id:active.id,result:active.dataset?.resultId,path:path(active),tag:active.tagName,label:active.getAttribute('aria-label')||active.textContent}:null;
  const scroll=[root,...root.querySelectorAll('*')].filter(node=>node.scrollTop||node.scrollLeft).map(node=>({path:path(node),top:node.scrollTop,left:node.scrollLeft}));
  const details=[...root.querySelectorAll('details')].map(node=>({path:path(node),open:node.open}));
  const result=render();
  for(const saved of details){const node=resolve(saved.path);if(node?.tagName==='DETAILS')node.open=saved.open;}
  if(focus){let node=focus.id?doc.getElementById(focus.id):focus.result?root.querySelector('[data-result-id="'+focus.result+'"]'):resolve(focus.path);
    if(node&&root.contains(node)&&node.tagName===focus.tag&&(focus.id||focus.result||(node.getAttribute('aria-label')||node.textContent)===focus.label)&&node!==doc.activeElement)node.focus({preventScroll:true});
  }
  for(const saved of scroll){const node=resolve(saved.path);if(node){node.scrollTop=saved.top;node.scrollLeft=saved.left;}}
  return result;
}
function researchSnapshotSignature(snapshot){return JSON.stringify([snapshot.catalog.total,(snapshot.items||snapshot.catalog.items).map(item=>[item.result_id,item.content_sha256,item.assessment,item.summary])]);}
function researchDetailMatches(item,detail){return !!item&&!!detail&&item.result_id===detail.result_id&&item.content_sha256===detail.content_sha256&&researchSameEvidence(item.assessment,detail.assessment);}
function researchSnapshotPage(snapshot,offset,selection,previous=null){
  const all=snapshot.items||snapshot.catalog.items,items=all.slice(offset,offset+10),item=all.find(i=>i.result_id===selection);
  const detail=snapshot.details?.find(d=>d.result_id===selection&&(!item||researchDetailMatches(item,d)))
    ||(previous?.result_id===selection?previous:null);
  return {catalog:{...snapshot.catalog,offset,items,next_offset:offset+items.length<snapshot.catalog.total?offset+items.length:null},detail};
}
async function researchRefreshSelectedDetail(client,items,previous,selection=previous?.result_id){
  const item=items.find(row=>row.result_id===selection);
  if(!item||researchDetailMatches(item,previous))return null;
  try{
    const detail=await client.detail(item);
    return researchDetailMatches(item,detail)?detail:null;
  }catch{return null;} // Leave the last exact record intact; a summary cannot replace its assessment.
}
// Applicability only; typed result validation and review trust remain server-contract concerns.
function researchHasPortfolio(detail){
  const r=detail?.record;
  return !researchIsDescription(r)&&Array.isArray(r?.grid)&&r.grid.length>0&&Array.isArray(r.series)&&
    r.series.some(s=>s.role==='STRATEGY')&&r.series.some(s=>s.role==='BENCHMARK'&&s.id===r.primary_benchmark_id);
}
function researchHistoryCompatibility(detail,context){
  if(!researchHasPortfolio(detail))return {symbols:[],period:[],reasons:['This result supplies no portfolio NAV.'],status:'NOT_APPLICABLE',label:'Portfolio comparison not applicable'};
  const r=detail.record,revision=context?.revision,instrument=context?.instrument;
  const symbols=[...new Set(r.series.flatMap(s=>s.ledger.flatMap(p=>Object.keys(p.positions))))].sort();
  const period=[r.grid[0].slice(0,10),r.grid.at(-1).slice(0,10)],reasons=[];let attributed=false;
  if(!revision||!instrument)reasons.push('No committed history/instrument is selected; this saved result remains available.');
  else{
    if(r.bindings.data_revision!==revision.dataset_revision||r.bindings.data_sha256!==revision.manifest_sha256)
      reasons.push('Different data binding: result '+r.bindings.data_revision+'; history '+revision.dataset_revision+'.');
    if(r.basis.wealth_basis==='SYNTHETIC_VENDOR_ADJUSTED_REFERENCE_UNIT')
      reasons.push('Synthetic vendor-adjusted reference-unit portfolio NAV is not '+revision.basis.ohlc_basis+' single-instrument OHLC.');
    else reasons.push('Portfolio NAV after '+r.basis.cost_basis+' costs is a wealth series, not an OHLC candle series.');
    if(symbols.length!==1)reasons.push('Portfolio has '+symbols.length+' recorded position symbols: '+symbols.join(', ')+'. Selected history is '+(instrument.source_symbol||instrument.display_symbol||instrument.instrument_id)+'.');
    else if(symbols[0] !== (instrument.source_symbol||instrument.display_symbol))reasons.push('Recorded position symbol '+symbols[0]+' differs from selected source alias '+(instrument.source_symbol||instrument.display_symbol||instrument.instrument_id)+'. No ticker transformation or economic equivalence is inferred.');
    if(r.basis.currency!==instrument.currency)reasons.push('Currency differs: saved '+r.basis.currency+'; history '+(instrument.currency||'not supplied')+'.');
    const sourceBound=r.provenance.some(p=>p.role==='history_instrument'&&p.id===instrument.instrument_id&&p.sha256===revision.manifest_sha256);
    attributed=sourceBound&&r.bindings.data_revision===revision.dataset_revision&&r.bindings.data_sha256===revision.manifest_sha256&&
      symbols.length===1&&symbols[0]===(instrument.source_symbol||instrument.display_symbol)&&r.basis.wealth_basis==='PRICE_ONLY'&&
      r.basis.currency===instrument.currency&&revision.basis.ohlc_basis==='VENDOR_RAW_UNADJUSTED';
    if(!sourceBound)reasons.push('No content-bound instrument source relation attributes this result to the selected history. Matching a ticker alone is insufficient.');
    const bars=context?.visibleDates||[];
    if(bars.length&&(bars[0]<period[0]||bars.at(-1)>period[1]))reasons.push('Selected history period '+bars[0]+' to '+bars.at(-1)+' extends beyond saved result '+period.join(' to ')+'.');
  }
  return {symbols,period,reasons,status:attributed?'ATTRIBUTED_REVISION_SEPARATE_NAV':'NOT_ATTRIBUTED_TO_HISTORY',
    label:attributed?'Bound history revision · portfolio NAV remains separate':
      'Not attributed to '+(instrument?.source_symbol||instrument?.display_symbol||'selected')+' history · saved portfolio available'};
}
function researchPlotValue(point){if(point.status!=='OK')return null;const n=Number(point.value);return Number.isFinite(n)&&(n!==0||!/[1-9]/.test(point.value))?n:null;}
function researchDecimalDisplay(value,places=2){
  // Decimal-string HALF_EVEN formatting only. It never produces a financial metric.
  if(typeof value!=='string'||!RESEARCH_DECIMAL.test(value))return null;
  const negative=value.startsWith('-'),[whole,fraction='']=value.replace(/^-/, '').split('.');
  let scaled=BigInt(whole+fraction.padEnd(places,'0').slice(0,places));
  const tail=fraction.slice(places);if(tail[0]>'5'||tail[0]==='5'&&(/[1-9]/.test(tail.slice(1))||scaled%2n===1n))scaled++;
  const digits=scaled.toString().padStart(places+1,'0');return (negative&&scaled!==0n?'−':'')+digits.slice(0,-places)+'.'+digits.slice(-places);
}
// Read the bounded catalog using the API's existing ten-item pages. Commit only a coherent complete set.
async function researchLoadAll(client,isCurrent=()=>true){
  let first=null,offset=0;const details=[],items=[],offsets={},seen=new Set();
  do{const page=await client.load(offset,null,{includeDetails:true});if(!page||!isCurrent())return null;
    if(!first)first=page;items.push(...page.catalog.items);researchRequire(page.catalog.total===first.catalog.total,'RESEARCH_CATALOG_CHANGED');
    for(const saved of page.details){researchRequire(!seen.has(saved.result_id),'RESEARCH_CATALOG_CHANGED');seen.add(saved.result_id);offsets[saved.result_id]=offset;details.push(saved);}
    offset=page.catalog.next_offset;
  }while(offset!==null);
  researchRequire(details.length===first.catalog.total,'RESEARCH_CATALOG_CHANGED');return {catalog:first.catalog,details,offsets,items};
}
// Catalog discovery never reads grid, ledger or NAV detail over the wire.
async function researchLoadSummaries(client,isCurrent=()=>true){
 let first=null,offset=0;const items=[],offsets={},seen=new Set();
 do{const page=await client.load(offset,null,{catalogOnly:true});if(!page||!isCurrent())return null;if(!first)first=page;researchRequire(page.catalog.total===first.catalog.total,'RESEARCH_CATALOG_CHANGED');for(const item of page.catalog.items){researchRequire(!seen.has(item.result_id),'RESEARCH_CATALOG_CHANGED');seen.add(item.result_id);items.push(item);offsets[item.result_id]=offset;}offset=page.catalog.next_offset;}while(offset!==null);
 researchRequire(items.length===first.catalog.total,'RESEARCH_CATALOG_CHANGED');return {catalog:first.catalog,items,offsets,details:[]};
}
// Metadata discovery precedes full immutable records. Metrics remain pending until the complete set is supplied.
async function researchLoadProgressive(client,isCurrent,onCatalog,onProgress){
 const snapshot=await researchLoadSummaries(client,isCurrent);
 if(!snapshot)return null;
 onCatalog(snapshot);
 for(const item of snapshot.items){const detail=await client.detail(item);if(!isCurrent())return null;snapshot.details.push(detail);onProgress(snapshot);}
 return snapshot;
}
async function researchLoadWorkspace(client,isCurrent=()=>true){
  const snapshot=await researchLoadSummaries(client,isCurrent);
  if(!snapshot)return null;
  // Older catalogs do not supply row metrics. Fetch only records missing a summary.
  for(const item of snapshot.items.filter(row=>!row.summary)){
    const detail=await client.detail(item);
    if(!isCurrent())return null;
    researchRequire(researchDetailMatches(item,detail),'RESEARCH_ASSESSMENT_CHANGED');
    snapshot.details.push(detail);
  }
  return snapshot;
}
// Saved execution reader. Exact quantities/nanoseconds stay strings; no inferred fills.
function executionScaledToken(value,places){if(typeof value!=='string'||!/^\d+$/.test(value))return null;const digits=value.padStart(places+1,'0');return digits.slice(0,-places)+'.'+digits.slice(-places);}
function validateResearchExecutions(body,saved,offset=0){
  const series=saved.record.series.find(s=>s.role==='STRATEGY');
  researchRequire(body?.schema_version==='polar.research-executions/1'&&body.result_id===saved.result_id&&body.content_sha256===saved.content_sha256&&body.series_id===series.id,'EXECUTION_IDENTITY_MISMATCH');
  researchRequire(body.offset===offset&&body.limit===100&&Array.isArray(body.items),'EXECUTION_PAGE_INVALID');
  researchRequire(body.status==='OK'?Number.isSafeInteger(body.total)&&body.total>=0&&body.items.length<=100:body.status==='UNAVAILABLE'&&body.total===null&&body.items.length===0&&typeof body.reason==='string','EXECUTION_STATUS_INVALID');
  researchRequire(body.next_offset===null||Number.isSafeInteger(body.next_offset)&&body.next_offset===offset+100&&body.next_offset<body.total,'EXECUTION_PAGE_INVALID');
  if(body.status==='OK')researchRequire(['USD_PER_SYNTHETIC_REFERENCE_UNIT','USD_PER_MODELED_SHARE'].includes(body.price_unit)&&['SYNTHETIC_VENDOR_ADJUSTED_REFERENCE_UNIT','MODELED_RAW_SHARE_PRICE'].includes(body.quote_basis)&&typeof body.quantity_unit==='string'&&body.raw_ohlc_overlay_compatible===false,'EXECUTION_BASIS_INVALID');
  const seen=new Set();for(const event of body.items){
    researchRequire(typeof event.order_id==='string'&&!seen.has(event.order_id)&&typeof event.symbol==='string'&&['BUY','SELL'].includes(event.side)&&/^\d+$/.test(event.timestamp_ns)&&typeof event.timestamp==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(event.session_date)&&event.timestamp_semantics==='NATIVE_ORDER_SUBMISSION_AND_MATCHED_FILL','EXECUTION_EVENT_INVALID');seen.add(event.order_id);
    researchRequire(['intended_quantity','routed_quantity','filled_quantity'].every(k=>typeof event[k]==='string'&&/^\d+$/.test(event[k])),'EXECUTION_QUANTITY_INVALID');
    researchRequire(event.status==='FILLED'?['price_micro','fee_cents','settled_notional_cents'].every(k=>typeof event[k]==='string'&&/^\d+$/.test(event[k])):event.status==='NOT_ROUTED'&&event.price_micro===null&&event.filled_quantity==='0','EXECUTION_FILL_INVALID');
    const binding=event.instrument;researchRequire(binding?.status==='BOUND'?['dataset_id','dataset_revision','instrument_id','source_symbol','source_member_sha256','evidence_sha256','input_sha256'].every(k=>typeof binding[k]==='string')&&binding.mapping_status==='DECLARED_CURRENT_ONLY':binding?.status==='UNRESOLVED'&&typeof binding.reason==='string'&&binding.instrument_id===null,'EXECUTION_INSTRUMENT_INVALID');
  }return body;
}
async function researchLoadAllExecutions(client,saved,isCurrent=()=>true){
  let first=null,offset=0;const allItems=[],seen=new Set();let previous=null;
  do{const page=await client.load(saved,offset);if(!page||!isCurrent())return null;if(!first)first=page;
    researchRequire(page.total===first.total&&['phase','quote_basis','quantity_unit','price_unit','semantic_manifest_sha256','member_sha256','binding_sha256'].every(k=>page[k]===first[k]),'EXECUTION_TAPE_CHANGED');
    if(page.status==='UNAVAILABLE')return {page,allItems:[]};
    researchRequire(page.total<=100000,'EXECUTION_TAPE_LIMIT');
    for(const event of page.items){researchRequire(!seen.has(event.order_id),'EXECUTION_TAPE_CHANGED');seen.add(event.order_id);if(previous)researchRequire(BigInt(event.timestamp_ns)>BigInt(previous.timestamp_ns)||event.timestamp_ns===previous.timestamp_ns&&event.order_id>previous.order_id,'EXECUTION_ORDER_INVALID');previous=event;allItems.push(event);}
    offset=page.next_offset;
  }while(offset!==null);
  researchRequire(allItems.length===first.total,'EXECUTION_TAPE_CHANGED');return {page:first,allItems};
}
// Date-only groups. Lane Y is a neutral categorical location, never a fill-price scale.
function executionDateGroups(events){
  const groups=new Map();for(const event of events){if(!groups.has(event.session_date))groups.set(event.session_date,[]);groups.get(event.session_date).push(event);}
  return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,events:items.slice().sort((a,b)=>BigInt(a.timestamp_ns)<BigInt(b.timestamp_ns)?-1:BigInt(a.timestamp_ns)>BigInt(b.timestamp_ns)?1:a.order_id.localeCompare(b.order_id))}));
}
function createResearchExecutionClient(fetcher){let ticket=0,controller;return {cancel(){ticket++;controller?.abort();},async load(saved,offset=0){researchRequire(researchHasPortfolio(saved),'EXECUTION_NOT_APPLICABLE');const current=++ticket;controller?.abort();controller=new AbortController();const series=saved.record.series.find(s=>s.role==='STRATEGY');const response=await fetcher('/v1/research/results/'+encodeURIComponent(saved.result_id)+'/executions?series_id='+encodeURIComponent(series.id)+'&limit=100&offset='+offset,{signal:controller.signal});if(current!==ticket)return null;if(!response.ok)throw Error('EXECUTIONS_HTTP_'+response.status);const body=await response.json();if(current!==ticket)return null;return validateResearchExecutions(body,saved,offset);}};}
// Supplied full-period strategy metrics: display conversion only, never recompute finance.
const RESEARCH_ROW_METRICS={sharpe:['sharpe_252_rf0','net_sharpe','sharpe'],drawdown:['max_drawdown'],annualized:['adjusted_reference_cagr_after_costs','price_cagr_after_costs','net_cagr_act36525','annualized_return','cagr']};
function researchRowMetric(detail,key){
  if(detail.result_schema_version==='polar.research-description/1'||(detail.record&&!researchHasPortfolio(detail)))return {available:false,value:null,display:'Not applicable',label:key,reason:'This result supplies no portfolio metric',unit:null};
  if(!detail.record&&!detail.summary)return {available:false,value:null,display:'Unavailable',label:key,reason:'Saved catalog summary unavailable',unit:null};
  const leg=detail.record?.series.find(s=>s.role==='STRATEGY');
  const metric=detail.record?RESEARCH_ROW_METRICS[key]?.map(id=>detail.record.metrics.find(m=>m.id===id)).find(Boolean):detail.summary.row_metrics[key];
  const point=detail.record?metric?.values[leg?.id]:metric?.point,unit=key==='sharpe'?'ratio':'fraction';
  const available=metric?.unit===unit&&point?.status==='OK'&&RESEARCH_DECIMAL.test(point.value);
  let display='Unavailable';
  if(available){let token=point.value;if(unit==='fraction'){
    const negative=token.startsWith('-'),[whole,fraction='']=token.replace(/^-/, '').split('.');
    const digits=whole+fraction.padEnd(2,'0');token=(negative?'-':'')+(digits.slice(0,whole.length+2).replace(/^0+(?=\d)/,'')||'0')+(fraction.length>2?'.'+fraction.slice(2):'');
  }display=researchDecimalDisplay(token,2)+(unit==='fraction'?'%':'');}
  return {available,value:available?point.value:null,display,label:metric?.label||'Not supplied',reason:available?null:point?.reason||(metric?'Unsupported metric unit':'Not supplied'),unit:metric?.unit||null};
}
function researchDecimalCompare(a,b){
  const parts=x=>{const [w,f='']=x.replace(/^-/, '').split('.');return {negative:x.startsWith('-')&&/[1-9]/.test(w+f),w,f};};
  const x=parts(a),y=parts(b);if(x.negative!==y.negative)return x.negative?-1:1;
  const size=Math.max(x.f.length,y.f.length),xf=x.f.padEnd(size,'0'),yf=y.f.padEnd(size,'0');
  const cmp=x.w.length-y.w.length||(x.w<y.w?-1:x.w>y.w?1:0)||(xf<yf?-1:xf>yf?1:0);return x.negative?-cmp:cmp;
}
function researchSortRows(details,key,direction='desc'){
  if(!key)return details.slice();
  return details.map((detail,index)=>({detail,index,metric:researchRowMetric(detail,key)})).sort((a,b)=>{
    if(a.metric.available!==b.metric.available)return a.metric.available?-1:1;
    return (a.metric.available?researchDecimalCompare(a.metric.value,b.metric.value)*(direction==='asc'?1:-1):0)||a.index-b.index;
  }).map(x=>x.detail);
}
// Display-only common-date normalization. Source strings, metrics and ledgers stay intact.
function researchNormalize(value,base){
  const n=typeof value==='string'?researchPlotValue({status:'OK',value}):null;
  if(n===null||!(base>0))return null;const out=n/base*100;
  return Number.isFinite(out)&&(out!==0||n===0)?out:null;
}
function researchComparison(detail,bars,anchor=null){
  if(!researchHasPortfolio(detail))return {usable:false,reason:'This result supplies no portfolio NAV; comparison is not applicable.'};
  const r=detail.record,strategy=r.series.find(s=>s.role==='STRATEGY'),benchmark=r.series.find(s=>s.id===r.primary_benchmark_id),byDate=new Map();
  for(let i=0;i<r.grid.length;i++){const date=r.grid[i].slice(0,10);if(byDate.has(date))return {usable:false,reason:'Multiple supplied samples share a calendar date. No intraday aggregation or clock equivalence is inferred.'};byDate.set(date,i);}
  const indices=bars.map(b=>byDate.get(b.time.slice(0,10))),strategyRaw=indices.map(i=>i===undefined||strategy.values[i].status!=='OK'?null:strategy.values[i].value),benchmarkRaw=indices.map(i=>i===undefined||benchmark.values[i].status!=='OK'?null:benchmark.values[i].value);
  let first=-1,last=-1;
  for(let i=0;i<bars.length;i++)if(indices[i]!==undefined){last=i;if(first<0&&bars[i].price_status==='OBSERVED'&&Number(bars[i].close)>0&&Number.isFinite(Number(bars[i].close))&&researchPlotValue(strategy.values[indices[i]])>0&&researchPlotValue(benchmark.values[indices[i]])>0)first=i;}
  if(first<0)return {usable:false,reason:last<0?'No common calendar dates between the selected asset history and this saved portfolio.':'No common date with positive, renderer-safe observed close, strategy NAV and benchmark NAV. Missing values were not filled.'};
  const priceBase=anchor?.priceBase??Number(bars[first].close),strategyBase=anchor?.strategyBase??Number(strategyRaw[first]),benchmarkBase=anchor?.benchmarkBase??Number(benchmarkRaw[first]);
  return {usable:true,first,last,baselineDate:anchor?.baselineDate||bars[first].time.slice(0,10),priceBase,strategyBase,benchmarkBase,strategy,benchmark,strategyRaw,benchmarkRaw,times:indices.map(i=>i===undefined?null:r.grid[i]),strategyIndex:strategyRaw.map(v=>researchNormalize(v,strategyBase)),benchmarkIndex:benchmarkRaw.map(v=>researchNormalize(v,benchmarkBase)),record:r,resultId:detail.result_id};
}
function researchReadable(value){return String(value||'Not supplied').replaceAll('_',' ').replace(/\s+/g,' ').trim();}
function researchPhase(record){if(researchIsDescription(record))return 'Prospective descriptive';return record.question.label.match(/\b(?:FINAL|VALIDATION|TRAIN|TEST|DEVELOPMENT)\b/)?.[0]||'Saved interval';}
if(typeof module!=='undefined')module.exports={RESEARCH_DESCRIPTION_BINDINGS,researchFinancialLabel,researchAssessmentText,researchReviewProvenanceLabel,researchIsDescription,validateResearchDescription,researchHasPortfolio,researchLoadProgressive,researchLoadSummaries,researchLoadWorkspace,researchDetailMatches,validateResearchRevision,createResearchRevisionWatcher,withResearchDOMState,researchSnapshotSignature,researchSnapshotPage,createResearchClient,validateResearchDetail,validateResearchCatalog,researchValue,researchPlotValue,researchDecimalDisplay,executionDateGroups,researchLoadAllExecutions,executionScaledToken,validateResearchExecutions,createResearchExecutionClient,researchLoadAll,researchRowMetric,researchDecimalCompare,researchSortRows,researchHistoryCompatibility,researchNormalize,researchComparison,researchReadable,researchPhase};
