import React,{useEffect,useMemo,useState} from 'react'
import {Publish,useSharedEntries} from './team.jsx'
import {outcomes,statusOf,register,respond} from './proposals.js'

const demoKey='stocklens-shelf-example-v1'
const format=new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
function stamp(at){return <time dateTime={at}>{format.format(new Date(at))}</time>}

export function useSampleHistory(){
  const [temporary,warn]=useState(false)
  const [log,set]=useState(()=>{
    try{return new Map(JSON.parse(localStorage.getItem(demoKey)))}catch{return new Map()}
  })
  function save(next){
    try{localStorage.setItem(demoKey,JSON.stringify([...next]))}catch{warn(true)}
    set(next)
    return true
  }
  return {log,save,temporary,sample:true}
}

export function useProposals(history,advice,month){
  const {log,save}=history
  const entries=useMemo(()=>register(log,advice,month),[log,advice,month])
  const [message,show]=useState('')
  // Include months opened from older books. Normal imports already register the latest month.
  useEffect(()=>{
    if(entries!==log)void save(entries)
  },[entries,month])
  useEffect(()=>show(''),[month])
  const team=history.team
  const merged=useSharedEntries(entries,team)
  const blocked=!!(team?.busy||team?.error||(team?.board&&merged===entries))
  async function answer(id,status){
    if(blocked)return
    const sharedId=merged.get(id)?.sharedId
    if(sharedId){
      show('')
      const ok=await team.request({id:sharedId,status})
      if(ok)show('チームに回答を記録しました。')
      return
    }
    const next=respond(entries,id,status)
    if(next===entries)return
    const saved=await save(next)
    show(saved?(status==='open'?'未対応に戻しました。':outcomes[status]+'として記録しました。'):'回答を保存できませんでした。画面上部の案内を確認してください。')
  }
  const active=useMemo(()=>new Set(advice.map(x=>x.proposalId)),[advice])
  return {...history,entries:merged,answer,active,month,message,blocked}
}

export function AnswerButtons({answer,id,disabled}){
  return <div className="proposalActions">
    <button type="button" disabled={disabled} onClick={()=>answer(id,'keep')}>今のままでよい</button>
    <button type="button" disabled={disabled} onClick={()=>answer(id,'done')}>改善済み</button>
  </div>
}

export function ProposalList({book}){
  const {entries,active,answer,month,temporary,sample,message,team,inbox}=book
  const disabled=book.blocked||team?.busy||!!team?.error
  const [filter,choose]=useState('all'),[query,search]=useState(''),[limit,more]=useState(15)
  const norm=v=>v.normalize('NFKC').toLowerCase().trim()
  const sorted=useMemo(()=>[...entries.values()].reverse().sort((a,b)=>
    (b.events.at(-1)?.at||b.at).localeCompare(a.events.at(-1)?.at||a.at)),[entries])
  const list=sorted.filter(e=>!query||norm([e.month,e.site,...e.products.flatMap(p=>[p.name,p.sku,p.shelf])].join(' ')).includes(norm(query)))
  const rows=list.filter(e=>filter==='all'||statusOf(e)===filter)
  return <section className="swapBox proposalList" aria-label="提案事項一覧">
    <div className="swapHead"><h3>提案事項一覧</h3><b>全期間・全営業所</b></div>
    <p>「今のままでよい」は「改善必要なし」として記録します。回答後も原票の確認は続けられます。新しい取り違えの確認や棚番の変更で再び条件を満たすと、別の提案が表示されます。</p>
    <small>{inbox?(sample?'見本は再読み込みでリセットされます。':'共有中の提案と回答を表示しています。'):team?.board?'「端末のみ」の提案は個別に共有できます。共有済みの履歴を優先して表示します。':temporary?'今回のみ保存。再読み込みで消えます。':sample?'見本の履歴はこのブラウザだけに保存します。':'この会社の履歴をこのブラウザに保存します。'} 棚番や伝票は変更しません。</small>
    <input type="search" aria-label="提案を検索" placeholder="営業所・品番・商品名・棚番・提案対象月で検索" value={query} onChange={e=>{search(e.target.value);more(15)}}/>
    <div className="proposalFilters">{Object.entries({all:'すべて',...outcomes}).map(([key,title])=>
      <button key={key} type="button" aria-pressed={filter===key} onClick={()=>{choose(key);more(15)}}>{title} {key==='all'?list.length:list.filter(e=>statusOf(e)===key).length}</button>)}</div>
    {message&&<p role="status">{message}</p>}
    {!rows.length&&<p>{entries.size?'この条件に合う提案はありません。':'棚の配置を見直す提案はまだありません。'}</p>}
    {rows.slice(0,limit).map(e=>{
      const status=statusOf(e)
      return <div key={e.id} className="proposalItem">
        <div className="swapHead"><strong>{e.site}　棚の配置見直し</strong><span className={'proposalState '+status}>{outcomes[status]}</span></div>
        {e.by?<small className="teamBy">共有者　{e.by}　{stamp(e.sharedAt)}</small>:team?.board&&<small>端末のみ</small>}
        <div className="proposalProducts">{e.products.map(p=><div key={p.sku}><b>{p.shelf}</b> {p.name} <small>{p.sku}</small></div>)}</div>
        <p>{e.month}の棚卸しで{e.relation==='same'?'同じ棚番':'隣り合う棚番'}。取り違え確認 {e.count}件（直近 {e.last}）。</p>
        <p>{e.action}</p>
        <ol className="proposalEvents">
          <li>{stamp(e.at)}<strong>置き場所を離すことを提案</strong></li>
          {e.events.map(({at,status,by},i)=><li key={i}>{stamp(at)}{by&&<span>{by}</span>}<strong>{status==='open'?'未対応に戻す':status==='keep'?'今のままでよい（改善必要なし）':'改善済み'}</strong></li>)}
        </ol>
        {!inbox&&!active.has(e.id)&&<small>{month} の表示条件では対象外です。過去の提案として残しています。</small>}
        {status==='open'?<AnswerButtons disabled={disabled} answer={answer} id={e.id}/>:<button type="button" disabled={disabled} onClick={()=>answer(e.id,'open')}>未対応に戻す</button>}
        {team?.board&&!e.sharedId&&<Publish entry={e} team={team}/>}
      </div>
    })}
    {rows.length>limit&&<button type="button" onClick={()=>more(limit+15)}>さらに表示（残り{rows.length-limit}件）</button>}
  </section>
}
