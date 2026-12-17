import {audit,latest} from './data.js'
import {rules} from './adaptive.js'

// A missing or stale live report must never be replaced with a demo result.
export {audit}
export function siteResult(b,m){
 return b>=0&&m===latest&&audit?.t===m+1?audit.sites[b]:null
}
export function candidates(site,key){
 return site.lists[rules.indexOf(key)].map(([i,score,history,year,recent,season,half])=>({i,score,history,year,recent,season,half}))
}
export function selectedMode(site){
 return rules[site.choices[12][3]]
}
export function aggregate(report){
 return report.sites.reduce((acc,s)=>{
  acc.net+=s.net;acc.gross+=s.gross;acc.hidden+=s.hidden;acc.repeat+=s.repeat.length
  acc.flagged+=Number(s.flag)
  return acc
 },{net:0,gross:0,hidden:0,repeat:0,flagged:0})
}
