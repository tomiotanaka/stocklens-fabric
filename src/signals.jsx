import {pending} from './proposals.js'
import React,{useState} from 'react'
import {rankDocuments} from './docPriority.js'
import {reconcile} from './reconcile.js'
import {sampleData} from './flexLogic.js'
import './signals.css'

export function Signals({items,sample=false,log}){
  const [limit,more]=useState(5)
  let rank=0
  return <section className="slSignals">
    <header><h3>先に確認する伝票</h3><b>{items.length}件</b></header>
    <p>実績と計上の差が一致する伝票を優先し、次に類似商品の過不足、普段の売上数や荷姿から残差を説明できる伝票を並べます。同順位は伝票番号順です。</p>
    {!items.length&&<p>この条件で候補はありません。得意先コード・過去の売上・商品の入数があると比較できる範囲が広がります。</p>}
    <ol>{items.slice(0,limit).map(({row:r,doc,label,level,swap,context,next,raw,reason,when,customer,product,sizesText,scenarios},i)=>{
      if(!i||level!==items[i-1].level||(level===2.5&&swap.score!==items[i-1].swap.score))rank=i+1
      return <li key={doc.key}>
        <div className="slSignalRank">{rank}位</div>
        <div>
          <div className="slTag"><strong>{label}</strong><b>{r[1]}　{r[2]}</b></div>
          <div className="slWho">{when}　{customer||(r[2]==='売上'?'得意先未指定':r[7])}</div>
          <div>{r[4]}　{product} {r[3]}　{raw}</div>
          {sizesText&&<div>{sizesText}</div>}
          {context&&<div className="slContext">{context}</div>}
          <strong>{reason}</strong>
          {swap&&<div className="slContext">{swap.quantity}　{swap.reasons.join(' ／ ')}</div>}
          {swap?.shelfNotice&&pending(log,swap.shelfNotice)&&<div className="slNext">再発防止　{swap.a.shelf} と {swap.b.shelf} の置き場所を離すことを検討してください。「類似差異」で移動先を試せます。</div>}
          {scenarios.map(x=><div key={x} className="slCase">{x}</div>)}
          <div className="slNext">次の手順　{next}</div>
        </div>
      </li>
    })}</ol>
    {items.length>limit&&<button type="button" onClick={()=>more(limit+10)}>次の10件を表示</button>}
    <details><summary>順番の決め方と必要な列</summary>
      <p>売上の比較には同じ営業所・得意先コード・商品で直前12か月に実績と計上が一致した正の売上を使います。バラ換算した数量が3件以上のうち3分の2以上で同じなら「普段」とします。当月の伝票は含めません。</p>
      <p>ケース入数とボール入数は、それぞれ1箱あたりのバラ数です。計上から実績を引いた分を棚卸し差異から差し引き、残る不足・過剰に合う荷姿の取り違え、一部の取り違え、二重出荷、未出荷、桁違いを探します。出荷日と得意先名は任意です。</p>
      <p>複数で合う伝票は単独一致の次に、対策済み・関連なしは末尾に表示します。得意先と出荷日はブラウザ内の表示用です。CSVやFabricには送りません。</p>
    </details>
    <p>同じ差異を説明する別々の仮説です。足し合わせず、注文書・出荷記録で確認してください。順位は誤出荷の確率を示しません。</p>
    {!sample&&<a href="#signals" target="_blank" rel="noopener">架空の出荷で確認順を試す ↗</a>}
  </section>
}

const cases=[
  ['23pk不足','pk',-23,1,'pk'],
  ['18pk過剰','ケース',18,1,'ケース'],
  ['9pk不足','pk',-9,1,'pk'],
  ['出荷記録あり','pk',-9,10,'pk']
]
export function SignalExample(){
  const [pick,choose]=useState(0)
  const [,unit,balance,actual,doneUnit]=cases[pick]
  const data=sampleData({
    inventory:'月,営業所,品番,商品名,差異,ケース入数,ボール入数\n202609,福岡,K01,片栗粉,'+balance+',24,6\n202609,福岡,K02,精米,-3,12,4',
    ledger:['出荷日,伝票番号,種別,営業所,品番,実績,計上,実績単位,計上単位,得意先コード,得意先名',
      ...['06','07','08'].map(m=>'2026-'+m+'-12,S'+m+',売上,福岡,K01,10,10,pk,pk,C01,みどり食堂'),
      '2026-09-13,S203,売上,福岡,K01,'+actual+',1,'+doneUnit+','+unit+',C01,みどり食堂',
      '2026-09-03,S101,売上,福岡,K02,3,1,pk,pk,C02,港キッチン',
      '2026-09-22,S280,売上,福岡,K01,1,1,ボール,ボール,C03,青空カフェ'].join('\n')
  })
  const {items}=rankDocuments(data,'2026-09',reconcile(data,'2026-09','',true))
  return <main className="slTrial">
    <a href="#monthly">← 月次の見本へ</a>
    <p><a href="#swaps">似た商品の取り違えも試す →</a></p>
    <div className="slCaption">STOCKLENS　/　架空の出荷例</div>
    <h1>どの伝票から調べる？</h1>
    <p>福岡の片栗粉は1ケース24pk、1ボール6pk。みどり食堂の過去3回の売上は毎回10pkです。条件を切り替えて確認してください。</p>
    <div className="slSwitch">{cases.map(([title],i)=><button type="button" key={title} aria-pressed={pick===i} onClick={()=>choose(i)}>{title}</button>)}</div>
    <div className="slSummary">9月の棚卸し　片栗粉 {Math.abs(balance)}pk{balance<0?'不足':'過剰'}　<span>S203　実績{actual}{doneUnit}・計上1{unit}</span></div>
    <Signals key={pick} sample items={items.filter(x=>x.doc)}/>
    <a href="#import">自社データを取り込む →</a>
  </main>
}
