import {cards} from './cycleLogic.js'

export function rankNext(batches,events){
 const products=new Map()
 const recent=cards(batches.slice(-3),events)
 for(const {row,stage} of recent){
  const sku=row[4]
  const item=products.get(sku)||[sku,0,0,0,0,0]
  item[1]++
  const weight=stage==='対策待ち'?3:stage==='再確認'?2:stage==='翌月待ち'?1:0
  if(weight)item[6-weight]++
  item[2]=Math.max(item[2],weight)
  products.set(sku,item)
 }
 const base=[...products.values()].sort((a,b)=>b[1]-a[1]||a[0]-b[0])
 base.forEach((item,i)=>item.push(i+1))
 const first=base.filter(x=>x[2]).sort((a,b)=>b[2]-a[2]||b[3]-a[3]||b[4]-a[4]||b[5]-a[5]||a[6]-b[6]).slice(0,3)
 return first.concat(base.filter(x=>!first.includes(x)))
}

export function outcomes(batches,events){
 const groups=new Map()
 for(const {mark,next} of cards(batches,events)){
  if(!mark?.[4])continue
  const key=mark[3]+':'+mark[4]
  const row=groups.get(key)||[mark[3],mark[4],0,0,0]
  row[!next?4:next[1]||next[2]?2:3]++
  groups.set(key,row)
 }
 return [...groups.values()]
}
