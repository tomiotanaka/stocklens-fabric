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

const columns='組,順序,方式,経過ミリ秒,発見,見逃し,誤選択,選択番号,正解番号,計測区分'
export function studyCsv(pairs,manual=false){
 const mode=manual&&pairs.length===3?'本人申告':'練習'
 const rows=pairs.flatMap((pair,i)=>pair.map((r,j)=>[i+1,j+1,r.aided?'一致表示':'目視',r.ms,r.hits,r.misses,r.falsePositives,r.answers.join('|'),r.expected.join('|'),mode].join(',')))
 return [columns,...rows].join('\r\n')
}
export function readStudy(text){
 const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/)
 const invalid=()=>{throw Error('3組を終えた本人申告の比較CSVだけを選んでください。')}
 if(lines.shift()!==columns||lines.length!==6)invalid()
 const pairs=[[],[],[]]
 const ids=s=>s?s.split('|').map(Number):[]
 for(const [i,line] of lines.entries()){
  const values=line.split(',')
  const [n,j,type,ms,hits,misses,fp,answers,expected,tag]=values
  if(values.length!==10||tag!=='本人申告'||!['目視','一致表示'].includes(type)||n!==String(1+(i>>1))||j!==String(1+i%2)||
     ![ms,hits,misses,fp].every(x=>/^\d+$/.test(x))||Number(ms)>86400000||
     ![answers,expected].every(x=>!x||/^\d+(\|\d+)*$/.test(x)))invalid()
  pairs[i>>1].push({aided:type==='一致表示',ms:+ms,hits:+hits,misses:+misses,falsePositives:+fp,answers:ids(answers),expected:ids(expected)})
 }
 if(!restoreStudy(JSON.stringify({pairs,first:pairs[0][0].aided})))invalid()
 return pairs
}
export function studyGroup(texts){
 if(!texts.length||texts.length>50)throw Error('1〜50回分を選んでください。')
 const all=texts.map(readStudy)
 const keys=all.map(p=>JSON.stringify(p.flat().map(r=>[r.ms,r.aided,[...r.answers].sort(),[...r.expected].sort()])))
 if(new Set(keys).size!==keys.length)throw Error('同じ結果が重複しています。再選択してください。')
 const results=all.map(summary)
 const diffs=results.map(([a,b])=>a.ms-b.ms).sort((a,b)=>a-b)
 const mid=Math.floor(diffs.length/2)
 return {n:all.length,median:(diffs[mid]+diffs[Math.floor((diffs.length-1)/2)])/2,totals:summary(all.flat())}
}
