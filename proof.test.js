import test from 'node:test'
import assert from 'node:assert/strict'
import {inspect,confusion,fixtures,flags} from './src/proof.js'
import reference from './src/reviewStats.json' with {type:'json'}
import {backtest,monthlyFacts,overlap} from './src/five.js'
import docs from './src/documents.json' with {type:'json'}
import record from './src/fabricRecord.json' with {type:'json'}
import sample from './src/packed.json' with {type:'json'}

test('reconcile uses the two legs, not the training label or the transfer count alone',()=>{
 const rows=fixtures().map(inspect)
 assert.deepEqual(confusion(rows),reference.holdout)
 assert.deepEqual(flags([inspect([1,false,-11,11,[6,5]]),inspect([2,true,-11,null,[11]]),inspect([3,false,-11,11,[11]])]),
 [[1,0,1,1,0],[2,1,1,0,0],[3,0,1,1,1]])
 assert.deepEqual(flags(rows).map(r=>r.slice(2)),flags(fixtures().map(([i,t,...x])=>inspect([i,!t,...x]))).map(r=>r.slice(2)))
})
test('same total can hide different vouchers, including months without net change',()=>{
 const facts=monthlyFacts(docs,record.operations.ledger)
 const results=backtest(facts)
 for(const q of results){
  const diff=overlap(results[0],q,facts)
  assert.equal(diff.common+diff.baseOnly,32)
  assert.equal(diff.common+diff.pickedOnly,q.hits)
  assert.equal(diff.changes.length,45)
 }
 const {common,baseOnly,pickedOnly,changes}=overlap(results[0],results[1],facts)
 assert.deepEqual([common,baseOnly,pickedOnly],[30,2,2])
 const october=changes.find(r=>r.m===25)
 assert.deepEqual([...october.removed,...october.added].map(k=>sample.prods[k][0]),['ST10013','ST10019'])
})
