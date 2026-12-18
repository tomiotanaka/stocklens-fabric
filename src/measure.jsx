import React,{useState} from 'react'
import {exercise,grade,docId,same,trialSummary} from './cycleLogic'
import demo from './cycleRecord.json'
const sets=exercise(demo)
const key='sl:cycle:measure:v1'
function history(){
 try{
  const x=JSON.parse(localStorage.getItem(key)||'[]')
  if(Array.isArray(x)&&x.every(p=>Array.isArray(p)&&p.length===2&&p[0].aided!==p[1].aided&&p.every(r=>typeof r.aided==='boolean'&&[r.ms,r.misses,r.falsePositives,r.hits,r.set].every(Number.isInteger))))return x
 }catch{}
 return []
}
function exportCSV(runs){
 const text=['組,方式,問題,経過ミリ秒,発見,見逃し,誤選択',...runs.flatMap((pair,i)=>pair.map(r=>[i+1,r.aided?'一致表示あり':'目視',r.set+1,r.ms,r.hits,r.misses,r.falsePositives].join(',')))].join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}))
 a.download='stocklens-timing.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
export function Measure(){
 const [runs,save]=useState(history),[step,setStep]=useState(null),[picked,choose]=useState(new Set()),[first,keep]=useState(null),[notice,say]=useState('')
 const median=trialSummary(runs)
 function start(){
  const turn=first?1:0
  const aided=Boolean((runs.length+turn)%2),index=(Math.floor(runs.length/2)+turn)%2
  const rows=[...sets[index]]
  for(let i=rows.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[rows[i],rows[j]]=[rows[j],rows[i]]
  }
  choose(new Set());say('');setStep({rows,aided,index,t0:performance.now()})
 }
 function finish(){
  const answer={aided:step.aided,set:step.index,ms:Math.round(performance.now()-step.t0),...grade(step.rows,picked)}
  setStep(null)
  if(!first){keep(answer);return}
  const next=[...runs,[first,answer]]
  try{localStorage.setItem(key,JSON.stringify(next))}catch{say('保存できないため、この画面でのみ表示します。')}
  save(next);keep(null)
 }
 return <section className="panel cyStudy">
 <h2>点検の時間と見逃しを測る</h2>
 <p>6枚ずつ、別々の架空伝票で2回。出庫・入庫の両方で「未計上合計」と「棚卸」が一致し、合計が0でない伝票をすべて選びます。順番は組ごとに交替します。</p>
 {step?<><h3>{first?'2':'1'} / 2　{step.aided?'一致表示あり':'目視のみ'}　計測中</h3>
 <div className="cyOptions">{step.rows.map(r=><label key={r[0]}><input type="checkbox" checked={picked.has(r[0])} onChange={()=>{const next=new Set(picked);if(!next.delete(r[0]))next.add(r[0]);choose(next)}}/>
 <strong>{docId(r)}</strong><span>出庫 {r[5]} ／ {r[6]}</span><span>入庫 {r[7]} ／ {r[8]}</span>{step.aided&&<b>{same(r)?'両端一致':'不一致'}</b>}</label>)}</div>
 <button className="primary" onClick={finish}>選択を確定</button></>:<button className="primary" onClick={start}>{first?'2回目を開始':'計測を開始'}</button>}
 {(step||first)&&<button className="link" onClick={()=>{setStep(null);keep(null)}}>この組を中止</button>}
 <p role="status">{notice}</p>
 {runs.length>0&&<><h3>直近の結果</h3>{runs.at(-1).map(r=><p key={String(r.aided)}>{r.aided?'一致表示あり':'目視のみ'}　{(r.ms/1000).toFixed(2)}秒 · 見逃し {r.misses}枚 · 誤選択 {r.falsePositives}枚</p>)}
 <b>全{runs.length}組の時間差の中央値　{(Math.abs(median)/1000).toFixed(2)}秒 {median>0?'短縮':median<0?'増加':'差なし'}</b>
 <button className="link" onClick={()=>exportCSV(runs)}>測定CSVを保存</button></>}
 <p>開始から確定までの経過時間です。中断時間や慣れも含みます。一致を拾う練習で、原因を特定する時間や実務での削減効果は測れません。結果はこのブラウザだけに保存します。</p></section>
}
