import React,{useState,useMemo,useRef,useEffect} from 'react'
import {server} from './data'
import {overlay,teamId,snapshot} from './team.js'
import {ProposalList} from './proposalLog.jsx'
import {sampleMonth,sampleSwaps} from './swapSample.js'
import {swapAnalysis} from './swaps.js'
import {register,respond} from './proposals.js'

export function useTeam(){
  const [group,change]=useState(''),[board,set]=useState(null),[error,warn]=useState('')
  const [busy,wait]=useState(false),running=useRef(false)
  async function request(event){
    if(!server||running.current||!group)return false
    running.current=true;wait(true)
    try{
      const body=event?{group,revision:board.revision,...event}:{group}
      const r=await fetch('/api/proposals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(40000)})
      if(!r.ok){
        if([401,403].includes(r.status))set(null)
        warn((await r.text()).slice(0,180)||'共有に失敗しました。最新の一覧を確認してください。')
        return false
      }
      const data=await r.json()
      if(board&&board.actor!==data.actor){
        set(null);warn('担当が変わりました。再度共有一覧を開いてください。');return false
      }
      set({...data,readAt:new Date().toLocaleTimeString('ja-JP')});warn('');return true
    }catch{warn('共有結果を確認できません。通信を確認して再取得してください。');return false}
    finally{running.current=false;wait(false)}
  }
  useEffect(()=>{
    if(!board||error)return
    const refresh=()=>{if(!document.hidden)void request()}
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[board,error])
  async function close(){
    if(!server||running.current)return
    running.current=true;wait(true)
    try{
      const r=await fetch('/api/delta-disconnect',{method:'POST'})
      if(!r.ok)throw Error()
      warn('');set(null);change('')
    }catch{warn('切断できませんでした。接続を確認してください。')}
    finally{running.current=false;wait(false)}
  }
  return {group,change,board,error,busy,request,close}
}

export function useSharedEntries(entries,team){
  const [mapping,set]=useState(null)
  const connected=!!team?.board
  useEffect(()=>{
    if(!connected){set(null);return}
    let current=true
    Promise.all([...entries.keys()].map(async id=>[await teamId(id),id])).then(pairs=>{
      if(current)set({entries,keys:new Map(pairs)})
    })
    return ()=>{current=false}
  },[entries,connected])
  return useMemo(()=>connected&&mapping?.entries===entries?overlay(entries,mapping.keys,team.board.rows):entries,
    [mapping,entries,team?.board])
}

export function TeamBar({team}){
  if(!server)return null
  const {board,group,change,busy,error,request,close}=team
  return <section className="swapBox teamBar" aria-label="Fabric 共有">
    <div className="swapHead"><strong>Fabric で提案を共有</strong><b>{board?'接続中 ・ '+board.rows.length+'件':'未接続'}</b></div>
    {board?<><p>保存先　{board.location}<br/>共有コード <b>{group}</b>　あなたは {board.actor}　取得 {board.readAt}</p>
      <small>共有中の回答は OneLake に記録します。表示中は毎分更新します。接続を切ると端末内の履歴に戻ります。</small>
      <div className="teamControls"><button disabled={busy} onClick={()=>request()}>最新の一覧を取得</button>
        <button disabled={busy} onClick={close}>OneLake を切断</button></div></>:
      <><p>各自の Microsoft アカウントで接続し、チームで決めた同じ共有コードを入力してください。開くだけでは端末のデータを送りません。</p>
        <div className="teamControls">
          <form method="post" action="/connect-delta" target="_blank" rel="noopener"><button disabled={busy}>OneLake に接続</button></form>
          <label>共有コード<input value={group} onChange={e=>change(e.target.value.toLowerCase())} maxLength={40} disabled={busy} placeholder="例　warehouse-01" autoComplete="off"/></label>
          <button disabled={busy||!/^[-a-z0-9_]{3,40}$/.test(group)} onClick={()=>request()}>共有一覧を開く</button>
        </div><small>半角英数字・ハイフン・下線で3〜40文字。コードは一覧を区別する名前です。アクセスは会社専用の Lakehouse の権限で管理してください。</small></>}
    {busy&&<p role="status">OneLake と通信中…</p>}
    {error&&<p role="alert">{error}</p>}
    {!board&&error&&<button disabled={busy} onClick={close}>接続を解除して端末だけで使う</button>}
  </section>
}

export function Publish({entry,team}){
  const [ask,toggle]=useState(false)
  const [sending,wait]=useState(false)
  const revision=useRef('')
  async function send(){
    wait(true)
    try{
      const id=await teamId(entry.id)
      await team.request({entry:snapshot(entry,id),revision:revision.current})
    }finally{wait(false);toggle(false)}
  }
  if(!ask)return <button disabled={team.busy||!!team.error} onClick={()=>{revision.current=team.board.revision;toggle(true)}}>この提案を共有</button>
  return <div className="teamConfirm">
    <p>{team.board.location} の共有先「{team.group}」を利用できる社員に、この提案の営業所・商品・棚番・対象月・確認件数・日時・回答履歴と共有者の識別番号を送ります。得意先名と伝票番号は送りません。共有後は一覧から削除できません。</p>
    <button disabled={team.busy||sending||!!team.error} onClick={send}>1件を OneLake に保存</button>
    <button disabled={sending} onClick={()=>toggle(false)}>やめる</button>
  </div>
}

function Inbox(){
  const team=useTeam()
  const entries=useMemo(()=>overlay(new Map(),new Map(),team.board?.rows??[]),[team.board])
  const answer=(id,status)=>team.request({id,status})
  return <><TeamBar team={team}/>
    {team.board&&<ProposalList book={{entries,team,answer,inbox:true}}/>}</>
}

function practice(){
  const advice=swapAnalysis(sampleSwaps(),sampleMonth).advice
  const log=register(new Map(),advice,sampleMonth)
  for(const entry of log.values())Object.assign(entry,{by:'倉庫担当',sharedAt:entry.at,sharedId:entry.id})
  return log
}
function Practice(){
  const [log,set]=useState(practice),[actor,select]=useState('営業担当')
  function answer(id,status){
    const next=respond(log,id,status)
    if(next!==log){next.get(id).events.at(-1).by=actor;set(next)}
  }
  return <>
    <section className="swapBox teamBar">
      <strong>架空の見本 ・ この画面だけで体験</strong>
      <p>倉庫担当が共有したコロッケの棚を確認しましょう。営業担当で回答したら、倉庫担当に切り替えて履歴を確認できます。</p>
      <div className="proposalFilters">{['営業担当','倉庫担当'].map(who=><button aria-pressed={actor===who} key={who} onClick={()=>select(who)}>{who}</button>)}
        <button onClick={()=>{set(practice());select('営業担当')}}>最初から試す</button></div>
      <small>現在は{actor}の画面です。実際の端末間共有には社内の接続版と OneLake の権限が必要です。公開デモは外部送信しません。</small>
    </section>
    <ProposalList book={{entries:log,answer,inbox:true,sample:true}}/>
    <a href="https://github.com/tomiotanaka/stocklens-fabric/blob/main/docs/IMPORT.md#提案事項一覧と回答履歴">社内の接続版で共有する手順 →</a>
  </>
}

export function TeamPage(){
  return <main className="slTrial">
    <a href="#">← StockLens に戻る</a>
    <div className="slCaption">STOCKLENS　/　棚の配置見直し</div>
    <h1>チームの提案事項</h1>
    {server?<Inbox/>:<Practice/>}
  </main>
}
