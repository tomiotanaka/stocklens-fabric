"""Fixed read-only DAX. No arbitrary queries, paths or model IDs from the UI."""
METHODS=('long','weighted','base','season','trend')
def hidden(t):
    return f"""EVALUATE
VAR T=SUMMARIZECOLUMNS('明細'[branch],TREATAS({{{t}}},'明細'[period]),
  "sn",[純差異額],"ga",[絶対差異額],"nn",[差異品目数])
RETURN SELECTCOLUMNS(T,"b",'明細'[branch],"s",[sn],"g",[ga],"n",[nn],
 "pos",DIVIDE([ga]+[sn],2),"neg",DIVIDE([ga]-[sn],2),
 "covered",[ga]-ABS([sn]),"flag",IF([ga]>0 && ABS([sn])*100<=[ga],1,0))
ORDER BY [b]"""

def rank_query(t,start=0,end=100,full=False):
    # Every candidate is based strictly on periods before t.
    sites=','.join(map(str,range(start,end)))
    variables=f"""EVALUATE
VAR Cut={t}
VAR NetRows=SUMMARIZECOLUMNS('明細'[branch],'明細'[sku],'明細'[code],'明細'[period],
 TREATAS({{{sites}}},'明細'[branch]), FILTER(ALL('明細'[period]),'明細'[period]<=Cut),
 "netv",SUM('明細'[amount]))
VAR F=FILTER(NetRows,[netv]<>0)
VAR G=GROUPBY(F,'明細'[branch],'明細'[sku],'明細'[code],
 "hh",SUMX(CURRENTGROUP(),IF('明細'[period]<Cut,1,0)),
 "yy",SUMX(CURRENTGROUP(),IF('明細'[period]<Cut && '明細'[period]>=Cut-12,1,0)),
 "rr",SUMX(CURRENTGROUP(),IF('明細'[period]<Cut && '明細'[period]>=Cut-3,1,0)),
 "six",SUMX(CURRENTGROUP(),IF('明細'[period]<Cut && '明細'[period]>=Cut-6,1,0)),
 "ss",SUMX(CURRENTGROUP(),IF(Cut-'明細'[period]>=11 && MOD(Cut-'明細'[period]+1,12)<=2,1,0)),
 "outcome",SUMX(CURRENTGROUP(),IF('明細'[period]=Cut,1,0)))
VAR ScopeRows=SELECTCOLUMNS(GENERATESERIES({start},{end-1}),"b",[Value])
RETURN GENERATE(ScopeRows,
 VAR SiteId=[b]
 VAR P=FILTER(G,'明細'[branch]=SiteId && [hh]>0)
"""
    exprs=['[hh]','[hh]+[rr]','[yy]','[ss]','[six]+2*[rr]']
    cols=[]
    for i,exp in enumerate(exprs):
        variables+=f" VAR L{i}=TOPN(30,P,{exp},DESC,[yy],DESC,'明細'[code],ASC)\n"
        if full:
            cols.append(f"""SELECTCOLUMNS(L{i},"m",{i},"i",'明細'[sku],"c",'明細'[code],"h",[hh],"y",[yy],"r",[rr],"e",[ss],"x",[six],"v",{exp})""")
        else:
            cols.append(f'"m{i}",SUMX(L{i},[outcome])+0')
    if full:
        return variables+' RETURN UNION('+','.join(cols)+')) ORDER BY [b],[m],[v] DESC,[y] DESC,[c]'
    return variables+' RETURN ROW('+','.join(cols)+')) ORDER BY [b]'

def repeats(t):
    return f"""EVALUATE
VAR F=FILTER(SUMMARIZECOLUMNS('明細'[branch],'明細'[sku],
 FILTER(ALL('明細'[period]),'明細'[period]>={t-3} && '明細'[period]<{t}),
 "freq",[差異品目数]),[freq]=3)
RETURN SELECTCOLUMNS(F,"b",'明細'[branch],"i",'明細'[sku]) ORDER BY [b],[i]"""

