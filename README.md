# StockLens | 棚卸し差異を伝票まで追う

**[StockLens を開く](https://stocklens-fabric-demo.rinenqa.workers.dev/)**　初回は「自社データを取り込む」で棚卸しを選び、列と数量の向きを確認します。翌月からは同じブラウザで「翌月・伝票を追加」。表示月や営業所を切り替えて比較し、「月別履歴」でCSVを保存できます。[毎月の使い方と保存範囲](docs/IMPORT.md)

**[チームで棚の見直しに回答する](https://stocklens-fabric-demo.rinenqa.workers.dev/#proposals)**　公開版では営業担当と倉庫担当を切り替えて体験できます。社内の接続版では提案を1件ずつ OneLake で共有し、元の帳票を持たない社員も回答できます。[設定と共有範囲](docs/IMPORT.md#提案事項一覧と回答履歴)

**[移動の割合を変えて、追加確認の価値を比べる](https://stocklens-fabric-demo.rinenqa.workers.dev/#field)**　同じ10万組で3方式を比較します。自社画面では過去の判定を営業所別に集計し、専用CSVで翌月の順位まで検算できます。[手順と検証条件](docs/FIELD.md)

**[移動伝票の候補を4方式で比較する](https://stocklens-fabric-demo.rinenqa.workers.dev/#proof)**　正解を決めた架空の1,000組で、両側の合計を見ると誤検出は80件から8件、見逃しは19件から48件に。さらに「入庫明細なしも確認」を選ぶと、候補は154組から166組、見逃しは38件、誤検出は10件です。300万明細の集計とは独立した検証です。[Power BIでの追試](docs/REVIEWS.md) · [手元の測定と月別の内訳](docs/MONTHLY.md)

**[棚卸しの伝票から翌月の点検順を試す](https://stocklens-fabric-demo.rinenqa.workers.dev/#monthly)**　2拠点から3拠点に増える見本で判定と順位の関係を試せます。[自社帳票の取り込みとFabricでの検算](docs/FLEX.md)

[Fabric の設定を1画面で確認](https://stocklens-fabric-demo.rinenqa.workers.dev/#rebuild) · [空のワークスペースで300万明細から翌月の点検順までを再現する手順](docs/REBUILD.md)

100営業所・60か月分の架空の棚卸しをPower BIとSparkで照合し、空のワークスペースでも再構築しました。別の月次試験は5か月・25万明細です。[試用容量で止まったときの再試行と所要時間](docs/MONTHLY.md)も記録しました。

**[300万明細のデモを開く](https://stocklens-fabric-demo.rinenqa.workers.dev/#demo)** · [ソースZIP](https://stocklens-fabric-demo.rinenqa.workers.dev/StockLens-source.zip) · [Power BIでの検証手順](docs/DETAIL.md) · [Fabric Sparkで300万行を再現](docs/FABRIC_LAB.md)

**[朝の5品で見つかる伝票を比較](https://stocklens-fabric-demo.rinenqa.workers.dev/#morning)**　直前3か月だけで毎月5品を選び直し、6配分を45か月で比較します。前月の数量一致に1枠を確保すると、一致合計は32枚のまま点検する伝票が1,146枚から1,128枚に減りました。架空データの結果で、人の時間短縮は未測定です。[月次集計から点検順までのFabricパイプラインと検証記録](docs/MONTHLY.md)も公開しています。

**[23位の片栗粉を、なぜ1位で点検するのか](https://stocklens-fabric-demo.rinenqa.workers.dev/#priority)**　「7月分を再確認済みにして比較」を押すと、優先を外した順位を試せます。Fabricの予約実行で算出した128品の順位と架空の判定を収録しています。[再現手順と検算値](docs/PRIORITY.md) · [3組の時間・見逃し比較](https://stocklens-fabric-demo.rinenqa.workers.dev/#study)

**[翌月まで追う](docs/CYCLE.md)**　「月次フォロー」で7月の片栗粉 T70811 の担当、原因、対策を記録し「8月分を反映」。翌月も差異が残り「再確認」になります。T72012 では9月に差異がゼロになる例を試せます。「時間と見逃しを測る」で目視と一致表示を比較し、CSVに保存できます。

**30秒で試す**　公開デモの「Delta照合」で各拠点5品のまま、継続確率を50%から25%へ。判定を優先すると、履歴順との発見数の差が64件増から201件減に逆転します。公開版は架空データの検算済み記録です。[接続版の手順](docs/FABRIC_LAB.md)では、OneLakeの4表から同じ値を直接取得できます。

福岡で11個不足し、大阪で11個余った片栗粉。移動伝票は計上済みでしょうか。デモで「Fabric分析」から福岡を選び、「一致した伝票と改善案」で **T72012** を開くと、出庫・入庫それぞれの棚卸数量と帳簿との差を比較できます。

**[原票確認から翌月の点検まで](docs/REVIEWS.md)**　ホームの「原票を確認して翌月の点検に反映」で判定を試せます。数量が一致しても原因を断定せず、営業所ごとの確認結果をファイルで統合します。

**営業所間の判定を試す**　公開デモで T72012 の「福岡と大阪の同時更新を試す」を開き、福岡、大阪の順に保存します。練習は画面内で完結します。[接続版](docs/REVIEWS.md)では非公開の Azure Blob に架空の判定を保存し、Power BI で照合と優先度を再計算します。本人1名、Mac 1台、2ブラウザで検証しました。実帳票のクラウド共有は対象外です。

**[点検順を変えて比較する](https://stocklens-fabric-demo.rinenqa.workers.dev/inspection/)**　別の合成実験600組では、優先順位を変えると継続差異を多く発見する一方で、他の差異を見落とす場合があります。[再現手順と架空の帳票](experiments/inspection/README.md)で175条件を独立に検算できます。

| 対象 | 検証した内容 |
|---|---|
| 明細300万行、伝票72,016件 | 同じPower BIモデルに保存し、DAXで数量照合 |
| 100営業所、60か月 | 商品別の取得を月単位に分割し、DuckDBで全月のハッシュを検算 |
| 全社TOP30、翌月候補 | 伝票と順位は再計算し、過去の予測成績を再利用しても6回の結果が一致 |

食品卸の棚卸しを題材にした個人開発用デモです。商品・拠点とすべての取引は合成した見本です。会社のデータ、顧客情報、接続先設定、認証情報を同梱していません。

[点検時間と見逃しを測る](https://stocklens-fabric-demo.rinenqa.workers.dev/#study)では、6枚ずつの目視と一致表示を3組比較できます。本人申告の比較CSVを複数選ぶと、各回の時間差の中央値と発見率をこの端末で集計します。

## Excel・CSV で自分の表を試す

[貼り付け画面](https://stocklens-fabric-demo.rinenqa.workers.dev/#import)で「見本を貼り付ける」→「分析を開始する」。福岡と大阪の差引は0円、絶対差異は6,600円です。見本は自社履歴に残りません。

自社の表は締め月・営業所・商品コード・差異数量の4項目から始められます。列ごとの記入例と5種類の見本Excelを用意しました。見出しごと貼り付けると、不足列や値の誤りを確認できます。取り込み後は「今のデータで使える分析」で、伝票や単価、何か月分の履歴が必要かを確認できます。

「自社データを取り込む」→「見本で試す・6業種のCSVを入手する」→「2拠点の照合を体験」→「伝票照合」。T72012で福岡の不足11個と大阪の過剰11個を確認します。[入力形式と詳しい操作手順](docs/IMPORT.md)

「自社の帳票で始める手順・見本CSV」から、水産卸・小売・製造・布地卸・通販・化学原料の架空CSVを保存できます。「水産卸」では実棚の不足0.6kgから未計上出庫0.5kgを引き、残る不足0.1kgを追えます。「小売」は不足を正とするPOS帳票、「製造」は塗料の仕入を扱います。別の見本や手元の帳票を使う前にデータをクリアしてください。

会社ごとに列と符号を設定できます。自社の帳票は初期設定でこのブラウザのIndexedDBに保存されます。原本は別途保管し、共用端末での保存は避けてください。見本とは別管理です。「Fabric照合」で選択月の全営業所の検算用DAXを保存できます。Power BIの実行結果を貼り戻すと、10列を全行比較します。接続版は本人が送信を許可したときだけ、数値をPower BIの一時表で再集計します。モデルに書き込まず、自動同期もしません。以下の300万明細の実験は別の合成データです。

## 配布物とデータの流れ

公開デモの「ソースと再現手順」からも同じ版のコードを入手できます。デモは静的HTMLで動きます。集計値と伝票は架空の見本で、Microsoftへの認証や組織のネットワークは不要です。ソースから単体版を生成するときは `npm ci` → `npm run demo` を実行してください。接続版と同じデータを用いますが、クラウドへの更新機能はありません。

- [集計メジャー](fabric/StockLens-detail.dax) と [伝票照合DAX全文](fabric/StockLens-transfer.dax) はPower BI用です。後者は2026年8月が対象です。
- [月別取得](pipeline/fabric_sync.py) は100営業所×500行の1か月分を1回のDAXで取得します。訂正の相殺後は最大49,254行。月ごとに営業所と商品順で並べたキー・数量からSHA-256を取り、[記録](src/benchmark.json) に保存しています。
- [独立したSQLによる検算](pipeline/check_operations.py) は元のParquetから同じ60個のSHA-256を作り直します。照合対象は差異が残る2,800,460件です。1か月が大きくなる場合は、月内を営業所範囲で分ける必要があります。
- [計測比較](pipeline/replay_check.py) の比較対象には全営業所の `sites` が含まれます。翌月の候補は `lists`、過去の成績は `scores`、選択した方式は `choices`、連続差異は `repeat` です。計測6回の明細は `src/benchmark.json` の `replay.runs`、全計算1回分の結果は `src/fabricRecord.json` にあります。

## 最短の試し方

1. 配布用HTMLをブラウザで開く。Microsoft アカウントやネットワークは不要。ローカルファイルの保存機能が制限されるブラウザでは、HTMLがあるフォルダで `python3 -m http.server 8080 --bind 127.0.0.1` を実行し、ループバックで開く。
2. 2026年8月・全営業所の「伝票照合」で「数量一致」を選ぶ。伝票 T72012 の福岡と大阪を比較し、大阪側の商品を押す。原因候補から対策登録画面へ進める。未計上分は同じ月・拠点・商品で合算する。数量一致は原因確定を意味しない。
3. 「翌月予測」で順位の決め方を変更。「的中率・外れた理由」で全拠点の自動選択と全期間方式の差が−54件になることを確認。直近12か月方式の4営業所は−46件。釧路を押し、直近3か月に差異のない51件の選定根拠を開く。各月の比較には予測時点までの情報だけを使う。
4. 「改善管理」で「全営業所」「検証例を見る」を選ぶ。名古屋と東京のごま油の差を確認し、4月に戻して観察中へ変わることを確認。対策の保存はブラウザ内に限定。
5. 「効果試算」で全営業所を選び、年間700時間・126万円という仮定上の差を確認。導入後の作成を55分に変えると200時間・36万円の増加に変わる。初期値は実績ではない。
6. 「Fabric検証」で全計算と再利用の各3回の中央値・範囲を比較。「6回の計測値と検算の範囲」を開く。下段には別計測の3回の集計時間、6,000組の一致、商品別60回の取得結果がある。単体版は元明細と同一性を確認した開発時の測定値を収録し、接続や再計測を行わない。
7. 「5条件比較」で改善対策の見直し効果が＋279件、季節変動は0件と確認。営業所を指定して採用方式、選定点数、翌月候補30件を開く。通常画面に戻ると通常データの翌月予測に切り替わる。

8. 「Fabric分析」で福岡営業所の差引額−1,250円と相殺で見えない額901,780円、全社の3か月連続482組を確認する。配布版にはFabricで取得して照合した記録を収録している。
9. 「反復試験」で各条件3回の結果を確認。単独5方式と選び方4通りを比較する。「5条件比較」は初回の詳細なので、3回の平均と数値が異なる。

## ソースから起動する

Node.js 22.23.4、npm を使用。ソースには架空の集計済みファイルを含む。プロジェクト直下で実行する。

```sh
npm ci
npm test
npm run dev
```

開発サーバーの案内に従い、ローカルで開く。配布版の生成は `npm run demo`。出力は `artifacts/demo/index.html` の1本で、接続処理は無効。ブラウザでの検証に使った見本と別のMac上のFabric結果を比較するテストは、接続結果がなければ1件スキップされる。中身は React、React DOM、Scheduler、Lucide を使用。第三者ライセンスは THIRD_PARTY_NOTICES.txt を参照。

## 300万行のモデル入力だけを作る

Python 3.13 を使います。下の例はmacOS用です。Windowsでは最初に `py -3.13 -m venv .venv` を実行し、続くコマンドの `.venv/bin/python` を `.venv/Scripts/python.exe` に置き換えてください。

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install duckdb==2.0.1 numpy==2.5.5 requests
.venv/bin/python pipeline/model_kit.py
```

一時フォルダで架空の元帳票を生成し、明細の全行検査と伝票の復号検査を行います。`artifacts/model-kit` に以下の5ファイルを作ります。既存フォルダへの出力は停止します。作り直すときは `--out artifacts/model-kit-2` のように新規の保存先を指定してください。

| 出力 | 用途 |
|---|---|
| stocklens_detail.parquet | 300万行。Power Queryで「明細」として取り込む |
| stocklens_ledger.pq | 空のクエリの詳細エディターに貼り、「伝票」として取り込む（72,016行） |
| StockLens-detail.dax | 明細テーブルに追加する集計メジャー |
| StockLens-transfer.dax | クエリビューで実行し、伝票72012の両側が −11 と ＋11、state が 2 と確認 |
| manifest.json | 出力件数と4ファイルのSHA-256 |

生成中はクラウドに接続しません。自社のPower BIで2表を保持する場合は[モデルの設定手順](docs/DETAIL.md)と組織の利用条件を確認してください。公開版のCSV分析や一時表照合にはこの準備は不要です。

## 生成と照合を再現する

Python 3.13 と DuckDB 2.0.1、NumPy 2.5.5 を使用する。以下は合成データを作り直すので、作業用のコピーで実行する。乱数シード付きの生成器で、既存の集計に依存せず元明細を作れる。

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install duckdb==2.0.1 numpy==2.5.5 requests
.venv/bin/python pipeline/generate.py
.venv/bin/python pipeline/documents.py
.venv/bin/python pipeline/check_selection.py
.venv/bin/python pipeline/check_diagnosis.py
.venv/bin/python pipeline/check_documents.py
.venv/bin/python pipeline/ledger_import.py
.venv/bin/python pipeline/prepare_ledger.py
.venv/bin/python pipeline/check_operations.py
.venv/bin/python pipeline/check_candidates.py
.venv/bin/python pipeline/check_detail.py
node pipeline/forecast_audit.mjs
.venv/bin/python pipeline/variants.py
node pipeline/score_variants.mjs
.venv/bin/python pipeline/verify_variants.py
.venv/bin/python pipeline/repeat.py
cmp artifacts/replicates.json pipeline/replicates.json
.venv/bin/python -m unittest discover -s pipeline -p 'test_*.py'
npm test
```

5条件の比較はネットワーク不要。variants.py が既存300万行の条件と追加4条件を処理し、artifacts/variants に中間ファイルを作る。score_variants.mjs は通常画面と同じ予測処理を実行。verify_variants.py が元明細から別のSQLで検算し、合格時だけ src/variants.json を置換する。検算は Python の assert を有効にして実行。開発時と同じ条件ならこれで元の JSON を再現できる。通常版の Fabric 更新では5条件の記録は変わらない。

repeat.py は初回の5条件に独立した乱数の2組を追加する。合計は5条件×3回×300万行。生成した月別的中数が同梱のDAX入力と同一なら cmp は出力せず終了する。既存の検証記録は上書きしない。ここまではFabricに接続しない。

check_selection.py は全営業所、3方式の選択と検証をSQLから再集計する。check_detail.py は2026年12月16日にクラウドで取得した照合値と比較する。いずれもクラウドへのアクセスは発生しない。生成データの一部には過不足の一致、棚札改善の検証例を設定した。datasets/scenarios.json は答え合わせ用で、予測ロジックは参照しない。

さらに集計済みの src/packed.json も再生成する場合は Java 21 とローカルSparkを用意する。JAVA_HOME は自分の環境に合わせる。

```sh
.venv/bin/python -m pip install -r pipeline/requirements.txt
.venv/bin/python pipeline/run.py
.venv/bin/python pipeline/verify.py
npm test
```

## 自分のFabric環境で照合する場合のみ

1. [明細モデルの手順](docs/DETAIL.md) に沿い `pipeline/prepare_detail.py` で明細とマスターを結合。Power Query Onlineで自分の非公開Blob上のParquetを取り込む。ファイル名や列の変更は行わずテーブル名を「明細」にする。`fabric/StockLens-detail.dax` の6メジャーを保存。クラウド側の料金とテナントの利用条件を事前に確認する。同じモデルに下記の手順で「伝票」を追加してから再分析する。
2. Power BI の Execute Queries が有効で、対象モデルの読み取りとビルド権限が必要。自分のEntra環境にシングルテナントのネイティブアプリを作成。戻り先は http://localhost:8765/callback 。Power BI Serviceの委任権限 Dataset.Read.All を使う。クライアントシークレットは不要。上記の権限は本人が読めるモデルに適用される。組織全体の同意は行わない。
3. `npm run build` と `.venv/bin/python -m pip install -r pipeline/requirements.txt` の後、`.venv/bin/python pipeline/dashboard.py` で起動。http://localhost:8765/ の初期設定欄にアプリID、テナントID、ワークスペースID、明細モデルIDの順で自分の識別子を入力。「Fabricから更新」を選び、本人としてサインインする。
4. 取得した集計が揃うと表示が切り替わる。接続版の再分析では保存した伝票をDAXで明細と照合し、モデルに書き戻さない。実データを使う場合は、拠点の単位・棚卸日・伝票の符号・単価・商品コード・データ保護要件を設計し直すこと。100拠点、各月各拠点500行、3万SKUの架空データ向けの処理を含む。

5. 「Fabricで再分析」で既存モデルに対し営業所別の相殺、連続差異、過去24か月の的中数、次月の30商品と採用方式を取得する。反復試験は同梱の合成データの月別的中数を一時的なDAXの表に渡す。モデルには書き込まない。成功時にだけ新しい結果を表示する。配布HTMLは再接続できない。
6. 直接確認する場合は fabric/StockLens-analytics.dax の各 EVALUATE を1本ずつ実行する。最後は100拠点×5方式×30品の15,000行。動的な方式選択と反復試験のクエリは pipeline/cloud_rules.py にある。

## 伝票照合と全社TOP30を検算する

手元で上記の prepare_ledger.py を実行すると、架空の伝票72,016件を stocklens_ledger.parquet に書き出し、全件を読み戻す。check_operations.py は元の明細と伝票ファイルをDuckDBで集計し、別実装で作った結果と比較する。計上済みも含む伝票全件、営業所と月の6,000組、2023年8月から37か月の全社順位1,110枠を照合する。クラウドの記録がまだない場合は比較保留と表示する。

### 伝票を取り込む（初回のみ、モデル編集者が実施）

1. 合成伝票の生成後に `pipeline/ledger_import.py` を実行し、`artifacts/fabric-input/stocklens_ledger.pq` を生成する。7列の圧縮配列に連番を付けた固定見本。外部データ接続は不要。元の明細クエリは変更しない。
2. [Power BI のモデル編集画面](https://learn.microsoft.com/en-us/power-bi/transform-model/service-edit-data-models) で「データの変換」→「データを取得」→「空のクエリ」を選び、テンプレートを上記ファイルの全文で置き換える。「次へ」で8列を確認し「伝票」と命名。すべて整数型。明細とのリレーションは作らず保存する。既に「伝票」がある場合は重複追加しない。
3. 「明細」「伝票」が並んだら「実行方法」→「全期間を再計算」。最初に伝票ID順で8列を全件照合し、3か月単位で未計上分と棚卸数量を結合する。伝票の不足や改変、対象テーブルがない場合は更新せず、手元の値による代用もしない。伝票に含めるのは月まで。日付の日は表示用のローカルデータを使う。
4. 必要なら `artifacts/fabric-input/ledger-august.dax` と `top-august.dax` をDAXクエリビューで1本ずつ実行する。`stocklens_ledger.parquet` は同じ8列をDuckDBで検算するためのファイル。

- 成功の目安は8月1,205件中、未計上分あり171件、数量一致8件。T72012は福岡−11、大阪＋11。全期間で数量一致208件。8月までの全社12か月順位の先頭はFD10001、818回、100営業所、12か月、純額−18,480円。金額だけで原因は決めない。
- 「全期間を再計算」は過去成績を使わずに再実行する。通常の再分析では保存した明細と選定ルールのハッシュが同じ場合だけ過去23か月の検算済み成績を利用し、最新月と次月候補は再計算する。照合不一致時は前回の表示を維持する。元の取込を変更したときは必ず先に「Fabricから更新」を行う。
- 伝票の数量一致から改善案を開くと下書きになる。現物と原票の確認後に「対策を保存」を押した場合だけブラウザに記録する。

### 6回の再分析を追試する

「全期間を再計算」「Fabricで再分析」を交互に3組実行する。完了のたびに次のコマンドで、本人のローカル環境に合成データの分析結果だけを1回分ずつ保存する。設定や認証情報は不要。実行ごとにファイル名の数字を1から6に変更する。

```sh
.venv/bin/python -c "import json,pathlib;json.dump(json.loads(pathlib.Path('artifacts/dashboard/snapshot.json').read_text())['fabric']['audit'],open('run-1.json','x'))"
```

6回分を揃えたら `.venv/bin/python pipeline/replay_check.py run-{1,2,3,4,5,6}.json` を実行する（zsh / bash）。入力・ルール・分析結果の一致、実行順と時刻の重複を確認し、各区間の中央値、最小値、最大値と結果のSHA-256を出力する。開発時の実測は `src/benchmark.json` の `replay` に収録。実行時間は環境で変わる。

## 構成

```mermaid
flowchart LR
 A[架空明細とマスター] --> B[非公開 Blob]
 B --> C[Power Query]
 C --> D[Power BI 明細と伝票]
 D --> E[DAXで相殺・月別の全社順位・連続差異・予測・採点]
 E --> F[Macの読み取り用サーバー]
 F --> G[StockLens]
 K[合成15試行の月別的中数] --> L[DAXで方式を選択し比較]
 L --> F
 H[架空の伝票4種] --> C
 D --> M[DAXで両拠点を照合]
 M --> F
 I[ローカルの集計済み見本] --> J[単体デモ]
 H --> J
```
