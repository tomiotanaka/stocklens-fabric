"""Recompute demo transfer evidence and the effect of a numeric review overlay."""
from pathlib import Path
import json
from fabric_sync import check

ROOT=Path(__file__).resolve().parents[1]
TEMPLATE=(ROOT/'fabric'/'StockLens-transfer.dax').read_text().split('RETURN SELECTCOLUMNS(Pairs')[0]
DOCS=json.loads((ROOT/'src'/'documents.json').read_text())
FIELDS='id e o f p hit verdict weight'.split()

def prepare(payload):
    check(type(payload) is list and len(payload)==2,'対象月と判定が必要です')
    month,entries=payload
    check(type(month) is int and 0<=month<60 and type(entries) is list and len(entries)<=1205,'対象月か件数が不正です')
    active={j for j,d in enumerate(DOCS,1) if d[0]==month and d[5]!=d[6]}
    marks={}
    for row in entries:
        check(type(row) is list and len(row)==2 and all(type(x) is int for x in row),'整数のみ指定できます')
        n,status=row
        check(n in active and n not in marks and status in (1,2,3,4),'判定か伝票番号が不正です')
        marks[n]=status
    dax=TEMPLATE.replace('>=59','>='+str(month)).replace('<=59','<='+str(month))
    dax=dax.replace('GROUPBY(Flows,[joinKey],','GROUPBY(Flows,[joinKey],"activeCount",SUMX(CURRENTGROUP(),IF([movement]<>0,1,0)),')
    dax=dax.replace('GROUPBY(Joined,[did],','GROUPBY(Joined,[did],"legs",SUMX(CURRENTGROUP(),1),"peak",MAXX(CURRENTGROUP(),[activeCount]),')
    dax+='VAR Opinions=DATATABLE("recordNo",INTEGER,"decisionCode",INTEGER,{{0,0}'+''.join(',{'+str(n)+','+str(s)+'}' for n,s in marks.items())+'})\n'
    dax+="""
VAR Reviewed=ADDCOLUMNS(FILTER(Pairs,[activeDoc]=1),"verdict",
 VAR refNo=[did] RETURN SUMX(FILTER(Opinions,[recordNo]=refNo),[decisionCode])+0)
RETURN SELECTCOLUMNS(Reviewed,"id",[did],"e",[a],"o",[u],"f",[z],"p",[v],
 "hit",[bothLegs],"verdict",[verdict],"weight",
 SWITCH([verdict],2,3,1,2,0,IF([bothLegs]=1 && [legs]=2 && [peak]=1,1,0),0))
ORDER BY [id]"""
    return sorted(active),marks,dax

def execute(payload,query):
    ids,marks,dax=prepare(payload)
    result=[[row.get('['+k+']') for k in FIELDS] for row in query(dax)]
    check([r[0] for r in result]==ids and all(type(x) is int for r in result for x in r)
          and all(r[6]==marks.get(r[0],0) for r in result),'伝票または判定の応答が一致しません')
    return result
