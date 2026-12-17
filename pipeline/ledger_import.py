"""Generate a self-contained Power Query for the synthetic ledger, without online storage."""
import base64,json,zlib,hashlib
from operations import ROOT,ledger_input
def generate():
    rows=ledger_input()
    # Row numbers are contiguous and the embedded list has a fixed order.
    raw=json.dumps([r[1:] for r in rows],separators=(',',':')).encode()
    z=zlib.compressobj(9,wbits=-15)
    enc=base64.b64encode(z.compress(raw)+z.flush()).decode()
    chunks=[enc[i:i+8192] for i in range(0,len(enc),8192)]
    decoded=json.loads(zlib.decompress(base64.b64decode(''.join(chunks)),-15))
    if [[j,*r] for j,r in enumerate(decoded,1)]!=rows:raise ValueError('Ledger mismatch')
    payload=',\n'.join('"'+chunk+'"' for chunk in chunks)
    return '''let
    Encoded = Text.Combine({
'''+payload+'''
    }),
    Source = Json.Document(Binary.Decompress(Binary.FromText(Encoded, BinaryEncoding.Base64), Compression.Deflate)),
    Items = Table.FromRows(Source, {"pm","kindID","srcID","dstID","prodID","doneQty","postedQty"}),
    Typed = Table.TransformColumnTypes(Items, List.Transform(Table.ColumnNames(Items), each {_, Int64.Type})),
    Ledger = Table.AddIndexColumn(Typed, "docID", 1, 1, Int64.Type)
in
    Ledger'''
if __name__=='__main__':
    dest=ROOT/'artifacts/fabric-input/stocklens_ledger.pq'
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(generate())
    print(dest.name,dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest())
