const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
test('real-data capture proves 198 candidates plus 71 excluded and records the excluded view',()=>{
 const root=resolve(__dirname,'..'),dir=fs.mkdtempSync(join(tmpdir(),'radar-capture-'));
 try {
  for(const n of ['main.ts','excluded.ts','model.ts','farm.ts','contracts.ts','evidence','dashboard','scripts','fixtures'])fs.cpSync(join(root,n),join(dir,n),{recursive:true});
  let run=spawnSync(process.execPath,['main.ts','--input','fixtures/snapshot.json','--output','out','--preview'],{cwd:dir,encoding:'utf8',timeout:110000});
  assert.equal(run.status,0,run.stdout+run.stderr);
  run=spawnSync(process.execPath,['scripts/capture.cjs','out'],{cwd:dir,encoding:'utf8',timeout:110000});
  assert.equal(run.status,0,run.stdout+run.stderr);
  assert.match(run.stdout,/198 candidates.*71 excluded/);
  assert.deepEqual(fs.readdirSync(join(dir,'screenshots')).sort(),['1-board.png','2-detail.png','3-filtered.png','4-excluded.png']);
  for(const n of fs.readdirSync(join(dir,'screenshots'))){
   const b=fs.readFileSync(join(dir,'screenshots',n));
   assert.ok(b.length<=524288);
   assert.equal(b.readUInt32BE(16),1440);assert.equal(b.readUInt32BE(20),1000);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
