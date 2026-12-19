import test from 'node:test'
import assert from 'node:assert/strict'
import {overview, writeBook} from './src/workbook.js'
import {emptyData, merge, convert, detect, headerAt, evaluate} from './src/importModel.js'
import {textBook} from './src/importFiles.js'
import {sampleData,flexPlan,walk} from './src/flexLogic.js'
function append(data,csv){
 const b=textBook(csv),r=b.sheet()
 return merge(data,convert(r,0,detect(headerAt(r,0)),b,data),true)
}
const month=(s,m)=>s.split('\n').filter((v,i)=>!i||v.startsWith(m)).join('\n')
test('append and reload preserves the previous determination and matches a single Flex input',()=>{
 let data=emptyData()
 for(const k of ['inventory','ledger'])data=append(data,month(walk[k],'202609'))
 const marks=new Map([[flexPlan(data).labels[0].key,[3,1,4]]])
 const saved=structuredClone({data,marks})
 for(const k of ['inventory','ledger'])saved.data=append(saved.data,month(walk[k],'202610'))
 const one=append(append(emptyData(),walk.inventory),walk.ledger)
 assert.deepEqual(flexPlan(saved.data,saved.marks).rows,flexPlan(one,marks).rows)
 assert.equal(flexPlan(saved.data,saved.marks).order[0].weight,1)
 assert.deepEqual(overview(saved.data,'2026-10').months.map(x=>x.differences),[3,4])
 assert.equal(overview(saved.data,'2026-09').offices.length,2)
})
test('balances, zero months, missing prices and site scope are kept separate',()=>{
 const data=append(emptyData(),'月,営業所,品番,差異,単価\n202610,A,X,-2,130\n202610,B,X,2,130\n202610,B,Y,0,230\n202608,B,Y,0,230')
 const r=overview(data,'2026-10')
 assert.deepEqual(r.months.map(x=>x.key),['2026-08','2026-10'])
 assert.equal(r.months[0].differences,0)
 assert.deepEqual([r.months[1].net,r.months[1].gross],[0,520])
 assert.equal(r.products[0].sites.size,2)
 assert.equal(overview(data,'2026-10','B').products[0].net,260)
 assert.equal(overview(data,'2026-10','B').offices[0].gross,evaluate(data,'2026-10','B').gross)
 assert.ok(overview(sampleData(),'2026-09').months[0].missing)
})
test('duplicate import never mutates the previously accepted month',()=>{
 const data=append(emptyData(),walk.inventory),copy=structuredClone(data)
 assert.throws(()=>append(data,month(walk.inventory,'202610')),/重複/)
 assert.deepEqual(copy,data)
})
test('training data cannot be persisted even if a save is attempted',()=>{
 assert.throws(()=>writeBook('',undefined,{data:sampleData()}),/見本/)
})
