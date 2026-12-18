import baseline from './deltaRecord.json' with {type:'json'}
import months from './cycleRecord.json' with {type:'json'}
import reviews from './priorityRecord.json' with {type:'json'}
import october from './octoberRecord.json' with {type:'json'}

// Record keys can arrive in a different order. Row order, types and every value matter.
function equal(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
 const keys=Object.keys(a)
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
}
export function checkRebuild(delta,cycle){
 const batches=[...months,october.month]
 if(delta?.version!==baseline.version||!equal(baseline.hashes,delta.hashes)||!equal(baseline.tables,delta.tables))
  throw Error('初期4表が違います。Lab の出力と既定の Lakehouse を確認してください。')
 if(!equal(batches,cycle?.batches))throw Error('月次表が違います。9月と10月の READY と月次追加の完了を確認してください。')
 if(!equal(reviews.events,cycle.events))throw Error('判定履歴が違います。架空の6操作と順序を確認してください。')
 if(!equal({...october.snapshot,status:'verified'},cycle.priority))
  throw Error('順位が未確定、または異なります。順位計算の完了後に再度照合してください。')
 return [Object.values(delta.tables).reduce((n,r)=>n+r.length,0),cycle.batches.reduce((n,b)=>n+b[1].length,0),cycle.events.length,cycle.priority.rows.length]
}
