import test from 'node:test'
import assert from 'node:assert/strict'
import {teamId,snapshot,overlay} from './src/team.js'
import {register,respond,statusOf} from './src/proposals.js'
import {sampleSwaps,sampleMonth} from './src/swapSample.js'
import {swapAnalysis} from './src/swaps.js'
const local=register(new Map(),swapAnalysis(sampleSwaps(),sampleMonth).advice,sampleMonth)
const [id]=local.keys()

test('share only the selected snapshot, excluding local keys, sales and customers',async()=>{
  const digest=await teamId(id)
  assert.match(digest,/^[a-f0-9]{64}$/)
  assert.equal(digest,await teamId(id))
  assert.notEqual(digest,await teamId(id+'other'))
  assert.ok(id.includes('B88'))
  const e=structuredClone(respond(local,id,'keep').get(id))
  e.customer='Customer'
  e.products[0].extra='Customer'
  e.events[0].by='Customer'
  const item=snapshot(e,digest)
  assert.doesNotMatch(JSON.stringify(item),/B88|Customer|みどり食堂|C01|山の家|S203/)
  assert.equal(item.events[0].status,'keep')
  assert.equal(item.products.length,2)
})
test('remote answers affect matching notices without replacing device history',async()=>{
  const key=await teamId(id)
  const row=snapshot(respond(local,id,'done').get(id),key)
  const view=overlay(local,new Map([[key,id]]),[row])
  assert.equal(view.size,1)
  assert.equal(view.get(id).sharedId,key)
  assert.equal(statusOf(view.get(id)),'done')
  assert.equal(statusOf(local.get(id)),'open')
  const inbox=overlay(new Map(),new Map(),[row])
  assert.equal(statusOf(inbox.get(key)),'done')
  assert.equal(inbox.get(key).action,local.get(id).action)
})
