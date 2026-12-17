import test from 'node:test'
import assert from 'node:assert/strict'
import {ready,offices,products,units} from './src/data.js'
import {outlook,tally,choose,rankAt} from './src/forecast.js'
import {documents,reconcile,docEvidence} from './src/documents.js'
import {causes} from './src/insights.js'
await ready
test('ledger checks both signs, offsets, partial posting and duplicates of amounts',()=>{
 const row={m:59,k:3,b:0,to:1,i:1,physical:11,booked:0,id:'test'}
 const run=(docs,a,b)=>reconcile(docs,(_,site)=>site?b:a)
 assert.equal(run([row],-11,11)[0].match,'数量一致')
 assert.equal(run([row],-11,0)[0].match,'要確認')
 assert.equal(run([row],11,-11)[0].match,'要確認')
 assert.equal(run([{...row,booked:11}],-11,11)[0].match,'計上済み')
 const sale={...row,k:0,to:-1,physical:5,booked:2}
 assert.equal(run([sale],-3,0)[0].match,'数量一致')
 assert.equal(run([sale,{...sale,id:'test2',k:1}],-3,0)[0].match,'要確認')
 assert.equal(run([sale,{...sale,id:'test3'}],-3,0)[0].match,'要確認')
 assert.equal(run([sale,{...sale,id:'test4'}],-6,0)[0].match,'数量一致')
})
test('four document types are reconciled with actual signed balances',()=>{
 assert.equal(Array.from({length:60},(_,m)=>documents(m).length).reduce((x,y)=>x+y,0),72016)
 const all=documents(59)
 assert.equal(all.filter(d=>d.match==='数量一致').length,8)
 for(const [i,b,k] of [[3,0,0],[7,1,1],[5,2,2],[1,0,3],[1,1,3]]){
  assert.equal(docEvidence(i,b,59)[0].kind,4+k)
  assert.equal(causes(i,b,59)[0].kind,4+k)
 }
 assert.equal(docEvidence(4,0,59).length,0)
 assert.equal(documents(60).length,0)
})
test('past selection, held-out months and new deployment are separate',()=>{
 const empty={hits:0}
 assert.equal(choose([{long:empty,base:empty,weighted:empty}]),'long')
 const v=outlook(59,0)
 assert.equal(v.chosen,outlook(47,0).next)
 assert.equal(outlook(23,0).chosen,'base')
 assert.equal(outlook(59,-1).next,'base')
 assert.equal(outlook(59,-1).chosen,'weighted')
 for(const t of v.trials){
  const sum=ids=>ids.reduce((s,i)=>s+Math.abs(units(i,0,t.target))*prices[i],0)
  const prices=[]
  for(const p of catalog)prices.push(p.price)
  assert.equal(t.amount,sum(rankAt(t.target-1,0).choices[v.chosen].map(x=>x.i)))
  assert.equal(t.prior,sum(products(t.target-1,0).slice(0,30).map(x=>x.i)))
 }
})
import {catalog} from './src/data.js'
test('all 100 offices, 12 held-out months, match independent SQL',()=>{
 const v=tally(offices.map((_,b)=>outlook(59,b)))
 assert.deepEqual([v.hits,v.base,v.amount,v.prior,v.size],[10397,9256,19713730,17241840,36000])
 assert.deepEqual(v.allocation,{base:4,long:69,weighted:27})
 assert.deepEqual([v.win,v.tie,v.loss],[93,5,2])
 assert.deepEqual(v.methods.long,{hits:10451,amount:19806200})
 assert.deepEqual(v.methods.weighted,{hits:10412,amount:19730550})
})
