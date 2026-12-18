import test from 'node:test'
import assert from 'node:assert/strict'
import {rankNext,outcomes} from './src/priorityLogic.js'
import {summary,makeTrial} from './src/studyLogic.js'
import {same,grade} from './src/cycleLogic.js'
import batches from './src/cycleRecord.json' with {type:'json'}
import {createHash} from 'node:crypto'

const first=[[58,70811,1,0,0],[58,70811,1,1,0],[58,70811,1,1,1]]
const history=[...first,...first.map(([m,i,...rest])=>[m+1,72012,...rest])]
test('promote a repeated issue, release on recheck or zero, and reproduce the 128-product order',()=>{
 const base=rankNext(batches,[])
 assert.equal(base.length,128)
 assert.equal(base[22][0],1)
 assert.deepEqual(rankNext(batches,first.slice(0,1)),base)
 assert.deepEqual(rankNext(batches,first.slice(0,2))[0],[1,2,3,1,0,0,23])
 assert.equal(rankNext(batches.slice(0,2),first)[0][2],1)
 const rows=rankNext(batches,history)
 assert.deepEqual(rows[0],[1,2,2,0,1,0,23])
 assert.deepEqual(outcomes(batches,history),[[1,1,1,1,0]])
 assert.deepEqual(outcomes(batches.slice(0,3),history),[[1,1,1,0,1]])
 assert.deepEqual(rankNext(batches,[...history,[58,70811,1,1,1,1]]),base)
 const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
 const key=hash([1,batches.map(v=>v[3]),history])
 assert.equal(hash({version:1,key,asOf:60,rows}).slice(0,16),'69aec358a23922ce')
})
test('only three slots move, including with four outstanding causes',()=>{
 const docs=[0,1,2,3,4,5].map(i=>[100+i,0,0,-1,i,1,1,0,0])
 const result=rankNext([[58,docs,[]]],[2,3,4,5].map(i=>[58,i+100,1,2,0]))
 assert.deepEqual(result.map(r=>r[0]),[2,3,4,0,1,5])
})
test('paired tasks vary quantities and have equal numbers of positives within each pair',()=>{
 const seen=new Set()
 const pairs=Array.from({length:3},(_,i)=>[false,true].map((aided,j)=>{
  const rows=makeTrial(i,j)
  assert.equal(rows.filter(same).length,i+1)
  for(const r of rows)seen.add(r[0])
  return {aided,ms:2000+i,...grade(rows,new Set(rows.filter(same).map(r=>r[0])))}
 }))
 assert.equal(seen.size,36)
 for(const r of summary(pairs))assert.deepEqual([r.hits,r.ms,r.misses,r.falsePositives],[6,6003,0,0])
 assert.throws(()=>makeTrial(3,0))
})

import capture from './src/priorityRecord.json' with {type:'json'}
test('recorded Fabric run matches every product, the input digest and the published scenario',()=>{
 assert.deepEqual(capture.events,history)
 assert.deepEqual(capture.snapshot.rows,rankNext(batches,capture.events))
 assert.equal(createHash('sha256').update(JSON.stringify([1,batches.map(b=>b[3]),history])).digest('hex'),capture.snapshot.key)
})

import {restoreStudy} from './src/studyLogic.js'
test('display IDs do not reveal answers, and saved pairs must pass rescoring',()=>{
 const pairs=[0,1,2].map(n=>[0,1].map(j=>{
  const rows=makeTrial(n,j,()=>0)
  const expected=rows.filter(same).map(r=>r[0])
  assert.ok(expected.includes(rows[5][0]))
  assert.equal(rows[0][0],6*(2*n+j)+1)
  return {aided:Boolean((n+j)%2),ms:2000,expected,answers:expected,hits:n+1,misses:0,falsePositives:0}
 }))
 const value={pairs,first:false}
 assert.deepEqual(restoreStudy(JSON.stringify(value)),value)
 assert.equal(restoreStudy('wrong'),null)
 pairs[0][0].ms=999
 assert.equal(restoreStudy(JSON.stringify(value)),null)
 pairs[0][0].ms=1200
 pairs[0][0].hits=0
 assert.equal(restoreStudy(JSON.stringify(value)),null)
})
