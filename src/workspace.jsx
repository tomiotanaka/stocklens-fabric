import React,{useState,useRef,useEffect} from 'react'
import {House,ChartNoAxesColumnIncreasing,Box,ListChecks,ClipboardCheck,Trophy,ScanSearch,ReceiptText,CloudCheck,FileUp,Menu,CalendarDays,FileText,ArrowRight,Database} from 'lucide-react'
import {loadBook,writeBook} from './workbook'
import './workspace.css'

export function Workspace({Importer}) {
  const sample=location.hash==='#monthly'
  const [seed,reset]=useState(null), [busy,wait]=useState(false), [error,warn]=useState('')
  const [status,setStatus]=useState(''), [names,list]=useState([])
  const serial=useRef(0), rev=useRef(), locked=useRef(false)
  async function open(name, blank=false, adding=false){
    if(locked.current)return
    locked.current=true;wait(true)
    try{
      const book=await loadBook(name,blank)
      if(!blank&&location.hash&&location.hash!=='#import')history.replaceState(null,'',location.pathname+location.search)
      rev.current=book.rev
      list(book.names)
      reset({...book,instance:++serial.current,monthly:blank&&!adding,adding})
      setStatus(book.data?'このブラウザの履歴を復元しました':'')
      warn('')
    }catch{
      if(!seed)reset({instance:++serial.current,disabled:true,monthly:blank,company:''})
      warn('履歴を開けません。ブラウザのサイトデータ設定を確認してください。')
    }finally{locked.current=false;wait(false)}
  }
  useEffect(()=>{
    open(undefined,sample)
    const leave=e=>{if(locked.current){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',leave)
    return ()=>window.removeEventListener('beforeunload',leave)
  },[])
  async function save(company,snapshot){
    if(locked.current)return false
    locked.current=true;wait(true);warn('')
    try{
      const saved=await writeBook(company,rev.current,snapshot)
      rev.current=saved.rev
      list(saved.names)
      setStatus(snapshot?'このブラウザに保存済み':'保存した履歴を削除しました')
      return true
    }catch(e){
      warn('変更を反映できませんでした。'+(e.message?.startsWith('別の画面')?e.message:'保存容量や設定を確認してください。以前の履歴はそのままです。'))
      return false
    }finally{locked.current=false;wait(false)}
  }
  if(!seed)return <p role="status">履歴を確認しています…</p>
  return <>
    {(error||busy)&&<div className="wbStatus" role={error?'alert':'status'}>{error||'履歴を更新しています…'}</div>}
    <div inert={busy} className="wbHost"><Importer key={seed.instance} {...{seed,save,names,status}} openCompany={open}/></div>
  </>
}
const nav=[
 ['home','ダッシュボード',House],['upload','データ取込',FileUp],['history','月別履歴',CalendarDays],
 ['branches','営業所別分析',ChartNoAxesColumnIncreasing],['products','商品別分析',Box],['items','差異明細',FileText],
 ['top','全社TOP30',Trophy],['similar','類似差異',ScanSearch],['docs','伝票照合',ReceiptText],
 ['proposals','提案事項一覧',ListChecks],
 ['next','翌月の点検候補',ClipboardCheck],['follow','月次フォロー',ClipboardCheck],['fabric','Fabric照合',CloudCheck]
]
export const alias=name=>name||'自社データ'
export function Frame({company,page,go,children,saved,status,names,openCompany,locked}){
  const [menu,toggle]=useState(false)
  function visit(key){toggle(false);go(key)}
  return <div className="app wbApp">
    {menu&&<button className="veil" aria-label="メニューを閉じる" onClick={()=>toggle(false)}/>}
    <nav className={menu?'open':''}>
      <button className="brand" disabled={locked} onClick={()=>visit('home')}>Stock<span>Lens</span></button>
      {nav.map(([id,label,Icon])=><button key={id} disabled={locked} aria-current={id===page?'page':undefined} onClick={()=>visit(id)}><Icon/>{label}</button>)}
      <div className="foot">取り込んだ帳票のみ</div>
    </nav>
    <main>
      <header><button className="mobileMenu" aria-label="メニュー" onClick={()=>toggle(true)}><Menu/></button>
        <h1>{nav.find(n=>n[0]===page)[1]}</h1>
        {page!=='upload'&&<button className="primary" onClick={()=>visit('upload')}><FileUp size={17}/>翌月・伝票を追加</button>}
      </header>
      <div className="wbBar">
        <strong><Database size={16}/>{alias(company)}</strong>
        <span role="status">{saved?status:'今回のみ・再読み込みで消えます'}</span>
        {!locked&&saved&&<select aria-label="履歴の切り替え" value={company} onChange={e=>openCompany(e.target.value)}>
          {names.map(n=><option key={n} value={n}>{alias(n)}</option>)}
          <option value=":new:">別の会社を追加…</option>
        </select>}
        <a href="#monthly" target="_blank" rel="noopener">見本を別画面で開く</a>
      </div>
      {children}
    </main>
  </div>
}

export function Welcome({start}){
 return <div className="wbWelcome">
  <div className="wbLogo">Stock<span>Lens</span></div>
  <h1>棚卸しの差異を、どこから調べますか？</h1>
  <p>全営業所の棚卸しをまとめ、伝票の確認から翌月の点検まで追えます。</p>
  <div className="wbChoices">
    <button onClick={start}><FileUp/><b>自社データを取り込む</b><span>月・営業所・商品コード・数量のある表を準備してください。Excel、CSV、貼り付けに対応。</span><strong>データ取込 <ArrowRight size={17}/></strong></button>
    <a href="#monthly"><ClipboardCheck/><b>見本で使い方を試す</b><span>福岡と大阪で11個の過不足。架空の伝票を確認して、翌月の点検順を変えてみましょう。</span><strong>見本で体験 <ArrowRight size={17}/></strong></a>
  </div>
  <div className="fiveLink"><a href="#proposals">チームの提案事項を開く →</a><p/><a href="#swaps">似た商品の取り違えと得意先の履歴を試す →</a><p/><a href="#signals">ケース・ボール・pkの取り違えを伝票から探す →</a><p/><a href="#field">架空の10万組で、調べる枚数と見逃しを比べる →</a><p/><b>Fabricで全社の点検順を検証</b><p>100営業所・5年分の架空の300万明細を使い、拠点ごとに集計がずれないよう、Power BI と Spark の計算結果を照合しました。</p><p><a href="#proof">出庫と入庫を照合すると、誤検出は80件から8件に、見逃しは19件から48件に →</a>（架空の1,000組）</p><p>「入庫明細なしも確認」を選ぶと、見逃しを38件まで減らす代わりに誤検出が2件増える理由を確認できます。</p><p>公開版はブラウザ内で分析します。接続版はOneLakeの判定履歴とPower BIの集計を照合できます。</p><a href="#morning">朝の5品を45か月で比べる</a>　<a href="#study">作業時間を測る</a></div>
  <a href="#demo">300万明細の検証デモを見る（架空データ）</a>
 </div>
}

const yen=x=>x.missing?'—':x.gross.toLocaleString()+'円'
export function Overview({summary,month,select,go,site,count,download,history=false}){
  const {months,offices,products}=summary
  const current=months.find(x=>x.key===month)
  const max=Math.max(1,...months.map(x=>x.differences))
  const rows=[...months].reverse()
  const details=['棚卸し月','対象営業所','取込行数','差異件数','差引額','絶対差異額']
  const exportRows=()=>download([details,...rows.map(x=>[x.key,site||'全営業所',x.rows,x.differences,x.missing?'':x.net,x.missing?'':x.gross])],'月別履歴')
  return <>
    {!history&&<section className="wbLead">
      <div><b>{month}　{site||'全営業所'}の確認</b>
      <h2>{!current?'この月の明細はありません':current.differences?current.skus.size.toLocaleString()+'商品に差異があります':'取り込んだ範囲に差異はありません'}</h2>
      <p>{!current?'月別履歴から取り込み済みの月を選べます。':current.missing?'単価か差異金額がない行を含むため、金額は表示していません。':offices.length+'営業所・'+current.rows.toLocaleString()+'行を集計しました。'}
      {count?' 伝票と照合し、原因の候補を確認しましょう。':' 伝票を追加すると計上漏れの候補を調べられます。'}</p></div>
      <button className="primary" onClick={()=>go(count?'docs':'upload')}>{count?'伝票を確認':'伝票を追加'} <ArrowRight size={16}/></button>
    </section>}
    <div className={history?'':'wbColumns'}>
      <section className="panel imStack">
        <div className="imLine"><h2>月別の差異件数</h2><button className="link" onClick={exportRows}>月別CSVを保存</button></div>
        <p>取込済みの{months.length}か月分。未取込月は含みません。月を選ぶと内訳を表示します。</p>
        <div className="wbBars">{(history?rows:rows.slice(0,6)).map(x=>
          <button key={x.key} aria-pressed={x.key===month} onClick={()=>select(x.key)}>
            <b>{x.key}</b><i><i style={{width:(100*x.differences/max)+'%'}}/></i><b>{x.differences.toLocaleString()}件</b>
            <small>{x.rows.toLocaleString()}行中　絶対差異額 {yen(x)}</small>
          </button>)}</div>
        {!history&&<button className="link" onClick={()=>go('history')}>すべての月を表示 <ArrowRight size={16}/></button>}
      </section>
      {!history&&<section className="panel imStack"><h2>差異が多い営業所</h2>
        {offices.slice(0,5).map(x=><div className="wbRow" key={x.key}><b>{x.key}</b><span>{x.differences}件</span><small>{yen(x)}</small></div>)}
        <button className="link" onClick={()=>go('branches')}>営業所ごとに確認 <ArrowRight size={16}/></button>
      </section>}
    </div>
    {!history&&<div className="wbPaths">{[['products','商品別に見る',products.filter(x=>x.differences).length+'商品に差異'],['similar','類似差異を探す','数量や規格の組み合わせ'],['follow','翌月の点検順を見る','原票の判定と再発を確認']].map(([key,title,note])=>
      <button className="panel" onClick={()=>go(key)} key={key}><b>{title}</b><span>{note}</span><ArrowRight size={17}/></button>)}</div>}
  </>
}
