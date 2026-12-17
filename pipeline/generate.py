"""Create deterministic, entirely fictional monthly inventory registers. No external inputs."""
from pathlib import Path
import json, argparse
import numpy as np
import duckdb

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--replicate',type=int,choices=[0,1,2],default=0)
rep=parser.parse_args().replicate
OUT=ROOT/'datasets' if not rep else ROOT/'artifacts'/f'rep{rep}'/'datasets'
OUT.mkdir(exist_ok=True,parents=True)
seed=json.loads((ROOT/'pipeline/seed.json').read_text())
rng=np.random.default_rng(260815)
base=seed['catalog']
goods='チキンカツ 白身フライ ミートボール カレーコロッケ えびフライ 生パスタ 焼きそば 中華麺 肉団子 麻婆ソース 餃子 焼売 たこ焼き 春巻き から揚げ 冷凍ラーメン メンチカツ 枝豆 いんげん ブロッコリー コーン ミックス野菜 きざみねぎ 青菜ミックス ポテト かぼちゃ 筍水煮 蓮根スライス 玉ねぎ 大豆水煮 カットわかめ トマトソース カレー粉 ミートソース シチューの素 パン粉 米粉 小麦粉 天ぷら粉 だし粉末 いりごま 乾燥ひじき 削り節 きな粉 ソーセージ ロースハム 豚バラ 豚こま ベーコン シュレッドチーズ'.split()
assert len(goods)==50
for i in range(30,30000):
    kind=goods[i%50]
    size=[100,150,180,200,250,300,400,450,500,600,700,750,800,900,1000,1200,1500,1800,2000,3000][i//50%20]
    base.append(dict(i=i,code=f'ST{10000+i}',name=f'{kind} {size}g（ブランド{i//1000+1:02d}）'))
prices=rng.integers(12,209,30000,dtype='i4')*10
prices[[0,10]]=280
prices[1]=350
carton=rng.choice([6,8,10,12,20,24],30000).astype('i4')
carton[1]=12
skus=np.arange(30000,dtype='i4')
names=np.array([p['name'] for p in base],dtype=object)
codes=np.array([p['code'] for p in base],dtype=object)
branches=np.arange(100,dtype='i4')
offices=np.array(seed['offices'],dtype=object)
con=duckdb.connect()
con.execute('set threads=4')
def emit(name,cols):
    # Keep numpy arrays in scope for DuckDB replacement scans.
    columns=list(cols)
    refs=[]
    for k,v in cols.items():
        con.register('raw_'+k,v)
        refs.append('raw_'+k+'.column0 as '+k)
    first=columns[0]
    query='select '+','.join(refs)+' from '+' positional join '.join('raw_'+k for k in columns)
    con.execute(f"copy ({query}) to '{OUT/name}.parquet' (format parquet, compression zstd)")
    for k in columns:con.unregister('raw_'+k)
emit('products',dict(sku=skus,code=codes,product_name=names,price=prices,pack=carton))
emit('offices',dict(branch=branches,office_name=offices))
# Exactly 500 posting lines per branch and month. Extra lines represent cancelling adjustments.
if rep:rng=np.random.default_rng(260815+rep*1000)
N=60*100*500
batch=np.arange(N,dtype='i4')
sku=np.empty(N,dtype='i4')
qty=rng.choice([-3,-2,-1,1,2,3],size=N,p=[.09,.16,.255,.245,.16,.09]).astype('i4')
stock=np.empty(6000,dtype='i4')
season=np.array([.95,.92,.93,.99,1.05,1.10,1.16,1.1,1.03,.95,.90,1.02])
for ix in range(6000):
    m,b=divmod(ix,100)
    offset=ix*500
    # An office carries a stable subset of non-core items.
    size=5300+(b*137)%1200
    rate=(.077+.00025*(b%24)+.001*(m//12))*season[m%12]+rng.uniform(-.003,.003)
    if b<5:
        size=[3500,3900,4160,4200,4400][b]
        rate=[.1298,.1176,.109,.1066,.1031][b] if m==59 else rng.uniform(.081,.107)
    stock[ix]=size
    pairs=max(1,min(100,round((500-size*rate)/2)))
    n=500-2*pairs
    common=np.flatnonzero(rng.random(30)<np.linspace(.76,.06,30)**1.45)
    if b==0 and m>=48:common=np.union1d(common,[0,1,10])
    if b==1 and m>=48:common=np.union1d(common,[0,1])
    # Additional scenario for evaluating change before and after shelf relabelling.
    if b==2 and m>=48:
        common=np.union1d(common,[2]) if m<54 else np.setdiff1d(common,[2])
    if b==3 and m>=48:common=np.union1d(common,[2])
    extra=30+(rng.choice(size-30,n+pairs-len(common),replace=False)+b*302)%29970
    group=sku[offset:offset+500]
    group[:len(common)]=common
    group[len(common):n+pairs]=extra
    group[n+pairs:]=group[n:n+pairs]
    adj=qty[offset:offset+500]
    adj[n+pairs:]=-adj[n:n+pairs]
    if b==0 and m>=48:
        adj[group==0]=-12
        adj[group==10]=12
        adj[group==1]=-11
    if b==1 and m>=48:adj[group==1]=11
    if b==0 and m==59:
        # Cancel most of the remaining net while retaining many discrepancies.
        fixed=set([0,1,10])
        order=np.argsort(-prices[group[:n]])
        balance=sum(int(prices[group[k]]*adj[k]) for k in order if group[k] in fixed)
        for k in order:
            if group[k] in fixed: continue
            adj[k]=abs(adj[k])*(-1 if balance>0 else 1)
            balance+=int(prices[group[k]]*adj[k])
        adj[order[-1]]-=10
slots=np.arange(6000,dtype='i4')
emit('inventory',dict(period=slots//100,branch=slots%100,items=stock))
emit('postings',dict(line_id=batch+1,period=batch//50000,branch=batch//500%100,sku=sku,qty=qty,amount=prices[sku]*qty))
truth=[
 {'case':'規格違いの取り違え候補','branch':0,'sku':[0,10],'periods':[48,59],'qty':[-12,12]},
 {'case':'入数12のケースとバラの差・拠点間の逆符号候補','branch':[0,1],'sku':1,'periods':[48,59],'qty':[-11,11]},
 {'case':'棚札変更後に発生しなくなる例','branch':2,'sku':2,'before':[48,53,6],'after':[54,59,0]},
 {'case':'対策後も連続する例','branch':3,'sku':2,'before':[48,53,6],'after':[54,59,6]}]
(OUT/'scenarios.json').write_text(json.dumps(truth,ensure_ascii=False,indent=2))
print('generated', N, 'rows',len(base),'products',len(offices),'offices')
