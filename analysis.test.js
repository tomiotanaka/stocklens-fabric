import test from 'node:test'
import assert from 'node:assert/strict'
import {estimate,defaults,median3} from './src/scenario.js'
import {cohorts,combine} from './src/diagnosis.js'
import {outlook} from './src/forecast.js'
import {ready,offices} from './src/data.js'
import benchmark from './src/benchmark.json' with {type:'json'}
await ready
test('yearly change uses equal point checks and rejects invalid assumptions',()=>{
 assert.deepEqual(estimate(defaults,100),{count:1200,inspection:90,saved:42000,cost:1260000,current:162000,planned:120000})
 assert.equal(estimate(defaults,1).cost,12600)
 assert.equal(estimate({...defaults,minutes:0},1).saved,420)
 assert.equal(estimate({...defaults,after:45},100).cost,0)
 assert.equal(estimate({...defaults,after:55},1).cost,-3600)
 for(const bad of [{wage:''},{minutes:-1},{before:1441},{wage:1.1},{rounds:0},{after:'NaN'}])assert.equal(estimate({...defaults,...bad},100),null)
})
test('recorded API batches and timings cover all synthetic balances',()=>{
 const {measurement:v,balances,groups,lines}=benchmark
 assert.deepEqual([groups,lines,v.state,v.batches.length],[6000,3000000,'matched',60])
 assert.equal(v.batchMonths,1)
 assert.equal(v.monthlySha256.length,60)
 assert.ok(v.monthlySha256.every(h=>/^[0-9a-f]{64}$/.test(h)))
 assert.ok(v.batches.every(([n,ms])=>n>0&&n<=50000&&ms>0))
 assert.equal(v.batches.reduce((n,[x])=>n+x,0),balances)
 for(const a of [v.fabricMs,v.localMs]){
  assert.equal(a.length,3)
  assert.ok(a.every(x=>Number.isFinite(x)&&x>0))
 }
 assert.equal(median3([21,5,11]),11)
 assert.ok(v.readMs>v.fabricMs.reduce((a,b)=>a+b)+v.batches.reduce((a,b)=>a+b[1],0))
})
test('each substitution reconciles with held-out hits and money; independent four-branch SQL',()=>{
 const results=offices.map((_,b)=>outlook(59,b))
 const groups=cohorts(results)
 assert.deepEqual(groups.map(g=>[g.key,g.train,g.delta]),[['base',23,-46],['weighted',69,-8],['long',0,0]])
 const group=groups[0]
 assert.deepEqual(group.sites.map(s=>[s.b,s.delta]),[[36,-18],[5,-16],[62,-12],[59,0]])
 for(const [v,expected] of [[group.long,[710,107,7177,1838,61,187030]],[group.other,[710,61,2094,3277,2,99690]]])
  assert.deepEqual([v.slots,v.hits,v.older,v.year,v.coreHits,v.amount],expected)
 for(const r of [...results,outlook(23,5),outlook(47,36)]){
  const behind=r.misses.flatMap(g=>g.rows)
  assert.equal(behind.length,r.size-r.hits)
  assert.equal(new Set(behind.map(x=>x.target+'-'+x.i)).size,behind.length)
  for(const {rows,key} of r.misses)for(const p of rows){
   assert.equal(p.recent===0?'quiet':p.score===p.cutoff?'border':'active',key)
  }
  const {other,long}=combine(r.differences)
  assert.equal(other.slots,long.slots)
  assert.equal(other.hits-long.hits,r.methods[r.alternative].hits-r.methods.long.hits)
  assert.equal(other.amount-long.amount,r.methods[r.alternative].amount-r.methods.long.amount)
  assert.equal(r.differences.flatMap(x=>x.examples).length,other.hits+long.hits)
 }
})
