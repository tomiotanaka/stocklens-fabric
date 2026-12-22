import React,{useMemo,useState} from 'react'
import {ProposalList,AnswerButtons,useProposals,useSampleHistory} from './proposalLog.jsx'
import {pending,action} from './proposals.js'
import {server} from './data'
import {displayQty,reconcile} from './reconcile.js'
import {rankDocuments} from './docPriority.js'
import {Signals} from './signals.jsx'
import {sampleSwaps,sampleMonth} from './swapSample.js'
import {swapInput,verifySwaps,checkShelf} from './swaps.js'
import template from '../fabric/StockLens-swaps.dax?raw'
import './swaps.css'

function Product({p,tag}){
  return <div className={p.left<0?'swapShort':'swapOver'}>
    <small>{tag}　{p.sku}</small>
    <strong>{p.name||'商品名なし'}</strong>
    <span>{p.left>0?'+':'−'}{displayQty(Math.abs(p.left),p.unit)}{p.isPk?'pk':p.unit}</span>
    <small>{[p.maker,p.brand,p.category,p.spec,p.shelf&&'棚 '+p.shelf].filter(Boolean).join(' ／ ')}</small>
  </div>
}
const checks={
  unknown:'移動先の棚番を入力してください。',
  unchanged:'今の棚番と同じです。',
  same:'もう一方の商品と同じ棚番です。別の棚を検討してください。',
  adjacent:'移動後も棚番が隣り合います。もう少し離れた棚を検討してください。',
  occupied:'この棚番には、同じ営業所の今月の明細に別の商品があります。現場で空きを確認してください。',
  check:'棚番上は隣り合いません。現場で距離・空き・保管条件を確認してください。'
}
function ShelfAdvice({item,occupied,answer,shared,disabled}){
  const {site,a,b,relation,count,current,last}=item
  const [moving,move]=useState(a.sku),[target,change]=useState('')
  const label=p=>(p.name||p.sku)+'（'+p.shelf+'）'
  const result=checkShelf(item,moving,target,occupied)
  return <section className="shelfAdvice">
    <div className="swapHead"><strong>再発防止　置き場所を離しましょう</strong><b>{site}　取違確認 {count}件</b></div>
    <p>{label(a)} と {label(b)} は{relation==='same'?'同じ棚番です。':'棚番が隣り合っています。'}{current?'今月の確認は'+current+'件です。':'直近の確認は'+last+'です。今月の差異は原票で確認してください。'}</p>
    <p>{action}</p>
    <details>
      <summary>移動先の棚番を試す</summary>
      <div className="shelfFields">
        <label>移動する商品<select value={moving} onChange={e=>{move(e.target.value);change('')}}>{[a,b].map(p=><option key={p.sku} value={p.sku}>{p.sku}　{p.name}</option>)}</select></label>
        <label>候補の棚番<input value={target} onChange={e=>change(e.target.value)} placeholder="移動先を仮入力" autoComplete="off" maxLength={120}/></label>
      </div>
      <div role="status" className="shelfResult">{checks[result]}</div>
      <small>試算だけで登録は変わりません。実際に移動したら、次の棚卸し表に新しいロケーションを入れて再確認します。</small>
    </details>
    {shared&&<b>チーム共有済み</b>}
    <AnswerButtons disabled={disabled} id={item.proposalId} answer={answer}/>
    <small>回答すると提案を閉じます。「今のままでよい」は「改善必要なし」として一覧に残ります。</small>
  </section>
}

