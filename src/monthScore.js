import {same} from './cycleLogic.js'
import {rankNext} from './priorityLogic.js'

// Freeze both lists before inspecting the next month. Never use today's mutable board.
export function freezeOrder(months,record){
 const ranked=rankNext(months,record.events)
 if(record.snapshot.asOf!==months.at(-1)[0]||JSON.stringify(record.snapshot.rows)!==JSON.stringify(ranked))
  throw Error('保存した順位と検算結果が異なります。')
 return [rankNext(months,[]),ranked].map(rows=>rows.map(row=>row[0]))
}
export function scoreMonth(order,month,control,k){
 if(!Number.isInteger(k)||k<1||k>30||month[0]!==61||control.length!==48)throw Error('対象月または点検枠が違います。')
 const truth=month[1].filter(same)
 return order.map(list=>{
  const ids=list.slice(0,k)
  const checked=month[1].filter(r=>ids.includes(r[4]))
  const matches=checked.filter(same)
  const past=control.map(counts=>ids.reduce((sum,sku)=>sum+(counts[sku]||0),0))
  return {ids,checked:checked.length,matches,missed:truth.length-matches.length,
   history:past.reduce((a,b)=>a+b,0),past}
 })
}
