import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('..',import.meta.url));
const sha=(v:any)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
test('preview restores only the 71 removed audit records without changing the 198 baseline candidates',()=>{
 const out=mkdtempSync(join(tmpdir(),'radar-excluded-'));
 try {
  const run=spawnSync(process.execPath,['main.ts','--input','fixtures/snapshot.json','--output',out,'--preview'],{cwd:root,encoding:'utf8',timeout:110000});
  assert.equal(run.status,0,run.stdout+run.stderr);
  const data=JSON.parse(readFileSync(join(out,'data.js'),'utf8').slice('window.RADAR = '.length).trim().slice(0,-1));
  assert.equal(data.excluded_rows?.length,71,'71 removed records must be exported separately');
  assert.deepEqual(data.coverage,{candidate_rows:198,excluded_rows:71,total_rows:269,baseline_commit:'8160323'});
  const hashes={rows:'aa61ad7d6ac33ae1ab6b0be6927be7cad14a6d749ff115340a6b10c6c88ead12',model:'c5138613ad9a1927dd557740bba6a8aa9db56ec803d6e576e02cacfcdb0c4ae3',validation:'2d654748e5490ca0eb900ca13a969302927221ac295f923b215d4acfbe4009fa',curve:'14667a42665adffc2c6c4b5043bb0652b5084fc0152cafc1cd94699246a7ba4a',audit:'94e3c046d42e18cb6f7d5dd93def44c59aaacdb8ee9db6df24ce32282a0734ed',summary:'cd782af10a2b79b0860e1e17794d5e529219a3db8632257c1365f9ad99721085'};
  for(const [key,hash] of Object.entries(hashes)) assert.equal(sha(data[key]),hash,`${key} must equal 8160323`);
  assert.equal(createHash('sha256').update(readFileSync(join(out,'board.json'))).digest('hex'),'e929d01fbbf4633eb7f0d5296e5d39fac5ea3e2630eda4d9b038e7be0bff3c4a','candidate board bytes must not change');
  const snapshot=JSON.parse(readFileSync(join(root,'fixtures/snapshot.json'),'utf8'));
  const candidateSlugs=new Set(data.rows.map((r:any)=>r.slug));
  const legacy=snapshot.protocols.filter((p:any)=>!(/\b(staked|staking|wrapped|restaked|derivative)\b/i.test(`${p.name} ${p.slug} ${p.symbol??''}`)||/\bv\d+\b/i.test(`${p.name} ${p.slug} ${p.symbol??''}`)||/cex|exchange/i.test(p.category??'')||(p.mcap_usd??0)>0||String(p.gecko_id??'').trim()||String(p.symbol??'').trim()||!(p.tvl_usd>0)));
  assert.deepEqual(data.excluded_rows.map((r:any)=>r.slug).sort(),legacy.filter((r:any)=>!candidateSlugs.has(r.slug)).map((r:any)=>r.slug).sort());
  assert.equal(new Set([...candidateSlugs,...data.excluded_rows.map((r:any)=>r.slug)]).size,269);
  for(const r of data.excluded_rows){
   assert.equal(r.candidate,false);
   assert.ok(!candidateSlugs.has(r.slug));
   const source=snapshot.protocols.find((p:any)=>p.slug===r.slug);
   assert.ok(source);
   assert.equal(r.name,source.name);
   assert.ok(r.reasons.length>0);
   assert.ok(r.reasons.every((s:string)=>s.length>0));
   const e=r.exclusion_evidence;
   assert.ok(e.category===source.category || source.name.toLowerCase().startsWith(e.exchange_prefix));
   for(const key of ['rank','implied_value_usd','odds','farm','farm_steps','feature_terms','value_low','value_high'])assert.ok(!(key in r),`excluded ${r.slug} must not have ${key}`);
  }
  for(const slug of ['wbtc','usdt0'])assert.ok(data.excluded_rows.some((r:any)=>r.slug===slug));
  const proof=JSON.parse(readFileSync(join(out,'dashboard/0-proof.txt'),'utf8'));
  assert.deepEqual(proof.coverage,data.coverage);
  assert.match(proof.excluded_policy,/not candidates/i);
 } finally {rmSync(out,{recursive:true,force:true});}
});
