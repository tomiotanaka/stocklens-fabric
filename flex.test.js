import test from 'node:test'
import assert from 'node:assert/strict'
import {flexHash,flexPlan,sameResult,sampleData,walk} from './src/flexLogic.js'
import {scenarios} from './src/importSamples.js'
import captured from './src/flexRecord.json' with {type:'json'}

test('variable branches and a decision switch agree with actual OneLake rows',async()=>{
 const data=sampleData(),p=flexPlan(data),review=flexPlan(data,new Map([[p.labels[0].key,[3,1,4]]]))
 assert.equal(p.sites,3)
 assert.equal(p.nextMonth,'2026-11')
 assert.equal(p.names.get(p.order[0].k),'精米')
 assert.equal(review.names.get(review.order[0].k),'片栗粉')
 assert.notEqual(p.input,review.input)
 for(const plan of [p,review,flexPlan(sampleData(scenarios[0]))]){
  assert.match(plan.input,/^[0-9,\[\]-]+$/)
  const key=await flexHash(plan.input)
  assert.ok(sameResult(plan.rows,captured[key],key))
  assert.ok(!sameResult(plan.rows,captured[key],'bad'))
  assert.ok(!sameResult([],captured[key],key))
 }
})
test('industry inputs, unknown destination, missing month and true zero differ',()=>{
 for(const s of scenarios)assert.ok(flexPlan(sampleData(s)).rows.length)
 const make=inv=>flexPlan(sampleData({...walk,inventory:inv}))
 assert.equal(make(walk.inventory.replace('202609,大阪,001,片栗粉,11','')).rows[0][3],-1)
 assert.equal(make(walk.inventory.replace('202610,大阪,001,片栗粉,1','')).rows[0][4],-1)
 assert.equal(make(walk.inventory.replace('片栗粉,-1\n','片栗粉,0\n').replace('片栗粉,1\n','片栗粉,0\n')).rows[0][4],0)
 assert.equal(flexPlan(sampleData(scenarios[0])).rows[0][3],0)
 assert.throws(()=>make(walk.inventory.replaceAll('202610','202611')),/棚卸し/)
})
test('movement sums, stale evidence and last three calendar months',()=>{
 const t=sampleData({...walk,ledger:walk.ledger.replace('001,11,0','001,6,0\n202609,T99,移動,福岡,大阪,001,5,0')})
 const p=flexPlan(t)
 assert.deepEqual(p.rows.slice(0,2).map(r=>r[3]),[1,1])
 const late=flexPlan(sampleData({...walk,inventory:walk.inventory+'\n202701,神戸,003,小麦粉,5'}))
 assert.equal(late.order.length,0)
 assert.ok(late.rows.every(r=>r[6]===0))
})
