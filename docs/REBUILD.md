# 空のワークスペースで集計と順位を再現する

[設定と再現のチェックリスト](https://stocklens-fabric-demo.rinenqa.workers.dev/#rebuild)で手順を確認できます。チェックは操作メモです。公開版から Fabric への接続や実行はありません。

## 入力を作る

[開発環境](REPRODUCE.md)を準備し、空の作業コピーで実行します。検証用の架空データ専用です。組織の実データや稼働中の領域は使いません。

```sh
.venv/bin/python pipeline/model_kit.py --lab
.venv/bin/python pipeline/cycle_next.py
.venv/bin/python pipeline/october.py
.venv/bin/python pipeline/compare_month.py
node --input-type=module -e "import fs from 'node:fs'; const {events}=JSON.parse(fs.readFileSync('src/priorityRecord.json')); fs.writeFileSync('artifacts/cycle/board.json',JSON.stringify(events),{flag:'wx'})"
```

新しい非公開ワークスペースに空の Lakehouse を作り、Files に次の10ファイルだけを置きます。今回は既存の試用容量を使用しました。容量・権限・試用期限を先に確認してください。

|手元のフォルダ|Files からの配置先|ファイル|
|---|---|---|
|artifacts/lab-kit|直下|stocklens_detail.parquet、stocklens_ledger.parquet、cases.jsonl|
|artifacts/cycle/60|stocklens_cycle/incoming/60|detail.parquet、ledger.parquet、最後に READY|
|artifacts/cycle/61|stocklens_cycle/incoming/61|同じ3ファイルを10月分から配置|
|artifacts/cycle|stocklens_cycle/tasks|board.json のみ。2伝票の架空の判定6操作|

## ノートブックと実行条件

1. [fabric](../fabric) の3本をインポートし、それぞれ「データ項目の追加」から同じ Lakehouse を既定にします。同名の項目がある場合はワークスペース名も確認します。
2. 初回だけ [StockLens-Lab](FABRIC_LAB.md) をすべて実行し、Delta 4表の検証後にセッションを停止します。
3. パイプラインで AppendMonth に StockLens-Cycle、RankNext に StockLens-Priority を指定します。AppendMonth の緑のチェックから RankNext へ成功時だけ接続します。RankNext の全般で再試行を有効にし、固定90秒、最大2回。検証後に保存し、1回実行します。予約は不要です。[容量制限と再試行の記録](MONTHLY.md)も参照してください。
4. [OneLake 設定](FABRIC_LAB.md#アプリから4表を直接読む)を新しい保存先に合わせ、接続版の「月次フォロー」→「設定と再現」→「OneLake に接続」→「接続先と全件照合」を押します。終了後は「Delta照合」から切断できます。

## どこまで一致すれば成功か

[照合処理](../src/rebuildLogic.js) は初期4表の全6,265行とハッシュ、月次5版（v0〜v4）の全826枚と前月の再確認、6操作の順序、11月の全135品の順位と入力識別値を調べます。読取中に月が変わる可能性があるため、処理中は完了後に再照合します。アプリは集計や更新を起動しません。公開デモの確認欄は保存済みの結果です。

同じアカウントの別ワークスペースで、公開版 3ab642d のコードから再生成した入力10ファイルを読み戻し、内容を照合しました。既存の Delta 表と順位ファイルはコピーしていません。月次が先に届いたときは未確定と表示しました。Power BI モデル、別テナントの権限、他社システムの自動取込はこの試験の範囲外です。

2026年12月18日（日本時間）の新規パイプラインでは、23時55分22秒に月次追加が始まり72秒で成功。23時56分35秒からの順位計算も35秒で成功し、再試行はありませんでした。接続版でPC幅とスマホ幅の両方から未確定表示を確認し、完了後に再取得すると全件一致しました。初期集計、入力配置、認証はこの時間に含みません。新しい予約は作成していません。
