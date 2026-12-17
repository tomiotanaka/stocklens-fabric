// Replay the browser's actual ranking code over each checked balance stream.
import {readFileSync,writeFileSync} from 'node:fs'
import {ready,offices} from '../src/data.js'
import {rankAt,scoreTrial,choose} from '../src/forecast.js'
import {rules,replay} from '../src/adaptive.js'
import assert from 'node:assert/strict'
await ready
const rep=Number(process.env.STOCKLENS_REP||0)
assert([0,1,2].includes(rep))
const file=name=>new URL('../'+(rep?'artifacts/rep'+rep+'/':'')+'artifacts/variants/'+name,import.meta.url)
const metadata=JSON.parse(readFileSync(file('meta.json')))
const results=[]
for(const meta of metadata){
 const load=(name,Type)=>new Type(Uint8Array.from(readFileSync(file(meta.key+'.'+name))).buffer)
 const ids=load('ids',Uint16Array),qty=load('qty',Int8Array),counts=load('counts',Uint16Array)
 const offsets=[0]
 for(const n of counts)offsets.push(offsets.at(-1)+n)
 assert.equal(offsets.length,6001)
 assert.equal(offsets.at(-1),meta.balances)
 assert.equal(ids.length,qty.length)
 assert.equal(ids.length,meta.balances)
 function visit(t,b,fn){
  const j=t*100+b
  for(let i=offsets[j];i<offsets[j+1];i++)fn(ids[i],b,qty[i])
 }
 const sites=offices.map((_,b)=>{
  const history=Array.from({length:24},(_,j)=>scoreTrial(36+j,b,visit))
  const fixed=choose(history.slice(0,12))
  const {months,next}=replay(history)
  const list=rankAt(59,b,visit).choices[next.mode].map(p=>p.i)
  assert.equal(new Set(list).size,30)
  return {fixed,next:next.mode,list,months:months.map(({mode})=>mode),
    scores:history.map(t=>rules.map(k=>t[k].hits))}
 })
 results.push({...meta,sites})
 console.log(meta.key,'monthly',sites.reduce((n,s)=>n+s.months.reduce((v,k,j)=>v+s.scores[12+j][rules.indexOf(k)],0),0))
}
writeFileSync(file('pending.json'),JSON.stringify(results))
