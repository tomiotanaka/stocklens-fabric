import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {ready,offices,latest} from '../src/data.js'
import {outlook,tally} from '../src/forecast.js'
await ready
const path=new URL('../artifacts/dashboard/snapshot.json',import.meta.url)
if(existsSync(path)){
 const actual=JSON.parse(readFileSync(path)),fixture=JSON.parse(readFileSync(new URL('../src/packed.json',import.meta.url)))
 for(const key in fixture)assert(JSON.stringify(fixture[key])===JSON.stringify(actual[key]),key)
 console.log('Fabric and bundled fixture match')
}
const result=tally(offices.map((_,b)=>outlook(latest,b)))
console.log(result)
for(const b of [-1,0,2]){const {chosen,next,hits,base,amount,prior}=outlook(latest,b);console.log({b,chosen,next,hits,base,amount,prior})}
for(const k of ['long','weighted','base']){
 const sites=offices.map((_,b)=>outlook(latest,b)).filter(v=>v.chosen===k)
 console.log(k,'sites',sites.length,'train vs long',sites.reduce((s,v)=>s+v.methods[k].train-v.methods.long.train,0),
  'test vs long',sites.reduce((s,v)=>s+v.hits-v.methods.long.hits,0))
}
