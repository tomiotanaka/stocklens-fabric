import test from 'node:test'
import assert from 'node:assert/strict'
import {documents,intervention,reconcile,fromFabric} from './src/documents.js'
import {operations,nationalRows,products,ready,units} from './src/data.js'
import {recommended} from './src/insights.js'
await ready
test('60 months of documents, dual-sided quantities and actionable plans',()=>{
 let count=0,match=0
 for(let m=0;m<60;m++){
  const rows=documents(m)
  count+=rows.length
  match+=rows.filter(d=>d.match==='数量一致').length
  const comparison=reconcile(rows,units)
  assert.deepEqual(rows,comparison)
  for(const d of rows)assert.equal(!!intervention(d),d.match==='数量一致')
 }
 assert.deepEqual([count,match],[72016,208])
 const aug=documents(59)
 assert.equal(aug.filter(d=>d.match==='数量一致').length,8)
 const transfer=aug.find(d=>d.id==='T72012')
 assert.deepEqual([transfer.a.observed,transfer.z.observed],[-11,11])
 assert.match(intervention(transfer).plan,/T72012/)
 assert.match(recommended(transfer.i,transfer.b,59),/T72012/)
})
test('a one-sided transfer must stay under review',()=>{
 const d={id:'T00001',b:0,to:1,k:3,physical:11,booked:0}
 const rows=fromFabric([d],[[-11,-11,11,9,1]])
 assert.equal(rows[0].match,'要確認')
 assert.equal(rows[0].z.residual,-2)
 assert.equal(intervention(rows[0]),null)
})
test('ranking uses returned ordering, retains chart history by SKU',()=>{
 const local=products(59,-1)
 const results=nationalRows(59,local,{ranks:{59:[[local[2].i,56,22,8,-90]]}})
 assert.equal(results[0].rank,1)
 assert.equal(results[0].trend,local[2].trend)
 assert.equal(results[0].net,-90)
 assert.equal(results[0].count,56)
 assert.equal(nationalRows(59,local,null).length,30)
 if(operations)for(let m=23;m<=59;m++){
  const rows=products(m,-1)
  assert.deepEqual(nationalRows(m,rows),rows.slice(0,30))
 }
})
test('whole DAX ledger and national outputs have the expected cardinality and evidence',()=>{
 assert.equal(operations.source,'model')
 assert.equal(operations.verifiedRows,72016)
 assert.equal(operations.ledger.length,72016)
 assert.equal(operations.matches,208)
 assert.equal(operations.periods.length,6000)
 assert.equal(Object.keys(operations.ranks).length,37)
 assert.equal(Object.values(operations.ranks).flat().length,1110)
 assert.deepEqual(operations.ledger[72011],[-11,-11,11,11,2])
 assert.equal(operations.ledger.slice(-1205).filter(x=>x[4]===2).length,8)
 assert.deepEqual(operations.ranks[59][0],[0,818,100,12,-18480])
})

test('six independent runs alternate full and reuse, report real medians and bounds',async()=>{
 const {default:{replay:r}}=await import('./src/benchmark.json',{with:{type:'json'}})
 assert.deepEqual(r.runs.map(v=>v.reuse),[0,23,0,23,0,23])
 assert.equal(new Set(r.runs.map(v=>v.at)).size,6)
 assert.match(r.digest,/^[a-f0-9]{64}$/)
 for(const [method,months] of [['full',0],['fast',23]]){
  for(const field of ['total','operations','forecast']){
   const [min,median,max]=r.runs.filter(v=>v.reuse===months).map(v=>v[field]).sort((a,b)=>a-b)
   assert.ok(min>0)
   assert.deepEqual(r[method][field],{min,median,max})
  }
 }
})
