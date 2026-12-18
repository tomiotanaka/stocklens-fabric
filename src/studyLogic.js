// Balanced pairs of fictional transfer documents. Different values on each trial.
export function makeTrial(n,turn,random=Math.random){
 if(!Number.isInteger(n)||n<0||n>=3||![0,1].includes(turn))throw Error('Invalid trial')
 const correct=1+n
 const rows=Array.from({length:6},(_,i)=>{
  const id=6*(2*n+turn)+i+1
  const q=10+Math.floor(random()*78)
  const change=q===87?-1:1
  const dx=i>=correct&&(i-correct)%2===0?change:0
  const dy=i>=correct&&!dx?change:0
  return [id,3,0,1,1,-q,-q+dx,q,q+dy]
 })
 for(let i=5;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[rows[i],rows[j]]=[rows[j],rows[i]]
 }
 // Assign display numbers after shuffling so the number cannot reveal the answer.
 return rows.map((row,i)=>[6*(2*n+turn)+i+1,...row.slice(1)])
}
export function summary(pairs){
 if(!pairs.length)return []
 return [false,true].map(aided=>{
  const set=pairs.map(pair=>pair.find(r=>r.aided===aided))
  const sum=k=>set.reduce((s,v)=>s+v[k],0)
  return {aided,ms:sum('ms'),misses:sum('misses'),falsePositives:sum('falsePositives'),hits:sum('hits')}
 })
}

export function restoreStudy(value){
 try{
  const {pairs,first}=JSON.parse(value)
  if(typeof first!=='boolean'||!Array.isArray(pairs)||!pairs.length||pairs.length>3)return null
  const valid=pairs.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&pair.every((row,j)=>{
   const start=6*(i*2+j)+1
   const validIds=ids=>Array.isArray(ids)&&ids.length<=6&&new Set(ids).size===ids.length&&ids.every(n=>Number.isInteger(n)&&n>=start&&n<start+6)
   if(!validIds(row.answers)||!validIds(row.expected)||row.expected.length!==i+1)return false
   const hits=row.answers.filter(x=>row.expected.includes(x)).length
   return row.aided===(first!==Boolean((i+j)%2))&&Number.isSafeInteger(row.ms)&&row.ms>=1000&&
    row.hits===hits&&row.misses===row.expected.length-hits&&row.falsePositives===row.answers.length-hits
  }))
  return valid?{pairs,first}:null
 }catch{return null}
}
