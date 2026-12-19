import {MonthCompare} from './monthCompare'
import {Priority,PriorityStory} from './priority'
import {Rebuild} from './rebuild'
import {Study} from './study'
import React,{useState,useRef,useEffect,useMemo} from 'react'
import {ClipboardCheck,RefreshCw} from 'lucide-react'
import {catalog,offices,label,server} from './data'
import recordedMonths from './cycleRecord.json'
import october from './octoberRecord.json'
import {cards,record,teams,causes,remedies,same,docId} from './cycleLogic'
import {Measure} from './measure'
import './cycle.css'

const key='sl:cycle:practice:v1'
function practice(){
 try{
  const value=JSON.parse(localStorage.getItem(key)||'[]')
  if(Array.isArray(value)&&value.every(r=>Array.isArray(r)&&[5,6].includes(r.length)&&r.every(Number.isInteger)))return value
 }catch{}
 return []
}
function Work({card,busy,submit}){
 const {row:r,stage,mark:v,next}=card
 const [code,set]=useState(0)
 const values=!v?teams:!v[3]?causes:remedies
 const title=!v?'担当区分':!v[3]?'確認した原因':'実施した対策'
 const ready=v?.[4]>0
 return <section className="panel cyWork">
  <div className="cyRow"><span className="cyLabel">{docId(r)} · {label(card.m)}</span><b className="cyTag">{stage}</b></div>
  <h2>{catalog[r[4]].name}</h2>
  <p>{['売上','仕入','返品','拠点間移動'][r[1]]} · {same(r)?'数量一致。原票で原因を確認してください。':'数量だけでは説明できません。'}</p>
  <div className="cyNumbers"><b>拠点</b><b>未計上合計</b><b>棚卸</b><b>翌月</b>
  {[[r[2],r[5],r[6]],[r[3],r[7],r[8]]].filter(([b])=>b>=0).map(([b,q,n],i)=><React.Fragment key={b}><span>{offices[b]}</span><strong>{q}</strong><strong>{n}</strong><strong>{next?next[i+1]:'未着'}</strong></React.Fragment>)}</div>
  <ol className="cyTrail">{['担当に依頼','原因を確認','対策を実施','翌月照合'].map((name,i)=><li key={name} className={(i<3?v?.[i+2]:ready&&next)?'checked':''}>{name}</li>)}</ol>
  {v&&<p>担当　{teams[v[2]]}{v[3]>0&&' ／ '+causes[v[3]]}{ready&&' ／ '+remedies[v[4]]}</p>}
  {!ready?<div className="cyRow"><label>{title}<select aria-label={title} value={code} disabled={busy} onChange={e=>set(+e.target.value)}><option value={0}>選択してください</option>{values.slice(1).map((v,i)=><option value={i+1} key={v}>{v}</option>)}</select></label>
  <button className="primary" disabled={!code||busy} onClick={()=>submit(card,code)}>{!v?'確認を依頼':!v[3]?'原因を登録':'対策を記録'}</button></div>:
  <p className="cyResult">{!next?'翌月データが届くと自動で照合します。':stage==='再確認済み'?'翌月の差異も確認済みです。差異が解消したことを示す判定ではありません。':stage==='再確認'?'翌月も同じ商品に差異があります。担当の再確認一覧に残します。同じ原因かは原票を見て判断してください。':'翌月の同じ拠点・商品で集計上の数量差異は0でした。対策の効果とは断定できません。'}</p>}
  {stage==='再確認'&&<button className="primary" disabled={busy} onClick={()=>submit(card,1)}>翌月の再確認を記録</button>}
 </section>
}
const demo=[...recordedMonths,october.month]
export function Cycle(){
 const [local,stash]=useState(practice),[cloud,setCloud]=useState(null),[busy,lock]=useState(false),[msg,say]=useState('')
 const [team,filter]=useState(0),[pending,only]=useState(false),[wide,expand]=useState(false),[pick,select]=useState('58:70811')
 const [until,advance]=useState(()=>Math.max(58,...local.map(r=>r[0]+(r[5]?1:0)))),[tab,view]=useState(location.hash==='#rebuild'?'rebuild':location.hash==='#morning'?'morning':location.hash==='#priority'?'story':'tasks'),[auto,watch]=useState(false)
 const running=useRef(false)
 const batches=cloud?.batches||demo.filter(a=>a[0]<=until)
 const events=cloud?.events||local
 const all=useMemo(()=>cards(batches,events),[batches,events])
 const work=all.filter(c=>c.mark&&!['翌月差異なし','再確認済み'].includes(c.stage))
 const list=all.filter(c=>(!team||c.mark?.[2]===team)&&(!pending||work.includes(c))&&(wide||same(c.row)||c.mark))
    .sort((a,b)=>Number(b.stage==='再確認')-Number(a.stage==='再確認')||Number(!!b.mark)-Number(!!a.mark)||b.m-a.m||Math.abs(b.row[5])-Math.abs(a.row[5]))
 const card=list.find(c=>c.id===pick)||list[0]
 async function sync(event,quiet=false){
  if(!server||running.current)return
  running.current=true;lock(true)
  try{
   const r=await fetch('/api/cycle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event?{revision:cloud.revision,event}:{})})
   if(!r.ok){if(r.status===401)watch(false);say(await r.text());return}
   const val=await r.json()
   if(!Array.isArray(val.batches)||!val.batches.length||cloud?.batches.some(([m,,,hash],i)=>val.batches[i]?.[3]!==hash))throw Error()
   setCloud(val)
   if(!cloud){filter(0);only(false);select('')}
   if(!quiet||cloud?.revision!==val.revision)say(event?'OneLake に記録し、読み直しました。':'月次と担当履歴を同期しました。')
  }catch{say('同期に失敗しました。前の表示を維持しています。')}
  finally{running.current=false;lock(false)}
 }
 const latest=useRef(sync)
 latest.current=sync
 useEffect(()=>{
   if(!server||!auto||!cloud)return
   const run=()=>{if(!document.hidden)latest.current(null,true)}
   const id=setInterval(run,60000)
   document.addEventListener('visibilitychange',run)
   return()=>{clearInterval(id);document.removeEventListener('visibilitychange',run)}
 },[auto,!!cloud])
 useEffect(()=>{
   function change(e){if(e.key===key||e.key===null)stash(practice())}
   window.addEventListener('storage',change)
   return()=>window.removeEventListener('storage',change)
 },[])
 async function save(c,v){
  const next=record(events,c,v)
  if(server&&cloud)return sync(next.at(-1))
  try{
   if(JSON.stringify(practice())!==JSON.stringify(local)){stash(practice());say('別画面の変更を読み込みました。もう一度確認してください。');return}
   localStorage.setItem(key,JSON.stringify(next));stash(next);say('練習用の記録をこのブラウザに保存しました。')
  }catch{say('このブラウザに保存できません。')}
 }
 async function disconnect(){
  if(!server||running.current)return
  watch(false)
  try{
   const r=await fetch('/api/delta-disconnect',{method:'POST'})
   if(!r.ok)throw Error()
   setCloud(null);filter(0);only(false);select('58:70811');say('切断しました。練習用の記録に戻りました。')
  }catch{say('切断を確認できませんでした。')}
 }
 return <div className="cy">
  <section className="panel cyHeader">
   <div className="cyRow"><h2><ClipboardCheck size={21}/>棚卸しの差異を翌月まで追う</h2><span className="cyTag">{tab==='rebuild'||tab==='morning'||tab==='story'?'検証記録':cloud?'OneLake 共有':'端末内の練習'} · 架空データ</span></div>
   <p>{tab==='rebuild'?'初期集計から翌月の点検順まで、設定と結果を確認します。':tab==='morning'?'毎月選び直す6配分と、特定の5品を固定した試験を分けて比べます。':tab==='story'?'2026年12月18日の予約実行で取得した架空データです。操作はこの画面だけに反映されます。':'担当区分別の一覧に依頼を届けます。メール送信、外部への通知、帳簿の変更はありません。'}</p>
   <div className="cyButtons"><button aria-pressed={tab==='tasks'} onClick={()=>view('tasks')}>担当と再確認</button><button aria-pressed={tab==='morning'} onClick={()=>view('morning')}>朝の5品を比較</button><button aria-pressed={tab==='priority'} onClick={()=>view('priority')}>翌月の点検順</button><button aria-pressed={tab==='story'} onClick={()=>view('story')}>Fabricの検証例</button><button aria-pressed={tab==='measure'} onClick={()=>view('measure')}>時間と見逃しを測る</button><button aria-pressed={tab==='study'} onClick={()=>view('study')}>3組の比較テスト</button><button aria-pressed={tab==='rebuild'} onClick={()=>view('rebuild')}>設定と再現</button></div>
  </section>
  {tab==='priority'&&server&&cloud&&<div className="cyRow"><button disabled={busy} className="link" onClick={()=>sync()}>最新の順位を照合</button><p role="status">{msg}</p></div>}
 {tab==='rebuild'?<Rebuild/>:tab==='morning'?<MonthCompare cloud={cloud}/>:tab==='story'?<PriorityStory/>:tab==='priority'?<Priority {...{batches,events,cloud,all}} open={id=>{select(id);filter(0);only(false);view('tasks')}}/>:tab==='study'?<Study/>:tab==='measure'?<Measure/>:<>
  <section className="panel cySync">
   <div className="cyRow"><strong>{label(batches.at(-1)[0])}まで · Delta v{batches.length-1} · {all.length}枚</strong>
   {!cloud&&<div className="cyRow">
    {until<61&&<button className="link" onClick={()=>advance(until+1)}>{until===58?'8月分を反映':until===59?'9月分を反映':'10月分を反映'} →</button>}
    {until>58&&<button className="link" onClick={()=>{advance(58);select('58:70811')}}>7月までの表示に戻す</button>}
   </div>}</div>
   {!cloud&&<p>{until===58?'7月の片栗粉 T70811 で担当に依頼し、原因と対策を記録してから8月分を反映します。':until===59?'次に8月の片栗粉 T72012 でも担当・原因・対策を記録し、9月分を反映してみましょう。':until===61?'10月はパイプラインで追加した月です。「翌月の点検順」で11月の135品を確認できます。':'9月は検証用に作成した追加月です。T70811 と T72012 で、翌月の数量を比べてください。'}</p>}
   {server&&<div className="cyRow cyConnect">
    <form method="post" action="/connect-delta" target="_blank" rel="noopener"><button className="link" disabled={busy}>OneLake に接続</button></form>
    <button className="link" disabled={busy} onClick={()=>{watch(true);sync()}}><RefreshCw size={14}/>{busy?'同期中…':cloud?'再取得':'共有を開始'}</button>
    {cloud&&<label><input type="checkbox" checked={auto} onChange={e=>watch(e.target.checked)}/> 表示中は毎分更新</label>}
    <button className="link" disabled={busy} onClick={disconnect}>共有を切断</button></div>}
   {cloud&&<p>専用領域の架空案件を共有中。区分の切替は権限管理ではありません。取得・検査 {cloud.elapsedMs} ms。</p>}
   <p role="status">{msg}</p>
   <details><summary>月ごとの確認履歴</summary><p>この架空データでは、月内に該当する差異明細がない商品も0として集計します。</p>{batches.map(([m,rows,prev,hash],i)=><p key={m}>v{i} · {label(m)} · 未計上 {rows.length}枚 ／ 前月照合 {prev.length}枚 · <code>{hash.slice(0,12)}</code></p>)}</details>
  </section>
  <div className="cyGrid">
   <section className="panel cyInbox"><h3>担当一覧　{work.length}件が進行中</h3>
   <label>担当で絞り込む<select aria-label="担当で絞り込む" value={team} onChange={e=>filter(+e.target.value)}>{teams.map((t,i)=><option key={t} value={i}>{t}（{i?work.filter(c=>c.mark[2]===i).length:work.length}件進行中）</option>)}</select></label>
   <label><input type="checkbox" checked={pending} onChange={e=>only(e.target.checked)}/> 進行中のみ</label>
   <label><input type="checkbox" checked={wide} onChange={e=>expand(e.target.checked)}/> 数量不一致も含める</label>
   <label>案件を選択 · {list.length}件<select aria-label="案件を選択" value={card?.id||''} onChange={e=>select(e.target.value)}>{list.map(c=><option value={c.id} key={c.id}>{docId(c.row)} · {catalog[c.row[4]].name} · {c.stage}</option>)}</select></label>
   <div className="cyMini">{list.slice(0,6).map(c=><button key={c.id} aria-pressed={c.id===card?.id} onClick={()=>select(c.id)}>{docId(c.row)}<span>{c.stage}</span></button>)}</div>
   </section>
   {card?<Work key={card.id+':'+card.stage+':'+!!cloud} card={card} busy={busy} submit={save}/>:<section className="panel">該当する案件はありません。</section>}
  </div>
  {!cloud&&local.length>0&&<details><summary>練習をやり直す</summary><button className="link" onClick={()=>{localStorage.removeItem(key);stash([]);advance(58);filter(0);only(false);select('58:70811');say('端末内の練習を初期化しました。')}}>このブラウザの月次練習だけをクリア</button></details>}
  </>}
 </div>
}
