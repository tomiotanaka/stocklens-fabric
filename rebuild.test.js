import test from 'node:test'
import assert from 'node:assert/strict'
import {checkRebuild} from './src/rebuildLogic.js'
import delta from './src/deltaRecord.json' with {type:'json'}
import months from './src/cycleRecord.json' with {type:'json'}
import reviews from './src/priorityRecord.json' with {type:'json'}
import october from './src/octoberRecord.json' with {type:'json'}

const cycle={events:reviews.events,batches:[...months,october.month],priority:{status:'verified',...october.snapshot}}
test('match all four tables, month versions, decisions and ordered ranks',()=>{
 assert.deepEqual(checkRebuild(delta,cycle),[6265,826,6,135])
})
test('a copied digest, incomplete month, reordered decisions or provisional rank cannot pass',()=>{
 const changed=structuredClone(delta)
 changed.tables.monthly[0][0]++
 assert.throws(()=>checkRebuild(changed,cycle),/初期4表/)
 assert.throws(()=>checkRebuild(delta,{...cycle,batches:months}),/月次表/)
 assert.throws(()=>checkRebuild(delta,{...cycle,events:[...cycle.events].reverse()}),/判定履歴/)
 for(const patch of [{status:'pending'},{rows:[...cycle.priority.rows].reverse()}])
  assert.throws(()=>checkRebuild(delta,{...cycle,priority:{...cycle.priority,...patch}}),/順位/)
})
