import test from 'node:test'
import assert from 'node:assert/strict'
import {offices,facts,products,summary,span,ranked,ready,priorityCount,units} from './src/data.js'
import expected from './pipeline/expected.json' with {type:'json'}
await ready
test('all 60 months and 6000 branch aggregates',()=>{
 assert.equal(new Set(offices).size,100)
 for(const m of span(59,60)){
 const all=summary(m),r=ranked(m)
 for(const key of ['net','count','items'])assert.equal(all[key],r.reduce((acc,x)=>acc+x[key],0))
 assert.deepEqual([all.items,all.count,all.net],expected.monthly[m])
 assert.equal(all.rate,all.count*100/all.items)
 assert.ok(r.every(x=>x.count>=0&&x.count<=x.items))
 }
})
test('TOP30 agrees with independent SQL',()=>{
 const rows=products(59,-1)
 assert.equal(rows.length,30000)
 assert.deepEqual(rows.slice(0,30).map(p=>[p.i,p.count,p.sites,p.months,p.net]),expected.rank)
})
test('rolling product totals and office details agree',()=>{
 for(const m of [23,36,58,59])for(const b of [-1,0,99]){
 const rows=products(m,b)
 assert.equal(rows.filter(p=>p.streak).length,priorityCount(m,b))
 assert.equal(rows.reduce((s,r)=>s+r.net,0),span(m,12).reduce((s,d)=>s+summary(d,b).net,0))
 assert.equal(rows.reduce((s,r)=>s+r.count,0),span(m,12).reduce((s,d)=>s+summary(d,b).count,0))
 for(const p of rows.slice(0,30)){
 const cells=span(m,12).flatMap(d=>facts(p.i,b,d))
 assert.equal(cells.length,p.count)
 assert.equal(new Set(cells.map(x=>x.b)).size,p.sites)
 assert.equal(cells.reduce((s,r)=>s+r.net,0),p.net)
 assert.ok(p.count<=12*p.sites)
 }
 }
})
test('seeded examples of offsetting amounts and post-action changes',()=>{
 assert.equal(units(0,0,59),-12)
 assert.equal(units(10,0,59),12)
 assert.equal(units(1,1,59),11)
 assert.equal(units(1,0,59),-11)
 for(const m of span(59,6)){assert.equal(units(2,2,m),0);assert.ok(units(2,3,m))}
})
