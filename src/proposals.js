// Store only a snapshot of the proposed action and the facts used to describe it.
// Neither a decision nor a reversal changes the shelf master or the original sale.
export const outcomes={open:'未対応',done:'改善済み',keep:'改善必要なし'}
export const action='現場でも近ければ、保管条件の合う別の棚に片方を移し、棚札と登録棚番をそろえてください。移動が難しい場合は、仕切りや商品名を大きくした棚札で区別します。'
export function register(log,advice,month,at=new Date().toISOString()){
  let next=log
  for(const item of advice){
    const {proposalId:id,site,a,b,relation,count,last}=item
    if(next.has(id))continue
    if(next===log)next=new Map(log)
    const products=[a,b].map(({sku,name,shelf})=>({sku,name,shelf}))
    next.set(id,{id,site,products,relation,count,last,month,at,action,events:[]})
  }
  return next
}
export const statusOf=entry=>entry?.events.at(-1)?.status??'open'
export const pending=(log,item)=>statusOf(log?.get(item.proposalId))==='open'
export function respond(log,id,status,at=new Date().toISOString()){
  const entry=log.get(id)
  if(!entry||!Object.hasOwn(outcomes,status)||status===statusOf(entry))return log
  return new Map(log).set(id,{...entry,events:[...entry.events,{status,at}]})
}
