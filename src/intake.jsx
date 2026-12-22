import React,{useDeferredValue,useMemo,useState,useRef} from 'react'
import {ArrowRight,CheckCircle2,AlertCircle,Package,ReceiptText,Table2,Download,ClipboardPaste} from 'lucide-react'
import {emptyData,kinds,methods} from './importModel'
import {analysisStatus,exampleFor,inspectPaste,kindsGuide} from './intake.js'
import {exampleWorkbook} from './exampleWorkbook'
import './intake.css'

const icons={inventory:Table2,ledger:ReceiptText,catalog:Package}
const methodsList=[['signed','差異数量'],['stock','実棚数と帳簿数'],['split','過剰数と不足数']]
const tips={
  inventory:'類似商品を探すには商品名を追加。メーカー・ブランド・カテゴリー・規格・ロケーション・入数も利用できます。月と営業所が全行同じなら後から指定できます。列名や順番は違っても構いません。',
  ledger:'売上・仕入・返品・移動に対応。移動のときだけ移動先が必須です。ケース入数・ボール入数には各1箱に入るバラ数を指定します。出荷日と得意先名は任意です。売上は任意で得意先コードを加えると普段の数量と比べられます。過去に取り違えが確定した行だけ「取違確認商品コード」に実際に出した品番を入れます。',
  catalog:'商品コードに加えて、商品名・単価・入数・分類などのうち1列以上が必要です。棚卸しと伝票より先に取り込みます。'
}
function download(role,method){
  const url=URL.createObjectURL(new Blob([exampleWorkbook(role,method)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const a=document.createElement('a')
  a.href=url
  a.download='StockLens_見本_'+kindsGuide[role][0]+(role==='inventory'?'_'+methodsList.find(x=>x[0]===method)[1]:'')+'.xlsx'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
export function Intake({data,profiles,open,busy,adding,commit,children}){
  const [choice,select]=useState(''),[method,setMethod]=useState('')
  const [text,edit]=useState(''),[sample,practice]=useState(false)
  const current=useDeferredValue(text)
  const area=useRef()
  const [confirmed,verify]=useState(false)
  const preview=useMemo(()=>current.trim()?inspectPaste(current,sample?emptyData():data,profiles,choice,sample,method):null,[current,data,profiles,choice,sample,method])
  const role=choice||preview?.role||'inventory'
  const shown=role==='inventory'&&['stock','split'].includes(preview?.method)?preview.method:method||'signed'
  const {rows,notes,text:example}=exampleFor(role,shown)
  function change(r,m){
    verify(false);select(r);setMethod(m)
    if(sample)edit(exampleFor(r,m).text)
  }
  function fill(){
    verify(false);practice(true);edit(example)
    area.current.focus()
  }
  const blocked=role==='catalog'&&(data.inventory.size||data.ledger.size)
  const quick=preview?.quick&&current===text&&!adding&&!(sample&&data.source==='local')
  const signed=preview?.method==='signed'&&!sample
  return <div className="ig">
    <h2>取り込む帳票を選ぶ</h2>
    <div className="igRoles">{Object.entries(kindsGuide).map(([r,[title,tag,note]])=>{
      const Icon=icons[r]
      return <button key={r} type="button" aria-label={title+'データを選択'} aria-pressed={role===r} onClick={()=>change(r,'')}>
        <Icon size={20}/><b>{title}</b><small>{tag}</small><span>{note}</span>
      </button>})}</div>
    {role==='inventory'&&<div className="igMethods">{methodsList.map(([key,label])=><button type="button" key={key} aria-pressed={shown===key} disabled={!!text&&!sample} onClick={()=>change('inventory',key)}>{label}</button>)}</div>}
    <div className="igHead"><b>{kinds[role]}の記入例</b><span>架空データ</span></div>
    <div className="igTable"><table><thead><tr>{rows[0].map((v,i)=><th key={v}>{v}<small data-note={notes[i]}>{notes[i]}</small></th>)}</tr></thead>
       <tbody>{rows.slice(1).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>
    <p>{tips[role]} {role==='inventory'&&shown==='signed'&&'見本は不足がマイナスです。逆の帳票は次の画面で変更できます。'}</p>
    {!!blocked&&<p className="igWarn">取り込み済みの明細があります。商品マスターの後付けはできません。</p>}
    <div className="igTools">
      <button className="secondary" onClick={()=>download(role,shown)}><Download size={16}/>見本Excelをダウンロード</button>
      <button className="secondary" disabled={!!text&&!sample} onClick={fill}><ClipboardPaste size={16}/>見本を貼り付ける</button>
    </div>
    <p>Excel見本の2行は自社の明細に置き換えてください。</p>
    <div className="igHead"><b>見出し行を含めて貼り付ける</b>
      {text&&<button className="link" onClick={()=>{verify(false);edit('');practice(false);select('');setMethod('')}}>入力を消す</button>}
    </div>
    <textarea ref={area} aria-label="表を貼り付け" rows={4} readOnly={sample}
      placeholder={'Excelの表をここに貼り付けると、列と値を確認します。\n'+rows[0].join('　')}
      value={text} onChange={e=>{verify(false);edit(e.target.value)}}/>
    {sample&&<p className="igInfo">練習用の見本です。自社の履歴には保存しません。自社の表に替えるには「入力を消す」を押します。</p>}
    {preview&&text.trim()&&<div className="igChecks" role="status">
      {current!==text?'確認中…':<>
        {preview.role&&<b>{kinds[preview.role]}　{preview.index+1}行目を見出しとして確認{preview.count?'・明細'+preview.count+'行':''}</b>}
        <div>{preview.checks?.map(({field,name})=><span key={field} className={name?'igOk':'igMissing'}>{name?<CheckCircle2 size={15}/>:<AlertCircle size={15}/>}{field}{name?name===field?'':'（'+name+'）':' 未指定'}</span>)}</div>
        {preview.error&&<p className="igWarn">{preview.error}</p>}
        {!!preview.missing&&<p className="igWarn">単価・差異金額がない明細が{preview.missing}行あります。該当月の金額集計はできません。数量の分析は可能です。</p>}
        {preview.role==='inventory'&&!preview.error&&<p>{methods[preview.method]}で確認しました。設定を変更するときは「列を確認」を押してください。</p>}
      </>}
    </div>}
    {quick&&<div className="igFast">
      {signed&&<label className="imCheck"><input type="checkbox" checked={confirmed} onChange={e=>verify(e.target.checked)}/>不足はマイナス、単位は個で合っています</label>}
      <button className="primary" disabled={busy||(signed&&!confirmed)} onClick={()=>commit(preview.quick.next,preview.quick.batch,false)}>分析を開始する <ArrowRight size={16}/></button>
    </div>}
    {sample&&data.source==='local'?<p>自社の帳票とは混ぜずに確認しました。<a href="#monthly" target="_blank" rel="noopener">別画面で見本を分析する</a></p>:
      <div className="igTools"><button className={quick?"secondary":"primary"} disabled={busy||adding||current!==text||!text.trim()||text.length>500000} onClick={()=>open(sample?'練習用の見本':'貼り付け',()=>{if(!preview?.book)throw Error(preview?.error||'明細を確認してください');return {...preview.book,hint:choice,hintMethod:method}})}>列を確認 <ArrowRight size={16}/></button>
        <span>列の変更や共通値の入力は次の画面でできます。</span></div>}
    {children}
  </div>
}
export function Availability({data,month,site,r,summary,view,example}){
  const statuses=analysisStatus(data,month,site,r,summary)
  return <section className="panel ig"><h2>今のデータで使える分析</h2>
    <div className="igAccess">{statuses.map(([id,title,ok,reason])=>
      <button key={id} className={ok?'':'igUnavailable'} disabled={example&&!ok} onClick={()=>view(ok?id:'upload')}>
        <b>{title}</b><span>{ok?<CheckCircle2 size={15}/>:<AlertCircle size={15}/>}{ok?'利用可能':'要追加'}</span>
        <small>{reason}</small><ArrowRight size={16}/>
      </button>)}</div><p>{example?'見本の分析です。':'「要追加」を押すと帳票の取込画面が開きます。'}全社TOP30と営業所別分析は全営業所が対象です。</p>
  </section>
}
