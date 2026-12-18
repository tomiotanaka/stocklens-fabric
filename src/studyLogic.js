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
 return rows
}
export function summary(pairs){
 if(!pairs.length)return []
 return [false,true].map(aided=>{
  const set=pairs.map(pair=>pair.find(r=>r.aided===aided))
  const sum=k=>set.reduce((s,v)=>s+v[k],0)
  return {aided,ms:sum('ms'),misses:sum('misses'),falsePositives:sum('falsePositives'),hits:sum('hits')}
 })
}
