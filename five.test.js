import test from 'node:test'
import assert from 'node:assert/strict'
import docs from './src/documents.json' with {type:'json'}
import control from './src/monthControl.json' with {type:'json'}
import record from './src/fabricRecord.json' with {type:'json'}
import {allocate,monthlyFacts,backtest,signatures} from './src/five.js'
import {makeTrial,studyCsv,studyGroup} from './src/studyLogic.js'
import {same} from './src/cycleLogic.js'

const months=monthlyFacts(docs,record.operations.ledger)
const data=backtest(months)
test('every selected item is unique even if it is also first by frequency',()=>{
 const rows=Array.from({length:7},(_,k)=>({k,count:7-k,weight:k===0||k===6?1:0}))
 assert.deepEqual(allocate(rows,2).rows.map(x=>x.k),[0,6,1,2,3])
 for(const r of signatures(data))assert.equal(new Set(r.slice(2,7)).size,5)
 assert.equal(allocate(rows.slice(0,2),5).held,1)
 assert.throws(()=>allocate(rows,6))
 assert.throws(()=>allocate([...rows,rows[0]],1))
})
test('historical DAX matches reconcile to independently grouped monthly control',()=>{
 assert.deepEqual(months.map(m=>Object.fromEntries([...m].filter(([,r])=>r.hits).map(([k,r])=>[k,r.hits]))),control)
 assert.throws(()=>monthlyFacts(docs,[]))
})
test('all six rolling strategies reconcile to known figures',()=>{
 assert.equal(signatures(data).length,270)
 assert.deepEqual(data.map(x=>[x.hits,x.miss,x.checked]),[[32,105,1146],[32,105,1128],[30,107,1112],[31,106,1098],[28,109,1083],[28,109,1077]])
})
test('changing current and future months cannot change a forecast',()=>{
 const altered=months.slice(0,20).concat(new Map([[999,{count:900,hits:900}]]))
 for(const v of backtest(altered))assert.deepEqual(v.rows.at(-1).ids,data[v.reserve].rows[17].ids)
})
function sample(delay){
 return [0,1,2].map(i=>[0,1].map(j=>{
  const expected=makeTrial(i,j,()=>0.6).filter(same).map(r=>r[0])
  const aided=(i+j)%2===1
  return {aided,ms:2400+(aided?0:delay),hits:i+1,misses:0,falsePositives:0,expected,answers:expected}
 }))
}
test('three-pair reports aggregate by session and exclude practice',()=>{
 const x=studyCsv(sample(200),true),y=studyCsv(sample(600),true)
 const group=studyGroup([x,y])
 assert.equal(group.median,1200)
 assert.equal(group.totals[0].hits,12)
 assert.throws(()=>studyGroup([x,x]))
 assert.throws(()=>studyGroup([studyCsv(sample(200))]))
 assert.throws(()=>studyGroup([studyCsv(sample(200).slice(1),true)]))
 assert.throws(()=>studyGroup([x.replace('2600','500')]))
 assert.throws(()=>studyGroup([y.replace(',1,0,0,',',2,0,0,')]))
})
