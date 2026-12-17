import React,{useState,useId} from 'react'
import {ChevronRight} from 'lucide-react'
import {summary,ranked,span,priorityCount,month,label,num,pct,man} from './data'
export function Spark({values,color='#2354ff',h=32}){
 const id=useId(), min=Math.min(...values), range=Math.max(...values)-min||1
 const pts=Array.from(values).map((v,i)=>[i*150/(values.length-1),h-6-((v-min)/range)*(h-10)].join(',')).join(' ')
 return <svg aria-hidden="true" className="spark" viewBox={'0 0 150 '+h} preserveAspectRatio="none" style={{height:h}}><defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".19"/><stop offset="1" stopColor={color} stopOpacity=".02"/></linearGradient></defs><polygon fill={'url(#'+id+')'} points={'0,'+h+' '+pts+' 150,'+h}/><polyline points={pts} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke"/></svg>
}
export function Delta({n,unit='',money=false}){
 const x=Number(n.toFixed(2))
 return <span className={x===0?'muted':x>0?'up':'down'}>{x>0?'▲ ':x<0?'▼ ':'±'}{money?Math.abs(x/10000).toFixed(1)+'万円':num(Math.abs(x))}{unit}</span>
}
export function Metrics({b,m,products:rows,go}){
 const series=span(m,12).map(i=>summary(i,b))
 const metrics=[
 ['差異発生率',series.map(r=>r.rate),pct,'pt','#2054ff','branches'],
 ['差異品目数',series.map(r=>r.count),num,'','#00a97b','branches'],
 ['合計差異額',series.map(r=>r.net),man,'','#2054ff','branches'],
 ['重点確認商品',span(m,12).map(i=>i===m?rows.filter(r=>r.streak).length:priorityCount(i,b)),num,'','#ff6861','focus']]
 return <div className="metrics panel">{metrics.map(([title,values,fmt,unit,color,page],i)=>{
 const v=values.at(-1),prev=values.at(-2)
 return <button key={title} onClick={()=>go(page)} className={'metric metric'+i} title={title+'の内訳'}><h3>{title}</h3><div className="metricValue"><strong>{i===0?<>{v.toFixed(2)}<small>%</small></>:i===2?<>{man(v).slice(0,-2)}<small>万円</small></>:fmt(v)}</strong><div><Delta n={v-prev} unit={unit} money={i===2}/><small>前月 {fmt(prev)}</small></div></div><Spark values={values} color={color}/></button>
 })}</div>
}
export function Trend({b,m,setMonth}){
 const [hover,pick]=useState(null)
 const dates=span(m,12)
 const current=dates.map(i=>summary(i,b).rate),prior=dates.map(i=>summary(i-12,b).rate)
 const all=current.concat(prior),lo=Math.max(0,Math.floor(Math.min(...all)-.25)),hi=Math.max(lo+6,Math.ceil(Math.max(...all))+1)
 const y=v=>180-(v-lo)/(hi-lo)*160,x=i=>i*480/11
 const line=a=>a.map((v,i)=>x(i)+','+y(v)).join(' ')
 const ticks=span(hi,hi-lo+1).filter(t=>hi-lo<9||(t-lo)%2===0)
 return <section className="panel trend"><div className="sectiontop"><h2>差異発生率の推移</h2><div className="legend"><span>対象期間</span><span>前年</span></div></div>
 <div className="plot">{ticks.map(t=><div key={t} className="gridline" style={{top:y(t)/1.8+'%'}}><span>{t}.0%</span></div>)}
 <svg viewBox="0 0 480 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="blue" x2="0" y2="1"><stop stopColor="#2d56ff" stopOpacity=".20"/><stop offset="1" stopColor="#2d56ff" stopOpacity=".02"/></linearGradient></defs>
 <polygon points={'0,180 '+line(current)+' 480,180'} fill="url(#blue)"/>
 <polyline points={line(prior)} fill="none" stroke="#8794ae" strokeDasharray="5 4" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
 <polyline points={line(current)} fill="none" stroke="#2855fa" strokeWidth="2.8" vectorEffect="non-scaling-stroke"/></svg>
 {dates.map((d,i)=><button key={d} className="plotpoint" disabled={d<23} onMouseEnter={()=>pick(i)} onMouseLeave={()=>pick(null)} onFocus={()=>pick(i)} onBlur={()=>pick(null)} onClick={()=>{pick(null);setMonth(Math.max(23,d))}} aria-label={label(d)+' '+pct(current[i])} style={{left:x(i)/4.8+'%',top:y(current[i])/1.8+'%'}}>
 {hover===i?<span className={'tip '+(i>8?'right':'')}>{label(d)}<br/>当年 {pct(current[i])}<br/>前年 {pct(prior[i])}</span>:i===11&&hover===null?<span className="value">{pct(current[i])}</span>:null}</button>)}
 {dates.map((d,i)=><span className="month" style={{left:x(i)/4.8+'%'}} key={d}>{month(d).getMonth()+1}月</span>)}
 </div></section>
}
export function Rank({m,b,select,go}){
 const list=ranked(m).slice(0,5)
 return <section className="panel rank"><div className="sectiontop"><h2>営業所ランキング <small>（差異発生率）</small></h2><button className="link" onClick={()=>go('branches')}>すべて見る<ChevronRight/></button></div>
 <div className="bars">{list.map((r,i)=><button className={'bar '+(r.b===b?'selected':'')} key={r.name} onClick={()=>select(r.b)}><span className="medal">{i+1}</span><strong>{r.name}</strong><span className="track"><i style={{width:r.rate/list[0].rate*100+'%'}}/></span><span>{pct(r.rate)}</span></button>)}</div></section>
}
