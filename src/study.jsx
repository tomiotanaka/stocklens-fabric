import React,{useEffect,useRef,useState} from 'react'
import {grade,same,trialSummary} from './cycleLogic'
import {makeTrial,summary,restoreStudy,studyCsv,studyGroup} from './studyLogic'
import './cycle.css'

const seconds=ms=>(ms/1000).toFixed(2)
function download(pairs,manual){
 const csv=studyCsv(pairs,manual)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
 a.download='stocklens-study.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
const studyKey='stocklens.paired.v2'
function load(){
 try{return restoreStudy(localStorage.getItem(studyKey))}catch{return null}
}
function Rates({totals}){
 return <>{totals.map(t=><p key={String(t.aided)}>{t.aided?'一致表示':'目視'}　発見 {t.hits} / {t.hits+t.misses}枚（{(100*t.hits/(t.hits+t.misses)).toFixed(1)}%） ／ 見逃し {t.misses}枚 ／ 誤選択 {t.falsePositives}枚</p>)}</>
}
function Group(){
 const [group,set]=useState(null),[error,warn]=useState('')
 const run=useRef(0)
 async function open(e){
  const files=[...e.target.files],id=++run.current
  e.target.value='';set(null);warn('')
  try{
   if(!files.length||files.length>50||files.some(f=>f.size>8192))throw Error('比較CSVを1〜50件、各8 KB以内で選んでください。')
   const totals=studyGroup(await Promise.all(files.map(f=>f.text())))
   if(id===run.current)set(totals)
  }catch(e){if(id===run.current)warn(e.message)}
 }
 return <details className="studyMetrics"><summary>複数回の比較CSVをまとめる</summary>
 <p>本人申告で保存した3組分のCSVをまとめて選びます。1ファイルを1回とし、同じ人が複数回取り組む場合もあります。氏名は集めず、この画面を閉じると集計は消えます。</p>
 <input type="file" multiple accept=".csv" aria-label="本人申告の比較CSV" onChange={open}/>
 {error&&<p role="alert">{error}</p>}
 {group&&<div aria-live="polite"><b>本人申告 {group.n}回分 ／ 各方式 {group.n*18}枚</b>
 <p>1回の合計時間差の中央値（目視 − 一致表示） {seconds(group.median)}秒</p>
 <Rates totals={group.totals}/>
 <button className="link" onClick={()=>set(null)}>集計を閉じる</button></div>}
 </details>
}
export function Study(){
 const [manual,attest]=useState(false)
 const [saved]=useState(load)
 const [safe,setSafe]=useState(!!saved)
 const [confirm,ask]=useState(false)
 const [pairs,store]=useState(saved?.pairs||[]),[half,keep]=useState(null),[trial,show]=useState(null),[notice,say]=useState('')
 const [picked,pick]=useState(new Set()),[first,chooseFirst]=useState(()=>saved?.first??(Math.random()<.5))
 const startAt=useRef(null)
 const index=pairs.length
 const aided=first!==Boolean((index+Number(!!half))%2)
 const totals=summary(pairs)
 function cancel(){
  show(null);keep(null);startAt.current=null;say('中断した組は集計に含めません。もう一度開始してください。')
 }
 useEffect(()=>{
  if(!trial)return
  function changed(){if(document.hidden)cancel()}
  document.addEventListener('visibilitychange',changed)
  return ()=>document.removeEventListener('visibilitychange',changed)
 },[trial])
 function start(){
  const rows=makeTrial(index,Number(!!half))
  say('');pick(new Set());show({rows,aided});startAt.current=performance.now()
 }
 function finish(){
  if(!trial||startAt.current===null)return
  const ms=Math.round(performance.now()-startAt.current)
  startAt.current=null
  if(ms<1000){cancel();say('1秒未満のためこの組を除外しました。落ち着いて次の組を開始してください。');return}
  const x={aided,ms,...grade(trial.rows,picked),answers:[...picked],expected:trial.rows.filter(same).map(r=>r[0])}
  show(null)
  if(half){
   const next=[...pairs,[half,x]]
   store(next);keep(null)
   try{
    const value=JSON.stringify({pairs:next,first})
    localStorage.setItem(studyKey,value)
    setSafe(localStorage.getItem(studyKey)===value)
   }catch{setSafe(false)}
  }else keep(x)
 }
 return <section className="panel cyStudy slTrial">
 <h2>目視と一致表示を比べる</h2>
 {index<3&&<p>6枚ずつ2回で1組。全部で3組です。出庫と入庫の<strong>両方</strong>で、左右の数字が同じ伝票をすべて選んでください。正解は複数の場合があります。</p>}
 {!trial&&index===0&&!half&&<p className="cyResult">例　出庫 −12 ／ −12、入庫 12 ／ 12 なら選びます。入庫が 12 ／ 13 なら選びません。</p>}
 {index<3&&<><h3>{index+1}組目　{half?2:1} / 2　{aided?'一致表示あり':'目視のみ'}</h3>
 {trial?<><div className="cyOptions">{trial.rows.map(r=><label key={r[0]}>
 <input type="checkbox" checked={picked.has(r[0])} onChange={()=>{const s=new Set(picked);if(!s.delete(r[0]))s.add(r[0]);pick(s)}}/>
 <strong>№{r[0]}</strong><span>出庫 {r[5]} ／ {r[6]}</span><span>入庫 {r[7]} ／ {r[8]}</span>
 {aided&&<b>{same(r)?'両端一致':'不一致'}</b>}</label>)}</div>
 <button className="primary" onClick={finish}>選択を確定</button></>:<button className="primary" onClick={start}>{half?'後半を開始':'点検を開始'}</button>}
 {(trial||half)&&<button className="link" onClick={cancel}>この組を中止</button>}</>}
 <p role="status">{notice}</p>
 {!trial&&!half&&index>0&&<><h3>{index}組の結果　各方式 {index*6}枚</h3>
 {totals.map(t=><p key={String(t.aided)}>{t.aided?'一致表示あり':'目視のみ'}　合計 {seconds(t.ms)}秒 ／ 見逃し {t.misses}枚 ／ 誤選択 {t.falsePositives}枚</p>)}
 <p>組ごとの時間差の中央値（目視 − 一致表示）　{seconds(trialSummary(pairs))}秒</p>
 <p className="cyResult">{safe?'このブラウザに完了した組を保存しました。再度開いても結果を確認できます。':'端末に保存できません。閉じる前にCSVを保存してください。'}</p>
 {index===3&&<details><summary>各組の秒数と採点を見る</summary>{pairs.map((pair,i)=><div className="slStat" key={i}><b>{i+1}組目</b>{pair.map(t=><p key={String(t.aided)}>{t.aided?'一致表示':'目視'}　{seconds(t.ms)}秒 ／ 見逃し {t.misses}枚 ／ 誤選択 {t.falsePositives}枚</p>)}</div>)}</details>}
 {index===3&&<div className="studyMetrics">
 <h3>18枚ずつの点検結果</h3>
 <Rates totals={totals}/>
 <p>合計時間の差（目視 − 一致表示） {seconds(totals[0].ms-totals[1].ms)}秒。正なら一致表示の方が短く、負なら長くなりました。見逃しと誤選択も一緒に比べてください。</p>
 <label><input type="checkbox" checked={manual} onChange={e=>attest(e.target.checked)}/> 3組すべて自分で操作しました（本人申告）</label>
 <p>{manual?'本人申告の比較CSVとして保存します。':'自動テストや練習はチェックせずに保存します。練習の結果は複数回の集計に含めません。'}</p>
 </div>}
 <button className="primary" onClick={()=>download(pairs,manual)}>比較CSVを保存</button>
 {!confirm?<button className="link" onClick={()=>ask(true)}>記録を消してやり直す</button>:<div><p>保存した組をすべて消します。必要なら先にCSVを保存してください。</p><button className="link" onClick={()=>ask(false)}>残す</button>
 <button className="link" onClick={()=>{
  try{localStorage.removeItem(studyKey)}catch{if(safe){say('保存した記録を削除できませんでした。');return}}
  attest(false);store([]);chooseFirst(!first);setSafe(false);ask(false);say('')
 }}>削除して最初から</button></div>}</>}
 <p>架空の伝票を毎回作り、組ごとに方式の順番を交替します。開始から確定までを測ります。画面が非表示になった組と1秒未満の組は除外します。個人名は不要です。結果は送信されません。組の途中で画面を閉じた場合は、その組の前半から再開します。共有端末では終了後に記録を消してください。</p>
 {!trial&&!half&&<Group/>}
 </section>
}
