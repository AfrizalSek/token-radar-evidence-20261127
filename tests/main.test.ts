import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,existsSync,readFileSync,rmSync,cpSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const root=fileURLToPath(new URL('..',import.meta.url));
test('final mode refuses to claim completion when screenshots are absent',()=>{
 const dir=mkdtempSync(join(tmpdir(),'radar-final-fixture-'));
 try {
  for(const name of ['main.ts','excluded.ts','model.ts','farm.ts','contracts.ts','vendor','evidence','dashboard']) cpSync(join(root,name),join(dir,name),{recursive:true});
  const protocols=Array.from({length:100},(_,i)=>({slug:'fixture-'+i,name:'Fixture '+i,category:'Lending',chains:['Base'],tvl_usd:10000000+i*100000,mcap_usd:null,gecko_id:null,symbol:null,listed_at:'2026-01-01',change_7d:0}));
  const input=join(dir,'fixture.json');
  writeFileSync(input,JSON.stringify({as_of:'2026-11-14',source:'explicit test fixture',floor_usd:50000000,watchlist:protocols.slice(0,40).map(p=>p.slug),protocols}));
  const r=spawnSync(process.execPath,['main.ts','--input',input,'--output',join(dir,'output')],{cwd:dir,encoding:'utf8',timeout:20000});
  assert.notEqual(r.status,0,'final mode must not succeed without its dossier screenshots');
  assert.match(r.stderr,/screenshots/i);
  assert.equal(existsSync(join(dir,'output','dossier.json')),false);
 } finally {rmSync(dir,{recursive:true,force:true});}
});
test('Node entrypoint describes offline reproducible output without reading input',()=>{
 const r=spawnSync(process.execPath,['main.ts','--help'],{cwd:root,encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
 assert.match(r.stdout,/--input/);
 assert.match(r.stdout,/--preview/);
});
test('missing snapshot fails before creating any output',()=>{
 const r=spawnSync(process.execPath,['main.ts','--input','/nonexistent/token-radar-snapshot.json'],{cwd:root,encoding:'utf8'});
 assert.equal(r.status,2);
 assert.match(r.stderr,/snapshot/);
});
test('preview proof keeps shared farm assumptions once without duplicating chain alternatives',()=>{
 const dir=mkdtempSync(join(tmpdir(),'radar-proof-'));
 try {
  const input=fileURLToPath(new URL('../fixtures/snapshot.json',import.meta.url));
  const r=spawnSync(process.execPath,['main.ts','--input',input,'--output',dir,'--preview'],{cwd:root,encoding:'utf8',timeout:110000});
  assert.equal(r.status,0,r.stderr);
  const proof=JSON.parse(readFileSync(join(dir,'dashboard','0-proof.txt'),'utf8'));
  assert.ok(!('alternatives' in proof.examples[0].farm),'chain alternatives belong in exported evidence, not repeated proof');
  assert.ok(proof.farm_scenario.assumptions.includes('Scenario only'));
  assert.equal(proof.farm_scenario.parameters.capital_usd,500);
  for(const row of proof.examples){
   assert.ok(row.farm.mechanism);
   assert.ok(row.farm.schedule.length>=3);
   assert.equal(typeof row.farm.total_cost_usd,'number');
   assert.equal(typeof row.farm.zero_reward_net_usd,'number');
   assert.ok(!('assumptions' in row.farm));
   assert.ok(!('parameters' in row.farm));
  }
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test('preview emits real snapshot ranking, farm plans and offline evidence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'radar-e2e-'));
 try {
  const input=fileURLToPath(new URL('../fixtures/snapshot.json',import.meta.url));
  const r=spawnSync(process.execPath,['main.ts','--input',input,'--output',dir,'--preview'],{cwd:root,encoding:'utf8',timeout:110000});
  assert.equal(r.status,0,r.stderr);
  assert.ok(existsSync(join(dir,'board.json')),'preview must write board.json');
  const b=JSON.parse(readFileSync(join(dir,'board.json'),'utf8'));
  assert.ok(b.rows.length>=100);
  assert.equal(b.rows.filter(x=>x.watchlist).length,40);
  assert.ok(b.rows.every(x=>x.farm && x.farm_steps.length>=3));
  assert.ok(existsSync(join(dir,'data.js')));
  assert.ok(existsSync(join(dir,'dashboard','index.html')));
  assert.ok(existsSync(join(dir,'dashboard','0-proof.txt')));
  const dashboardBytes=readdirSync(join(dir,'dashboard')).reduce((sum,name)=>sum+statSync(join(dir,'dashboard',name)).size,0);
  assert.ok(dashboardBytes<65536,`All dashboard source including generated proof must fit the dossier: ${dashboardBytes} bytes`);
  const proof=JSON.parse(readFileSync(join(dir,'dashboard','0-proof.txt'),'utf8'));
  assert.equal(proof.validation.evaluations.length,2);
  assert.ok(!('residuals' in proof.validation.research_control),'full research residuals must stay in exported data, not duplicate dossier source');
  assert.equal(existsSync(join(dir,'dossier.json')),false,'preview is not a finalized dossier');
 } finally {rmSync(dir,{recursive:true,force:true});}
});