export function SwapPanel({analysis,site='',onOpen,book,openLog}){
  const [expanded,toggle]=useState(false)
  const [term,find]=useState(''),[limit,show]=useState(4)
  const norm=s=>s.normalize('NFKC').toLowerCase()
  const all=analysis.pairs.filter(x=>!site||x.b.site===site)
  const list=term?all.filter(({a,b,sale})=>norm([a.sku,b.sku,a.name,b.name,b.site,sale?.id,sale?.customer,sale?.customerName,a.shelf,b.shelf].join(' ')).includes(norm(term))):all
  const [adviceLimit,expand]=useState(2)
  const related=new Set(list.map(pair=>pair.shelfNotice?.id))
  const advice=analysis.advice.filter(x=>pending(book.entries,x)&&(!site||x.site===site)&&(!term||related.has(x.id)||
    norm([x.a.sku,x.b.sku,x.a.name,x.b.name,x.site,x.a.shelf,x.b.shelf].join(' ')).includes(norm(term))))
  let rank=0
  return <section className="swapBox">
    <div className="swapHead"><h3>商品の取り違え候補</h3><b>{list.length}組</b></div>
    <p>同じ月・営業所で、余った商品を計上し、不足した商品を出荷した可能性を調べます。既知の未計上分を引いた後の数量です。</p>
    {analysis.limited&&<p role="alert">比較上限に達したため一部のみ表示しています。月・営業所で分けて取り込んでください。</p>}
    <div className="proposalLink">
      <button type="button" {...(!openLog?{'aria-expanded':expanded}:{})} onClick={openLog||(()=>toggle(!expanded))}>{expanded?'一覧を閉じる':'提案事項一覧'}（{book.entries.size}件）</button>
      {book.message&&<span role="status">{book.message}</span>}
    </div>
    {book.sample&&<a href="#proposals">{server?'チームの提案事項を開く →':'チームでの回答と共有を体験する →'}</a>}
    {book.team?.board&&<p>Fabric 共有中 ・ {book.team.group}　共有済みの提案への回答はチームに届きます。</p>}
    {book.team?.error&&<p role="alert">{book.team.error}「提案事項一覧」を確認してください。</p>}
    {expanded&&<ProposalList book={book}/>}
    {(all.length>0||analysis.advice.length>0)&&<input type="search" aria-label="取り違え候補を検索" value={term} placeholder="品番・商品名・棚・代表伝票で検索" onChange={e=>{find(e.target.value);show(4)}}/>}
    {advice.slice(0,adviceLimit).map(item=><ShelfAdvice item={item} answer={book.answer} shared={!!book.entries.get(item.proposalId)?.sharedId} disabled={book.blocked} key={item.proposalId} occupied={analysis.occupied}/>)}
    {advice.length>adviceLimit&&<button type="button" onClick={()=>expand(adviceLimit+5)}>ほかの配置見直しを表示（残り{advice.length-adviceLimit}組）</button>}
    {list.slice(0,limit).map(({a,b,score,reasons,sale,label,f1,f2,flags,shelfNotice},i)=>{
      if(!i||list[i-1].score!==score)rank=i+1
      return <article key={JSON.stringify([b.site,b.sku,a.sku])}>
        <div className="swapHead"><b>{rank}位　{b.site}</b><span>根拠 {score}点　{label==='バラ'?'同じ数量':b.left/f2+label+'ずつ'}</span></div>
        <div className="swapProducts"><Product p={b} tag="過剰・計上の候補"/><Product p={a} tag="不足・出荷の候補"/></div>
        {label!=='バラ'&&<p>1{label}あたり {b.sku} は{f2}{b.isPk?'pk':'個'}、{a.sku} は{f1}{a.isPk?'pk':'個'}です。</p>}
        <div className="swapWhy">{reasons.map(v=><span key={v}>{v}</span>)}</div>
        {flags[6]===1&&!shelfNotice&&<p className="shelfCheck">棚番が近い組です。取り違えの記録がないため、まず原票を確認してください。</p>}
        {sale?<div className="swapDoc"><b>代表伝票　{sale.id}</b>　{sale.shipped||sale.month+'（日付なし）'}　{[sale.customerName,sale.customer].filter(Boolean).join(' ／ ')||'得意先未指定'}
        {onOpen&&<button type="button" onClick={()=>onOpen(sale.id)}>伝票を確認</button>}</div>:
          <p>同じ売上数量の伝票は未特定です。出庫記録と棚の数え方を確認してください。</p>}
      </article>
    })}
    {!list.length&&!advice.length&&<p>{term?'一致する候補がありません。':'条件に合う組はありません。商品名や分類を含む棚卸し表、売上の入数・履歴を確認してください。'}</p>}
    {list.length>limit&&<button onClick={()=>show(limit+10)}>次の10組を表示</button>}
    <details><summary>何を根拠に並べたか</summary>
      <p>不足と過剰が同数、または整数のケース数・ボール数で同じ組を比較します。単位の違う商品は比べません。商品名の共通部分、分類とメーカーなどの組み合わせ、過去の確定記録、購入傾向のいずれかを必要とします。</p>
      <p>表記ゆれや規格を整理して名前が同じなら6点、一部が似ていれば3点。メーカー、ブランド、カテゴリー、規格、棚の近さは各2点。品番の近さ、ケース入数、ボール入数は各1点です。棚は同じか、同一の接頭部で末尾の番号が隣接する場合に限ります。</p>
      <p>配置の提案は、今月または直前12か月に同じ営業所で確認した両方向の取り違えが対象です。今月の棚番が同じか隣接し、今月の確認または差異がある場合に表示します。棚番は物理的な距離の目安です。</p>
      <p>同一営業所の直前12か月で、同方向の取違確認があれば7点。得意先の不足品の購入件数が「過剰品の件数＋1」の3倍以上なら6点。実績と計上が一致した正の売上だけを数えます。取違確認済みの行は購入傾向から除きます。候補を確定履歴に自動登録することはありません。</p>
      <p>「取違確認商品コード」は過去に原票で確認できた売上の行にだけ入れます。同点は同順位で、組ごとに最上位の代表伝票を1枚表示します。各伝票の詳細は「伝票照合」で確認できます。点数は確率を表しません。同じ差異を説明する仮説は合算しないでください。</p>
    </details>
    {!onOpen?null:<a href="#swaps" target="_blank" rel="noopener">架空のコロッケの例で試す ↗</a>}
  </section>
}

function dax(pairs){
  const raw='{'+swapInput(pairs).map(row=>'{'+row.join(',')+'}').join(',')+'}'
  return template.split('/*ROWS*/')[0]+raw+template.split('/*END*/')[1]
}
function download(pairs,page){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([dax(pairs)],{type:'text/plain'}))
  a.download='StockLens-swaps-'+(page+1)+'.dax'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
