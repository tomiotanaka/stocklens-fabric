import {action} from './proposals.js'

// The local key contains invoice references. Only its one-way digest crosses the boundary.
export async function teamId(localId){
  const bytes=new TextEncoder().encode('stocklens:shelf:v1:'+localId)
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}
export function snapshot(entry,id){
  const {site,relation,month,last,at,count,products,events}=entry
  return {id,site,relation,month,last,at,count,
    products:products.map(({name,sku,shelf})=>({name:name||sku,sku,shelf})),
    events:events.map(({at,status})=>({at,status}))}
}
export function overlay(local,keys,rows){
  const result=new Map(local)
  for(const entry of rows){
    const id=keys.get(entry.id)??entry.id
    result.set(id,{...entry,action,sharedId:entry.id,id})
  }
  return result
}