def literal(cols,rows):
    if any(len(row)!=len(cols) or any(type(n) is not int for n in row) for row in rows):
        raise ValueError('Only integer fixtures are supported')
    return 'DATATABLE('+','.join(f'"{c}",INTEGER' for c in cols)+',{'+','.join(
        '{'+','.join(map(str,row))+'}' for row in rows)+'})'

def selection_query(sites):
    # A narrow monthly hit-count table is the sole input. This is read-only DAX.
    if not (1<=len(sites)<=100 and all(len(site['scores'])==24 for site in sites)):
        raise ValueError('24 months required')
    visits=[(b,j,*row) for b,site in enumerate(sites) for j,row in enumerate(site['scores'])]
    if any(not 0<=x<=30 for row in visits for x in row[2:]):raise ValueError('invalid hits')
    table=literal(['officeID','mo']+[f'h{i}' for i in range(5)],visits)
    def points(name,weighted):
        return ' UNION('+','.join(f'ROW("idx",{k},"pts",SUMX({name},[h{k}]'+
              ('*IF([mo]>=TargetMonth-3,2,1)' if weighted else '')+'))' for k in range(5))+')'
    def best(name):
        return f'MAXX(TOPN(1,{name},[pts],DESC,[idx],ASC),[idx])'
    def determine(name):
        return f'IF(MAXX({name},[pts])-MAXX(FILTER({name},[idx]=0),[pts])>=4,{best(name)},0)'
    def value(mode):
        return f'COALESCE(MAXX(CurrentRow,SWITCH({mode},'+','.join(f'{i},[h{i}]' for i in range(5))+')),0)'
    return f"""EVALUATE
VAR H={table}
VAR Branches=SELECTCOLUMNS(GENERATESERIES(0,{len(sites)-1}),"b",[Value])
VAR DatesList=SELECTCOLUMNS(GENERATESERIES(12,24),"j",[Value])
RETURN GENERATE(Branches,
 VAR SiteId=[b]
 VAR SiteRows=FILTER(H,[officeID]=SiteId)
 VAR TrainRows=FILTER(SiteRows,[mo]<12)
 VAR FixedPoints={points('TrainRows',False)}
 VAR OldSet=FILTER(FixedPoints,[idx]<3)
 VAR OldPick={best('OldSet')}
 VAR FivePick={best('FixedPoints')}
 VAR LockedPoints={points('TrainRows',True).replace('TargetMonth-3','9')}
 VAR LockedPick={determine('LockedPoints')}
 RETURN GENERATE(DatesList,
   VAR TargetMonth=[j]
   VAR PastRows=FILTER(SiteRows,[mo]<TargetMonth && [mo]>=TargetMonth-12)
   VAR CurrentRow=FILTER(SiteRows,[mo]=TargetMonth)
   VAR LivePoints={points('PastRows',True)}
   VAR LivePick={determine('LivePoints')}
   RETURN ROW("a",OldPick,"d",FivePick,"f",LockedPick,"c",LivePick,
    "ah",{value('OldPick')},"dh",{value('FivePick')},"fh",{value('LockedPick')},"ch",{value('LivePick')})
 )) ORDER BY [b],[j]"""

def intervals(totals):
    # Each row holds the hits in one run, with a numeric scenario and seed.
    cols=['condID','runID']+[f'n{i}' for i in range(9)]
    values=literal(cols,totals)
    measures=[]
    for name,expr in [(f'k{i}',f'[n{i}]') for i in range(9)]+[
        ('extra','[n6]-[n5]'),('rule','[n7]-[n6]'),('reviewed','[n8]-[n7]')]:
        for prefix,fn in [('min','MINX'),('max','MAXX'),('sum','SUMX')]:
            measures.append(f'"{prefix}{name}",{fn}(CURRENTGROUP(),{expr})')
    return f'EVALUATE GROUPBY({values},[condID],'+','.join(measures)+') ORDER BY [condID]'