export function SwapCheck({analysis}){
  const [page,setPage]=useState(0),[text,edit]=useState(''),[message,tell]=useState(''),[busy,wait]=useState(false)
  const count=analysis.pairs.length
  if(!count)return null
  const pairs=analysis.pairs.slice(page*500,page*500+500)
  async function check(direct){
    tell('');wait(true)
    try{
      let rows
      if(direct && server){
        const r=await fetch('/api/swap-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(swapInput(pairs))})
        if(!r.ok)throw Error(r.status===401?'Microsoft に接続してから再度お試しください。':r.status===422?await r.text():'照合できませんでした。接続を確認してください。')
        rows=await r.json()
      }else{
        const lines=text.trim().split(/\r?\n/).map(t=>t.split(/[\t,]/).map(v=>v.trim()))
        if(lines[0].map(v=>v.replace(/[\[\]]/g,'')).join(',')==='k,balanced,docHit,points')lines.shift()
        if(lines.some(row=>row.some(v=>!/^\d+$/.test(v))))throw Error('4列を見出し付きか数値のみで貼り付けてください。')
        rows=lines.map(row=>row.map(Number))
      }
      verifySwaps(pairs,rows)
      tell((direct?'Power BI から取得':'貼り付け結果')+'　'+pairs.length+'組の数量・伝票・根拠点が一致しました。')
    }catch(e){tell(e.message)}finally{wait(false)}
  }
  return <section className="swapBox swapFabric">
    <h3>取り違え候補を Fabric で検算</h3>
    <p>対象はこの月の全営業所、{count}組です。1組につき代表伝票を最大1枚使います。</p>
    <p>商品名や得意先の照合はブラウザ内で行います。Power BI では番号・数量・入数・判定フラグから、過不足、代表伝票の数量一致と根拠点を再計算します。数量も業務情報です。許可された環境でのみ実行してください。</p>
    {analysis.limited&&<p>比較上限内の候補のみです。</p>}
    {count>500&&<select disabled={busy} aria-label="照合する組" value={page} onChange={e=>{setPage(+e.target.value);tell('');edit('')}}>{Array.from({length:Math.ceil(count/500)},(_,i)=><option key={i} value={i}>{i*500+1}〜{Math.min((i+1)*500,count)}位の行</option>)}</select>}
    {server&&<div><form method="post" action="/connect" target="_blank" rel="noopener"><button type="submit">Microsoft に接続</button></form><button disabled={busy} onClick={()=>check(true)}>数値を送って{pairs.length}組を照合</button></div>}
    <button type="button" onClick={()=>download(pairs,page)}>{pairs.length}組の検算用DAXを保存</button>
    <details><summary>Power BI の結果を貼り付ける</summary>
      <p>許可されたモデルの DAX クエリビューで保存したファイルを実行し、同じ画面に結果4列を貼り付けてください。</p>
      <textarea rows={4} aria-label="取り違えの結果4列" value={text} onChange={e=>{edit(e.target.value);tell('')}}/>
      <button disabled={!text||busy} onClick={()=>check(false)}>4列を照合</button>
    </details>
    <p role="status">{busy?'照合しています…':message}</p>
  </section>
}

export function SwapDemo(){
  const [mode,set]=useState(0)
  const {items,swaps}=useMemo(()=>{
    const d=sampleSwaps(mode)
    return rankDocuments(d,sampleMonth,reconcile(d,sampleMonth,'',true))
  },[mode])
  const history=useSampleHistory()
  const book=useProposals(history,swaps.advice,sampleMonth)
  return <main className="slTrial">
    <a href="#signals">← ケース・ボールの取り違え</a>
    <div className="slCaption">STOCKLENS　/　架空の出荷例</div>
    <h1>牛肉と野菜、どちらを出した？</h1>
    <p>9月、福岡で牛肉コロッケが10pk不足。野菜コロッケを10pk計上した伝票は2枚あります。過去の履歴や余った数を変えて、確認する順番を比べてください。</p>
    <div className="slSwitch">{['履歴あり','履歴なし','過剰を9pkに変更','棚を離した場合'].map((v,i)=><button key={i} aria-pressed={mode===i} onClick={()=>set(i)}>{v}</button>)}</div>
    <p className="slSummary">{['みどり食堂は過去12件すべて牛肉。9月15日の S203 を先に確認します。','野菜が10pk余り。得意先の履歴を外すと、2枚は同順位になります。','過不足が1pkずれ、コロッケは候補から外れます。唐揚げは1ケースずつの差です。','野菜を F-02 から F-08 に変更した仮定です。配置の提案は消えますが、伝票の確認は引き続き必要です。'][mode]}</p>
    <SwapPanel key={'pairs'+mode} analysis={swaps} book={book}/>
    <Signals log={book.entries} key={'docs'+mode} sample items={items.filter(i=>i.swap)}/>
    <SwapCheck key={'check'+mode} analysis={swaps}/>
    <a href="#import">自社データを取り込む →</a>
  </main>
}
