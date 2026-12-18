# StockLens の Fabric Spark 再現手順

2026年12月18日、西日本の Fabric 評価版の独立したワークスペースで、既定の Lakehouse を指定し、[StockLens-Lab.ipynb](../fabric/StockLens-Lab.ipynb) のコード5セルを実行した。4表を Delta に保存後、読み直して値を照合した。最終出力は `STOCKLENS LAB VERIFIED`。セッションを停止し、再度開いて結果が保存されていることを確認した。

[翌月の点検順](PRIORITY.md)は、追加の月次表と担当者の確認履歴を読み、Spark SQLで再集計する。

## 手元で用意するもの

[環境の準備](REPRODUCE.md)に従い Python の依存関係と Node.js 22、npm の依存関係を用意する。ローカル Spark は不要。プロジェクト直下で次を実行する。

```sh
.venv/bin/python pipeline/model_kit.py --lab
```

出力先は `artifacts/lab-kit`。同名フォルダを上書きしないため、再生成時は `--out artifacts/lab-kit-2` など新しい場所を指定する。元の帳票には触れず、一時ディレクトリで合成データを生成する。manifest.json に4ファイルの SHA-256 が入る。

1. [Fabric の試用条件](https://learn.microsoft.com/ja-jp/fabric/fundamentals/fabric-trial)を確認し、利用可能な容量に自分だけの検証用ワークスペースを作る。この4表は手動実行。[月次フォロー](CYCLE.md)は別の追記専用表と共有用フォルダを使い、期限付きで月次実行を設定した。
2. 新しい Lakehouse を用意する。Files 直下に **stocklens_detail.parquet、stocklens_ledger.parquet、cases.jsonl** だけをアップロードする。既存の同名ファイルは置き換えない。
3. ワークスペースで「インポート」→「ノートブック」→「コンピューターから」で **StockLens-Lab.ipynb** を選ぶ。「データ項目の追加」から手順2の Lakehouse を既定にする。
4. 内容と接続先を確認して「すべて実行」を選ぶ。最終セルの `PASS DELTA` が4回と `STOCKLENS LAB VERIFIED` を確認してセッションを停止する。既存表は上書きせず読み直す。結果が違うときは入力を確認し、新規の Lakehouse で試す。
5. 試用容量は期限付き。期限前に必要な成果を手元に残す。元の3ファイルと Notebook から再生成できる。公開デモは固定の検証記録を使い、接続版は従来の Power BI モデルを読み取る。「Delta照合」は下記の手動更新で OneLake に接続する。

## 何が一致したか

入力は架空の300万行と伝票72,016件。別実験の600組はアプリと同じコードで事前に作った順位と模擬した翌月の結果。採点前のデータを渡し、Spark SQL で採点した。以下は保存した表を再読込した時の出力。検証用の SHA-256 は並べ替えた値から計算し、表では先頭16桁だけを示す。検算には全64桁を使う。

| Delta 表 | 検算範囲 | SHA-256先頭 |
|---|---|---|
| sl_lab_v1_monthly | 月・営業所別の対象品目数、差異品目数、純額、相殺後の絶対額、計6,000組 | 19fafad8e7b97c8c |
| sl_lab_v1_top30 | 最終12か月の30品。商品ID、発生回数、拠点数、月数、純額 | 246f0d87d227da77 |
| sl_lab_v1_controls | 未計上分のある10,157伝票について同月と59通りの別の月の一致数 | 1edee63f2190cbbd |
| sl_lab_v1_scores | 5方式×継続率5通り×点検枠7通り、各13項目 | af631740927534d9 |

同月208件に対し、別の月でも159〜216件、中央値183件。数量一致だけでは原因を確定できない。別実験で継続率50%、両拠点で各5品の条件では、同一移動を重複除外すると、履歴順168枚、判定優先466枚。実際の削減額や効果を測ったものではない。順位生成、追加の4,500万行の比較実験、再標本化は端末で行った。

## 検算の対応

- [元データの生成](../pipeline/generate.py)と[伝票の生成](../pipeline/documents.py)は固定条件。月次は DuckDB で営業所・月・商品別に相殺後、営業所・月ごとに集約。全国順位の基準は [expected.json](../pipeline/expected.json) の rank。
- [伝票の対照実験](../pipeline/review_audit.py)は DuckDB と NumPy、[600組の採点](../pipeline/verify_workload.py)は Python の集合演算で照合。別の定義への変更や実データへの適用では基準の再設計が必要。
- Notebook のソースは [fabric_lab.py](../pipeline/fabric_lab.py)。生成には `python3 pipeline/build_lab.py` を使う。アカウントID、Lakehouse ID、認証情報は含まない。

## アプリから4表を直接読む

1. [接続版の準備](DASHBOARD.md)に沿って本人用の設定を用意する。既存の Power BI 用のアプリ登録に Azure Storage の委任スコープ `user_impersonation` と、自分の Lakehouse への読み取り権が必要。このスコープはユーザーの権限に応じて書き込みも許し得る。StockLens の Delta 読み取り部は [OneLake DFS](https://learn.microsoft.com/ja-jp/fabric/onelake/onelake-access-api) に GET だけを送る。共有判定用のストレージアカウントは不要。
2. ローカルの `artifacts/dashboard/onelake.json` に、以下の例の名前を自分の検証環境に置き換えて保存する。スキーマを使わない場合は schema に空文字列を指定する。認証情報や URL は書き込まない。設定は公開対象外。
   ```json
   {"workspace":"Example Lab","lakehouse":"SampleInventory","schema":"dbo"}
   ```
3. 接続版の「Delta照合」→「OneLake に接続」でサインインし、元のタブで「4表を更新」。成功すると「直接取得済み」となる。「取得日時と検算の根拠」に行数とハッシュを表示する。使用後に「接続を解除」を押す。認証情報はプロセスのメモリ内だけに保持し、公開版は認証も取得も行わない。
4. 公開デモでは、同じ「Delta照合」で取得記録を確認できる。棚卸月のずれを15か月から1か月に変えると216件から185件になる。各拠点5品のまま継続確率を50%から25%にすると差し引き64件増から201件減になる。

初版の固定実験に限定するため、[読み取り部](../pipeline/delta_read.py)は4表の Delta ログのバージョン0を確認し、そこに列挙された有効な Parquet だけを一時保存して DuckDB で読む。バージョン1が取得前後に見つかった場合、削除ベクトル・未知の形式・不足・検算不一致がある場合は更新を停止する。一般の更新履歴や実データを扱うコネクタではない。変更した入力を再計算する処理、定期同期、書き戻しは含めていない。

2026年12月18日、実機で4表184ファイル、6,265行を照合。最初の取得は1,627 ms、接続版のボタンからの再取得は1,618 ms。認証時間と画面描画を除いた2回の観測値。切断後の再取得が止まり、取得記録を表示することも確認した。月次等の4表は「Delta照合」で利用し、既存画面のデータソースは変更していない。商品名と営業所名は端末側の架空マスターで表示する。
