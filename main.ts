// Token Radar Evidence Monitor — Node 22, standard library only.
import {existsSync,readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,statSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const args=process.argv.slice(2);
const inputAt=args.indexOf('--input');
const inputArg=inputAt>=0?args[inputAt+1]:'/input';
const inputFile=inputArg.endsWith('.json')?inputArg:join(inputArg,'snapshot.json');
if (args.includes('--help')) {
  process.stdout.write('Token Radar: node main.ts --input <snapshot.json|directory> --output <directory> [--preview]\nOffline and deterministic. --preview builds the page before screenshot capture; final mode also requires three real screenshots and writes the dossier.\n');
  process.exit(0);
}
if(!existsSync(inputFile)){
  process.stderr.write(`Missing snapshot: ${inputFile}\n`);
  process.exit(2);
}
const here=fileURLToPath(new URL('.',import.meta.url));
const screenshotDir=join(here,'screenshots');
const shots=existsSync(screenshotDir)?readdirSync(screenshotDir).filter(n=>!n.startsWith('.')):[];
if(!args.includes('--preview') && (shots.length<3 || shots.length>4)){
  process.stderr.write('Final build requires 3–4 real dashboard screenshots in screenshots/. Run --preview and scripts/capture.cjs first.\n');
  process.exit(2);
}
const {buildRadar}=await import('./model.ts');
const {buildFarm}=await import('./farm.ts');
const {validateBoard}=await import('./contracts.ts');
const at=args.indexOf('--output');
const out=at>=0?args[at+1]:(process.env.MAKEFUN_OUTPUT_DIR??'/output');
const inputBytes=readFileSync(inputFile);
const snapshot=JSON.parse(inputBytes.toString('utf8'));
const {buildExcludedCoverage}=await import('./excluded.ts');
const result:any=buildRadar(snapshot);
result.rows=result.rows.map((row:any)=>({...row,...buildFarm(row)}));
Object.assign(result,buildExcludedCoverage(snapshot,result));
const issue=validateBoard(result.rows,snapshot);
if(issue)throw new Error('Board contract: '+issue);
result.provenance={snapshot_sha256:createHash('sha256').update(inputBytes).digest('hex'),snapshot_source:snapshot.source,build_date:'2026-11-27',submission_authorized:false};
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'board.json'),JSON.stringify({rows:result.rows})+'\n');
writeFileSync(join(out,'data.js'),'window.RADAR = '+JSON.stringify(result).replace(/</g,'\\u003c')+';\n');
// Grader source directories are 0555; precreate output so cpSync keeps it writable.
mkdirSync(join(out,'dashboard'),{recursive:true});
cpSync(join(here,'dashboard'),join(out,'dashboard'),{recursive:true,filter:(src:string)=>!src.endsWith('.test.cjs') && !src.endsWith('.test.js')});
// Shared assumptions stay once; full alternatives and records remain in Export evidence.
const proof={notice:'Generated from the same data as the page. Retrospective research, not future launch probabilities or a judge score.',provenance:result.provenance,summary:result.summary,coverage:result.coverage,excluded_policy:'Diaudit & Dikeluarkan: audit-only records, not candidates; no model values, peer odds, farm plans or ranks. Reasons and source category/prefix shown per row.',audit_counts:result.audit.counts,model:result.model,validation:{...result.validation.summary,evaluations:result.validation.evaluations.map((e:any)=>({...e,residuals:e.residuals.slice(0,3)})),evidence:'Full held-out residuals and audit states are in Export evidence.'},curve:{...result.curve.summary,points:result.curve.points.slice(0,3)},farm_scenario:{assumptions:result.rows[0]?.farm.assumptions,parameters:result.rows[0]?.farm.parameters},examples:result.rows.slice(0,2).map((r:any)=>({slug:r.slug,value:r.implied_value_usd,low:r.value_low,high:r.value_high,odds:r.odds,feature_terms:r.feature_terms,farm:{chain:r.farm.chain,mechanism:r.farm.mechanism,schedule:r.farm.schedule,gas_usd:r.farm.gas_usd,fees_usd:r.farm.fees_usd,capital_charge_usd:r.farm.capital_charge_usd,hours:r.farm.hours,total_cost_usd:r.farm.total_cost_usd,assumed_reward_usd:r.farm.assumed_reward_usd,net_usd:r.farm.net_usd,net_per_hour_usd:r.farm.net_per_hour_usd,zero_reward_net_usd:r.farm.zero_reward_net_usd}})),limits:result.limits};
writeFileSync(join(out,'dashboard','0-proof.txt'),JSON.stringify(proof)+'\n');
if(args.includes('--preview')){
  rmSync(join(out,'dossier.json'),{force:true});
  process.stdout.write(`PREVIEW: ${snapshot.protocols.length} input protocols, ${result.rows.length} board rows, ${snapshot.watchlist.length} watchlist; page at ${join(out,'dashboard','index.html')}\n`);
  process.exit(0);
}
// Screenshots are actual captures shipped with the source, never generated substitutes.
for(const name of shots){
 if(!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name) || !statSync(join(screenshotDir,name)).isFile()) throw new Error('Invalid screenshot file: '+name);
}
rmSync(join(out,'screenshots'),{recursive:true,force:true});
cpSync(screenshotDir,join(out,'screenshots'),{recursive:true});
const {buildDossier}=await import('./vendor/makefun-board.ts');
const dossier=buildDossier(out,{text_max_bytes:65536,screenshots:{max:4,max_bytes:524288},dashboard:{max_files:400,max_bytes:4194304}});
writeFileSync(join(out,'dossier.json'),dossier);
process.stdout.write(`FINAL: ${snapshot.protocols.length} protocols, ${result.rows.length} ranked rows, ${shots.length} screenshots; dossier written. No submission.\n`);
