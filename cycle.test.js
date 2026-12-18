import test from 'node:test'
import assert from 'node:assert/strict'
import {cards,exercise,grade,record,same,trialSummary} from './src/cycleLogic.js'
import batches from './src/cycleRecord.json' with {type:'json'}
import fabric from './src/fabricRecord.json' with {type:'json'}

test('monthly Spark labels agree with the separate Power BI ledger',()=>{
 const rows=batches.slice(0,3).flatMap(b=>b[1])
 assert.equal(rows.length,486)
 const expected=fabric.operations.ledger.flatMap((r,i)=>i+1>=68410&&r[4]===2?[i+1]:[])
 assert.equal(expected.length,20)
 assert.deepEqual(rows.filter(same).map(r=>r[0]),expected)
 assert.equal(rows.filter(r=>r[5]!==0&&r[5]===r[6]).length,23)
 assert.equal(same([1,3,0,1,1,0,0,0,0]),false)
})

test('pending, zero and repeat differ, including when rewinding practice',()=>{
 for(const [id,outcome] of [['58:70811','再確認'],['58:69661','翌月差異なし'],['59:72012','翌月待ち']]){
  let history=[]
  const current=(source=batches.slice(0,3))=>cards(source,history).find(c=>c.id===id)
  assert.throws(()=>record(history,current(),0))
  for(const [i,status] of ['未依頼','原票待ち','対策待ち'].entries()){
   assert.equal(current().stage,status)
   history=record(history,current(),i+1)
  }
  assert.equal(current().stage,outcome)
  if(id==='59:72012')assert.equal(current(batches).stage,'翌月差異なし')
  if(outcome==='再確認'){
   history=record(history,current(),1)
   assert.equal(current().stage,'再確認済み')
   assert.equal(current(batches.slice(0,2)).stage,'翌月待ち')
  }
  assert.throws(()=>record(history,current(),1))
 }
})

test('two disjoint trials and paired median independent of order',()=>{
 const sets=exercise(batches)
 assert.equal(new Set(sets.flat().map(r=>r[0])).size,12)
 for(const rows of sets){
  assert.equal(rows.length,6)
  assert.equal(rows.filter(same).length,1)
  assert.deepEqual(grade(rows,new Set([rows.find(r=>!same(r))[0]])),{hits:0,misses:1,falsePositives:1})
  assert.deepEqual(grade(rows,new Set(rows.map(r=>r[0]))),{hits:1,misses:0,falsePositives:5})
 }
 const a=[{aided:true,ms:200},{aided:false,ms:100}]
 const b=[{aided:false,ms:600},{aided:true,ms:300}]
 assert.equal(trialSummary([]),null)
 assert.equal(trialSummary([a,b]),100)
 assert.equal(trialSummary([a,b,a]),-100)
})
