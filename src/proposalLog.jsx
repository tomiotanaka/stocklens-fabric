import React,{useEffect,useMemo,useState} from 'react'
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
  async function answer(id,status){
    const next=respond(entries,id,status)
    if(next===entries)return
    const saved=await save(next)
    show(saved?(status==='open'?'未対応に戻しました。':outcomes[status]+'として記録しました。'):'回答を保存できませんでした。画面上部の案内を確認してください。')
  }
  const active=useMemo(()=>new Set(advice.map(x=>x.proposalId)),[advice])
  return {...history,entries,answer,active,month,message}
}

export function AnswerButtons({answer,id}){
  return <div className="proposalActions">
    <button type="button" onClick={()=>answer(id,'keep')}>今のままでよい</button>
    <button type="button" onClick={()=>answer(id,'done')}>改善済み</button>
  </div>
}

export function ProposalList({book}){
  const {entries,active,answer,month,temporary,sample,message}=book
  const [filter,choose]=useState('all'),[query,search]=useState(''),[limit,more]=useState(15)
  const norm=v=>v.normalize('NFKC').toLowerCase().trim()
  const sorted=useMemo(()=>[...entries.values()].reverse().sort((a,b)=>
    (b.events.at(-1)?.at||b.at).localeCompare(a.events.at(-1)?.at||a.at)),[entries])
  const list=sorted.filter(e=>!query||norm([e.month,e.site,...e.products.flatMap(p=>[p.name,p.sku,p.shelf])].join(' ')).includes(norm(query)))
  const rows=list.filter(e=>filter==='all'||statusOf(e)===filter)
  return <section className="swapBox proposalList" aria-label="提案事項一覧">
    <div className="swapHead"><h3>提案事項一覧</h3><b>全期間・全営業所</b></div>
    <p>「今のままでよい」は「改善必要なし」として記録します。回答後も原票の確認は続けられます。新しい取り違えの確認や棚番の変更で再び条件を満たすと、別の提案が届きます。</p>
    <small>{temporary?'今回のみ保存。再読み込みで消えます。':sample?'見本の履歴はこのブラウザだけに保存します。':'この会社の履歴をこのブラウザに保存します。'} 棚番や伝票は変更しません。</small>
    <input type="search" aria-label="提案を検索" placeholder="営業所・品番・商品名・棚番・提案対象月で検索" value={query} onChange={e=>{search(e.target.value);more(15)}}/>
    <div className="proposalFilters">{Object.entries({all:'すべて',...outcomes}).map(([key,title])=>
      <button key={key} type="button" aria-pressed={filter===key} onClick={()=>{choose(key);more(15)}}>{title} {key==='all'?list.length:list.filter(e=>statusOf(e)===key).length}</button>)}</div>
    {message&&<p role="status">{message}</p>}
    {!rows.length&&<p>{entries.size?'この条件に合う提案はありません。':'棚の配置を見直す提案はまだありません。'}</p>}
    {rows.slice(0,limit).map(e=>{
      const status=statusOf(e)
      return <div key={e.id} className="proposalItem">
        <div className="swapHead"><strong>{e.site}　棚の配置見直し</strong><span className={'proposalState '+status}>{outcomes[status]}</span></div>
        <div className="proposalProducts">{e.products.map(p=><div key={p.sku}><b>{p.shelf}</b> {p.name} <small>{p.sku}</small></div>)}</div>
        <p>{e.month}の棚卸しで{e.relation==='same'?'同じ棚番':'隣り合う棚番'}。取り違え確認 {e.count}件（直近 {e.last}）。</p>
        <p>{e.action}</p>
        <ol className="proposalEvents">
          <li>{stamp(e.at)}<strong>置き場所を離すことを提案</strong></li>
          {e.events.map(({at,status},i)=><li key={i}>{stamp(at)}<strong>{status==='open'?'未対応に戻す':status==='keep'?'今のままでよい（改善必要なし）':'改善済み'}</strong></li>)}
        </ol>
        {!active.has(e.id)&&<small>{month} の表示条件では対象外です。過去の提案として残しています。</small>}
        {status==='open'?<AnswerButtons answer={answer} id={e.id}/>:<button type="button" onClick={()=>answer(e.id,'open')}>未対応に戻す</button>}
      </div>
    })}
    {rows.length>limit&&<button type="button" onClick={()=>more(limit+15)}>さらに表示（残り{rows.length-limit}件）</button>}
  </section>
}
