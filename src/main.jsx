import {Workspace} from './workspace'
import {Field} from './field.jsx'
import {Proof} from './proof.jsx'
import {Study} from './study'
import {Cycle} from './cycle'
import {Delta} from './delta'
import {Lead,FabricAnalysis,Trials} from './fabric'
import {Experiments} from './experiments'
import {Savings,Performance} from './performance'
import {Ledger} from './ledger'
import {Predictions} from './predictions'
import {Improvements,PlanEditor,createDraft,loadPlans,persistPlans} from './improvements'
import {planKey} from './insights'
import {Similar} from './similar'
import {Sync,rememberFilters,previous} from './sync'
import React,{useState,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Database,CloudCheck,Repeat2,FlaskConical,Gauge,Calculator,ArrowRight,ReceiptText,CalendarSearch,Trophy,ScanSearch,House,ChartNoAxesColumnIncreasing,Box,ClipboardCheck,RefreshCw,FileText,CircleHelp,ChevronDown,CalendarDays,Menu,Sparkles} from 'lucide-react'
import {ready,offices,names,label,latest,span,products,periodTotals,nationalRows,operationSource,yen} from './data'
import {Metrics,Trend,Rank} from './charts'
import {OfficeTable,ProductTable} from './tables'
import {Assistant} from './assistant'
import {Modal,Item,Rules,Report} from './dialogs'
import './style.css'
import {Importer} from './importer'
import {FileUp} from 'lucide-react'
const nav=[
 ['home','ダッシュボード',House],['import','データ取込',FileUp],['dax','Fabric分析',CloudCheck],['delta','Delta照合',Database],['cycle','月次フォロー',ClipboardCheck],['branches','営業所別分析',ChartNoAxesColumnIncreasing],
 ['forecast','翌月予測',CalendarSearch],['variants','5条件比較',FlaskConical],['rep','反復試験',Repeat2],['national','全社TOP30',Trophy],['similar','類似差異',ScanSearch],['ledger','伝票照合',ReceiptText],['products','商品別分析',Box],
 ['focus','重点確認リスト',ClipboardCheck],['actions','改善管理',RefreshCw],['savings','効果試算',Calculator],['performance','Fabric検証',Gauge],['report','レポート',FileText]
]
function Sidebar({page,go,menu}){
 return <nav className={menu?'open':''}><button className="brand" onClick={()=>go('home')}>Stock<span>Lens</span></button>
 {nav.map(([id,name,Icon])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>go(id)}><Icon/>{name}</button>)}
 <div className="foot">デモ用の架空データ</div><button className="link" onClick={()=>go('rules')}><CircleHelp/>集計ルール</button></nav>
}
function App(){
 const [page,view]=useState(['#morning','#priority','#rebuild'].includes(location.hash)?'cycle':(previous.page==='import'?'home':previous.page??'home')),[b,setB]=useState(previous.b??-1),[m,setMonth]=useState(previous.followLatest?latest:previous.m??latest),[modal,show]=useState(null)
 const [onlyMatched,filterMatches]=useState(false)
 const [menu,setMenu]=useState(false),[chat,toggle]=useState(()=>window.innerWidth>=1210)
 const [{records,error},update]=useState(loadPlans)
 const [live,setLive]=useState(null)
 const [audit,setAudit]=useState(previous.audit??false)
 const lab=['variants','dax','rep','delta','cycle'].includes(page)
 const scope=page==='national'?-1:b
 const rows=useMemo(()=>products(m,scope),[m,scope])
 function go(id,matched=false){
  if(id==='import'){location.hash='import';return}
  filterMatches(id==='ledger'&&matched===true)
  setMenu(false)
  if(id==='report'||id==='rules')return show({id})
  if(id==='dax'||id==='delta')setMonth(latest)
  setAudit(false);view(id);window.scrollTo(0,0)
 }
 function select(id){setB(id);go('home')}
 function detail(i,site=scope){show({id:'detail',i,b:site})}
 function save(record,editing){
  if(error)throw Error('保存内容を確認してください')
  const live=loadPlans()
  if(live.error||JSON.stringify(live.records)!==JSON.stringify(records))throw Error('データが他の画面で変更されました。読み込み直してください。')
  const next=[record,...records.filter(r=>planKey(r)!==editing)]
  persistPlans(next)
  update({records:next,error:false});setB(record.b);show(null);go('actions')
  if(window.innerWidth<1210)toggle(false)
 }
 const close=()=>show(null)
 const amounts=periodTotals(m,scope)
 const active=nav.find(n=>n[0]===page)[1]
 return <div className={'app '+(chat&&!lab?'hasChat':'') } onKeyDown={e=>{if(e.key==='Escape'&&!modal){setMenu(false);if(window.innerWidth<1210)toggle(false)}}}>
 {menu&&<button className="veil" aria-label="メニューを閉じる" onClick={()=>setMenu(false)}/>}
 <Sidebar {...{page,go,menu}}/>
 <main>
 <header><button className="mobileMenu" aria-label="メニュー" onClick={()=>setMenu(true)}><Menu/></button><h1>{page==='home'?'棚卸し'+active:active}</h1>
 {!lab&&page!=='performance'&&<div className="filters">
 <label><select aria-label="営業所" value={scope} disabled={page==='national'} onChange={e=>['similar','ledger','forecast','actions','savings'].includes(page)?setB(Number(e.target.value)):select(Number(e.target.value))}><option value="-1">全営業所</option>{offices.map((n,i)=><option key={n} value={i}>{n}</option>)}</select><ChevronDown/></label>
 <label><CalendarDays/><select aria-label="対象月" value={m} onChange={e=>setMonth(Number(e.target.value))}>{span(latest,latest-22).reverse().map(d=><option value={d} key={d}>{label(d)}</option>)}</select><ChevronDown/></label>
 <button className="primary" onClick={()=>go('report')}>レポート出力</button></div>}
 {!lab&&!chat&&<button className="openAI" onClick={()=>toggle(true)} aria-label="AIアシスタントを開く"><Sparkles/>AI</button>}
 {page==='home'&&<button className="link importLaunch" onClick={()=>go('import')}><FileUp size={16}/>Excel・CSV取込</button>}
 {lab&&<button className="link labLink" onClick={()=>go('home')}>ダッシュボードへ <ArrowRight/></button>}
 </header>{page!=='variants'&&page!=='delta'&&page!=='cycle'&&<Sync remember={()=>rememberFilters({page,m,b,audit,followLatest:m===latest})}/>}
 {amounts&&['home','branches','national'].includes(page)&&<div className="opsRibbon"><b>{operationSource} · {label(m)}</b><span>差引 {yen(amounts.net)}</span><span>絶対差異 {yen(amounts.gross)}</span><span>拠点内の相殺分 {yen(amounts.hidden)}</span></div>}
 {page==='home'&&<>{m===latest&&<Lead b={b} open={()=>go('dax')}/>}<div className="homeLinks"><button className="launch30"  onClick={()=>go('forecast')}><CalendarSearch size={21}/><b>翌月、どの30商品から点検する？</b><span>候補と選定理由を見る <ArrowRight size={16}/></span></button><button className="compareLink" onClick={()=>go('variants')}><FlaskConical size={18}/>1,500万明細の比較</button></div><button className="link" onClick={()=>go('ledger',true)}>原票を確認して翌月の点検に反映 <ArrowRight size={15}/></button><Metrics {...{m,b,go,products:rows}}/><div className="charts"><Trend {...{b,m,setMonth}}/><Rank {...{m,b,select,go}}/></div></>}
 {page==='cycle'?<Cycle/>:page==='delta'?<Delta {...{live,setLive,detail}} open={(site,period)=>{setMonth(period);select(site)}}/>:page==='dax'?<FabricAnalysis b={b} detail={detail} ledger={site=>{setB(site);go('ledger',true)}} national={()=>go('national')} forecast={site=>{setB(site);setMonth(latest);go('forecast')}}/>:
 page==='rep'?<Trials/>:page==='variants'?<Experiments repeat={()=>go('rep')} initial={b} back={site=>{setB(site);go('forecast')}}/>:page==='performance'?<Performance/>:page==='savings'?<Savings {...{m,b,go}}/>:page==='ledger'?<Ledger key={b+'-'+m+'-'+onlyMatched} matched={onlyMatched} draft={(i,site,plan)=>show({...createDraft(i,site,m),plan,document:true})} {...{m,b,detail}}/>:page==='forecast'?<Predictions key={b+'-'+m} {...{m,b,detail,go,audit,setAudit}} select={id=>{setB(id);window.scrollTo(0,0)}}/>:
 page==='actions'?<Improvements {...{m,b,records,edit:show,error,go,detail}}/>:
 page==='similar'?<Similar key={b+'-'+m} {...{m,b,detail}}/>:page==='branches'?<OfficeTable {...{m,b,select}}/>:<ProductTable key={page+'-'+scope} {...{page,m,b:scope,go,detail,products:rows}}/>}
 </main>
 {!lab&&chat&&<><button className="veil chatVeil" aria-label="質問欄を閉じる" onClick={()=>toggle(false)}/><Assistant key={scope+'-'+m} {...{m,b:scope,detail,close:()=>toggle(false)}}/></>}
 {modal&&<Modal key={modal.id} close={close} title={modal.id==='edit'?(modal.editing?'対策を編集':'対策を登録'):modal.id==='rules'?'集計ルール':modal.id==='report'?'棚卸し差異レポート':names[modal.i]}>
 {modal.id==='edit'?<PlanEditor draft={modal} {...{records,m,save}}/>:modal.id==='rules'?<Rules/>:modal.id==='report'?<Report m={m} b={scope} rows={scope<0?nationalRows(m,rows):rows.slice(0,30)}/>:<Item i={modal.i} b={modal.b} m={m} save={()=>show(createDraft(modal.i,modal.b,m))}/>}
 </Modal>}
 </div>
}
import {TeamPage} from './team.jsx'
import {SwapDemo} from './swapPanel.jsx'
import {SignalExample} from './signals.jsx'
const container=document.getElementById('root')
window.addEventListener('hashchange',()=>location.reload())
const demo=['#demo','#morning','#priority','#rebuild'].includes(location.hash)
ready.then(()=>createRoot(container).render(location.hash==='#proposals'?<TeamPage/>:location.hash==='#swaps'?<SwapDemo/>:location.hash==='#signals'?<SignalExample/>:location.hash==='#field'?<Field/>:location.hash==='#proof'?<Proof/>:location.hash==='#study'?<div className="cy slSolo"><Study/></div>:demo?<App/>:<Workspace Importer={Importer}/>)).catch(()=>{container.textContent='集計データを読み込めませんでした。最新版のChromeまたはSafariで開いてください。'})
