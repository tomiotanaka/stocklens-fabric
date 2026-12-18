import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {freezeOrder,scoreMonth} from './src/monthScore.js'
import {rankNext} from './src/priorityLogic.js'
import prior from './src/cycleRecord.json' with {type:'json'}
import recorded from './src/priorityRecord.json' with {type:'json'}
import next from './src/octoberRecord.json' with {type:'json'}
import control from './src/monthControl.json' with {type:'json'}

const lists=freezeOrder(prior,recorded)
test('October readback preserves the frozen September cohort, and yields November ranks',()=>{
 const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
 const full=[...prior,next.month]
 assert.equal(next.month[3],hash(next.month.slice(0,3)))
 assert.equal(next.snapshot.key,hash([1,full.map(m=>m[3]),recorded.events]))
 assert.equal(next.snapshot.rows.length,135)
 assert.deepEqual(rankNext(full,recorded.events),next.snapshot.rows)
 assert.throws(()=>freezeOrder(full,recorded))
 assert.throws(()=>freezeOrder(prior,{...recorded,events:[]}))
 assert.deepEqual(lists.map(l=>l.slice(0,5)),[[21,19,11,12,14],[1,21,19,11,12]])
})
test('count transfers once and keep historical controls separate',()=>{
 const compare=n=>scoreMonth(lists,next.month,control,n)
 assert.deepEqual(compare(5).map(x=>[x.checked,x.matches.length,x.missed,x.history]),[[19,1,2,44],[19,2,1,33]])
 assert.deepEqual(compare(30).map(x=>x.matches.length),[3,3])
 const wrong=structuredClone(next.month)
 wrong[1].find(r=>r[0]===1068409)[8]=0
 assert.deepEqual(scoreMonth(lists,wrong,control,5).map(x=>x.matches.length),[1,1])
 assert.throws(()=>compare(0))
 assert.throws(()=>scoreMonth(lists,prior[3],control,5))
})
