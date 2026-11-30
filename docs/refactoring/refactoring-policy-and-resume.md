# Jot2D リファクタリング方針と再開手順

## 現在の合意（2026-11-30）

ユーザーは633行の構成で今回のリファクタリングを一区切りとし、mainへのマージ・Pushを明示的に承認した。200〜500行という従来の目安に合わせるための追加分離は今回の完了条件に含めない。状態の所有、依存の明示、UI・挙動・保存互換性と検証を優先した現在の責務境界を採用する。以降の過去の「active・未完了」「最終形の選択待ち」は当時の記録であり、この最新判断を優先する。

正式反映はdevelopを先行させ、mainへ通常merge・Push後、developをmainへff-onlyで同期してPushする。両作業フォルダのruntime-version.jsを再生成し、local／tracking／実際のoriginのmain・developが同じcommitを指すことを確認する。最終commit IDはGitの各refを参照する。今回の区切りはクレジット切れによる途中停止ではない。

この文書は、会話やクレジットの継続に依存せず作業を再開するための入口である。ユーザーと合意した方針、未完了の範囲、次の判断基準を保持する。変更履歴は[composition-root.md](composition-root.md)、現在の配置は[implementation-map.md](implementation-map.md)、正式な内部設計は[モジュール構成](../../spec/architecture/モジュール構成.md)を参照する。

## 1. 合意した目的

`app.js`を、UI・モデル・操作状態・描画・保存読込を直接実装する巨大なモジュールから、各機能を生成し、依存関係を接続して起動する側へ近づける。今回の最終構成は、ユーザーが承認した633行とする。当初の200〜500行は規模の目安であり、行数だけを合わせるための分離は行わない。

ただし、行数を達成するために巨大な別ファイルへ移したり、細かい関数ファイルを大量に作ったりしない。保守・機能追加・テストがしやすい責務境界を優先する。必要な接続が残る場合は理由を説明し、目標達成を装わない。今回の633行の採用理由と既存ownerの境界は[現在の責務境界](current-boundary-assessment.md)に記録する。

ユーザーは長時間の段階的な実装を許可している。「無理に終わらせる必要はない」「今後の開発に過不足なく良い単位で分離する」が最新方針であり、残りクレジットに合わせて設計を急いだり、分離数を固定したりしない。

2026-11-29の最新再開指示に従い、週枠の残量が2%を下回った時点で新たな分離を停止する。残量はusage toolの100−usedPercentとして確認する。停止時は現在の単位の検証・Commit・Pushを終え、developの後にmainへ反映して同期する。全体目標や責務境界を縮小しない。以前の50%／5%条件と停止checkpointは過去の記録として扱う。

## 2. 維持するもの

- UI、操作手順、計算結果、モード遷移、取消、Undo／Redoと履歴のまとまり。
- `.jot2d`の保存形式、過去データの移行、IDと投影参照、Blockの親子関係。
- 既存GeometryのObject同一性、参照を張り直す時機、cache無効化、Solver失敗時の復元範囲。
- 現在のテストが保証する挙動。テストを通すために期待値を都合よく変えない。

仕様変更が必要ならAGENTS.mdに従ってユーザーへ確認する。明らかなバグは既存仕様の範囲で修正できる。以前のSolver修正・Offset問題の対応履歴と、今回の純粋な責務分離を混同しない。

## 3. 責務と配置の基準

| 場所 | 主な責務 | 持ち込まないもの |
| --- | --- | --- |
| `src/document/` | Documentの値、外観、階層、順序、定義の照会 | DOM、イベント、操作中の一時状態 |
| `src/geometry/` | 幾何計算、参照、投影と読取り | UI、履歴、操作の開始／終了 |
| `src/constraints/`・`src/solver/` | 拘束の照会・再接続・求解と数値的な再試行方針 | DOM更新、入力イベント、履歴確定 |
| `src/editing/` | 編集scope、Selection、session、snapshot復元、モデル編集 | DOM入力の解釈、Canvas命令 |
| `src/commands/` | 一つのユーザー操作の開始・検証・確定・取消、必要な求解・履歴の調整 | アプリ全体を自由に操作できるcontext |
| `src/ui/` | 表示情報のHTML化、DOM更新、入力解釈、操作への通知 | モデルやsessionへの無断の直接書込み |
| `src/rendering/` | 解決済み情報の描画、Canvas状態の管理 | Document編集、履歴、コマンドの確定 |
| `src/persistence/` | 保存・読込候補の生成、形式検査、互換性、ファイルsession | 編集中モデルの無条件な破壊、UIの直接操作 |
| `src/parameters/` | Parameter名前空間、評価、依存と適用 | 任意のUI／アプリglobal |
| `src/diagnostics/` | 診断・計測と描画の観測 | 通常機能を代わりに所有する実装 |
| `src/testing/` | ブラウザテストの準備・状態照会・シナリオ支援 | 通常機能の所有、アプリ全体の可変context |
| `src/application/` | 機能単位の生成・接続と狭い公開API | 巨大なapp context、モデル編集やDOM表示の再実装 |
| `app.js` | 機能の構築・接続・公開と起動、条件付きテスト支援の組立て | モデル更新・UI実装・計算処理の集中 |

この表は、既存フォルダを生かす基本方針である。新しい上位の機能組立てモジュールが必要なら、実際の依存を見て導入する。最初から固定の階層を押しつけず、`app.js`をそのまま移した別の巨大な組立てモジュールも作らない。

## 4. 分離を採用する判断基準

1. **状態と更新を同じ所有者へ集める。** 変数だけを移してsetterを増やすのでなく、開始・更新・確定・取消・resetを関連する責務でまとめる。
2. **UIからは操作として依頼する。** 値の照会とモデルの変更を区別し、表示コードがDocumentやsessionを直接変更しないようにする。
3. **依存を明示する。** 現在scopeの取得、必要な照会、編集操作、通知などを限定した引数で受け取る。`app`や巨大なcontextを渡さない。静的な型・codec等への依存と、実行時に変わるscopeへの依存を区別する。
4. **既存の所有者を利用する。** 同じ責務なら既存モジュールへ統合する。ファイルを作ること自体を目的にしない。
5. **振る舞いの境界でテストできること。** 状態遷移、拒否時の無変更、求解失敗の復元、参照同一性、保存互換性を検証する。関数の場所や内部名だけを固定するテストは増やさない。
6. **依存が減ったか確認する。** コールバックが過剰になったら、境界の切り方や残る共通状態を再検討する。状態の循環参照を隠すためだけのadapterを恒久設計にしない。

実行順序を保つための一時的なadapterは許容するが、残っている理由と次の分離先を記録する。従来のclassic script／namespace方式は維持しており、現段階ではES Modulesやビルド方式変更を同時に進めない。

## 5. 現在地と残作業

2026-11-30のToolbar履歴接続単位ではapp.jsは633行、非空白585行（八つの段階コメントを含む）。AST監査ではroot164文・301束縛、構築339非空白行とbind8行、別名・設定65行、条件付きtest hooks127行。rootの後段可変参照・代入はゼロ。これは構文上の計測であり、即時callbackや初期化順の安全性を単独で証明しない。空行整理による減少と共有依存の分離による減少を区別する。ユーザーはこの633行の構成を今回の最終境界として採用した。正式反映と同期は上記の現在の合意およびsection 8のリリース地点に従う。

前回2026-10-24の停止時点（develop e84648b）ではapp.jsは2,208行、非空白1,756行、root493文、条件付きtest hooks362行。rootの可変参照は五つで、最新の監査と再開候補はsection 8の停止地点を参照する。目安200〜500行には未到達である。

前回2026-10-21の再監査基準（develop caf19a0）ではapp.jsは2,924行。非空白2,433行のうち、create系構築・接続1,266行、条件付きtest hooks438行、call一文の関数237行。root構築209文・複文callback30個・root let8個を確認した。旧46dd77dを同条件で再現して比較した。現状owner、初期化順と次の実装単位は[composition root再監査](bootstrap-boundary-audit.md)とsection 8を参照する。全てを単純な移動・削除対象とは扱わない。

Document／Workspace、Geometry read、solver・constraint、command／session、描画、UI、保存読込の各ownerは分離済み。appには依存の構築・接続と操作固有のcallbackが残る。modeはDrawOperationLifecycle、最後の生pointerはPointerInteractionControllerのsessionへ移管した。同期済みmodel別名とSolverの接続・scope切替手順はEditingScopeBindingへ移管した。後段で生成するconstを読むcallbackは残るため、読み取る時機と公開→bind／startの順を保つ。可変参照がゼロであることを、循環依存の解消や構築境界の完成とは扱わない。

残る中心は、既存ownerを用いる機能単位の組立て、残る更新責務とownerの整合、初期化とbind／startの段階、test hooksの公開境界である。modeは複数のcommandとtestから更新されるため、既存Lifecycleの遷移APIと同じsessionで所有する。Document固定参照と現在Block scope参照、取消・reset・復元の違いを維持する。

最後の性能traceは生成ownerのConstraintCommitCommandへ、参照を外す注記コピーの表示値変換は既存ClipboardTransferへ統合済み。共有外観UIの組立てはAppearanceUIへ集約した。PropertiesのController／Viewの結線は既存PropertiesDisplayへ集約した。Canvas context menuの操作結線はCanvasContextInteractionへ集約した。拘束・寸法開始準備はDrawOperationLifecycle、角度間隔寸法開始はDimensionPlacementCommandへ統合した。Geometry削除時の操作終了はGeometryDeletionCommandへ統合した。拘束の共有装飾と保存metadataはConstraintPersistenceへ統合した。Annotation Parameter候補の読取り検証はParameterNamespaceへ統合した。Canvas描画診断groupの五部品の組立ては既存CanvasRenderTestDriverへ集約した。Canvas pressの選択事前処理も同じCanvasSelectionInteractionへ統合した。Canvasの表示座標・navigation・surface等はCanvasDisplayへ二段階で集約した。command panel／PNGと通常pointerの入力振分けは既存CanvasInputBindingへ統合した。五つのcommand inputの組立てはCanvasCommandInputsへ集約した。press／hoverの共通hit queryと注記interaction hitはCanvasHitInteractionへ集約した。最新の構築依存再監査を終え、特殊寸法callbackは既存DimensionValueCommandへ統合した。PointUsageを描画側へ共有して依存を削減した。command targets／Sketch styleも描画側へ共有した。Geometry描画群の組立てはGeometryDisplayへ集約した。通常content／export／interactive描画の接続は既存CanvasDisplay.createRenderingへ集約した。通常矩形選択の適用はCanvasSelectionInteractionへ集約した。Instance参照元の矩形追加はInstanceCommandInputへ集約した。固定拘束の三照会はConstraintReferencesへ集約した。拘束所属付与・モデル挿入はConstraintCommitCommandへ集約した。operandのSketch関係はSketchContextへ集約した。Hatchの既存content／Layerを包むだけの分割は見送る。小関数の移動だけで数百行へ届くとは見積もらない。

各区切りの履歴・検証は[composition-root.md](composition-root.md)、現在の配置は[implementation-map.md](implementation-map.md)へ記録する。今後の機能開発でも順番・file数・task数を固定せず、実際の変更に必要な責務境界を選ぶ。今回採用した633行の境界、UI・挙動・互換性・状態ownerを基準とし、500行以下を目的とする自動的な追加分離は行わない。

## 6. 実装・検証・履歴の進め方

- サブエージェントは使わない（ユーザーの明示指示）。
- 2026-11-29の最新指示による停止条件は週枠残量2%未満。以前の50%／5%／70%／60%条件は過去の記録として扱う。停止時は検証・Commit・Push後、develop先行・main最後・両ブランチ同期の手順を守る。
- 開始時にAGENTS.md、Gitのbranch／status、関連仕様・テストを確認する。既存の無関係な変更を混ぜない。
- 責務としてまとまった単位で実装し、差分を確認し、関連仕様を更新して検証・Commit・Pushする。将来の原因調査で区切りを追える履歴を残す。
- 構文は`npm run check`、単体は`npm run test:unit`。関連E2Eを実施し、全体完了前には全体E2Eも確認する。
- `.test.js`の変更は分離した責務の境界検証や読込一覧の更新に必要な範囲とする。テストの整備だけで分離が進んだことにはしない。
- 新module追加時は`index.html`、`tools/check-syntax.js`、必要なら`tools/run-unit-tests.js`の明示的な単体一覧、`tests/e2e/unified-ui.spec.js`の読込順期待を更新する。script順とapp内の初期化順の両方を確認する。factoryへ渡す各portについて、後で初期化されるconst／letの直接捕捉がないか確認し、従来どおり操作時に読む入口はgetter／委譲callbackで接続する。
- binding削除の監査では、未使用宣言だけでなく開始時に比べて新しい未束縛参照が増えていないことも確認する。削除後に別の機能から使われていないか、Babel scope等で参照先を照合する。
- E2E実行中にアプリのソースを変更しない。長時間のテストは同じprocess/sessionを追跡し、出力待ちのtimeoutだけで再起動しない。
- 過去の「今回はテストをスキップ」はその時点だけの許可。今後の常時スキップには引き継がない。
- originは`https://github.com/mssei1515/cad`。通常の作業branchとdevelopへのPushは継続許可がある。最新developからcodex/*の作業branchを作成し、現在のbranchはsection 8とGitで確認する。統合・検証・Push後は取り込みを確認して作業branchを整理し、未統合・調査中のbranchは保持する。
- 通常は作業branchで進める。停止時にこの区切りをdevelop／mainへ統合し、mainを最後に反映する。各抽出の途中では自動リリースしない。
- Commit後には`npm run write:runtime-version`を実行する。生成物はGitに含めない。

2026-10-02、コードcommit `4ead051`に対する全E2E327件が成功した（19.5分、exit 0）。構文347件・単体785件も同じコードで成功済み。全体リファクタリングの完成とは区別し、以後コードを変更した場合は変更に応じて再検証する。Offset問題の過去の判断・修正は履歴に残っているため、古い進捗記録の「未回答」だけを根拠に同じ質問や修正をやり直さない。

## 7. 全体の完了条件

責務が複数ファイルになっただけでは完了としない。以下を現物で確認する。

- `app.js`が主に機能の生成・接続・起動を担い、数百行程度という目標に照らして説明できる構成になっている。
- 状態の所有者と更新APIが明確で、元のglobal依存が別ファイルに移っただけではない。
- UI・動作・保存互換性が維持され、既存テストと必要な全体検証が通っている。
- 仕様と実装配置が一致し、未解決の不具合・未検証項目を隠していない。
- 差分確認、Commit、許可された範囲のPush、実行コミット情報更新が済んでいる。

## 8. 区切り・再開地点の記録

### 633行の構成を採用して正式反映（2026-11-30）

ユーザーは現在の633行の構成を今回の区切りとして承認し、mainへのマージ・Pushを依頼した。app.jsは633→633行、非空白585行で製品・test・loaderの変更はない。直前の全E2E589件（全50file、23.2m、exit 0）と、同一コードに対する構文641ファイル・全単体2,769件・起動5条件をリリース根拠とする。713入力のうち追跡中の711入力が全E2Eの基準commit 636c8d95から変わっていないことと、Git管理外fixture二件のSHA-256不変を照合する。

今回の文書変更をdevelopへ先行統合し、mainを最後に通常merge・Pushする。直後にdevelopへ戻ってmainのrelease merge commitをff-onlyで取り込み、developもPushする。両作業フォルダの実行versionを更新し、local／tracking／実originのmain・developが同一commitであることと未コミット変更なしを最終確認する。今回の分離はここで一区切りとし、追加の設計は今後の機能開発で必要になった範囲から行う。


### 最新633行の責務境界と全体検証（2026-11-30）

基準developは636c8d954f17b214b579ac8d5c97a5892434700e、作業branchはcodex/current-composition-validation。製品・test・loaderに変更はなく、app.jsは633→633行、非空白585→585行。全treeが直前の検証済み実装5d08f548と一致する。

[現在の責務境界](current-boundary-assessment.md)を最新の633行・root164文／301束縛・42 arrow・test factory127行へ更新した。各ownerの役割、フォルダ配置、残る遅延接続と初期化順を確認し、全支援へのDocument操作の一括配布や単純なfile移動を採用しない理由を記録した。200〜500行の目安は未達、全体目標はactive・未完了であり、最終形の変更やmain反映は行わない。

最新コード636c8d95に対する性能回帰を含む全E2E589件（全50file、23.2m、exit 0）が成功。713入力と開始HEAD不変、全spec一覧一致、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を確認した。構文641ファイル・全単体2,769件・関連単体53件、起動5条件とnative factory42回／公開API204項目の比較は、直前の実装5d08f548と636c8d95の全tree一致および二つのローカルfixture不変を確認して再利用した。この単位では製品・testの変更と単体の再実行は行っていない。全体目標はactive・未完了、mainは最後に反映する。

証跡はTEMP cad-current-composition-validation-*。selection／list、source-hashes（713入力と開始HEAD）、filter-environment、e2e log／receipt／last-run、最新AST audit、単体等のreuse根拠、reviewed blob一覧とCommit／merge／refs helperを対応付ける。途中再開時はlive-runの記録だけで稼働中と決めず、同じexec handleまたは記録したCLIの実プロセスを確認する。観測のtimeoutだけで検証を再起動しない。


### Toolbarの履歴操作を実ownerへ接続（2026-11-30）

基準developは70b606f0a2313a30358908cd93226426a92e1407、作業branchはcodex/toolbar-history-ownership。

PresentationFeature.createToolbarは任意のhistory featureを受け、状態表示用のactiveと編集ボタン用のundo／redoを実Controllerから選ぶ。明示readHistory・undo・redoはundefined／nullも含めて優先し、その操作の既定値を選ばない。継承元にある指定も従来のdestructuringと同様に受け付け、history未指定時は既存の個別操作だけを使用する。状態照会は従来と同じ裸関数、ボタンには元の実関数を直接登録し、DOM receiver・event・返値・例外を保つ。既存createToolbar／createEditingBinding／prepareWorkspaceの公開入口、構築→bind→startの順、DocumentとBlockのlive履歴切替を維持する。新しい履歴・snapshot・復元方針・全機能contextを作らず、既存src/application/presentation_feature.jsとui／editingの責務境界を用いる。

app.jsは634→633行（1行減）、非空白586→585行。root164文は不変で、束縛304→301。rootが履歴三操作を個別に選び直す接続を除いた。保存v26と通常の操作・履歴算法は不変。200〜500行の目安は未達、全体目標はactive・未完了、mainは最後に反映する。

構文641ファイル・全単体2,769件・関連単体53件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E368件（25file、5.0m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。native ToolbarViewの状態表示・編集bindingを含む42回のfactory引数と公開test API204項目が旧／新一致。旧root・Presentation本体の逆変換一致、HistoryController・EditHistory・ToolbarView・Document・公開APIとscript一覧不変も確認。この単位では全E2E未実施。初回起動probeの旧commit期待によるtimeoutはTEMP probeを修正して解消した。途中のE2Eは継承option互換性を維持する修正前候補を121件目の段階で意図的に中断し、その証跡をTEMPのobsolete-*へ保持した。成功結果は修正後の再実行である。全体目標はactive・未完了、mainは最後に反映する。


### Documentテスト支援の操作接続（2026-11-30）

基準developは08d4b2562b8d05c37410e78498c2a4d562f25e94、作業branchはcodex/document-fixture-operations。

DocumentTestDriver.createBrowserSupportForWorkspaceは、受け取ったresetModelState・resetHistory・serializeModel・loadModelDataと、既存履歴観測のreadHistoryを凍結したoperations recordで返す。モデルや履歴を別途所有せず、操作ごとのscopeと既存callbackの参照・引数・返値・例外を維持する。HatchTestDriver.createForCanvasはreset・履歴reset・serializeの三操作、DrawingOrderTestDriver.createForCanvasはそれらと履歴観測の四操作だけを取り出す。各driverの明示optionはundefined／nullを含めて優先し、raw createForWorkspaceと従来の個別注入を維持する。callbackは元のbare callで実行する。Documentの公開documents groupとBrowserTestApiの公開契約は変えず、operationsを公開hookへ展開しない。通常機能、保存v26、Canvas viewとediting recordは拡張しない。

app.jsは634→634行、非空白586→586行、root164文・304束縛で行数は不変。保存・履歴操作の重複した個別接続を既存Document支援の所有境界へまとめた単位であり、依存graphそのものの削減や200〜500行の達成とは扱わない。新規file・mutable context・全driver registryは追加しない。

構文641ファイル・全単体2,767件・関連単体20件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。Hatch・描画順・保存安全性・Document bookmarkを含む関連E2E368件（25file、5.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。旧／新のraw Hatch・DrawingOrder入力を含む39回のfactory引数と公開test API204項目が一致した。Document支援にはresetHistoryを追加注入し、operationsを追加公開しているため、その新入口そのものの全引数一致とは区別する。旧root・fixture本体の逆変換一致と通常owner・script一覧不変も確認。この単位では全E2E未実施。直前の全E2E589件成功checkpointは5e639212／develop6679a0dであり、今回の変更後の全体成功とは扱わない。全体目標はactive・未完了、mainは最後に反映する。


### 作図コマンド参照の追加分離案を一時試作（2026-11-30）

基準developはe929b54b8eea3e45cc5efdde957c4044cacceaf2、作業branchはcodex/drawing-boundary-feasibility。実アプリは634→634行でコード変更はない。BasicDrawingToolsの四つの公開済みactorを共有する一時試作ではapp.jsが635行、root305束縛へ増えた。native input／Toolbarを含む43 factoryと公開API204項目は旧／新一致したが、使わないTrimへの準備依存とAPI面が増えるため採用しない。全単体・全E2Eは未採用案には実施していない。

詳細は[責務境界の再監査](current-boundary-assessment.md)の一時試作の節へ記録した。現コードは直前の全単体2,766件・全E2E589件成功時のままで、入力一致を照合する。全体目標はactive・未完了、完了方針の選択は未回答、main最後と残量2%条件は変更しない。

### 現在の責務境界を再監査（2026-11-30）

基準developは6679a0d6915c05d18405413ae70308f453602346、作業branchはcodex/composition-boundary-review。app.jsは634→634行、非空白586→586行でコード変更はない。通常側の42 arrowと条件付きtest factory一つ、直接の代入／分岐ゼロ、root164文・304束縛を現物で確認した。test factory127行を除く部分は507行だが、全体が500行以下になったとは扱わない。

[責務境界の再監査](current-boundary-assessment.md)に、所有者、残る遅延接続、フォルダ配置、採用しない単純な移動／共有context案、全E2E589件成功とのコード一致を整理した。200〜500行の目安は未達であり、全体目標はactive・未完了、main最後の方針は継続する。

### Geometry読取の計測判断をProfilerへ統合（2026-11-30）

開始基準developは034aa88ba8ddf5c0c6c93fd15768b5db81891230、作業branchはcodex/profiling-read-binding。開始週枠残量58%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

InteractionProfiler.forCategory(category)は、指定したカテゴリを既存workへ渡すcallbackを返す。binding時には時計・callback・計測状態を読まず、新しいmutable stateを持たない。実行時の有効判定は既存workのparent frame guardが担う。非計測時およびstart後のphase外ではcallbackだけを実行し、計測時は既存の自己時間・入れ子処理・例外時finallyをそのまま使う。callbackをbare call・引数ゼロで一度呼び、実返値と元例外を保持する。複数のカテゴリbindingとProfiler instanceは独立し、binding後のstart／stopを実行時に反映する。

app.jsはGeometry readerへforCategory("geometryReads")の結果を渡す。Profiler.activeとworkの別名を組み合わせて判定する処理をrootから除く。既存のwork自体に非計測時のpass-throughがあるため、新しい判定や計測区分は追加しない。既存work／phase／start／stop本体、GeometryReadModelと読取cache、Presentation、DocumentWorkspace、UI、保存v26、公開test APIを維持する。カテゴリfactoryのAPI面は一つ増えるが、DOMやモデルへの依存はなく、既存diagnostics/interaction_profiler.jsの責務に置き、新しいfileやloaderは追加しない。

app.jsは635→634行（1行減）、非空白587→586行（1行減）、空行削減はない。root165→164文、束縛305→304、別名設定67→66非空白行。構築339行・bind8行・startup12行・条件付きtest hooks127行とroot可変参照／代入ゼロは不変。200〜500行の全体目標は未完了。

既存active guardの旧callbackと新bindingについて、disabled／phase外・入れ子read／work／phase・callbackのreceiverと引数・結果identity・元例外・後続sample・再startを同じ時計で比較する。binding時に他のProfilerの時計を読まないことと、カテゴリ間の独立も確認する。root／Profilerの逆変換一致、既存work・phase本体と読取module・script一覧不変を照合する。

構文641ファイル・全単体2,766件・関連単体6件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。性能回帰を含む全E2E589件（全50file、25.4m、exit 0）が成功。713入力と開始HEAD不変、全spec一覧一致、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。GeometryReadModelを含むnative factory40回の引数と公開test API204項目が旧／新一致。既存work／phase本体とGeometry reader・script一覧も不変。最新の全E2E成功はこの変更を含むコードであり、過去の4f65f27のcheckpointより後の結果となる。

この単位では性能回帰を含む全specを実行し、関連E2Eだけで全体成功とはしない。次も状態とscopeの所有者を優先し、rootに新しい計測判断や任意のapp contextを持ち込まない。

### 分離後のrootに残る未使用参照を整理（2026-11-30）

開始基準developはc00107b981425a847a40a4c5c4d029eb35a6b94b、作業branchはcodex/root-dependency-pruning。開始週枠残量59%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

Canvas入力とToolbar用に共通のコマンド表を追加する案は、現在の段階では入力mapを包む構造とAPI面が増え、生成順の説明も複雑になる割に責務を明確にしないため見送る。新しい全command registryやapp contextは導入しない。

分離後もrootで取り出していたsetHint・draw・parameterNamespace・blockProjections・resolveGeometryRef・pointerMoveScheduler・sameArcEndpoint・pngRenderingと、参照先の整理によって不要になる中間geometryReads・constraintCandidatesを除く。各機能が保持するpresentation、Parameter名前空間、投影／Geometry読取、scheduler、拘束候補、PNG rendererの実体と公開APIは維持する。これは新しい責務の抽出ではなく、完了した分離に合わせてrootの不要な依存を除く単位である。配置やfileは追加しない。

Babelのlexical bindingで八つの参照が未使用であることと、二つの中間参照が除去対象の宣言だけから使われることを確認する。残るrootの未使用bindingはゼロ、新たな未束縛参照や代入もゼロ。164箇所の関数呼出しは引数・callback本文と順序を含め一致する。実browserで八つのreadonly recordにある十項目がown data propertyでありgetter／setterを持たないことを確認し、読取り削除による初期化・cache・例外の変化を避ける。元の生産側moduleとtest publication・script一覧は変更しない。

app.jsは638→635行（3行減）、非空白590→587行（3行減）、空行削減はない。root167→165文、束縛315→305、別名設定70→67非空白行。構築339行・bind8行・startup12行・条件付きtest hooks127行とroot可変参照／代入ゼロは不変。200〜500行の全体目標は未完了。既存テストの期待値や性能上限は変えず、この単位ではテストfileを変更しない。

構文641ファイル・全単体2,764件・関連単体22件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E368件（25file、5.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空。native factory39回の引数と公開test API204項目が旧／新一致。八つの実readonly recordの十項目がown data propertyであること、164関数呼出しの順序・引数・callbackが不変、未使用bindingゼロ、新たな未束縛参照ゼロを照合した。既存moduleとテストfileは不変。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）まで。この単位の関連検証と区別する。次も実featureの状態とscope・初期化順を優先し、目標行数のためだけに中間objectやAPIを増やさない。

### Blockレイアウトの生成とコマンド接続を所有者へ統合（2026-11-30）

開始基準developは642dada66499328beb4ccc90983b6740e83088f9、作業branchはcodex/block-layout-ownership。開始週枠残量59%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BlockEditingFeatureのprepared入口createForWorkspaceWithLayoutは、既存GeometryReadServicesを通じてBlockLayoutを一つ生成し、既存の編集・session・queryを組み立て、同じlayoutを公開する。createPlacementForLayoutはProperties panelと、保持するlayout／interactionのgeometry-mode判定・Selection clear／求解・履歴を既存配置factoryへ接続する。createCommandsForLayoutは同じ参照関係・注記boundsから選択queryを組み立て、Block完成処理へlayoutの境界照会を渡す。履歴callbackは生成時の値をdefaultにし、明示command optionは既存spread規則で上書きできる。新入口ではlayoutの境界照会を優先し、raw入口の明示注入APIはそのまま維持する。外部のInstance編集・Properties・drag・fixtureは公開された同じlayoutを共有する。

レイアウトの生成位置だけを、read context生成直後からBlock featureの生成直前へ移す。native BlockLayoutの構築はreadonlyなcapabilityを捕捉するだけで、モデル／annotation bounds／catalogを照会せず、Geometry変更・UI・求解・履歴を実行しないことを確認する。実際の照会は従来どおり操作時であり、モデルやscopeのsnapshotを保持しない。配置、選択query、command、Viewの生成・公開・bind・開始の順序、Block sessionとWorkspace／bound editingの区別、実Geometry同一性、UI・保存v26を維持する。layoutの生成が失敗した場合は後続のBlock actorを生成せず、既存のView publicationも変更しない。新しいmutable slot・global・全機能contextは追加しない。

配置は既存application/block_editing_feature.jsのまま、幾何照会の実装はgeometry/block_layout.jsに維持する。applicationの機能生成とgeometryの計算責務を混ぜず、新しいfile／loaderは追加しない。新APIの入口は増えるが、同じBlock featureに異なるlayoutを接続する余地を減らす。

app.jsは642→638行（4行減）、非空白594→590行（4行減）、空行削減はない。root168→167文・315束縛、構築343→339非空白行。bind8行・別名設定70行・startup12行・条件付きtest hooks127行とroot可変参照／代入ゼロは不変。200〜500行の全体目標は未完了。

既存の実Block actor・遅延Viewport・bound scope、配置anchorと直交回転・preview／pointer／Selection／ID共有・panel復元、権限拒否・取消・求解失敗・constructor失敗へ新経路を追加する。layoutのcold生成と同じcallbackの共有、後からのGeometry変更、独立sessionと失敗時の未公開状態も検証する。旧root／既存BlockEditingFeature本体への逆変換一致、GeometryReadServices／BlockLayout／Canvas／test publication／script一覧不変を照合する。

構文641ファイル・全単体2,764件・関連単体46件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。Block固定・保存安全性・Document bookmarkを含む関連E2E368件（25file、5.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空。native Block layout・編集actor・配置・選択・完成と既存product／test支援を含む39回の生成引数、公開test API204項目が旧／新一致。旧rootと既存BlockEditingFeature本体の逆変換一致、GeometryReadServices・BlockLayout・Canvas view・script一覧不変も照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）まで。この単位の関連検証と区別する。次も既存featureの状態とscopeの境界を優先し、constructor列挙の移動や大きなapp contextは作らない。

### 編集サービスとCanvasから拘束・Block・Offset支援を接続（2026-11-30）

開始基準developはeb9ee341cfa101809f8e4b47578e9dac33694e96、作業branchはcodex/editing-test-bindings。開始週枠残量59%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

ConstraintTestDriver.createBrowserSupportForEditing、BlockTestDriver.createBrowserSupportForEditing、OffsetTestDriver.createForEditingは、既存SketchSolvingFeatureのediting recordとCanvas scene featureから必要な実actorだけを取得し、それぞれの従来入口をnamespaceのmemberとして呼ぶ。拘束支援はgeometry・scope query・求解・analysis・Solver・checkpoint・許容誤差とCanvas座標／寸法placement／Sketch表示／fit、Block支援はgeometry・Solver・求解とCanvas／placement／fit、Offset支援はgeometry・求解・checkpointとCanvas／Selection clear／fitを利用する。計28の対応付けを各支援が所有し、rootが個別に組み合わせる箇所を減らす。依存graph自体が28本減ったという意味ではない。

editing recordの十参照とCanvas viewの十参照は拡張しない。通常機能の生成、実モデル・bound editing scopeとWorkspace.currentの区別、操作時query、既存factoryのreceiver・実引数・返値・元例外・生成順、公開test APIと保存v26を保つ。新しいmutable slot／model snapshot／globalや全driver registryは作らない。driver選択と固有のcommand・履歴・ファイル操作はrootが明示する。

追加入口によるAPI面は増えるが、共有serviceの組み合わせを各fixture ownerへ集約する。配置は既存testingの三fileに留め、通常機能からtestingへの依存や新file／loaderを追加しない。単なるconstructor列挙の移動や一つの巨大なcontextへの統合は行わない。

app.jsは645→642行（3行減）、非空白597→594行（3行減）、空行削減はない。root168文・315束縛、構築343非空白行・bind8行・別名設定70行・startup12行とroot可変参照／代入ゼロは不変。条件付きtest hooks130→127非空白行。200〜500行の全体目標は未完了。

既存拘束の実Geometry／projection同一性・scope差替え・参照依存順序・強制commitのSolver復元・例外、Blockの実Geometry／live Solver・hover・投影寸法・入れ子constraint・placement・失敗、Offsetの実primitive／checkpoint／reload・Workspaceとbound editingの区別・selection／pointer／pending／scale変化・求解失敗へ新経路を加える。旧root／raw driver本体への逆変換一致、product editing record／Canvas view／test publication／script一覧不変も照合する。

構文641ファイル・全単体2,762件・関連単体29件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。Block固定・保存安全性・Document bookmarkを含む関連E2E368件（25file、5.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空。native factory31回の引数・公開test API204項目が旧／新一致。旧rootとraw driver本体の逆変換一致、product editing record・Canvas view・script一覧不変も照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）まで。この単位の関連検証とは区別する。次も既存featureが保持するscopeと依存の境界を優先し、各段階の初期化順を根拠なく変更しない。

### Document読込と編集resetの初期化手順を統合（2026-11-30）

開始基準developは72d46d33c7c7b87702a28075a57e10552e122617、作業branchはcodex/document-load-lifecycle。週枠残量60%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

DocumentEditingReset.prepareApplicationは、読込用DocumentApplicationと、後から完成する編集resetの接続をまとめる。既存prepareのguard付きresetを先に生成し、persistence.createApplicationへ渡した後、同じpreparationを返す。reset actor自体は従来どおり全編集ownerの生成後にcreateForWorkspaceで公開する。Sketch TreeはreadSketchTreeをcapture／restoreの実行時に読み、native Treeのreceiver・引数・返値・例外を保つ。createApplicationは元のbare callを保つ。constructorの失敗時にはpreparationを返さず、新しいmutable slot・model snapshot・Document状態や履歴の別所有者を作らない。DocumentWorkspace／DocumentFileFeature／HistoryControllerの生成・状態・保存v26・UIと既存raw APIは不変。

既存application/document_editing_reset.jsの責務内へ置き、新しいfileやloaderは追加しない。DocumentWorkspaceへUIやreset actor群を持ち込まない。追加APIの分だけ入口は増えるが、呼出側で二つの初期化段階を誤って組み合わせる余地を減らす。最終bindのactor選択と順序はcomposition rootに残す。

app.jsは649→645行（4行減）、非空白600→597行（3行減）。差分のうち空白1行は旧prepareとapplication生成の間の区切りであり、責務分離による減少とは区別する。root170→168文、束縛316→315、root可変参照・代入ゼロ。条件付きtest hooks130非空白行は不変。全体の200〜500行目標は未完了。

既存resetの全effect失敗境界と二段階のDocument clear、Workspace／Solver切替、実読込とID復元・不正data拒否の比較へ新経路を加える。初期化前resetのguard、Treeの遅延参照と差替え、receiver・引数・返値・元例外、独立preparationとconstructor失敗を検証する。旧root／native reset本体の逆変換一致と既存persistence・file・history・test publication・script一覧不変も照合する。

構文641ファイル・全単体2,762件・関連単体52件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。保存安全性・Document bookmarkを含む関連E2E360件（24file、5.1m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空。native factory31回の引数・公開test API204項目が旧／新一致。既存処理本体とscript一覧も不変。この単位では全E2E未実施。起動確認の一時補助scriptが旧commitの表示を待つ設定だったため一度timeoutとなったが、待つcommitを実際の開始HEADへ訂正し、同じproductコードの5条件が成功した。

最新の全E2E589件成功は4f65f27（25.4m）まで。この単位の関連検証とは区別する。次も既存featureのscope・状態・起動順の境界を優先し、全driver registryや巨大なapp contextは作らない。

### Canvas viewを五つのobserver支援へ適用（2026-11-30）

開始基準developは9c9d72c99b9deeec0cb0711edbccc2230ded3a88、作業branchはcodex/canvas-observer-bindings。開始週枠残量61%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

PropertiesTestDriver.createBrowserSupportForCanvas、SketchTreeTestDriver.createForCanvas、SplineTestDriver.createBrowserSupportForCanvas、HatchTestDriver.createForCanvas、DrawingOrderTestDriver.createForCanvasは、既存Canvas sceneのviewからDOM・Viewport・寸法表示／placement／layout・Selection clear・resizeを取得し、sceneのgeometry・fit・sketch style・overlayとともに各raw入口へ渡す。Window namespaceのmemberとして従来のfactoryを呼び、receiver・実引数・実返値・元例外と生成順を維持する。PropertiesのconstructionAlphaはraw ForDisplay入口の既存default／明示override規則を保つ。Sketch TreeのCSS取得は既存の操作時queryのまま、Splineのbound editing観測とWorkspace transfer／Clipboardの区別も保つ。viewの十参照を拡張せず、model snapshot・全driver registry・新しいmutable slot／globalを追加しない。モデル操作・履歴・Clipboard・各commandなど固有の依存はrootが明示する。既存raw APIとUI・保存v26は不変。

前単位で公開した同じCanvasの実actorを再利用し、product側のviewや生成処理は変更しない。新しい五入口によるAPI面は増えるが、driverごとにview依存を解決し、選択・順序を大きな別rootへ移さない。dimensionDisplay／dimensionLayoutの中間別名を除き、普通の操作でも必要なplacementだけをnative Workspaceのreadonly data recordから取得する。型とactorは同じで、この別名整理にcallback実行・model読取りはない。配置は既存testingの五fileに留め、新しいfileは追加しない。

app.jsは653→649行（4行減）、非空白604→600行（4行減）、空行削減はない。root171→170文、束縛318→316、別名設定72→71非空白行。構築340行・bind8行・startup12行は不変、条件付きtest hooks133→130行。root可変参照・代入はゼロ。旧root／五driver本体への逆変換一致、Canvas view・raw display・test publication・script一覧不変を照合する。旧／新rootの実browser比較でnative product／render factory十回とtest driver十九回の実引数の型・別名関係、公開API204項目の順序・descriptor・関数名／引数数が一致。200〜500行の全体目標は未完了。

既存Propertiesのcold／atomic generation・live state・Alpha defaultと明示値・復元、Sketch TreeのGeometry／scope置換／CSS／fixture失敗、Splineのbound scope／操作状態／実Geometry転送／例外検証へCanvas経路を追加する。Hatchと描画順は実factory引数比較と既存E2Eで確認する。既存期待値・性能上限・timeoutは変えない。

構文641ファイル・全単体2,761件・関連単体18件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E342件（22file、4.9m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変、native factory29回の引数・公開test API204項目の旧／新一致を照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）までで、この変更後の関連検証と区別する。次も実featureが保持するscopeと依存を優先し、constructor列挙だけを移す巨大なregistryは作らない。


### Canvasのviewを既存三driverへ接続（2026-11-30）

開始基準developは8a4f331d962514723896c0a3042f33da0b79f96f、作業branchはcodex/canvas-test-view。開始週枠残量61%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのscene段階は、実sceneとreadonlyなviewを返す。viewの十参照はdocument・canvas・ctx・Viewport・interaction・controls・scheduler・layout・dimensions・drawに限定し、同じCanvasの既存actorとcallbackを保持する。model値・scope・Selection・表示stateのsnapshotを作らず、各actorの操作時queryを使う。recordだけをfreezeし、ctxやcontrols等のstateは既存ownerが更新する。Solver・DocumentWorkspace・Parameter・履歴・ファイル・test registryをviewへ加えない。既存CanvasDisplayの生成・公開・guardとraw APIを維持し、test moduleをproduct側から参照しない。CanvasTestDriverのsession段階createSceneForCanvas、AnnotationTestDriver.createForCanvas、DimensionTestDriver.createBrowserSupportForCanvasが、実sceneとviewを既存factoryへ接続する。native actor・receiver・引数数・実返値・元例外とdriver生成順を維持する。Canvas driverは同じprepared APIのmemberとしてraw createSceneを呼び、注記／寸法は元のnamespaceのmemberとしてraw入口を呼ぶ。driver選択と固有のmodel操作・command・layerは条件付きrootに残し、全driver registryや巨大なcontextは追加しない。

rootのctx二箇所とdimension label別名、DOM／Viewport／寸法表示と入力／描画更新／schedulerの個別対応付けを除き、三つの支援に同じCanvas scene featureを渡す。普通の描画・編集は既存ownerのまま。public viewによるAPI面は増えるが、Canvas内のobserverやview拡張が使える実actorに限定し、private browserViewへ別用途の参照は加えない。controlsは既存の表示段階から同じ参照を渡す。配置はproduct側をapplication/canvas、支援側をtestingの既存fileとし、新しいfileやloaderを導入しない。

app.jsは659→653行（6行減）、非空白610→604行（6行減）、空行削減はない。root171文は不変、束縛319→318。構築340非空白行・別名設定72行・bind8行・startup12行は不変、条件付きtest hooks139→133行。root可変参照・代入はゼロ。旧root／CanvasFeature／三driver本体への逆変換一致、raw display・render支援・test publicationとscript一覧不変を照合する。旧／新rootの実browserでnative product／render factory十回とtest driver十九回の実引数の型・別名関係、公開API204項目の順序・descriptor・関数名／引数数が一致。200〜500行の全体目標は未完了。

viewが同じ十actorだけを保持し、modelを読まずCanvas contextを再取得しないこと、controls stateの更新を同じ参照で観測すること、別scene生成後も先のsceneが保持されることを確認する。既存三driverのcold construction・live scope・描画／寸法／注記結果・元例外の検証へCanvas経路を加える。既存期待値・性能上限・timeoutは変えない。

構文641ファイル・全単体2,761件・関連単体55件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E342件（22file、4.9m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変、native factory29回の引数・公開test API204項目の旧／新一致を照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）までで、この変更後の関連検証と区別する。次もテスト支援の依存を実featureの境界で整理し、全体contextへの単なる移動を避ける。


### Selection編集・Parameter適用へ求解編集依存を接続（2026-11-30）

開始基準developは81b366929c382cb4389b117b0f57929aee037982、作業branchはcodex/selection-parameter-solving-roles。開始週枠残量62%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

SelectionEditingFeature.prepareのcreateForDrawingWithSolvingは、求解機能のeditingからeditingScope・Geometry・solving・analysisの四参照を既存の作図向け生成へ渡す。DeletionとClipboardの実actor・default・順序・公開guardを維持する。CutはDocumentWorkspace.workspace.current、Paste／copy payloadは渡されたeditingScope.currentを操作時に使う既存の区別を統一しない。ParameterEditingFeature.prepareForWorkspaceのcreateApplicationWithSolvingは、editingScope・checkpoint・Parameter安定化・acceptErrorの四参照を既存適用生成へ渡す。namespaceはDocumentWorkspace.parameters、現在namespaceはWorkspace、安定化対象とlocal recoveryは編集中scope、全体復元はDocument履歴として区別する。各namespaceへの既存member callと実返値・原例外を保持し、実actor完成後だけClipboard／applicationを公開する。失敗時は前の公開先を保持する。共有editingの十参照を増やさず、モデル値のコピー・新しいslot／global・UI／保存v26変更を加えない。

Selection固有のannotation・Spline・権限・drag reset・画像・Clipboard codecと、Parameter固有のBlock伝播・Document履歴・stored definition安定化・読込・選択解除はrootに残す。共有する八箇所の対応付けを各ownerへ移し、rootは二箇所で同じ編集依存を渡す。追加二入口のAPI面は増えるが、全体contextやfactory registryへ広げない。既存application各機能に配置し、新しいfileは追加しない。

app.jsは661→659行（2行減）、非空白612→610行（2行減）、空行削減はない。root171文・319束縛は不変、構築342→340非空白行。別名設定72行・bind8行・startup12行・test hooks139行は不変、root可変参照・代入はゼロ。旧root／二feature本体への逆変換一致、求解ownerとDeletion・Clipboard・Parameter application／script一覧不変を照合する。旧／新rootを実browserで比較し、native product factory九つとtest driver十九回の実引数の型・別名関係、公開test API204項目の順序・descriptor・関数名／引数数が一致。行数より、操作時scopeと復元先を各ownerに残すことを優先する。200〜500行の全体目標は未完了。

既存の実ClipboardCommand／SessionによるCut拒否・保持とPasteの限定rollbackへ新経路を追加し、scope切替・payload・通知がraw／prepared経路と一致することを確認する。実Parameter適用の成功・拒否後の復元にも新経路を追加し、modelを先読みせず、あとで変わったeditingScopeで安定化することとfactory失敗後の旧application保持を確認する。既存期待値・性能上限・timeoutは変えない。

構文641ファイル・全単体2,760件・関連単体63件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E313件（20file、4.4m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変、native factory28回の引数・公開test API204項目の旧／新一致を照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）までで、この変更後の関連検証と区別する。次も共有する依存を各機能の開始・確定・取消／復元の意味でまとめ、巨大な別rootやmodel snapshotへ置き換えない。


### 寸法値編集と拘束確定へ同じ求解編集依存を接続（2026-11-30）

開始基準developは4f65f27e2d84ed7376d53eb6c0f03a9a37950784、作業branchはcodex/constraint-solving-roles。開始週枠残量62%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

ConstraintEditing.prepareForWorkspaceのcreateDimensionValuesWithSolvingと、createForWorkspaceのcreateCommitWithSolvingは、求解機能が返すeditingの必要な四参照を既存factoryへ接続する。寸法値編集は初期Solver・checkpoint・Parameter安定化・acceptError、拘束確定はcheckpoint・solving・Parameter安定化・acceptErrorを使う。editing.parametersは安定化actorであり、DocumentWorkspace.parametersの式／名前空間とは区別する。実namespaceの注入は既存寸法準備が担う。既存raw API・bare receiver・実返値と元例外を維持し、rootが元の位置で各生成を開始する。拘束確定とIntentResolverの双方が成功してから同じ既存commit recordを公開し、固定Selectionはその成功世代の入力snapshotを使う。生成失敗やcohortの後続読取りが、先行公開と固定Selectionのcheckpointを置き換えない。共有editingの十参照を増やさず、新しいslot・modelコピー・globalや保存形式変更を加えない。

Offset draft・annotation・モデル照会・同期Instance編集、拘束のinsertion／redundancy／reference state・solve preparation・line collapse queryとUI／履歴通知は各機能固有としてrootへ残す。追加二入口のAPI面は増えるが、二箇所が同じ求解編集依存を使うことを明示する。既存application/constraint_editing.jsに配置し、小さなfileを追加しない。

app.jsは665→661行（4行減）、非空白616→612行（4行減）、空行削減はない。root171文・319束縛は不変、構築346→342非空白行。別名設定72行・bind8行・startup12行・test hooks139行は不変、root可変参照・代入はゼロ。旧root／ConstraintEditing本体への逆変換一致、求解owner・寸法／拘束command・求解準備／初回寸法scaling・script一覧不変を照合する。旧／新rootの実browser比較では、native product factory六つとtest driver十九回の実引数の型・別名関係と、公開test API204項目の順序・descriptor・関数名／引数数が一致。200〜500行の全体目標は未完了。

寸法の生成順・実actor・live scope・拒否／例外時の復元とtemporary solver設定の既存検証へ新経路を追加する。拘束ではcohort checkpointの一度の読取り、固定Selectionでの成功世代再利用、commit／Intentの失敗後の保持を実ownerで確認する。初回寸法の未公開commitを持つfixtureは元の対象範囲を保ち、新規作成は実browserで確認する。既存期待値・性能上限・timeoutは変えない。

構文641ファイル・全単体2,758件・関連単体87件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E275件（17file、3.9m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変、native factory25回の引数・公開test API204項目の旧／新一致を照合した。この単位では全E2E未実施。

最新の全E2E589件成功は4f65f27（25.4m）までで、この変更後の関連検証と区別する。今後も共有編集依存を広い全体contextへ変えず、各機能固有の開始・確定・復元の責務を優先する。


### 求解機能が共有する編集依存を三つの機能へ接続（2026-11-30）

開始基準developは0a411743140ab64780c9dfea3025d1ae885847ca、作業branchはcodex/solving-editing-roles。開始週枠残量63%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

SketchSolvingFeatureのcontextが返すcreateSolvingWithEditingは、既存createSolvingを同じ位置で完了・公開してから、既存actorとreadonlyなeditingを返す。editingは初期Solver・scopeQuery・solveState・analysis・acceptError・checkpoint・Geometry・editingScope・solving・Parameter安定化の実参照十個に限定する。初期Solverと、native求解生成時にeditingScope.solverから取得するbackendは区別する。モデル／scopeの現在値を先読みせず、現在scopeは各既存callbackが操作時に読む。BasicDrawingTools.createEditingWithSolving、DerivedInstanceFeatureのcommand段階createEditingWithSolving、Canvas interaction sessionのcreatePointerWorkspaceWithSolvingは各必要な参照だけを既存factoryへ対応付ける。raw API・各actor・生成／公開／guard・失敗回復を維持し、DOM・UI・履歴・ファイル・test registryをこの組に集めない。新しいmodel stateやmutable slot・global state・保存形式変更は追加しない。

作図編集・派生Instance編集・Pointer workspaceの三箇所で繰り返していた求解用の依存を、求解ownerが公開する同じeditingから取得する。checkpoint・Solver・安定化を各呼出しで選び直す負担を減らす。機能固有のplacement／入力・投影・serialize／rebind・Block・drag・表示通知はrootに残す。十参照の組と四つの入口によるAPI面は増えるが、求解と編集の接続範囲に限定する。全機能contextやfactory registryにはしない。ファイル配置は既存application各機能とCanvas配下を維持する。

app.jsは675→665行（10行減）、非空白626→616行（10行減）、空行削減はない。root171文は不変、束縛318→319、構築356→346非空白行。別名設定72行・bind8行・startup12行・test hooks139行は不変、root可変参照・代入はゼロ。既存root・四module本体への逆変換一致、新しい未束縛参照なしを照合。旧／新rootを実browserで比較し、native product factory四つとtest driver十九回の実引数の型・別名関係、および公開test API204項目の順序・descriptor・関数名／引数数が一致した。200〜500行の全体目標は未完了。

構文641ファイル・全単体2,756件・関連単体178件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。全E2E589件（全50file、25.4m、exit 0）が成功。713入力と開始HEAD不変、全spec一覧一致、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。native factory23回の引数と公開test API204項目も旧／新で一致。

前回の全E2E589件成功は22684c3までであり、この変更後の結果とは区別する。今後も編集の意味とownerを優先し、既存一行factoryや条件付きtest wiringを巨大な別rootへ移して行数だけを減らさない。


### Canvas sceneのhit・Selection描画接続を集約（2026-11-30）

開始基準developは6196ab0dda25095e80f2ffd77395e834218f3389、作業branchはcodex/canvas-selection-view。開始週枠残量64%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのscene段階にcreateHitScene／createSelectionFrameを追加した。同じ注記bounds、寸法traversal、Instance source／command、投影feature、Canvas、Selection clear、presentation、pointer schedulerとPNG command queryを既存hit／frame factoryへ接続する。rootはfactoryと、その位置で完成したhit scene・drag query・作図／Offset previewを選ぶ。拘束編集・Propertiesは複数機能の接続を担うため親のapplication層に残し、Canvasの依存を広げない。配置は既存application/canvas内を維持する。

生成factoryは元と同じbare receiverで一引数／二引数、実返値・原例外と各生成位置を保持する。recordDrawはframe生成では実行せず、描画時に同じ実schedulerの現在のmemberをゼロ引数で呼び、その返値・例外を維持する。実Workspaceのfrozenなtraversal関数をscene準備で保持する。hit・Selection・寸法とframeの状態や計算は既存ownerに残し、raw APIと先行公開、UI・保存v26を維持する。追加二入口のAPI面は増えるが、rootがview内部の部品を組み合わせる依存を減らす。新しいfile／global／mutable contextやモデルコピーは加えない。

app.jsは682→675行（7行減）、非空白633→626行（7行減）、空行削減はない。root171文は不変、束縛319→318、構築363→356非空白行。別名設定72行・bind8行・startup12行・test hooks139行は不変。旧rootへの逆変換一致、既存CanvasFeature本体は二つの入口とtraversal接続以外が一致、CanvasDisplay／hit／Selection／矩形とscript一覧不変を照合する。全体の200〜500行目標は未完了。

構文641ファイル・全単体2,754件・関連単体152件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E232件（12file、3.1m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は22684c3までで、この変更後の関連検証と区別する。次も既存ownerの責務と段階を優先し、一行のfactory呼出しをまとめるだけの巨大な別rootや全体contextへ置換しない。


### Canvas viewのOffset・preview・startup・注記editor準備を集約（2026-11-30）

開始基準developはd8cc59d2b826eb2bdcd5b98ab949c1f57c986162、作業branchはcodex/canvas-view-preparation。開始週枠残量64%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのscene段階へcreateOffsetForAuthoring／createCenterlineWithPreview／createStartup／createAnnotationEditorを追加した。同じCanvasのctx・surface・寸法placement／input／painter・geometry・hostとresizeを既存の作図・presentation・注記ownerへ接続し、13箇所のview依存の対応付けをrootから除く。各native生成と状態の公開・guardは既存ownerが担い、rootは元の各位置で段階を開始する。

private browserInputを表示と入力の役割に合わせbrowserViewへ改称し、同じCanvasのctxとpresentationの実参照を加えた。readonlyなview接続に限定し、Solver・履歴・ファイル・Parameter等を集める全体app contextにはしない。新しいmodel／scopeコピー・global state・可変slot・rollbackは追加しない。四つの入口は各実ownerのmember callで元のreceiver・引数数・返値・原例外を保持する。editor hostは生成時に現在のcanvas.parentElementを読み、version callbackはそのまま渡して既存startupが必要な時点で読む。

ctx・surface・drawDimensionの三つのroot別名を除き、test queryだけが必要とするctxは既存canvasHostから明示して渡す。app.jsは688→682行（6行減）、非空白639→633行（6行減）、空行削減はない。root171文は不変、束縛322→319、構築369→363非空白行。別名設定72行・bind8行・startup12行・test hooks139行は不変。旧rootへの逆変換一致、既存CanvasFeature処理はprivate名とreadonly参照の追加以外が一致、作図・注記・presentationとscript一覧不変、新しい未束縛参照なしを照合した。200〜500行の全体目標は未完了。

各native生成の実Object・callback・三つの座標／描画部品を比較し、host変更後の再生成、versionの遅延読取り、四つの生成失敗と元scene公開の維持を確認した。既存raw API、UI・履歴・保存v26は不変である。新入口の分だけAPI面は増えるが、他機能がviewの内部構造を組み立てる責務をCanvasに留める。

構文641ファイル・全単体2,752件・関連単体126件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E232件（12file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変を照合した。初回は229件目で実行が途切れたため、process／serverの終了とソース不変を確認して全232件を再実行し、この完走結果で検証した。この単位では全E2E未実施。

直近の全E2E589件成功は22684c3までで、この変更後の関連検証と区別する。次はnormal featureが保持すべき依存と初期化段階を再監査し、巨大な別rootや全体contextへの置換を避ける。

### Canvas context sceneをstartと入力bindで共有（2026-11-30）

開始基準developは22684c30fb61c82163c0daf26f9aa5b9bcd88008、作業branchはcodex/canvas-context-owners。開始週枠残量65%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのscene段階にstartContextScene／bindSceneInputを追加した。同じ実context sceneをrootから両入口へ渡し、そのstart関数とdrawingOrder.topmostOwnerの対応付けをCanvas ownerへ移す。drawingOrderOwnerの正規化も既存DrawingOrderの実関数を同じ入力へ渡し、rootはDocument層の関数とcontext scene内部の照会を結び付けない。candidate表示と並べ替えの実関数は元の位置でrootへ公開する。

既存startContextInteraction／bindInputと下位の明示関数APIは維持する。新入口二つによるAPI面は増えるが、起動と入力が同じscene cohortを使うことをrootへ明示する。startは元と同じbare・一引数、入力factoryはbare・三引数で呼び、返値・原例外・bind順を保つ。実context scene・DrawingOrder command・DrawingOrder namespaceは既存のfrozen recordで、元と同じ関数を渡す。照会結果やmodel／scopeをコピーせず、owner queryは操作時に現在scopeを読む。new file・global state・mutable slot・rollbackは加えない。

app.jsは692→688行（4行減）、非空白642→639行（3行減）。削除したalias宣言後の空行一行の調整を含む。root171文は不変、束縛324→322、構築370→369非空白行、別名設定74→72行。bind8行・startup12行・test hooks139行は不変。rootへの逆変換一致、既存CanvasFeature本体は二つの追加入口と公開項目以外が一致、Document DrawingOrder／context／interaction／command inputsとscript一覧不変、新しい未束縛参照なしを照合した。200〜500行の全体目標は未完了。

実DrawingOrderでBlock／派生Instance／通常要素のowner同一性と優先、同じcontext queryの遅延読取り、bare receiver・引数数・元例外を確認した。既存stateとAPI・UI・保存v26は維持する。

構文641ファイル・全単体2,750件・関連単体24件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E226件（11file、3.3m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は22684c3までであり、この変更後の関連検証と区別する。次は既存のfeature cohortで共有すべきnormal UI／Canvas接続を再監査し、行数だけで巨大な別rootへ移さない。

### 条件付きテストdriverの五つの共通owner接続を整理（2026-11-30）

開始基準developはff197e11c3acaabd9e41f8d871d210c7bc497ce6、作業branchはcodex/test-workspace-bindings。開始週枠残量66%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

既存BrowserTestApiへprepareWorkspaceを追加した。DocumentWorkspace・Geometry・読取サービス・Canvas interaction・presentationの五つの実ownerだけを保持し、withOwnersが機能固有のoptionsに接続する。全五ownerを既に受けていた11個のdriverにだけ適用し、55箇所の共有指定を一度の五指定へ整理する。driverの選択・生成位置・receiver・引数数、残る固有の式とcallbackをrootに残し、raw driver APIは変更しない。

接続補助は条件付きcreateTestApiの内部で一度作る。ownerの内部状態は読まず、Object・callbackを包み直さず、モデルをコピーしない。呼出しごとに独立したoptionsを作り、明示された固有値の優先と元例外を保持する。新file・global state・全test registry・全体app contextは加えず、どのdriverを呼ぶかも補助側へ隠さない。通常起動、test query判定と__jot2dTestの公開手順は不変である。

app.jsは702→692行（10行減）、非空白652→642行（10行減）、空行削減はない。root171文・324束縛と通常構築370非空白行、別名設定74行・bind8行・startup12行は不変。条件付きtest hooks149→139非空白行。残るoptionsの整形も含むため、行数だけで責務分離の大きさを評価しない。旧rootへの逆変換一致、BrowserTestApiの既存本体とscript一覧不変、新しい未束縛参照なしを照合した。200〜500行の全体目標は未完了。

独立したheadless browserで旧／新appを起動し、19回のnative driver呼出しの引数key・値種別・共有参照関係と、204項目の公開APIの順序・descriptor・関数名／arityを比較して一致した。これは公開／生成の境界比較であり、全操作の検証の代わりとはしない。

構文641ファイル・全単体2,748件・関連単体15件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存API本体とscript一覧不変を照合した。全E2E589件（50file、22.3m、exit 0）も成功。同じ713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を確認した。

この単位の最新コードで全E2E589件が成功した。全体リファクタリングとmain反映は未完了で、全体目標とmain最後の方針を維持する。次は通常featureと条件付きtest組立ての残る意味のある依存境界を確認し、全機能を扱えるcontextや巨大な別rootへ集約しない。

### 作図featureの共有依存をBasicDrawingToolsへ集約（2026-11-30）

開始基準developは3d3350d6dab359bcf05e561b62f689d29eb26ad7、作業branchはcodex/drawing-feature-assembly。開始週枠残量66%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BasicDrawingTools.prepareGeometryForSolverが返すcreateForFeatureを追加した。DocumentWorkspace・interaction・Construction・投影・references・readServices・sessions・presentation・Viewport・注記featureを明示した役割で受け、同じsessionのauthoring hitでGeometryを作る。既存createForWorkspaceに委譲し、Geometryとendpoint resolverの完成後にoperation固有のcallbackをbare・ゼロ引数で一度読む。投影・注記anchor・editor reset・blank reset・toolbar更新・Selection clearの対応付けは同じ作図ownerへ集約する。

既存createForWorkspace／createGeometry／各authoring APIと全native処理本体は不変。Geometry→endpoint resolver→遅延reader→投影→Snap／各作図commandの順、実Geometry・Projection・authoring、原例外と先行公開を維持する。五つの既存mutable slotとそのguard・更新規則、model／ID／scope・UI・保存v26は不変。new file・global・modelコピー・全体context・rollbackは追加しない。作図はCanvasに限らない機能ownerなので、BasicDrawingToolsはapplication親層へ維持する。

app.jsは706→702行（4行減）、非空白656→652行（4行減）、空行削減はない。root171文は不変、束縛325→324、構築374→370非空白行。別名設定74行・bind8行・startup12行・test hooks149行は不変。未使用になったresetBlankCandidate別名を削除した。旧rootへの逆変換一致、既存moduleは新functionと公開項目を除き一致、script一覧不変、新しい未束縛参照なしを照合した。200〜500行の全体目標は未完了。

実Geometry・投影・Snap・Spline／Line／Slotによる現scopeとConstructionの比較、および八つの生成／reader失敗箇所の順序、失敗後の以前のauthoring保持、model／IDの無変更を確認した。読取callbackはoperation固有の設定だけを返し、同じownerが共有依存を接続する。

構文641ファイル・全単体2,746件・関連単体86件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存処理本体とscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は970d024まで。この関連検証と区別する。次は残る作図・UI／Canvasのfeature接続と条件付きtest組立ての責務を再監査し、巨大な別rootや全test registryへ移さない。

### app.jsの組立て段階と抽出跡の空行を整理（2026-11-30）

開始基準developは1a47add311d38372755f11f45790b4c0c4437dd7、作業branchはcodex/app-composition-layout。開始週枠残量67%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

これまでの機能抽出跡の空行319行を除き、共有owner準備、Browser／Document、Canvas／editing、作図／scene、編集tool／view、context／input、条件付きtest、最終binding／startupの八つの段階コメントを追加した。並び替えや生成・bind・startの統合は行わず、rootの実行コードを維持する。読みやすさの整理であり、新しい責務分離や実行コード削減として数えない。

app.jsは1,017→706行（311行減）。非空白648→656行はコメント八行の増加で、空行319行の削減と区別する。コメント・位置・parser metadataを除く全semantic ASTが完全一致する。root171文・325束縛、構築374非空白行・別名設定74行・bind8行・startup12行・test hooks149行は不変。model／UI／保存v26、既存module・raw APIと初期化順は不変。正式specの内部設計と整合し、spec変更は不要である。

構文641ファイル・全単体2,744件・起動5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空。semantic AST一致、既存script一覧と正式設計spec不変を照合した。この単位では全E2E未実施。

200〜500行の全体目標は未完了。物理行だけで完成とは扱わず、現在の実質的な接続と条件付きtest組立ての責務を続けて再監査する。直近の全E2E589件成功は970d024までで、この関連検証と区別する。全体context・巨大な別rootや全test registryへ移すことで行数だけを満たさない。

### Canvas右クリック・通常入力の共有依存をscene入口へ集約（2026-11-30）

開始基準developは02c29ad209ae9205595213e4c051eb762636bfa7、作業branchはcodex/canvas-interaction-wiring。開始週枠残量67%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのscene段階へstartContextInteractionとbindInputを追加した。同じsceneのViewport・固定拘束・operand・Instanceと、Browser Canvas・navigation・scheduler・flush・PNG command query・寸法入力を既存start／bind factoryへ接続する。rootから10個の右クリック用共有portと13個の入力／keyboard用共有portの対応付けを除き、機能固有のcommandと遅延callbackの選択を残す。通常入力・右クリック・window bindingは元の位置で開始する。

Browser接続は同じCanvasに属する九つの参照だけを持つreadonly recordで、全体app contextではない。モデル・sessionや可変slotを追加せず、実Viewport／scheduler／Dimension inputと各commandを共有する。factoryはbareで元の引数数、返値と原例外を保持する。gesture callbackは同じ関数をそのまま渡し、keyboard callbackは既存factoryが要求する時点で一度だけbare・ゼロ引数で呼び、同じ寸法controllerを接続する。入力ownerの先読み、bindの先行、rollbackは追加しない。

固定拘束二つ・fit・input factoryの四つの不要になったroot別名を削除した。app.jsは1,023→1,017行（6行減）、非空白654→648行（6行減）、空行削減はない。root172→171文、束縛329→325、構築377→374非空白行、別名設定75→74行、startup14→12行。bind8行・test hooks149行は不変。旧rootへの逆変換一致、七つのleaf moduleとscript一覧不変、新しい未束縛参照なしを照合した。UI・保存v26とraw API、既存ownerの状態を維持し、200〜500行の全体目標は未完了。

構文641ファイル・全単体2,744件・関連単体153件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存七moduleとscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は970d024まで。この関連検証と区別する。次はCanvas stageが既に持つ照会・表示・入力のownerとrootに残るfeature境界を再監査する。行数だけで巨大なcontextにまとめず、機能ごとの依存と初期化順を維持する。

### Canvas scene・注記・画像・preview層を機能参照で段階組立て（2026-11-30）

開始基準developは74e2f8832956c36ad94a87b0d4048e93ae575029、作業branchはcodex/canvas-scene-assembly。開始週枠残量68%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのViewport段階へcreateSceneWorkspaceを追加し、実Workspaceとscene生成入口を返す。scene段階は既存のInstance commands・投影feature・constraint operand・Selection準備・navigation・draggingと同じdrawing／annotation準備を受け、rendering queryの対応付けを既存CanvasDisplayへ接続する。実sceneと返すcreateLayersはそのsceneに結び付き、後段の注記・画像・preview生成へ同じprepareHatchFrameと実Instance commandを渡す。

app.jsは細部のoperand／candidate／drag queryの組合せを所有せず、既存featureを渡して各段階を元の位置で開始する。Sceneとlayerの間にあるConstraint Workspace準備を飛ばさない。rootのSelection準備・Instance生成結果もreadonlyなcohortとして保持し、実actorの別名は元の位置で公開する。共有factoryはbare・元の引数数で呼び、元例外と先行公開を維持する。生成済みの別sceneに以前のlayer factoryを付け替えず、raw Workspace／scene／layer APIを保持する。

GeometryKernelのarcEndpointPointは既存frozen namespaceの同じ関数をCanvas入口が接続し、test側は同じ実関数を明示して渡す。編集Spline照会も同じdrawing ownerを使う。新mutable slot・global・model／scopeコピー・全体context・rollbackは追加しない。CanvasFeatureのprivate prepareScenesはWorkspaceと三つのCanvas用依存に限定し、巨大な別rootへ移さない。

app.jsは1,027→1,023行（4行減）、非空白658→654行（4行減）、空行削減はない。root169→172文、束縛329は不変。構築384→377非空白行、別名設定72→75行。bind8行・test hooks149行は不変。段階の開始と実actorを明示するcohort handleの分だけroot文が三つ増えるが、描画の細部接続をCanvas ownerへ移す。旧rootへの逆変換一致、十の既存moduleとscript一覧不変、新しい未束縛参照なしを照合した。200〜500行の全体目標は未完了。

構文641ファイル・全単体2,742件・関連単体151件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存十moduleとscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は970d024まで。この関連検証と区別する。次はCanvas入力／context menu等の共有依存と既存ownerを再監査する。小さなcallback移動や空行削除だけをもって責務分離の完成とは扱わない。

### Canvas Selection表示・固定拘束照会・Offset選択の組立て（2026-11-30）

開始基準developはad2df608a8faac635a95f0697109863454f46734、作業branchはcodex/canvas-selection-assembly。開始週枠残量68%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureの操作session段階へcreateSelectionForEditingを追加した。既存createSelectionPresentation→ConstraintReferences.createFixedState→OffsetFeature.createSelectionForEditingの順に、同じCanvas Selectionへ表示・クリア、固定拘束照会、Offsetの元形状選択を接続する。rootが持っていたprojections／constraintReferences／sameConstraintDisplayElement／sketches／Selectionの対応付けを同じCanvas入口へ集約し、highlight・documentReset・fixedState・offsetの実actorをreadonlyなcohortで返す。

固定照会はDocumentWorkspace.readEditingScope、OffsetはeditingScope.currentを操作時に読む。二つの入口を統一せず、モデル・Geometry Object・制約・Offset entriesを複製しない。通常SelectionのclearとOffset.resetの独立性も維持する。生成時のモデル読取りはなく、native Selection／固定拘束／Offsetと七つのCanvas leaf module、script一覧・UI・保存v26は不変。初期化の開始位置と原例外・receiver・引数数・先行するSelection clearingの公開を維持し、新mutable slot・global・全体context・rollbackは加えない。返却cohortができるまでrootの別名公開は遅れるが、三つのnative constructorはそのroot別名を読まず、既存のcoldな接続だけを行う。

app.jsは1,034→1,027行（7行減）、非空白665→658行（7行減）、空行削減はない。root171→169文、束縛330→329、構築391→384非空白行。別名設定72行・bind8行・test hooks149行は不変。旧rootへの逆変換一致、既存九moduleとscript一覧不変、新しい未束縛参照なしを照合した。全体目標200〜500行は未完了。

構文641ファイル・全単体2,739件・関連単体148件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存九moduleとscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功は970d024まで。この関連検証と区別する。次はCanvas scene／入力等の共有依存と既存ownerを再監査する。段階ごとの境界を守り、全体contextや巨大な別のrootへ集約しない。

### Canvas描画計測・scheduler・Viewport・寸法入力の段階組立て（2026-11-30）

開始基準developはaeca1e260a972914433ed6a516871e1c21998292、作業branchはcodex/canvas-view-assembly。開始週枠残量68%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasFeatureのsession段階にprepareRenderingForSceneを追加した。同じctx／readServicesで既存CanvasRenderProbeを生成した直後、元の描画準備を行う。返すprepareViewは同じsessionのpointer schedulerを生成し、flushを元の位置で取得してから表示準備を行う。createViewportでは同じschedulerの現在flushと最小長を渡し、createWorkspaceでは同じprobeの寸法計測と同じdrawCanvasを入力・表示へ接続する。rootは各段階の開始と他機能の生成を引き続き明示する。

既存のprepareRendering／createDisplayと七つのleaf moduleを維持する。各native constructorの順、実scheduler・Viewport・Workspace、receiver・引数数・返値・原例外・部分公開を保つ。early flush別名とViewport生成時のflush読取りを区別し、Geometry／寸法参照と入力callbackは元と同じ時点まで遅延する。profiler.phaseは既存frozen recordの同じ関数を使う。新しいmodel state、mutable slot、全体context、global、rollbackは導入しない。段階ごとのreadonlyな接続recordは増えるが、rootでの重複した対応付けをCanvas入口が持ち、状態は既存ownerが持つ。

app.jsは1,045→1,034行（11行減）、非空白676→665行（11行減）、空行削減はない。root174→171文、束縛331→330、構築401→391非空白行、別名設定73→72行。bind8行・test hooks149行は不変。旧rootへの逆変換一致、七leaf moduleとscript一覧不変、新しい未束縛参照なしを照合した。全体目標200〜500行は未完了。

構文641ファイル・全単体2,736件・関連単体145件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存七moduleとscript一覧不変を照合した。この単位では全E2E未実施。

直近の全E2E589件成功はCanvas配置整理時の970d024まで。次は同じCanvas段階で共有すべき機能単位の接続と残るownerを再監査する。順序を飛ばす一括生成や巨大contextへ変えず、小さなcallbackの移動だけを目的としない。

### CanvasのBrowser・モデル・session組立てを段階入口へ集約（2026-11-30）

開始基準developはee2f380371f030a5ffb849b0a8a2c5c691e59cec、作業branchはcodex/canvas-feature-stages。開始週枠残量69%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

src/application/canvas/canvas_feature.jsにCanvasFeatureを追加し、同じCanvasDisplay準備、Browserのcanvas／ctx、DocumentWorkspace／readServices、interaction、operation sessions、presentationを各生成段階で共有する。rootがCanvasDisplay／CanvasInteractionFeature／CanvasContextInteractionへ個別に渡していた対応付けをpackage側へ集め、rootはCanvasFeatureと各段階のhandleを使う。既存七つのモジュール本体とraw APIは不変である。

prepareは既存CanvasDisplay.prepareを呼び、同じsync／hide関数を公開する。createForBrowserでDOMのCanvasと2D contextを元の時点に取得し、createForWorkspaceで既存Geometry Workspaceを生成する。menuはWorkspaceが返すcreateContextMenu、操作sessionはcreateOperationSessionsで生成する。session段階が返すprepareRendering／createDisplayは同じ実sessionを使い、元の位置までnative生成を遅延する。途中の他機能の生成・UI bindingをrootに残し、同じactor・receiver・引数数・返却値・原例外と既存の部分公開を維持する。session optionsは複製・先読みせず既存factoryへそのまま渡す。

新入口はreadonlyな接続recordと必要なCanvas用roleだけを保持する。新しいmutable slot、model／scopeのコピー、全体app context、全test registryは作らず、実状態とbind／startは既存ownerが所有する。各段階の開始をrootへ明示するため、rootのstatementは172→174へ二つ増える。束縛331は不変、構築97→96文／410→401非空白行、別名設定58→61文／70→73行。bind8行・test hooks149行は不変。app.jsは1,051→1,045行（6行減）、非空白682→676行（6行減）で、空行削減はない。200〜500行の全体目標は未完了。

旧rootへの逆変換一致、既存七moduleのGit blob不変、新しい未束縛参照なし、新moduleにmutable変数やcatch／rollbackがないこと、341件のscriptで既存順を保ち新moduleだけをapp直前へ追加したことを照合した。protocol検証で八段階の成功／例外、共通actorと実sessionの参照、late rendering／display、session optionsの読取り委譲、再生成後の以前のcapabilityを確認した。native CanvasInteraction／Selection／Pendingと実CanvasDisplayの公開前guardも比較した。README・現在の配置表・正式specを更新し、UI・保存形式v26とscript方式を維持する。

構文641ファイル・全単体2,733件・関連単体142件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E224件（10file、3.2m、exit 0）が成功。713入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、既存七moduleと341scriptの既存順の保持を照合した。この単位では全E2E未実施。

直近の全E2E589件成功はCanvas配置整理時の970d024までであり、この段階入口の導入後は今回の関連検証と区別する。次はCanvas package入口で既存の公開・生成順を守ったまま共有できる責務を確認する。一括生成や多機能の巨大contextへ置き換えず、実状態を既存ownerに残す。

### Spline編集の照会を作図ownerへ集約しfeature単位で接続（2026-11-30）

開始基準developは970d0249604bfc4b56b77f12accfa28de4be6b97、作業branchはcodex/drawing-editing-queries。開始週枠残量69%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BasicDrawingTools.prepareの既存Spline editor公開slotを使うeditingQueriesを追加した。editedFitPoints、readSplineEditing、editedSplineは、それぞれ現在editorのfitPoints、編集中かどうか、編集Splineを読む。rootが知っていたcurrent／spline／fitPointsの階層を同じownerに集める。操作中stateやmodel／配列を複製せず、getterを毎回一度ずつ同じ順に読み、元Objectと原例外を返す。editor生成前は元と同じsplineEditing名のReferenceErrorとする。

rootは作図prepare結果をdrawingとして保持し、七つのfactory／preview／reset別名を一つのfeature参照へまとめた。PointUsage、Toolbar、Geometry displayには同じownerの照会を渡す。既存のfactory・preview・reset APIと各native constructorの本体・呼出順は維持する。factoryはreceiverに依存せず、引数数も変えない。prepareだけを他のcoldな準備と並べて先行させる。この段階の即時呼出しはObject.freeze三つだけで、window／DOM／modelを読まず、Geometry・editor等を生成せずlistenerも開始しない。

app.jsは1,052→1,051行（1行減）、非空白683→682行（1行減）。空行削減はない。root172文は不変、束縛337→331、構築411→410非空白行。別名設定70行・bind8行・test hooks149行は不変。三つの状態照会と六つの余分な束縛をrootから除いた。200〜500行の全体目標は未完了で、行数だけを理由に機能をまとめ直さない。

prepare結果にreadonlyな照会recordを加えるが、既存の五つの可変slotは不変。editorの生成失敗では以前の完成済みeditorを保持し、次の成功後は同じquery関数が新しい実editorを読む。旧rootへの逆変換一致、native生成本体の不変、新しい未束縛参照なし、coldな準備の即時call、member callへ変えた五factoryがthisに依存しないことをAST／sourceで照合した。実Spline editorのactivate／reset、元Splineとfit-point配列の同一性、model／ID／通知の無変更、初期化前guard、getter順・一回読取り、公開失敗と再生成、原例外、独立したownerを検証した。BasicDrawingToolsは作図のownerなのでapplication親層に残し、Canvasフォルダへ混ぜない。UI・保存形式v26は不変。

構文639ファイル・全単体2,728件・関連単体73件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E161件（8file、2.3m、exit 0）が成功。711入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

最新の全E2E589件成功は直前のCanvas配置整理時のコードに対するもの。今回の状態照会変更後の関連検証と混同しない。次はrootの残る機能組立てとowner間の公開APIを確認し、同じownerの内部fieldをrootが再指定する箇所や遅延参照を優先する。新しい可変contextや状態の複製、薄いdelegateを数のために増やさない。

### Canvasのapplication組立てを責務別フォルダへ配置（2026-11-30）

開始基準developはf631a4e69e72348fa3995bf41382067bae3399d5、作業branchはcodex/canvas-application-folder。開始週枠残量70%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

Canvas表示・hit照会・interaction session・command inputs・context menu・Selection・矩形選択を組み立てる七つの既存モジュールをsrc/application/canvas/へ配置した。application層の45 JavaScriptは親38・Canvas配下7となる。DOM部品はui、描画器はrendering、モデルとsessionはediting等の既存ownerに残し、アプリ共通shortcutを持つKeyboardInputやSketch／Block／Document等の組立ては親に残す。READMEに各責務と層の境界を明記した。

各モジュールのGit blobとnamespaceは移動前と同一。index.html、構文一覧、ソースを直接読む既存単体二file、unified-uiの読込期待をパスだけ更新した。340件のscript一覧は移動先のパスに対応する一対一の置換だけで、実行順と起動ごとのcache queryを変更しない。対象以外のsource／test本体は不変。過去の監査・検証記録は旧基準のsnapshotとして保ち、現在のimplementation mapと正式specの配置参照を更新した。

app.jsは1,052→1,052行（増減0）、非空白683行。root172文・337束縛、構築411行・別名設定70行・bind8行・test hooks149行は不変。これは既存の責務が明確になった後の配置整理であり、新たな責務分離や行数削減の成果とは扱わない。namespaceや状態、生成・公開・bind順、UI、保存形式v26は不変。ES Modules化・新loader・互換shimは加えず、従来のclassic script方式を維持する。

構文639ファイル・全単体2,726件・関連単体171件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。全E2E589件（50file、22.8m、exit 0）が成功。711入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、七つの移動モジュールのGit blobと340script読込順の保持を照合した。

検証ログ・ソースhash・開始HEAD・選択一覧・終了receiptはTEMPのcad-canvas-application-folder-*。全E2Eは既存50file・589件を対象とし、三つのfilterを未設定にする。実行中はsourceを変更せず、同じprocess/sessionを追跡する。出力待ちtimeoutだけで再実行せず、次回はrunnerの実行状態を確認する。全体200〜500行の目標は未完了で、次は機能ownerの公開APIと残る構築境界を再評価する。

### Canvas pointerの生成と入力bindを同じWorkspaceで接続（2026-11-30）

開始基準developは022784a34667d63db85639884be11ded13c0311c、作業branchはcodex/canvas-pointer-workspace。開始週枠残量71%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasInteractionFeatureのoperation sessionsにcreatePointerWorkspaceForEditing(preparation, options)を追加した。実GeometryDragFeatureのcreatePointerEntriesForWorkspaceを従来と同じ段階で呼び、そのGeometry／寸法／Block dragとConstraint inputを、後段のcreateBoundInputForWorkspaceへ接続する。二つの段階の間にあるTrim生成とCanvas context menuの接続・startはrootに残し、初期化順を変えない。

生成側では同じinteraction、readServices、clearSelectionをownerから渡す。入力側はそのとき作られた実input／dragging／geometry／blockDraggingと、共通viewport／presentation.updateUIを使う。rootで同じactorを再指定する九つの接続を除き、入力専用のconstraintInputFeature／blockDraggingの別名も除いた。返す既存entryは実Objectのままで、後段bind用の入口を追加したfrozen recordとする。任意のapp context、model複製、追加のmutable slotは作らない。旧raw生成・bind入口は維持する。

新入口ではWorkspaceのactorを競合する指定より優先する。presentation.updateUIの取得は後段bind入口に残し、pointer workspace生成時には読まない。元のfactory receiverと一引数、実入力controller生成→gesture→binding公開→pointer bind→dimension bind→keyboard reader／生成／startの順を維持する。生成・bindの失敗時は既存GeometryDrag／Canvas入力の部分公開と以前のsessionを保持し、例外を置き換えない。

app.jsは1,061→1,052行（9行減）、非空白683→683行（増減0）。物理9行減は編集したpointer構築区間に残っていた連続空行の整理によるもので、責務分離による行数削減とは扱わない。root172文・構築411非空白行・別名設定70行・bind8行・test hooks149行は不変、束縛339→337。実質的な変更は九つのactor接続と二つの別名をrootから外したこと。段階的なWorkspace入口が増える不利もあり、無条件に同様の小さい分割を増やさない。200〜500行の全体目標は未完了。

旧rootへの逆変換（連続空行を正規化して比較）、既存の入力生成本体の不変、新しい未束縛参照なし、九つの接続の取得元と二つの束縛除去、mutable宣言の不変をAST／sourceで照合した。既存native入力・実PointerMoveSchedulerの成功／八段階失敗／再生成比較へ新経路を加え、同じactorとviewport、競合入力指定の除外、冷たい初段、後段getter失敗後の既存binding継続、独立したWorkspaceを確認した。実Geometry／寸法／Blockのdrag生成・公開・操作の既存テストも維持する。既存application配置を使うためフォルダ変更は不要で、UI・保存形式v26は不変。

構文639ファイル・全単体2,726件・関連単体75件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E213件（10file、3.2m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は構築411非空白行と条件付きtest hooks149行の生成境界を再評価する。src/applicationには45ファイルが平置きされているため、Canvas関係の既存ownerを同じapplication層内のまとまりへ配置する必要性も確認する。移動を責務分離の成果に数えず、実体・namespace・読込順を保ち、参照するindex／check／既存テストを漏れなく更新できる範囲を先に調べる。連続空行を全体で整理しても683非空白行は減らないため、それを目標達成と扱わない。小さい共有既定値やrecordの包み直しだけを反復せず、機能ownerの状態と公開APIの整合を基準に選ぶ。

### 作図用hit照会の遅延参照と公開をCanvas ownerへ移管（2026-11-30）

開始基準developはf305e59df831bdfdfa2be92a1e25c07907daff21、作業branchはcodex/authoring-hit-publication。開始週枠残量71%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasHitInteraction.prepareAuthoringSceneForWorkspaceを追加した。preview用四照会とendpoint用二照会をfrozen recordで準備し、sceneの実クエリ群の生成完了後に、その六関数だけを同じowner内へ公開する。生成前は旧rootと同じbinding名のReferenceError、生成後はbare call・二引数・返却値・原例外を保持する。照会自体のモデル、scope、可視性、編集権限、求解規則は既存GeometryHitQueryが持つ。

CanvasInteractionFeature.createOperationSessionsWithSceneForAuthoringはこの準備を同じ実interaction／readServicesで生成し、実DrawingPreviewへ四照会を渡す。session生成後にendpoint用authoringHitsを公開する。Canvas mediaの既存prepareSceneWithAnnotationsの段階で同じ準備へ実sessionを渡し、Annotation／Region／Geometryクエリを従来と同じ後段で構築する。通常のraw生成入口と既存のregion公開本体は維持する。明示されたpreview hitsも維持する。

rootの六つのlate callbackとhitPoint／hitLine／hitCircle／hitArc／hitEndpointPoint／hitExplicitPointの別名を除いた。GeometryCreationには同じendpoint用recordを渡し、endpointの生成・照会規則を再実装しない。公開slotはCanvas hit owner内の六関数参照だけで、モデル複製や任意のapp contextはない。クエリ生成失敗時は以前の公開を保持する。新入口の再生成では完成した新しいクエリ群を公開し、独立した準備の状態は共有しない。

app.jsは1,063→1,061行（2行減）、非空白685→683行（2行減）。空行削減はない。root172文は不変、束縛345→339、構築413→411非空白行。別名・設定70行、bind8行、条件付きtest hooks149行は不変。主な成果は六つの初期化後方参照をrootから除いて照会のownerへ集めたこと。追加のstageと公開slotが必要になる不利も明記し、単なる行数達成とは扱わない。200〜500行の全体目標は未完了。

旧rootへの逆変換、既存のscene／query生成本体の不変、旧session生成経路の逆変換一致、新しい未束縛参照なし、六callbackと六束縛の除去を照合した。既存annotation policy・model identity・失敗比較へ新経路を加え、実GeometryHitQueryのlive scopeと返却Object、bare二引数呼出し、初期化前guard、五段階の生成失敗後の以前の公開、再生成と独立性を確認した。実DrawingPreview／PendingCommandSession等の冷たい構築・明示override・共有actor／実sessionと失敗後の以前のpending公開も検証した。既存application配置を使い、フォルダと保存形式v26・UIは変えない。

構文639ファイル・全単体2,724件・関連単体79件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E229件（10file、3.2m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は、通常構築411非空白行で同じownerへ集約できる生成段階を再検討する。rootの後段定数を読むcallbackはまだ残る。公開時機の変更だけで循環依存がすべて解消したとは扱わず、実機能のownerと初期化・bind順を確認する。

### Canvasの段階的なブラウザテスト支援を既存ownerへ集約（2026-11-29）

開始基準developはebce0424d61b42cf2a7d62fb4cb5c9351a952b5f、作業branchはcodex/canvas-test-workspace。開始週枠残量72%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasTestDriver.prepareBrowserSupportForWorkspaceがGeometryDragTestDriverの実executionを最初に生成し、createSceneで既存のCanvas描画・観測支援を生成する。返すdisplayは同じ実displayで、createSupportRecordは後段でresponsive fixtureを生成してCanvas専用のsupport／responsiveDragFixture／dragExecutionSupport／canvasRenderProbe recordを返す。生成時点を三段階に残し、その間のAnnotation、Trim、Properties、SketchTree、Block、Dimension支援の生成順を変えない。

DocumentWorkspace、Geometry、presentation、modelTypesを最初の段階から共有し、responsive側は実Canvas sceneと同じfit／resetModelStateを使う。fitの取得は従来と同じ後段まで遅延する。実GeometryDragTestDriverが現在scopeとsession・求解を扱い、Canvas側でモデルや操作状態を複製しない。既存のraw生成API、関数receiver、引数、返却値、原例外を維持する。追加のmutable slotと全体app contextは作らない。Canvas以外のテスト登録はrootに残る。

app.jsは1,065→1,063行（2行減）、非空白687→685行（2行減）。空行削減はなく、条件付きtest hooks151→149非空白行。root172文・345束縛、構築413行・bind8行・別名設定70行は不変。通常の構築責務の削減とは区別し、200〜500行の全体目標は未完了。今回の利点はCanvas公開recordと共有依存の所有をそろえることであり、段階APIによる間接参照が増える不利もある。既存Canvas支援内の限定した接続に留め、新しいフォルダや全体test registryは増やさない。

旧rootへの逆変換一致、追加入口と公開名を除いた既存Canvas支援本体の不変、新しい未束縛参照なしを確認した。既存Canvas観測・実PointerMoveSchedulerの成功／失敗比較に新経路を追加し、実GeometryDrag支援で同じmodel参照、scope差替え後のlive読取り、後段responsiveのreset→作図→拘束→defaults→solve→log→fit→draw→history→serialize順、共有ownerの優先、fit取得・solve失敗後の以前の支援の継続を検証した。通常機能と保存形式v26は不変。

構文639ファイル・全単体2,720件・関連単体43件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E137件（5file、2.5m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は通常構築413非空白行の機能境界を再検討する。今回のような小さな共有既定値やテストrecordの集約だけを反復して数百行への到達を見積もらない。初期化順とownerの状態更新APIを保った、複数段階の実機能を選ぶ。

### Canvas入力の生成・公開・bindをWorkspace ownerへ集約（2026-11-29）

開始基準developは5cda05a853efaf54651ff2fc10eb0e28da6992d3、作業branchはcodex/canvas-bound-input-workspace。開始週枠残量73%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasInteractionFeatureのoperation sessionsにcreateBoundInputForWorkspace(inputOptions, readGestureOptions, bindingOptions)を追加した。入力controller群→gesture options→blank gesture公開→pointer binding生成と公開→listener bind→寸法入力bind→keyboard owners取得→keyboard生成／startを、既存の各APIを使い同じ順序で接続する。実blankGesture／bindingだけをfrozen recordで返し、既存の分離した生成・bind APIも維持する。

入力に必要な11commandを限定したcommands recordで一度受け取る。作図commandを既存Drawing inputへ、Hatch／Spline／Block配置／寸法をpointerへ渡し、pointerとkeyboardが共有するactorをそろえる。projection.toggleとkeyboardのprojectionは同じ実command、keyboardのconstraintsも同じ明示actorを使う。bindingOptionsはblank gesture完成後に取得し、readKeyboardOwnersの実行は寸法bind後に残す。戻り値null／undefinedのTypeErrorと原例外も同じ段階で保持する。新しい可変slot、モデル複製や全体app contextは作らない。

rootでは準備結果を受けて別bind関数へ再接続するstatementと、projection.toggleの別名を除いた。blankCanvasGestureのroot参照は生成APIが戻った後のDocument resetだけであり、bind中は既存ownerの先行公開済みgesture／bindingを使う。既存constructor・公開・bindの本体は逆変換で一致し、callbackのreceiver／引数／返却値／原例外を維持する。11commandの取得元が旧三段階の実actorと一致すること、全actorが生成済みであること、blankのroot参照が新API完了後であること、mutable宣言の不変をASTで照合した。

app.jsは1,063→1,065行（2行増）、非空白684→687行（3行増）。まとまりの境界を明示した設定recordにより行数は増える。二statement間の空行一つがなくなったことも含む物理計測であり、削減の成果として扱わない。root174→172文、束縛347→345、別名59→58文／71→70行、bind5→4文／21→8行。bindの設定が一つの構築statementへ入るため構築は97文のまま396→413非空白行となる。test hooks151行は不変。全体200〜500行の目標は未完了で、責務境界と依存名の削減を行数の単調減少より優先した単位である。

既存のnative入力・実PointerMoveSchedulerを使う成功／8段階失敗／再生成比較へ新経路を加えた。bind中の即時moveが公開済みbindingを使うこと、失敗段階ごとの以前または新しいscheduler参照、元model参照、pointer／keyboardの同じcommand、遅延getter、明示された別actorより共有commandを優先すること、不正reader後の部分公開を検証した。既存Canvas入力ownerを利用するためフォルダは変更しない。UI・操作・保存形式v26は不変。

構文639ファイル・全単体2,717件・関連単体47件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E215件（9file、3.1m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 中心線commandと作図previewの生成をDrawing ownerへ集約（2026-11-29）

開始基準developは4162d217e38f2aeeba5e0a41fd2e93d344d9dfcf、作業branchはcodex/centerline-preview-assembly。開始週枠残量73%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BasicDrawingTools.prepareのcreateCenterlineWithPreviewが、既存createCenterlineと同じprepareのauthoring.createPreviewForEditingをこの順に呼び、実centerline／renderer／layerを一つのfrozen recordで返す。previewには実生成した中心線commandを渡すため、rootはcommandを受け取って別factoryへ渡し直さない。centerlineOptionsは既存factoryへそのまま渡し、previewOptionsは中心線生成後に読む。従来のcreateCenterlineとcreatePreviewForEditingも維持する。

中心線constructorが失敗した場合は以前の公開先を保持する。中心線が成功した後は既存slotへ先に公開し、preview options／renderer／layer生成が失敗しても、その中心線公開を取り消さない。既に返したpreviewは元のcommandを参照し続ける。新しいmutable slotや全体contextは作らず、同じgeometry／session／viewportで実actorを結ぶ。公開・constructor・後続startupの順序は維持する。

app.jsは1,065→1,063行（2行減）、非空白686→684行（2行減）。空行削減はない。root175→174文、構築98→97文／398→396非空白行、束縛347は不変。別名71行・bind21行・test hooks151行も不変。rootの二つの構築statementを一つにし、逆変換でrootの他部分と既存生成本体の不変、新たな未束縛参照なしを照合した。authoringが同じprepareから一度生成された実ownerであること、中心線生成がpreviewより先であること、mutable宣言が不変であることも確認した。200〜500行の全体目標は未完了。

native Centerline／AuthoringPreviewRenderer／Layerを旧二段階接続と比較した。構築時にモデル・Canvasサイズ・描画状態を読まないこと、実command／renderer／layerの参照同一性、Canvasサイズ・scale変更後の描画trace、PointPairCenterlineConstraintの実生成、元Point参照と履歴一回を確認した。中心線・options getter・renderer・layerでの原例外と部分公開、失敗後も使用できる以前のpreview、次世代の実component、未準備の独立prepareのguardも検証した。既存Drawing生成ownerを利用するためフォルダは変更しない。UI・操作・保存形式v26は不変。

構文639ファイル・全単体2,716件・関連単体71件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E139件（5file、2.0m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 現行の責務分離に対する全体検証と残る構築境界（2026-11-29）

開始基準developはbf4e921f8b0a5d538b2c4aa8e89157d7df86900c、作業branchはcodex/composition-checkpoint-validation。開始週枠残量74%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

develop bf4e921f8b0a5d538b2c4aa8e89157d7df86900cのコードを基準に、構文639ファイル・全単体2,714件・起動5条件を再実行し、全E2E589件／50ファイルが成功した（23.6m、exit 0）。通常の全件一覧と指定した50ファイルの一致、710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。ソースとHEADを固定し、単体終了後に全E2Eを開始した。電源接続はユーザーからの申告で、性能改善の比較実験とは扱わない。この検証後の変更は本checkpoint文書だけで、UI・保存形式v26・内部APIの変更はない。main反映は停止条件または全体完了時に、引き続き最後に行う。

app.jsは1,065→1,065行（増減0）、非空白686→686行（増減0）。root175文・347束縛で、構築98文／398非空白行、別名・設定59文／71行、bind5文／21行、その他call9文／26行、startup3文／14行、条件付きtest hooks151行が残る。root束縛への代入はゼロ、即時構文のSCCは空。ただしASTだけでcallback実行時機や初期化順を証明できるわけではない。実際の公開・bind・start順の維持はnative単体と全E2Eで合わせて検証する。

物理行のうち379行は空行であり、行数整理と責務分離は区別する。test hooks151行をすべて外へ移す仮定でも通常側の非空白は535行残るため、空行整理やtest hooksの単純移動だけでは500物理行へ届かない。大きい構築statementもcreateDrawingAuthoringとSketch Treeが各12非空白行、Canvas editing inputが11行であり、残りは一つの巨大な実装ではなく複数の段階に分散した接続である。200〜500行の全体目標は未完了。

次は構築398行を優先し、Drawing Workspaceの基礎生成と後段command、Canvas入力の準備とbind、機能別のtest公開について、既存ownerで共有できる生成・接続の境界を選ぶ。個々の既定値の移管だけを反復せず、複数の接続を減らせる単位を検討する。全体app contextや全test registryへの単純移動、既存namespaceとmodel/sessionを跨ぐ無制限なcontext、初期化順を崩す一括生成は採用しない。現在のフォルダ責務表と既存ownerを基準とし、実際に新しい機能境界が必要になった場合に配置を見直す。

### 固定選択の生成入力を完成済み拘束commitから共有（2026-11-29）

開始基準developはa10a85fbd15fcf916a703b4d7e9b7d3ad40b1327、作業branchはcodex/fixed-selection-commit-context。開始週枠残量75%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

ConstraintEditing.createForWorkspaceは、既存commit公開先に実生成結果と生成に用いた入力recordを保持する。入力は従来もfactoryへ渡すため一度spreadしていた同じrecordであり、追加のgetter評価やモデル複製を作らない。commitとintentの生成が両方完了した後だけ公開し、失敗時は以前の結果と入力を保持する。外部へ返す実commit recordとcommitCommandの参照は変えず、既存の各callbackは実command／resolver／readOnlyを従来のreceiver・引数・返却値・例外で呼ぶ。初期化前の既存TypeErrorと明示guardも維持する。

createFixedFromCommitForWorkspaceは既存の固定operand・selection factoryを利用し、返すcreateSelectionForWorkspaceが完成済みcommit入力からcheckpoint／insertion／solving／acceptError／refreshConstraintAnalysis／recordHistoryを取得する。未公開時はconstraintCommitCommandのReferenceErrorで停止する。旧createFixedForWorkspaceの明示入力APIも維持する。PresentationのstartBrowserControlsはreadFixedSelection省略時にfactoryを引数ゼロで呼び、readerがある既存経路は従来どおり引数一つで呼ぶ。生成は同じSidebar bind後・拘束controls bind前に残し、rootの六項目の遅延callbackを除いた。

app.jsは1,068→1,065行（3行減）、非空白689→686行（3行減）。空行削減はない。root175文・347束縛は不変、構築401→398非空白行。別名71行・bind21行・test hooks151行は不変。旧callbackの六項目とcommit生成入力の同一性、およびcommitがstartupより先であることをASTで照合した。既存のmutable宣言はprepareのfeatureとWorkspaceのcommit／fixedOperand／fixedSelectionのままで、新しいslotはない。rootと既存生成本体の逆変換一致、新しい未束縛参照なしも確認した。200〜500行の全体目標は未完了。

native拘束commit／intent／固定selectionで、未公開guard、入力の一度だけのgetter評価、呼出し元record差替え後も保持する入力、次世代commitの公開、commit／intent／selection生成失敗時の以前の公開先を検証した。Block固定の実Object同一性、選択解除、履歴一回を旧経路と比較した。起動の省略reader経路はlistener登録・返却PNG同一性・固定生成／拘束bind／window bind失敗時の部分登録を旧接続と比較した。既存Constraint／Presentation ownerを利用するためフォルダは変更しない。UI・操作・保存形式v26は不変。

構文639ファイル・全単体2,714件・関連単体110件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E174件（6file、2.6m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Block Workspaceが選択・ダイアログ・commandの共有依存を所有（2026-11-29）

開始基準developはbba62468942afeaf6af94ef0202c39099ca29b68、作業branchはcodex/block-workspace-assembly。開始週枠残量75%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BlockEditingFeature.prepareCommandsWithViewのcreateForWorkspaceが、既存Workspace featureを生成し、同じfeatureのcreateCommandsWithSelectionを公開する。後段では既存createWithSelectionを使い、選択query→bareな選択ダイアログfactory→command→View updater公開の順序を維持する。選択queryとcommandのreferencesを共有し、serializeConstraint／ensureBlockStateは同じpersistence、isGeometryMode／clearSelectionは同じinteraction、ダイアログfactoryは同じPresentationから補う。生成失敗時の以前のupdater、View生成前のguardと実Block sessionを保持し、新たな可変holderやapp contextを作らない。

selectionOptions／commandOptionsのown propertyが存在する場合はundefined／nullも含めて明示値を保持し、該当ownerの既定getterを読まない。command側の既定値はqueryとダイアログが完成した後だけ取得する。selectionQueryとchoiceDialogは実生成結果を渡す。rootは二段階の値を配るcallbackとensureBlockStateの別名を除いた。従来のraw createForWorkspace・createWithSelection・createForFeatureのAPIと生成本体は変更しない。

app.jsは1,069→1,068行（1行減）、非空白690→689行（1行減）。空行削減はない。root175文は不変、束縛348→347、構築402→401非空白行。別名71行・bind21行・test hooks151行は不変。rootと既存生成本体は逆変換で一致し、新しい未束縛参照はない。persistence／interactionの旧別名と新しい取得元をASTで照合した。200〜500行の全体目標は未完了。

既存のnative Block command／View／session比較を新Workspace経路にも適用し、View生成前の無変更、最新Viewへの切替、取消・同じhostへの復帰と既存参照の保持、View生成失敗時の以前の公開先を確認した。新しい境界テストではquery／dialog／definition／completionの順序と原例外、以前のupdaterの保持、明示portによる既定getter回避、独立したprepareの未公開guard、不正なprepareBlocksのTypeErrorを検証した。既存Block生成ownerに集約するためフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,711件・関連単体38件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E200件（6file、3.0m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### SketchツリーのWorkspace依存を削除・固定・移動ownerから接続（2026-11-29）

開始基準developはa8f747f7c938658ce613540628ad70fe49d9867c、作業branchはcodex/sketch-tree-workspace。開始週枠残量76%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

SketchEditingFeature.prepareNavigationのbrowser段階にcreateTreeForWorkspaceを追加した。既存createTreeWithDeletionを使い、削除command→icons→固定操作→遅延Tree options→Treeの順に組み立てる。projection／selectionHighlightと削除操作を固定・Treeで共有し、analysis／solveStateは削除段階と同じowner、Moveは同じnavigationが生成完了後に公開したcommand、browserは同じcreateForBrowser入力から取得する。selection削除ownerのremove／removeSelectionを再指定するrootの別名を不要にし、icons／fixedOperands／Sketch削除は実際の生成結果から渡す。追加の可変状態やapp contextはない。

rootはTree固有の遅延optionsを一つ渡し、三引数callbackと固定optionsの再配布を生成ownerへ移管した。toggleSelectedVisibilityの取得は従来どおり固定操作の完成後に行う。旧raw factory・createTreeWithDeletion・三引数readerの契約は変更しない。新入口でもTree optionsの明示値は共通値より優先し、実icons／fixedOperands／削除commandは生成結果を使用する。

app.jsは1,072→1,069行（3行減）、非空白693→690行（3行減）。空行削減はない。root175文・348束縛、別名71行・bind21行・test hooks151行は不変、構築405→402非空白行。root変更範囲外と既存生成本体は逆変換で一致し、新しい未束縛参照はない。削除別名が同じSelection deletion owner由来であることと、Move生成がTreeより先であることもASTで照合した。200〜500行の全体目標は未完了。

native Sketch Move／削除／Treeを旧接続と比較した。構築時にモデル・scopeを読まず、DOM listenerをbindせず、Treeの表示scopeと寸法scopeを区別し、生成済みcommand／Selection／固定操作の参照同一性を維持する。削除取消、確定時の履歴一回、deletion／remove getter／icons／固定／遅延options／Tree生成失敗時の順序と以前のmenu保持、明示的なoverrideと不正Moveの原TypeErrorを検証した。既存Sketch生成ownerを利用するためフォルダは変更しない。UI・操作・保存形式v26は不変。

構文639ファイル・全単体2,710件・関連単体39件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E202件（8file、3.0m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Canvasのhit sceneを生成済みmedia ownerから組立てる（2026-11-29）

開始基準developは2c14c90457def22ca7a3fbf99fddfa03effe8b9d、作業branchはcodex/canvas-media-hit-scene。開始週枠残量76%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplay.createSceneMediaForEditingの結果にcreateHitSceneForEditingを追加した。同じmediaのsceneHitsをmember呼出しし、Document Workspace・viewport・注記のdimensionScope／spatial・寸法display／labelの六項目を生成元から取得する。呼出し側はannotationBoundsとoperandValuesを渡す。全体app contextや新しい可変holderは作らず、既存sceneHitsとraw APIを保持する。media／Hatch／frameの生成時機とquery公開の順序は変えない。

app.jsは1,073→1,072行（1行減）、非空白694→693行（1行減）。空行削減はない。root175文・348束縛は不変、構築406→405非空白行。別名71行・bind21行・test hooks151行は不変。rootの逆変換と未束縛参照の不変、既存module生成本体の逆変換一致を確認した。行数以上に、既に生成済みの六owner参照をrootで再指定する必要を除くことを目的とする。200〜500行の全体目標は未完了。

native注記・寸法・CanvasHitInteraction／GeometryHitQueryを使って旧接続と比較した。構築時にモデルを読まないこと、Geometryはlive Document scope、寸法は注記を含むlive編集scopeを使うこと、scope差替えとObject同一性、選択mode、reference image queryの段階公開を確認した。policy／operand query生成失敗時は既存regionを保持する。明示的なscope・label・viewport・注記spatialの指定、undefined、継承propertyの非採用、getterの原例外も確認した。既存Canvas生成ownerに集約するためフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,708件・関連単体86件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E194件（7file、2.9m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 寸法dragの完了公開と参照先を既存drag準備ownerへ移管（2026-11-29）

開始基準developは0dcd8a6e08942bb3d6f0b7b6251caa8ae73c85dd、作業branchはcodex/dimension-drag-publication。開始週枠残量76%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

GeometryDragFeature.prepareが寸法dragの完了済みcommandを保持し、readDraggedDimensionとresetDimensionDragを公開する。Geometry本体、constraint input、Dimension command getter、Block entryと戻り値freezeの完了後だけ公開先を更新する。途中失敗時は以前の公開先を保ち、Geometry本体の先行公開時機は従来どおり維持する。未公開時のdimensionDragのReferenceErrorと、公開済みundefined／nullのTypeErrorを区別する。prepareごとの独立したholderであり、モデル・sessionは複製しない。

rootの三つのreset矢印と一つのconstraint参照矢印を、この既存ownerのAPIへ接続した。実commandをmember呼出しするreceiver、引数ゼロ、返却値・原例外とliveなconstraint参照を維持する。raw factoryの生成本体は変更しない。app.jsは1,073→1,073行（増減0）、非空白694→694行（増減0）。root175文・348束縛、構築406非空白行・bind21行・別名71行・test hooks151行も不変。後段のdimensionDragを生成前に捕捉するcallbackは四つからゼロになった。rootの逆変換と新規未束縛参照なし、生成本体の不変、Block／freeze後の公開を照合した。行数削減の成果とは扱わず、200〜500行の全体目標は未完了。

native Geometry／Dimension／Blockの既存比較テストへ、生成途中のguardと操作中の同じconstraint参照を追加した。別の境界テストでzero-argument member呼出し・liveな値・原例外・input／command getter／Block生成失敗時の以前の公開先・次世代更新・prepare間の独立性・公開済み不正値を検証した。既存applicationの生成ownerを利用するためフォルダ構造は変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,706件・関連単体24件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E167件（5file、2.5m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 派生Instanceのdraft commitと編集公開を生成ownerへ移管（2026-11-29）

開始基準developは8f4fd7693cb80577e8458c7f821765145e3534b4、作業branchはcodex/derived-editing-lifecycle。開始週枠残量77%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

DerivedInstanceFeature.createForEditingのcreateCommandsが、後段の編集API公開とdraft commit先を所有する。commitDraftが省略された場合は同じcommand組の完了済みediting.commitへ全引数・返却値・原例外をそのまま転送する。Instance編集とtransformの両constructorと戻り値recordのfreezeが完了した後に、返された実editingだけをprivateな完了holderへ保存する。未公開時は従来のsynchronizedInstanceEditingのReferenceErrorを保ち、再生成が失敗した場合は以前のeditingを使う。command組ごとに独立し、新たなglobal・app contextは作らない。

cancelPendingCommand／clearSelectionは同じinteraction、updateToolbarは同じPresentationから、propertyが存在しない場合だけ補う。createCommandsは従来destructureで継承propertyも読んでいたためin判定を用い、四項目のown／inheritedなundefined・null・関数をすべて保持する。明示的commitDraftを使う既存callerとstandalone createの経路は変更しない。rootは三つの重複UI指定と、後段constを読むcommit矢印を除いた。

app.jsは1,074→1,073行（1行減）、非空白695→694行（1行減）。空行削減はない。root175文・348束縛は不変、構築407→406非空白行。別名71行・bind21行・test hooks151行は不変。rootのsynchronizedInstanceEditing先行readerは一つからゼロになった。他の生成・model操作本体とrootは逆変換で一致し、新たな未束縛参照はない。完了holderがcreateCommandsごとにあり、transform／freeze後だけ公開することをASTでも照合した。200〜500行の全体目標は未完了。

native placement／source／editing／transformを用い、draft確定の成功・求解拒否／復元・履歴一回、元model参照の保持を旧root矢印と比較した。最初のtransform完了前のguard、実editing receiver・可変長引数・返却値・原例外、editing／transform生成失敗時の以前の公開先、次世代公開、command間の独立性を確認した。未公開と、公開済みのundefined／nullな編集結果も区別する。明示的・継承portとowner getter回避も検証した。既存applicationの派生編集ownerへ集約するためフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,705件・関連単体31件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E204件（6file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Sketch Workspaceの重複UI配線を整理（2026-11-29）

開始基準developは7d35a9c12c60af396e43594eba65eb799f099e27、作業branchはcodex/sketch-workspace-ui。開始週枠残量78%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

SketchEditingFeature.prepareNavigationの既存createEditingで、clearSelectionを渡済みinteraction、updateToolbarを渡済みPresentationからown省略時に導出する。prepared createForInteractionとcreateForBrowserの両経路で同じ対応を使う。明示的なundefined／null／関数を優先し、継承propertyは従来のspread対象でないためown省略として扱う。rootは二つの重複指定を除き、別ownerのclearSnapは引き続き明示する。新しい委譲入口・global・model状態・公開slotは追加しない。

rootのclearSelectionは同じcanvasInteraction、updateToolbarは同じpresentationから取得していたことをASTで照合した。値は生成時に同じ関数参照として渡し、選択解除やtoolbar更新を先読みしない。Reset→Sketch commandの生成順、Sketch切替時のreset順、未生成guard、native receiver・返却値・原例外、失敗時に以前の完成済みediting ownerを保持する境界は不変。standalone createForInteraction、commandとresetの既存本体は変更していない。

app.jsは1,075→1,074行（1行減）、非空白696→695行（1行減）。空行削減はない。root175文・348束縛は不変、構築408→407非空白行。別名71行・bind21行・test hooks151行は不変。旧rootとmoduleの逆変換が一致し、新たな未束縛参照はない。clearSnapの関数参照は不変。200〜500行の全体目標は未完了。

native Sketch activationとresetを用い、同じSelection／pointer、pending／targetの取消、モデルObject同一性と部分reset失敗を旧配線と比較した。二項目の明示的undefined／null／関数・継承port、owner getter失敗と明示値による回避、後続Sketch command生成失敗でも以前のediting ownerを使うことを確認した。既存application ownerの依存整理でありフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,702件・関連単体37件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E152件（6file、2.5m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 拘束Workspaceの重複UI配線を整理（2026-11-29）

開始基準developは1ea7ee0f31949a5d71806506a26f1ff29f6ab773、作業branchはcodex/constraint-workspace-ui。開始週枠残量78%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

ConstraintEditing.prepareForWorkspaceの既存createEditingで、isGeometryModeとclearSelectionを同じinteraction、updateToolbarを同じPresentation、updateConstraintButtonsを同じprepareのguard付きportから接続する。own propertyが省略された四項目だけを導出し、明示的なundefined／null／関数は優先する。継承propertyは従来のspread対象でないため、own省略として同じWorkspace既定値を使用する。rootは四つの重複指定を除いた。新しい委譲入口・global・model状態・公開slotを追加しない。

rootのisGeometryMode／clearSelectionは同じcanvasInteractionから、updateToolbarは同じpresentationから取得していた。updateConstraintButtonsとprepareConstraintWorkspaceも同じprepare呼出しの戻り値であることをASTで照合した。値は生成時に同じ関数参照を渡し、modeを先読みしない。native Query／Targets／Dimensions／Controlsの生成順、未生成guard、callbackのreceiver・返却値・原例外と、生成失敗時に以前の完成済みWorkspaceを保持する境界は不変。raw createForWorkspace等の既存factory本体は変更していない。

app.jsは1,076→1,075行（1行減）、非空白697→696行（1行減）。空行削減はない。root175文・348束縛は不変、構築409→408非空白行。別名71行・bind21行・test hooks151行は不変。旧rootとmoduleの逆変換が一致し、新たな未束縛参照はない。200〜500行の全体目標は未完了。

native Constraint Viewでmodeの無効／有効、選択解除、toolbar通知、target sessionからの押下表示、guardのvoid返却とNative View生成失敗後の公開維持を旧接続と比較した。四項目の明示的undefined／null／関数・継承port、三つのowner getter失敗と明示値によるgetter回避を確認した。既存application ownerの依存整理でありフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,700件・関連単体57件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E126件（4file、2.1m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 矩形選択と寸法layerを同じCanvas frameへ接続（2026-11-29）

開始基準developはd0f01dcfb242448d2163d0cdefaee98268fca600、作業branchはcodex/canvas-selection-frame。開始週枠残量79%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplayのscene layer準備recordにcreateFrameWithSelectionを加え、注入したselectionSceneで既存の寸法traversal／矩形query／選択sessionを生成してから、同じrectangleとdimensionLayerを既存createFrameForSceneへ渡す。実query・rectangle・dimensionLayerとnative frameを返す。rootが二つの生成間で手作業していたrectangle／dimension layerの再接続を生成元で保証する。scopeと選択状態は既存CanvasHitInteraction／RectangleSelectionFeature、描画とframe公開は既存CanvasDisplay／rendering ownerに残し、新しい状態slotやapp contextは追加しない。

selectionScene.createRectangleWithDimensionsは同じsceneをreceiverとする三引数呼出し。traversalは従来のbare一引数、drag readerはbare引数なしで、Frameは同じnative constructorのまま後段生成・公開する。selection optionのgetterはtraversal生成後、frame optionのgetterは矩形生成後に読む。新入口はframe optionのrectangle／dimensionsより生成済み選択componentを優先し、queryとrendererが同じ生成結果を使う契約にする。raw createFrameForSceneと既存選択APIは維持する。

app.jsは1,093→1,076行（17行減）、非空白698→697行（1行減）。16行は統合した二生成の間の空行整理で、責務分離の成果と区別する。root176→175文、束縛348は不変、構築99→98文・410→409非空白行。別名71行・bind21行・test hooks151行は不変。旧rootとmoduleは逆変換で一致し、新たな未束縛参照はない。即時十二参照は初期化済みconst、dimensionDragとpointerMoveSchedulerを読む二arrowは遅延のまま。dimensionLayerの診断reader一か所とrectangleSelectionQueryの投影reader一か所も従来の遅延arrowで、rectangle／frameに先行読取りはない。200〜500行の全体目標は未完了。

native Dimension bounds／layer・Rectangle query／session・Overlay／Interactive／Frame rendererを用い、同一componentの結線、実寸法の矩形選択、Workspaceのghost要素を含めないこと、live dimension scopeの交換と描画を旧配線と比較した。別rectangle／dimensionsをframe optionへ渡しても同じ選択componentが優先される。traversal・bounds／layer・selection getter・矩形側五constructor・frame getter・描画側三constructorの十三失敗段階でも順・原例外・冷たいmodel・以前のframeの保持を比較した。既存application owner内の接続でありフォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,698件・関連単体84件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E202件（7file、3.3m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 生成済みCanvas sceneから最終frameを接続（2026-11-29）

開始基準developはc3719a71f521e6484c3e4918c991a12996b685ce、作業branchはcodex/canvas-frame-scene。開始週枠残量79%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplayのcreateSceneLayersForEditingが返すcreateFrameForSceneで、同じsessionのpointer、生成済みReferenceImage layer・Annotation layer・Placement layer、既存drawDimensionPreviewをframe生成へ接続する。rootはrectangle・snap・dimension layer・authoring／offset preview・描画記録・PNG command readerという後段で揃う依存を渡す。rootのannotationLayerとdrawDimensionPreview別名は不要になった。raw createFrameは同じ関数のまま保持し、既存の明示的な配線APIも使える。

新入口の五項目はown propertyが省略された場合だけ既存ownerを読む。明示的なundefined／nullは置き換えず、継承propertyはspread対象とせず同じscene既定値を使用する。既存createFrameはdestructureしてbare一引数で呼び、receiver・返却native frame／overlay・原例外・成功後のframe公開を維持する。新たなmodel・session・公開slotは持たない。寸法プレビューは同じ関数参照で、未生成時のdimensionPreview guardと後段の実preview公開を維持する。

app.jsは1,095→1,093行（2行減）、非空白700→698行（2行減）。空行削減はない。root176文は不変、350→348束縛。構築411→410非空白行、別名・設定72→71行。bind21行・test hooks151行は不変。旧rootとmoduleの逆変換が一致し、新たな未束縛参照はない。frame入力の即時六参照は初期化済みconst、pointerMoveSchedulerを読む既存recordDraw arrowは遅延参照のまま。createCanvasFrameとcanvasFrameに先行参照はない。200〜500行の全体目標は未完了。

native Overlay／Interactive／Frame rendererを用い、同じ実pointer・layer・dimension preview・dimension layer・記録callbackを受け取ること、生成中にモデル・描画を読まないこと、画像layerの実読取り、寸法previewの未生成guardと生成後の動作を旧配線と比較した。Overlay／Interactive／Frameの三constructor失敗では以前のnative frameを保持し、五つの明示的なundefined／nullと継承property、option getterの原例外・partial stateも比較した。フォルダは既存application ownerを維持する。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,696件・関連単体82件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E157件（5file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Canvasの媒体と配置frame準備を表示Workspaceへ集約（2026-11-29）

開始基準developは7684a02104bbaeb93f6ce53a6af467c663572bea、作業branchはcodex/canvas-scene-layers。開始週枠残量79%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplayの表示WorkspaceにcreateSceneLayersForEditingを加え、注入したprepareHatchFrameでHatch内容／layerを準備し、既存createSceneMediaForEditingで注記・hit準備・参照画像を生成してから、同じ描画順stackと配置プレビューを生成する。createPlacementPreviewは表示Workspaceの既存factoryを利用し、rootのprepareCanvasFrame／createPlacementPreview別名と中間結線を除いた。実mediaとframe準備recordの各componentを返し、最終描画frameの生成・公開は引き続き後段のcreateFrameが担当する。新たなモデル状態・global・公開slotは追加しない。

Hatch内容／layer→注記→hit準備→参照画像resource／interaction／input→DrawingStack→PlacementPreviewRenderer／Layerの順を維持する。注記rendererと同じgeometry／Hatch painterを配置プレビューへ渡し、same viewport・surface・sessionから接続する。readHatchCommandとclearSnapは遅延arrowで、即時の入力十四参照は初期化済みconst。結果のannotationFeature・sceneHitPreparation・referenceImageFeature・createCanvasFrame・placementPreviewLayerに先行参照はない。annotationCommandの先行一参照は従来の取消arrow内で、native constructorは操作やモデル読取りを開始しない。原factory本体とrootの逆変換が一致し、新たな未束縛参照はない。

app.jsは1,099→1,095行（4行減）、非空白704→700行（4行減）。空行削減はない。root178→176文、352→350束縛。構築101→99文・415→411非空白行。別名72行・bind21行・test hooks151行は不変。200〜500行の全体目標は未完了。

native HatchRenderer・AnnotationFeature・ReferenceImageFeature・DrawingStack・PlacementPreviewRenderer／Layerを用い、実componentの同一性、冷たい生成、live Hatch command／pointerと最終native frameの後段公開を旧接続と比較した。十六失敗段階で順・原例外・完成済み注記・以前のframeの保持を検証し、最終frame生成が失敗したときも以前のnative frameを描画することを確認した。既存application owner内の組立てであり、フォルダは変更しない。UI・操作・履歴・保存形式v26は不変。

構文639ファイル・全単体2,694件・関連単体80件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E157件（5file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Canvasの注記・参照画像の組立てを表示Workspaceへ集約（2026-11-29）

開始基準developは6d0f5d8d19e5b5c56521e50f1676efe34ab1b963、作業branchはcodex/canvas-scene-media。開始週枠残量80%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplayの表示WorkspaceにcreateSceneMediaForEditingを加えた。同じctx・viewport・surface・DocumentWorkspace・操作session・Presentation・外観と選択を使い、既存の注記factory→注記対応hit準備→参照画像featureの順で生成し、実annotations／sceneHits／referenceImagesを返す。注記の値編集・モデル処理と画像のdrag・入力・描画resourceはそれぞれAnnotationFeature／ReferenceImageFeatureの既存ownerに残す。CanvasDisplayは組立てを担当し、新たな状態slotや全app contextは持たない。

rootは注記用のappearance reader・拘束操作port、画像用のsnap／clipboard／mode portと編集scope・履歴を明示する。既存Canvas所有者からviewport・placement・surface・export frame readerを接続する。注記factoryは従来のbare一引数、hit準備は同じsessionをreceiverとする引数なし呼出し、画像は従来のbrowser factory。AnnotationFeatureの公開→hit準備→画像resource／interaction／input生成の順と失敗時の原例外を維持する。生成途中の失敗で既存注記の公開を取り消さない。rootの三つの結果別名は組立て後になるが先行読取りはなく、native constructorはモデル・描画・DOM bind・ID割当を先読みしない。clearSnapだけは従来の遅延arrowを保つ。入力optionのその他十参照は初期化済みconst。旧factory本体は逆変換で一致し、rootにも新たな未束縛参照はない。

app.jsは1,107→1,099行（8行減）、非空白712→704行（8行減）。空行削減はない。root180→178文・352束縛は不変、構築103→101文・423→415非空白行。別名72行・bind21行・test hooks151行は不変。画像生成にだけ使われていたgeometryAppearanceのroot別名を削除し、同じreadServicesの外観ownerから接続する。200〜500行の全体目標は未完了。

native AnnotationFeatureとReferenceImageFeature／Renderer／Input／Interactionを用い、Workspace.currentと編集中scopeの分離・scope交換、export frameの開始／復元への追随、画像dragと同一参照・履歴一回を旧接続と比較した。注記option・注記生成／display／command・hit準備・画像option／feature／renderer／layer／interaction／inputの十一失敗段階でも順・原例外・冷たいモデル状態と完成済み注記の公開維持を確認した。UI・操作・履歴・保存形式v26は不変。既存application ownerの責務であるためフォルダは変更しない。

構文639ファイル・全単体2,692件・関連単体78件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E136件（4file、2.4m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。E2E終了時まで710入力と開始HEADは不変。終了後、単体テスト末尾の空行一行だけを整理し、内容の同一性・構文と関連単体78件を再確認した。production／E2E入力は変更していない。この単位では全E2E未実施。

### 拘束Workspaceと寸法入力の共通接続を集約（2026-11-29）

開始基準developは0dcf68867a196cca8cfbb8b218a1daee1a52430a、作業branchはcodex/constraint-workspace-assembly。開始週枠残量80%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

ConstraintEditing.prepareのprepareForWorkspaceで、同じDocumentWorkspace・interaction・sessions・Presentation・viewport・placement・valueInputを一度受け取る。既存FirstDimensionScalingを同じ時点で準備し、後段のcreateDimensionValuesはDocumentWorkspace.parametersとsessions.pending、既存のguard付きaddDistanceConstraintFromTargetを接続する。createEditingは同じprepared Workspace生成を呼び、完成後のfeature公開を維持する。新しいモデル状態やglobal、アプリ全体contextは持たない。controls・readServices・operand・annotation等は必要な後段の生成へ明示的に渡す。

初期化はFirstDimensionScaling→ConstraintSolvePreparation／DimensionValueCommand→拘束操作の順で不変。共有引数は初期化済みconstで、二つの生成factoryに先行参照はない。Workspace.currentと編集scopeの区別、実commandの同一性、例外・guard・失敗時に以前の完成済みWorkspaceを保持する公開契約は既存ownerに残す。従来のstandalone APIと既存factory本体は変更していない。新規フォルダは追加せず、既存applicationの拘束機能に接続責務を集約する。UI・操作・履歴・保存形式v26は不変。

app.jsは1,108→1,107行（1行減）、非空白713→712行（1行減）。root180文は不変、351→352束縛。構築424→423非空白行、別名72行・bind21行・test hooks151行は不変。共通依存を一度結線する責務整理であり、数百行への全体目標は未完了。単なるfactory追加だけでは目標へ届かないため、次はより大きい機能の所有境界と段階構築の必要性を再監査する。

既存native寸法編集の成功・拒否・求解例外、live scope、viewport receiver、constructor失敗の比較に新経路を加え、拘束のnative操作・可変長引数・原例外・未生成guardと生成失敗時の公開維持を検証した。

構文639ファイル・全単体2,690件・関連単体55件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E140件（5file、11.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 寸法境界と矩形選択の接続を集約（2026-11-29）

開始基準developは1f1f33c6e6e6787a292f28759ab3a5b2b8f4e294、作業branchはcodex/dimension-rectangle-assembly。開始週枠残量81%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasHitInteractionのWorkspace sceneにcreateRectangleWithDimensionsを加え、呼出し側の寸法traversal factoryから同じDimension scopeの境界／描画layerを生成し、その境界を既存矩形選択へ接続する。rootのdimensionSelectionBounds別名を除き、実query／rectangle／dimensionLayerを返す。描画はDimensionDisplay、選択sessionはRectangleSelectionFeatureの既存ownerに残し、新たなglobal・可変状態・モデル処理を追加しない。

traversal factoryはbare・一引数で、既存dimensionScopeと同じreadDraggedDimensionを渡す。境界生成→layer生成→selectionBounds／layer取得→選択optionsのgetter→既存矩形生成の順を保つ。scopeをWorkspace.currentへ置換したり、scopeの値を生成時にcacheしたりしない。描画と選択は引き続き同じliveなDimension scopeを使い、Workspaceのhit query scopeとは分ける。

rootの選択options六値は初期化済みconstへの副作用のないIdentifier参照とASTで確認したため、追加reader callbackは設けずrecordで渡す。そのgetterはtraversal完成後に読む。既存createRectangleSelectionはthisを使わないclosureであることも確認し、内部から直接呼ぶ。生のcreateRectangleSelection／寸法traversal APIは維持する。

rootのlayer／query／rectangle公開は組立て成功後になる。先行参照はdimensionLayerを読む診断callback一か所とrectangleSelectionQueryを読む投影callback一か所だけで、いずれも既存arrow内の遅延参照。native constructorは描画・scope・選択を先読みしない。途中例外は元のまま伝えて後続を開始せず、新たなrollbackや公開slotは設けない。

app.jsは1,111→1,108行（3行減）、非空白715→713行（2行減）。1行は統合した二生成の間の空行で、分離成果と区別する。root181→180文・352→351束縛、構築104→103文・426→424行。別名72行・bind21行・test hooks151行は不変。旧CanvasHitInteraction本体の逆変換一致、新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native DimensionDisplay／bounds／layer／Rectangle queryとsessionを使い、寸法選択と同一参照、描画順とdrag強調、active／hidden Sketch、scope交換とWorkspace分離を旧接続と比較した。traversal／戻り値getter／options getter／矩形側constructorの十一失敗段階でも順・原例外・冷たいmodel状態を比較した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,688件・関連単体28件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E192件（6file、2.6m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Canvas描画準備とPresentation接続を集約（2026-11-29）

開始基準developはd028732d998b9dabb549a61a22decde639915827、作業branchはcodex/canvas-render-refresh。開始週枠残量82%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplayにprepareRenderingForWorkspaceを加え、既存prepareRenderingとPresentation.bindCanvasの接続をまとめた。PNG command reader、pendingの現在値、mode、Annotation input同期、Geometry read cacheと描画portを実ownerから接続し、元のfrozen描画準備recordをそのまま返す。frame、stack、描画レイヤーとCanvasRefreshの状態は従来のownerに残し、新たな可変状態やglobalを追加しない。

描画準備→同じPresentationをreceiverとする一引数bindCanvasの順を保つ。PNG／mode／Annotation／cacheの関数は同じ参照を渡し、pendingは同じsessions.pending.currentを描画時だけ読む。生成中にPNG・pending・mode・Annotation・cacheやframeを読まない。CanvasRefreshのPNG取消、panel更新、input同期、選択中要素公開、cache／profilingの順、callbackのreceiver・引数・返却値・原例外は不変。

rootのdrawCanvas／prepareHatchFrame別名公開はbinding成功後になるが、ASTで両方の全参照がさらに後と確認した。drawCanvasの唯一のroot読取りは後段Workspace生成。描画frameの完成公開は従来のcreateFrameのまま、未公開時のcanvasFrameRenderer guardと再生成失敗時の以前のframeを保持する。binding失敗ではPresentationの以前のCanvasRefreshを保持する。生のprepareRenderingとbindCanvasも不変。

app.jsは1,113→1,111行（2行減）、非空白717→715行（2行減）。空行整理はない。root182→181文、352束縛は不変。構築104文は不変で423→426行、bind6→5文・26→21行。新しい構築factoryのoptions配線が構築分類へ移るため、実constructor増加を意味しない。別名72行・test hooks151行は不変。旧CanvasDisplay本体の逆変換一致、rootの描画準備／接続以外は不変、新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native Presentation／CanvasRefresh／描画準備を使い、冷たいframe guard、liveなPNG active／busy・pending・mode、選択中要素、cache関数と描画返却値、profilingを旧接続と比較した。九つの描画失敗段階の原例外と選択公開の部分状態、bindingとnative CanvasRefresh生成失敗後の以前の更新先も確認した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,686件・関連単体76件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E144件（6file、2.0m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Documentファイル機能とPersistenceの接続を集約（2026-11-29）

開始基準developは70d03d1def857834a22d82e1f22d89034b258635、作業branchはcodex/document-file-persistence。開始週枠残量82%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

DocumentFileFeatureのprepared APIにcreateForWorkspaceFromPersistenceを加え、serializeModel／loadModelData／readRepairMessageを既存Persistenceから、requestChoiceを既存Presentationから接続する。rootはPersistence ownerとsolveAndRefreshを明示し、個別callbackの配線と不要になった修復message別名を除いた。codec、Document適用、File Session、ダイアログの状態は既存ownerのまま。

callbackは同じ関数参照を渡し、生成時には実行しない。明示的なown callback optionsはundefined／nullも保持して優先し、その項目の既定getterを読まない。既存createForWorkspaceへ委譲するため、Sessionの早期生成、Status→Bookmarks→Command→Controlsの順と既存読込・保存・checkpoint・fit・通知の順は不変。生のcreateForWorkspaceとcreateも維持する。

修復message callbackの値取得はファイル機能の生成時になるが、実Persistenceはfrozenなfunction値のrecordであり、同じguard付き関数をそのまま渡す。修復照会の実行時機・bareゼロ引数・二回の読取りを維持する。loadのbare二引数、serializeのbareゼロ引数、Choice adapterのreceiver・一引数とpromiseも変えない。getter失敗では後続constructorを開始せず、native constructorや保存・読込時の失敗処理はそのまま。

app.jsは1,114→1,113行（1行減）、非空白718→717行（1行減）。空行整理はない。root182文は不変、353→352束縛。構築104文・424→423行、別名72行・bind26行・test hooks151行は不変。除去した修復message別名の読取りは旧File生成の一か所だけとAST確認した。旧DocumentFileFeature本体との逆変換一致、新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native File Command／Sessionでv26 fixtureの保存内容と再読込、非同期確認の取消、修復通知、読込失敗、unloadとdisposeを旧接続と比較した。明示overrideで不要な既定getterを読まないこと、四getterと四constructorの失敗段階も確認した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,684件・関連単体22件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E140件（6file、1.9m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Workspace UI更新の接続をPresentationへ集約（2026-11-29）

開始基準developは535d30ec511a2296e12078dcec6e100be7b51b39、作業branchはcodex/workspace-ui-refresh。開始週枠残量83%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

PresentationFeatureにbindWorkspaceUIを加え、Annotation／Properties／Sketch navigationの更新portの取出しと、Sketch Treeの遅延参照をPresentationで接続する。Toolbar／Statusは同じPresentationの既存portを既定利用する。rootは実featureとreadSketchTree、Parameter／解析／Document名／Block／拘束buttons／寸法inputの明示callbackを渡す。新たなview状態・app context・globalは追加しない。

bind時にAnnotation.syncResizeSelection／Properties.render／navigation.readMovingを同じ裸functionとして取得し、Treeは取得しない。readSketchTreeは実際の全体／Tree更新または選択更新時だけbare・ゼロ引数で呼ぶ。返された実Treeのrender／refreshSelectionは元のmember receiver・ゼロ引数と戻り値・原例外を保つ。root readerは従来と同じsketchTreeViewのconstを読み、未初期化時のguard対象も変えない。Document名の既存late callbackはそのまま。

既存ApplicationRefreshを同じ段階で生成して返し、全面更新と選択更新、profiling、Properties.inert更新順を変えない。明示的なown callback optionsで既定接続を上書きできる。getter／ApplicationRefresh生成失敗は以前のUI更新先を保持し、実行途中失敗は従来の部分更新のまま伝える。生のbindUIと各view APIは不変。

app.jsは1,118→1,114行（4行減）、非空白722→718行（4行減）。空行整理はない。root182文・353束縛は不変、bind30→26非空白行。構築104文・424行、別名72行・test hooks151行も不変。旧Presentation本体との逆変換一致、rootのUI接続以外は不変、新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native ApplicationRefreshとPresentationの実Toolbar portを使い、profiling有無、全面／選択更新、Tree差替え、receiver／引数／返却値、15箇所の実行時失敗、三featureのgetterとconstructor失敗を旧接続と比較した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,682件・関連単体50件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E184件（6file、2.5m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Geometry・寸法・Blockのドラッグ入口生成を集約（2026-11-29）

開始基準developは7ad0c132af539cf9f31e3a98397e83276ac5ef52、作業branchはcodex/drag-pointer-entries。開始週枠残量83%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

GeometryDragFeatureのprepared APIにcreatePointerEntriesForWorkspaceを加え、Geometryと拘束入力／寸法drag生成、寸法command取得、Block drag入口の生成を同じ機能でまとめた。rootは返された実Geometry feature／command・拘束input・Dimension feature／command・Block入口を接続する。新しいdrag状態やcontextを持たず、元のcreateWithConstraintInputForWorkspaceと単独createBlockEntryも維持する。

生成順は投影drag inputs→Geometryの完成公開→拘束input factory→input／dragging取得→dragging.command取得→Block入口のまま。拘束input factoryのbare・一引数、同じpointer／clearSnap／recordHistoryの接続、Geometry featureのmember・ゼロ引数createBlockEntryを保つ。返却するdimensionCommandとblockDraggingは既存実体で、各drag sessionやGeometry plan／数値処理は既存ownerに残す。

rootの各別名公開はBlock入口の生成後になる。Babel scopeで先行する参照はdimensionDragを読む既存arrow callback四か所だけ、他は全て生成より後と確認した。native Block入口生成はmodel・scope・pointerを読まない。Geometry生成失敗では以前のprepared ownerを保持し、Geometry成功後のinput／getter／Block生成失敗では完成済みGeometryの公開を維持する。以前のactive sessionを新たにrollbackしない。

app.jsは1,120→1,118行（2行減）、非空白724→722行（2行減）。空行整理はない。root184→182文、束縛353個は不変、構築105→104文・425→424行、別名73→72行。bind30行・test hooks151行は不変。旧GeometryDragFeature本体の逆変換一致と新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native Geometry／Dimension／Block entryでpointer取得・解放と履歴、独立したdrag session、寸法display保持、固定Block拒否を旧順と比較した。Geometry・input factory・input／dragging／command getter・Block入口の六失敗段階でも原例外と公開／以前のsessionを比較した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,680件・関連単体23件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E166件（6file、4.4m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 作図Geometryと投影・authoringの生成を集約（2026-11-29）

開始基準developはc36a92b32479395f3708f48ccfe65d2928081eb2、作業branchはcodex/drawing-geometry-authoring。開始週枠残量84%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

BasicDrawingToolsのsolver長さpolicyにcreateForWorkspaceを加え、Geometry／端点resolverと、そのGeometryを使う投影編集・Snap・Spline・基本作図コマンドの生成をまとめた。Workspace.current、Geometry IDs、Sketch所属付与、Construction.enabledを既存ownerから接続する。rootの中間authoring factoryと未使用になったGeometry IDs別名を除き、同じ実Geometry・authoring・projectionEditingを返す。

長さpolicyは従来どおりsolverから一度だけ準備する。後段の生成はGeometry→端点resolver→authoring options reader→投影編集→Snap→Spline→Line等の順を保つ。readerはbare・ゼロ引数、既存authoring factoryはbare・一引数で呼ぶ。ConstructionはGeometry操作時の現在値を読み、Workspace.currentと最後にactivateされたediting scopeを統一しない。共通ownerの既定接続は明示的なoptionsの上書きを許す。従来のcreateGeometry／createAuthoringWithProjectionForEditing等の単独APIは不変。

Geometryのroot別名公開は全生成の成功後になるが、Babel scopeでGeometry／authoring／projectionEditingの全参照が新factory呼出しより後と確認した。除去したgeometryIds別名の旧読取りはGeometry生成の一か所だけ。既存のprepared authoring公開と投影metadata公開の段階を保持する。途中失敗では原例外を伝え、ID・モデルを更新せず、以前のauthoring参照を保持する。new global・mutable context・別のGeometry ownerは追加しない。

app.jsは1,121→1,120行（1行減）、非空白725→724行（1行減）。空行整理はない。root185→184文・355→353束縛、構築106→105文・426→425行。別名73行・bind30行・test hooks151行は不変。旧BasicDrawingTools本体の逆変換一致、新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

native Geometry／投影／Snap／作図を使い、端点の同一性とexplicit pointの分離、Constructionとscope切替、長さpolicy、失敗した再生成での以前のauthoring保持、reader／各constructorの停止段階を比較した。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,678件・関連単体69件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E146件（7file、2.0m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### 選択context menuの候補・取消・描画順準備を集約（2026-11-29）

開始基準developは3a8dd9463e67105d0af1643f06b0dd893c1a448d、作業branchはcodex/context-selection-preparation。開始週枠残量84%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasContextInteractionのWorkspace menuにprepareSceneForSelectionを加え、候補Scene→取消コマンド→Selection所有の描画順コマンドの生成をまとめた。startInteractionへ同じ描画順commandのstate／reorderを既定接続し、rootの重複配線と中間prepare別名を除いた。描画順はCanvasSelectionFeature／DrawingOrderCommand、取消はOperation sessions／CanvasCommandCancellationが引き続き所有し、新たな状態・global・app contextは加えない。

取消options readerは候補Scene完成後、描画順readerは取消生成後にbare・ゼロ引数で呼ぶ。既存prepareInteractionのbare呼出し、Selection featureのmember生成・一引数、後段のinteraction生成→公開→native menu.startの順を保つ。候補の公開はScene完成直後の既存段階のまま。原例外と成功済み段階を保持し、途中失敗で後続処理や新たなrollbackは実行しない。start時の明示的なown optionsで描画順の既定接続を上書きできる既存spreadの方針を維持する。

rootの候補formatterと描画順別名の取得は準備完了後になるが、Babel scopeでformatter／reorderの読取りは後段createTestApiだけ、topmostOwnerは後続Canvas入力準備だけと確認した。実DrawingOrderCommandはfrozenな関数値を返す。Workspaceと編集scopeの実体・現在scopeのlive読取りを維持する。従来のcreateSceneForEditing／createSceneForPresentation／prepareInteractionはそのまま使用できる。新APIは生成段階をまとめるが、メニュー開始は後段へ明示して残す。

app.jsは1,150→1,121行（29行減）、非空白726→725行（1行減）。28行は置換した準備ブロック内の空行整理であり、分離成果と区別する。root187→185文・357→355束縛、構築108→106文・427→426行。別名73行・bind30行・test hooks151行は不変。旧owner本体との逆変換一致と新たな未束縛参照なしを確認した。200〜500行の全体目標は未完了。

候補・取消・描画順・actions・listenerの失敗段階とreaderのreceiver／引数、nativeコマンドによる並べ替え・scope交換・取消を旧順と比較する。既存application ownerに合致するためフォルダは変更しない。UI・操作・履歴・保存形式v26の変更はない。

構文639ファイル・全単体2,676件・関連単体25件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E159件（6file、2.4m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

### Workspaceブラウザcontrolsの開始順をPresentationへ集約（2026-11-29）

開始基準developは89490ec0ee3b2f03f452cb8a6bcb2a34bf8d7684、作業branchはcodex/workspace-browser-controls-startup。開始週枠残量85%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

PresentationFeatureのToolbar WorkspaceにstartBrowserControlsを加え、通常UIの開始順を同じownerで調整する。既存startWithDrawingTools→ファイル出力準備／開始→参照画像controls→Sketch作成binding→Sidebar生成／bind→固定選択生成→拘束controls→layout.bindWindowの順を保つ。編集モデル・履歴・保存の処理本体は既存ownerに残し、新しいglobal・可変状態・registry・アプリ全体contextは追加しない。

ファイル出力のoptions readerはメニュー／描画tools開始後、固定選択のreaderはSidebar binding後にbare・ゼロ引数で呼ぶ。prepareExportControlsのreceiver・一引数、png→command→start取得の順とstartのbare・ゼロ引数呼出し、各native ownerのmember呼出し、fixed factoryのbare・一引数と拘束bindingのbare・ゼロ引数を保つ。戻り値は同じ実PNG commandであり、PNGやSidebar等の状態を複製・cacheしない。

closeAppMenusのroot公開は開始前のまま。PNG commandのroot別名は開始完了後になるが、ASTで唯一の読取りがさらに後段のcreateCommandPanelsForEditingと確認した。早期のPNG操作は従来どおりPngExport ownerの完成参照を使い、root別名の公開を待つ必要がない。途中例外では元例外を伝え、後続生成・bindingを実行しない。既に完了したstart／listener登録を新たにrollbackせず、既存の部分状態を維持する。旧の単独start／prepare APIも不変。

Sidebarの生成はrootから同じPresentationのdocument／setHintを使う箇所へ移すだけで、静的な既存module参照と実Sidebarのbindを維持する。フォルダ配置は既存application ownerに合致するため変更しない。ソース逆変換で旧Presentation本体とrootの開始段階以外は不変。UI・操作・履歴・保存形式v26を変更しない。

app.jsは1,162→1,150行（12行減）、非空白729→726行（3行減）。9行は変更したoptionsブロック内の空行整形であり、責務分離の成果と区別する。root195→187文・358→357束縛。AST分類は構築108文・419→427行、bind11→6文・35→30行、その他call10→9文・30→26行、start5→3文・16→14行、別名73行・test hooks151行。構築分類には新しい開始factoryの引数配線も含まれ、実constructor数の増加を意味しない。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体48件が成功。native menu／Toolbar／Sidebarを使い、従来の明示呼出しと同じ起動・getter順、実PNG identity、Sidebar折畳みと既存label、Sketch作成・Tool操作を確認した。20段階の失敗で元例外・後続停止と、それ以前のlistenerや部分状態が同じであることを照合した。直前のframe／Sketch単位の文書に転記された単体総数も、実ログの2,670／2,672件へ訂正した。過去のテスト結果・期待値を変更していない。

構文639ファイル・全単体2,674件・関連単体48件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E185件（8file、2.4m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残るroot構築・UI生成とtest hooks151行の境界を確認する。個々のfactoryの引数削除だけでなく、同じownerのライフサイクルをrootが複数箇所で管理している部分を選ぶ。通常ownerにテスト専用依存を持ち込まず、全test driver registryや巨大contextは作らない。scope・完成公開・bind／start・保存互換性と全体の数百行目標を維持する。

### Sketch削除とブラウザツリーの結線を同じownerへ集約（2026-11-29）

開始基準developは78dcb5a3cf60d401a459f51fd488faedcb4d2a64、作業branchはcodex/sketch-tree-deletion-assembly。開始週枠残量87%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

SketchEditingFeature.prepareNavigationのbrowser編集APIにcreateTreeWithDeletionを加え、実SketchDeletionCommandの生成と、その削除操作を使う固定controls／Treeの結線をまとめた。app.jsはremove・icons・fixed selection factory・実Treeを受け取り、削除commandの中間変数を保持しない。command自身の編集状態・現在scope・取消や確認は既存commandが所有する。新module・global・可変slot・registry・全体contextは追加しない。

既存browser createDeletionForEditingを先に呼び、実removeを取得してから、既存createTreeWithFixedControlsを呼ぶ。削除生成→remove取得→icons→fixed options→固定command→Tree options→native Treeの順を保つ。Tree用readerはbare・三引数でicons／operand／同じ削除commandを受け取る。removeは同じ実関数を返し、Treeにもそのcommandを渡す。browser confirmは従来どおり削除操作時にliveで一引数member呼出しし、生成中にUI操作やscope読取りを行わない。

rootのdeleteSketch別名の公開はcohort完成後になるが、ASTでその参照二つは後段createTestApi内のみと確認した。Treeの削除portはrootの後段別名を読まず、直接同じcommandへ接続する。Treeのboundな表示scopeとcommandのWorkspace.currentを混同しない。移動commandと入力の公開→bind、Hatch生成、Tree menuの明示start、後段fixed selectionの生成位置は不変。

削除・getter・icons・固定／Tree生成の失敗は元例外を伝え、後続生成を行わない。新しいTreeが完成するまでは以前のnative menuを保持し、既に完了した固定command等の部分公開を巻き戻さない。旧の個別createDeletionForEditing／createTreeWithFixedControls等は維持する。ソース逆変換で旧owner本体と他のroot結線は不変。UI・操作・履歴・保存形式v26を変更しない。既存Sketch application ownerへ組立てを集約するため、フォルダ移動は不要。

app.jsは1,164→1,162行（2行減）、非空白731→729行。root197→195文・359→358束縛、構築109→108文・420→419行、別名74→73行・bind35行・test hooks151行。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体35件が成功。native削除command／Treeを使い、表示scopeの分離、coldな生成、同一remove、確認キャンセルの無変更、確定時の実Geometry削除と履歴一回を確認した。削除生成／remove getter／icons／固定options／固定command／Tree options／native Treeの失敗順と、前のmenu保持・部分公開も検証した。

構文639ファイル・全単体2,672件・関連単体35件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E193件（7file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築419行・108文とtest hooks151行について、実ownerのまとまりを複数箇所でrootが管理している接続を再評価する。UIの生成・公開とbind／start、編集scopeの取得時機を分けて確認する。単一field省略や他の巨大bootstrapへの移動だけで数百行を達成したと扱わず、関連する実actorの組立てを同じownerへまとめる。既存のreset・履歴・保存の操作境界を壊さない。

### 描画スタックと配置プレビューのフレーム準備を集約（2026-11-29）

開始基準developは443c7b43b5c89222f2f5ad91d6535700455bea55、作業branchはcodex/canvas-frame-placement-assembly。開始週枠残量90%。mainはbb01203を維持し、残量2%未満の停止時または全体完了時に最新全体検証後、最後に反映する。

CanvasDisplay.prepareRenderingが返すHatch準備にprepareFrameWithPlacementsを加え、描画スタックの準備と配置プレビューの生成を同じCanvasフレームの組立てとして扱う。app.jsは別々に生成していたcreateFrameとplacementPreviewLayerを一つの固定cohortから受け取る。GeometryとHatch layerの既定値は同じscene／Hatch ownerから接続し、rootのhatchLayer別名を除く。新module・global・可変状態・汎用contextは追加しない。

既存のprepareFrameを先に呼んで実DrawingStackとframe生成関数を得てから、readOptionsをbare・ゼロ引数で呼ぶ。注記rendererと配置commandを取得し、元と同じgeometry→annotations→hatchLayer→配置optionsの順で既存createPlacementPreviewへbare・一引数で渡す。通常生成のGeometryとHatchは同じ実体、commandも同じ実参照であり、配置や編集の状態を描画ownerへ移さない。annotations以外の返却optionsは既定接続後に渡し、既存preview factoryの個別port上書きも可能にする。optionsはスタック生成後だけ読むため、従来の初期化時機と途中例外の順を保つ。

実DrawingStack→PlacementPreviewRenderer→PlacementPreview layerの生成順を保つ。前後にあるReferenceImage・Annotation・Geometry・Dimension等のnative生成位置は動かさない。新しいcohortは同じstack・createFrame・placementsを保持するだけで、フレームや投影bundleを先に作らない。最終createFrameが完成するまでは既存drawCanvasの未完成guardを保ち、途中失敗では前に完成したframeを使い続ける。旧prepareFrame単独生成APIと低水準の描画アルゴリズムは不変。

実Geometry／Hatchの描画、投影・プレビューの遅延、Canvas save／restore、DrawingStackの順序と可視性、UI・操作・履歴・保存形式v26を変更しない。既存application ownerの組立て責務なのでフォルダ移動は不要。ソース逆変換で旧factory本体と他のroot結線は不変であり、新たな未束縛参照なし。

app.jsは1,166→1,164行（2行減）、非空白733→731行。root198→197文・360→359束縛、構築110→109文・422→420行、別名74行・bind35行・test hooks151行。全体の200〜500行目標は未完了。

関連単体74件が成功。実DrawingStackとPlacementPreviewRendererを使い、coldな生成順・options取得時機・bare呼出し・実actor同一性・同じHatch描画・投影の遅延と最終frame公開を確認した。stack／options reader／annotations getter／renderer／layerの途中失敗が元例外を伝え、後続生成を行わず、以前の完成frameを保持することも検証した。

構文639ファイル・全単体2,670件・関連単体74件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E208件（7file、3.2m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築420行・109文とtest hooks151行について、同じownerに属する生成・利用が複数に分かれている箇所を再監査する。今回のように実actorのまとまりと初期化時機を保って集約し、少数field省略や別名置換だけを全体目標の代替にしない。寸法TraversalとRectangle選択の集約では、DimensionLayerの公開時機と後段の診断参照を実ソース・テストで確認し、元より公開を遅らせない。巨大context・全test registry・余白削除は行わない。

### Canvas寸法入力の完成公開と同期・非表示の所有（2026-11-29）

開始基準はlocal／originのmain・developが一致したbb01203bedfe469959fb57ce89eda593d7531a91、作業branchはcodex/canvas-dimension-input-lifecycle。開始週枠usedPercent 7・残量93%。最新の停止条件は残量2%未満で、mainは停止時または全体完了時の最後に反映する。11月12日の全E2E589件成功は当時のコードに対する記録で、今回の変更へ流用しない。

CanvasDisplay.prepareは寸法入力のsyncDimensionValueInput／hideDimensionValueInputを先に返し、Canvas／Properties panelを含むWorkspaceの生成完了後に実Controllerのhide・syncだけを取得して公開する。app.jsの後段変数参照を読む三つのsync callbackと一つのhide callbackを除き、Canvas生成の同期接続も同じportへ集約した。入力Controller・DOM・モデルを複製せず、新しいglobal・汎用setter・app全体contextは設けない。追加状態は同じprepareに閉じた二つの完成関数参照だけで、入力値やscopeのcacheではない。

preparedなcreateForBrowserは既存createForBrowserを呼び、通常のsync callbackを接続する。返すcreateWorkspaceForPanel(panel, ...options)はpanel.createWorkspaceへ既存browser Workspace factoryとoptionsを渡す。panelのreceiverと引数、native ViewControls→Viewport→Surface／Layout→Dimensions→Inputの生成順、PropertiesPanelの完成公開を保つ。panelから実Workspaceが返った後でhide・syncを取得し、両方の取得成功後に公開する。返すWorkspaceと内包actorは元の実体である。通常起動では後続のroot別名抽出は不変な公開data fieldだけを読むため、間に操作が発火しない。

公開前は従来のsyncDimensionValueInput／hideDimensionValueInput初期化前ReferenceErrorを維持する。公開後は取得済みの実関数をbare・ゼロ引数で呼び、返値と元例外をそのまま返す。panel生成やhide／sync取得失敗では前の完成参照を保つ。正常に取得したundefined／nullは未完成状態と区別し、操作時の元のTypeError名を維持する。個別prepareの状態は独立し、既存のraw prepareForWorkspace／create APIと明示sync注入を変更しない。

寸法入力のPending読取り、数式検証、Canvas座標への配置、ズーム後の再同期、非表示時のinvalid表示解除は実DimensionInputController／Viewの責務に残る。低水準CanvasDisplay／DimensionInput／PropertiesPanelの生成・Controller本体は逆変換照合で不変。生成→公開→bind／startの順、UI・履歴・保存形式v26を維持する。既存application ownerへ生成の完成管理を集めるためフォルダ移動は不要。

app.jsは1,166→1,166行（0行変化）、非空白733行。root198文・359→360束縛、構築109→110文・421→422行、別名75→74行・bind35行・test hooks151行。準備factoryの別名一つが増えるが、rootの後段sync／hide参照と完成管理はCanvas ownerへ移る。新しい未束縛参照・root可変状態は追加しない。200〜500行の目標は未完了。

関連単体72件が成功。実WorkspaceとProperties panelを使い、panel内部の生成完了時点でも未公開であることとnative生成順の一致、実入力・Pendingの変更・ズーム後の同期・invalid／非表示を確認した。panelのreceiver・factoryとvariadic options・Workspace同一性、bare呼出し・引数／返値・元例外、panel／getter失敗時の前回保持、別prepareの分離とinvalid callbackも検証した。

構文639ファイル・全単体2,668件・関連単体72件・通常ja/light／en/darkとtest=1／contest=1／test=0の計5条件が成功。関連E2E175件（7file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築422行・110文の生成依存を再評価し、Canvasのscene／frame／previewを同じ表示ownerへまとまって集約できる範囲を調べる。単一fieldの省略を繰り返すことを全体目標の代替にせず、入力・描画と編集commandを接続する責務境界を整理する。GeometryMutationの生成位置、実Workspaceと注記を含む寸法scope、完成公開とbind／startを保つ。大きなapp context・全test registry・余白削除による見かけの達成はしない。

### 停止checkpoint：週枠残量49%・最新全E2E成功（2026-11-12）

週枠usedPercent 51・残量49%を確認し、合意した「残量50%未満」の停止条件を満たしたため、新しい責務分離を停止した。残量回復後にユーザーの再開指示で再開する。無料reset creditは使用していない。200〜500行の目標と責務境界を縮小せず、全体完了とはしない。

最終実装commitはdfd4edd04007bb0503d962a011e3ba38f6ff76ab、検証対象developは50396d46554952e74e15cd1dc93edfa43e4c0e73。構文639ファイル・全単体2,666件・関連単体70件・関連E2E187件（7file・2.8分）と通常起動5条件が成功した。その後、同じ最新コードで全E2E589件・50fileが22.4分・exit 0ですべて成功した。710入力と開始HEAD不変、三つのfilter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。前の6b3fcc6に対する全E2Eとは別の今回の証跡である。閾値・timeout・期待値を緩和していない。

今回のcheckpoint追加は三つのrefactoring文書だけで、検証後の実装・テスト・spec・loader・保存形式v26は変更しない。mainは正式リリース版のまま扱い、この記録をdevelopへ保存した後、最新検証済みコードを最後にmainへ反映する。main Push後は直ちにdevelopへff-only同期してPushし、local／tracking／実remoteのmain・develop一致、祖先関係、両worktreeのclean状態とruntime-version更新を確認する。最終release mergeのSHAは記録commitより後に決まるため、再開時はGitの実refで取得する。

app.jsは1,166行、非空白733行。今回の停止処理では1,166→1,166行（0行変化）。最後の実装単位は1,167→1,166行（1行減）。root198文・359束縛、構築109文・421行、別名75行・bind35行・test hooks151行である。余白433行を除いても残る構築と機能別の依存整理が未完了であり、行数目標未達のまま全体目標を一時停止する。

再開場所はmanaged worktree C:\Users\osamu\.codex\worktrees\app-refactoring-resume\cad、通常の実行場所はC:\dev\cadのdevelop。originはhttps://github.com/mssei1515/cad。再開前にusageの実残量、remote取得、mainがdevelopの祖先であること、HEADと未コミット変更の所有を確認し、最新developからcodex/*を作成する。サブエージェント・Computer Useは使わない。

次はCanvas表示の寸法input生成とsync／hide後段参照を追う。DimensionInputの生成位置、PropertiesPanelの完成公開、CanvasViewControlsとPointerMoveSchedulerによる読取り時機、GeometryMutationFeatureがCanvas構築の間に入る順序を確認する。新たなslot・段階APIを増やすだけなら採用しない。構築421行とtest hooks151行を、実ownerの能力とライフサイクルに沿って整理し、巨大なapp context・全test registry・単なる別名置換や余白削除で目標達成を装わない。source／test変更後は必要な検証を実施し、古い全E2E結果を新コードの成功根拠に流用しない。

### Canvas表示の読取りcapabilityを既存ownerから接続（2026-11-12）

開始基準developは540177dcc315e91b34baa5dc33307b618e2555fc、作業branchはcodex/canvas-owned-read-capabilities。開始週枠残量50%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。直前の全E2E589件成功は変更前6b3fcc6の証跡であり、今回以後のコードに流用しない。

CanvasDisplay.prepareForWorkspaceが保持済みのDocumentWorkspace.parametersとreadServices.projectionsから、寸法式判定とBlock配置の投影bundle生成を既存の通常factoryへ接続する。app.jsのdimensionUsesExpression別名と、二つの個別port指定を除く。新しいwrapper API・module・global・可変slot・model cacheは設けず、フォルダ配置は既存application／rendering／parametersの責務に合っているため維持する。

createDimensionTraversalはdimensionUsesExpression省略時だけParameter namespaceの実関数を取得する。明示own／継承の関数・undefined／nullはそのまま優先する。元のnamespaceは不変な実関数値を公開するため、rootの早期別名から通常生成時の取得へ変えても参照する関数は同じである。拘束のexpressionは従来どおり描画操作時に評価し、判定結果やscopeをcacheしない。注記を含むdimensionPresentationScopeを受け取る入口をWorkspace.currentへ置換しない。

createPlacementPreviewはcreateBlockProjectionBundleを省略したときだけ、同じreadServices.projectionsの実関数を一度取得する。個別ownのundefined／nullを含む上書きを優先し、未使用のowner getterは読まない。既存のoptions spreadが継承fieldをコピーしない規則も維持する。関数は包装せずnative PlacementPreviewRendererへ渡し、プレビュー描画時のbare・二引数呼出し、実instance／definitionとbundle・元例外を保つ。生成中に投影や描画を実行しない。

Canvas各native constructorの生成→公開→bind／start順、低水準CanvasDisplay.createの個別注入、実actor同一性とUI・操作・保存形式v26は不変。逆変換照合で変更は上記二つの既存normal factoryとroot接続だけで、Parameter／DimensionDisplay／PlacementPreviewRenderer本体は不変。新たな未束縛参照なし。

app.jsは1,167→1,166行（1行減）、非空白734→733行。root199→198文・360→359束縛、構築109文・421行、別名76→75行・bind35行・test hooks151行。200〜500行の全体目標は未完了。

関連単体70件が成功。native Parameter namespaceによる数値／式の判定が、明示注入と通常生成の両方で同じ寸法描画へ届き、expression変更とscope切替を追うことを確認した。native PlacementPreviewRendererの同じ描画層で投影の遅延・引数／receiver／返値・元例外を確認した。明示null／undefined／継承port、owner getterの未使用時非評価と取得後の実関数保持も検証した。

構文639ファイル・全単体2,666件・関連単体70件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E187件（7file、2.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築421行・109文について、Canvasの寸法input生成とsync／hideの後段参照を実owner・発火時機から監査する。単なるcallback移動のために複数段のfactory portや汎用setterを増やすなら採用しない。現在のGeometryMutationFeatureがCanvas生成の間に入り、PropertiesPanelの公開はnative input生成後であることを保つ。全体context・全test registry・余白削除は行わず、数百行の目標を縮小しない。

### 全E2Eの再検証checkpoint（2026-11-12）

develop 6b3fcc6b342e8ebc6c3c18dbe548a0a9a9090381を対象に全E2E589件・50fileを実行し、22.5分・exit 0ですべて成功した。対象suite指定なし、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHはすべて未設定。710入力のraw SHA256と開始HEAD不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。テスト中にソース・テスト・閾値・timeoutを変更していない。

拘束ドラッグ回帰はfillets 3,744、offsets 10,296、aircraft 1,872、coupled-lines 5,304、vertical-line 936 previewsが失敗なしで完了した。通常の全suite実行でgeometry-drag-smoothnessも通過した。これらの件数は該当fixtureの出力であり、全ドラッグケースの合計ではない。電源接続後の今回の全体実行は成功したが、電源だけを原因として以前の不安定性を説明できると断定しない。

直前の実装単位で同じコードに対して構文639ファイル・全単体2,664件・関連単体10件・関連E2E176件と通常起動5条件が成功済み。今回の変更は文書だけで、実装・テスト・loader・保存形式v26は不変。仕様との不一致を追加しない。

app.jsは1,167→1,167行（0行変化）、非空白734行。root199文・360束縛、構築109文・421行、別名76行・bind35行・test hooks151行。空白433行を除いても非空白734行であり、数百行・目安200〜500行の目標は未完了。全E2E成功は今回のコードの統合検証であって、責務分離全体の完成ではない。

確認時の週枠残量50%（usedPercent 50）。まだ50%未満の停止条件には達していない。main c2edef1は維持し、途中で自動リリースしない。残量50%未満になったら新規分離を停止し、その時点のコードに必要な全体検証を確認後、main最後・develop同期・Push・runtime再生成・実remote ref照合を行う。今回以後コードを変更した場合、この全E2Eを新しいコードの成功根拠に流用しない。文書のみの変更なら同じ実装の検証であることをdiffで確認する。

再開は最新origin/developとmainの祖先関係・clean状態・実クレジットを確認してから行う。次は残る構築421行・109文のうち、CanvasDisplayのprepareForWorkspace→createForBrowser→createWorkspaceと、PropertiesPanelによるWorkspace生成の段階を実ソースで追い、同じ表示ownerの組立てを検討する。単なるfield短縮だけのAPI追加は避け、生成→公開→bind／startの順、読取り時機、実actor同一性を検証する。Propertiesのモードreader一つだけの省略や、SelectionPresentationに固定queryのためだけの包装層を増やす案を急いで採用しない。巨大context・全test registry・余白削除で目標を縮小しない。

### Selection編集の既存owner capabilityを通常生成へ接続（2026-11-12）

開始基準developはb128e74277164c0fa7697b25d9d0985bdba575be、作業branchはcodex/selection-owned-capabilities。開始週枠残量51%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SelectionEditingFeature.prepare().createForDrawingは、既に受け取るinteractionからclearSelectionとisGeometryMode、presentationからupdateToolbar、persistenceからnormalizeGeometryInstanceを接続する。app.jsが同じ関数を別fieldで重ねて渡す責務を除く。新factory・global・可変slot・全体contextは追加せず、既存application ownerへ結線を集める。フォルダ配置は変更しない。

既存のdrawing分解とoptions rest copyの後、resetDrawing取得を従来位置で行う。copy済みoptionsで個別portが省略された場合だけ対応ownerの関数を一度取得する。明示ownのundefined／nullを含む上書きは維持し、未使用のowner getterは読まない。rest copyが継承fieldを除外する規則は維持する。関数を包装せず実関数を渡し、生成中に操作・scope読取・normalizeを実行しない。raw createForEditingによる個別注入は不変。

Deletion→Clipboardのnative生成順、実Selection／モデル／Commandの同一性、prepared Clipboardの完成公開と失敗時の以前のCommand保持は不変。Deletionが使うWorkspace.currentとClipboardが使うbound scopeを統合しない。UI・操作・履歴・保存形式v26とbind／start順は変更しない。SelectionEditingFeature.createForEditing以降の既存処理本体はソース照合で不変。

app.jsは1,168→1,167行（1行減）、非空白735→734行。root199文・360束縛、構築109文・422→421行、別名76行・bind35行・test hooks151行。四つの重複portを除き、新たな未束縛参照なし。行数目標200〜500行は未完了。

関連単体10件が成功。ownerの同じ実関数が遅延操作へ渡り、bare呼出しの引数・返値を保持すること、生成時の非実行、明示null／undefined時の未使用getter非評価、raw注入を確認した。native ClipboardSessionでcutが同じDeletionを使い、Workspaceのみの削除とbound model保持を維持することを検証した。

構文639ファイル・全単体2,664件・関連単体10件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E176件（5file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はSelectionの操作と表示が残している生成依存・初期化時機を再監査する。同じownerから取得できる能力の重複指定を除く方針を維持するが、単なるfield短縮だけの新APIは作らない。ownerの違う操作をまとめるregistry、巨大context、余白削除で目標達成を装わない。

### Document参照グラフの準備と解決関数の完成公開（2026-11-12）

開始基準developは629eb5d60fabdf6fabee459e5d3f6d3887b6824a、作業branchはcodex/document-reference-preparation。開始週枠残量51%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentWorkspace.prepareReferencesは実ConstraintReferencesを先に一度生成し、同じgraphのDocument生成入口を返す。app.jsは各既存機能の準備と表示生成を従来位置で行い、その後でprepared入口からDocumentWorkspaceを生成する。参照のgraph関数を実SketchContextへ接続し、Reference→Document→ReadContextというnative constructorの生成順を保つ。raw DocumentWorkspace.createによる個別graph関数の注入も維持する。

prepared DocumentのcreateReadContextは既存の実contextを生成し、完成したservices.reads.resolveGeometryRefを一度取得してから、参照graph向けにその実関数の完成参照だけを公開する。contextとそのcomponentは同じ実体を返し、model／配列／幾何を複製しない。公開前は元のresolveGeometryRef初期化前ReferenceError、Document／ReadContext生成やresolver取得失敗時は以前の完成参照を保つ。正常に取得したundefined／nullと未初期化を区別し、元のTypeErrorも維持する。

graph向けresolveGeometryRefは同じ名前・arity 1で、取得済みの実resolverをbare・一引数で呼び、refと返値・元例外をそのまま渡す。refや幾何結果をcacheしない。geometry readerは従来どおりWorkspace.currentを読み、最後のbound scopeへ置換しない。prepared graphは独立した参照ownerを持ち、そのgraphで最後に完成したread contextのresolverを使う。API containerを準備入口で結線し、各Document／Workspace／ID／query／serviceの実ownerは既存moduleに残す。

app.jsは1,168→1,168行（0行変化）、非空白735行。root199文・359→360束縛、構築422行・109文、別名76行・bind35行・test hooks151行は不変。preparedな生成入口の関数値が一つ増えるが、後段のresolveGeometryRefをroot callbackが読む依存は1→0となった。新file・global・汎用setter・registry・全体contextは追加せず、rootに可変参照・代入を追加しない。既存UI・操作・履歴・保存形式v26とbind／start順は不変。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体50件が成功。実派生参照の拘束graphとgeometry readerを使い、Workspace切替時に同じIDの新しい実Pointを解決し、bound scopeと混ざらないこと、独立した準備graphの分離とContext生成失敗時の保持を確認した。native constructor順と同じgraph関数の接続、coldなresolver取得と一度のcapture、receiver／引数・返値・元例外、constructor／reader getter失敗、invalid resolverのTypeErrorも検証した。ソース逆変換で既存Document・読取り・拘束本体と他のroot接続は不変。

構文639ファイル・全単体2,662件・関連単体50件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E193件（7file、4.3m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はpreparedなDocument参照とReadContextの周辺で、同じownerがすでに持つ依存・normalとtestの生成段階を照合する。CanvasTestDriver／GeometryDragTestDriverの一括統合は、executionが注記・Trim／Canvasより早く、responsive fixtureがDimensionより遅い現行順を動かすか、少数の共通fieldのために段階APIを増やすため、このままでは採用しない。全test driver registry・巨大contextは作らず、数百行の目標を縮小しない。

### 固定拘束queryを既存の結線済みscope照会へ接続（2026-11-12）

開始基準developは522d33c7a0e1424c3016d48afec9c93b0791ac8f、作業branchはcodex/fixed-query-scope-port。開始週枠残量52%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

app.jsはConstraintReferences.createFixedStateのcurrentScopeへ既存DocumentWorkspace.readEditingScopeを直接渡す。editingScopeBinding.currentを読むroot callbackを除き、新しいfactoryや包装関数は追加しない。ConstraintReferencesは従来の関数portだけを受け、DocumentWorkspace／UIの新しい依存を持たない。比較には同じSelectionHighlight.sameConstraintDisplayElementを使う。

scope取得はquery操作時のまま、実bindingが指すmodelそのものを返す。Workspaceの直接activate／restoreとbinding切替の区別、未完成guard・元例外、裸のゼロ引数呼出しと返値を維持する。固定拘束の三query本体、enabledの厳密判定・最初の元拘束の返却・投影表示比較・endpointのraw Object同一性は変えない。readerの実体は既存の公開照会となり、root固有の別名関数を作らない。

新file・API・global・slot／model cache・registry・全体contextは追加しない。既存のDocument／Constraint／Selection owner、UI・操作・履歴・保存形式v26、初期化・bind／startの順は不変。フォルダ配置も既存ownerに合致しているため維持する。

app.jsは1,168→1,168行（0行変化）、非空白735行。root199文・359束縛、構築422行・109文、別名76行・bind35行・test hooks151行は不変。ASTでrootのeditingScopeBinding.current直接読取りは1→0か所となった。これはbound scopeの読取りの所有整理であり、他の後段依存や構築責務がすべてなくなったという意味ではない。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体52件が成功。実Document binding・固定拘束・SelectionHighlightを使い、旧callback経由と既存照会の直接接続で、Workspace切替／復元後の投影線・円弧端点の同一性判定・実拘束の返却・無効化・endpoint lock・getterの元例外が一致することを確認した。ソース照合で変更はrootの接続一か所のみ、ConstraintReferences／DocumentWorkspace／SelectionHighlightの本体は不変。

構文639ファイル・全単体2,660件・関連単体52件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E166件（5file、2.5m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築422行・109文とtest hooks151行について、実owner・共通依存・生成時機を再監査する。bound scope読取りがrootからなくなったことを全体完成と扱わない。固定queryのための新factoryは不要と判断し、既存照会を直接接続した。同様に包装だけのAPIを増やさず、全test driver registry・巨大context・余白削除で目標に達したと扱わない。

### 保存準備とSketch移動の結線済みscope readerを共有（2026-11-12）

開始基準developは5c78e9a3c8d4fa629d4af4a635c80b44a1fdfb00、作業branchはcodex/persistence-move-scope-readers。開始週枠残量52%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentWorkspace.createPersistenceForWorkspaceはreadEditingScopeを省略した場合、同じDocument ownerの既存照会をcreatePersistenceへ渡す。現在形式の既定値取得→options展開→native persistence生成の順を保つ。明示own readerはundefined／nullを含めそのまま渡し、継承プロパティをoptions展開がコピーしない従来の規則も維持する。raw createPersistenceの直接注入は変更しない。

SketchEditingFeature.createForInteractionは保持済みDocumentWorkspaceから操作時に結線済みscopeを読む既定capabilityを、既存createへ接続する。createMove／createMoveWithInputはreader未指定の場合だけそのcapabilityを使い、明示own／継承readerとundefined／nullを優先する。reader名readEditingScope・arity 0、Docへのmember・ゼロ引数呼出し、返値と元例外、lookupをcommit時まで遅延することを保つ。raw createへの既定capabilityは任意であり、従来の個別reader注入と低水準生成APIを維持する。新しいwrapper層・input全体copy・未使用getterの評価は追加しない。

保存準備が使うbound scopeとwriterがsnapshotを取るWorkspace.current、移動queryが使うWorkspaceと再結線が使うbound scopeを混同しない。geometry／hatch cache無効化→bound scope読取→bundle生成→再結線→解析無効化→参照更新の順、Point／Selection／履歴一回、失敗時の復元、Command→Input生成→完成公開と明示bindは不変。native persistence／Move処理本体と公開owner、UI・保存形式v26は変えない。新file・global・可変slot／model cache・registry・全体contextを追加せず、フォルダ配置も維持する。

app.jsは1,168→1,168行（0行変化）、非空白735行。root199文・359束縛、構築422行・109文、別名76行・bind35行・test hooks151行は不変。二つのreadEditingScope中継を除き、rootがeditingScopeBinding.currentを直接読む箇所は3→1となった。残る一か所は固定拘束queryのcurrentScopeであり、全直接参照がなくなったとは扱わない。rootの後段可変参照・代入を追加せず、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体72件が成功。実保存writerの出力でWorkspaceとbound scopeの区別・v26を確認し、明示／継承／invalid readerの既存コピー規則も検証した。実Move CommandとInputの両入口で、省略と明示readerのPoint同一性・移動結果・refresh順・履歴一回が一致することを確認した。constructor中のscope非読取、Doc lookupのreceiver・ゼロ引数、未使用getter非評価とinvalid reader時の元の復元／履歴なしも確認した。ソース逆変換で既存保存・移動処理本体と他のroot接続は不変。

構文639ファイル・全単体2,659件・関連単体72件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E194件（7file、2.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は固定拘束queryに残るbound scopeの中継を監査する。ConstraintReferences leafへDocumentWorkspaceの依存を増やすのでなく、既存のediting scopeの組立て責務と、後段のSelectionHighlightが提供する比較関数の完成時機を照合する。新しいAPIが単なる引数包装になる場合は採用せず、巨大contextや余白削除で目標に達したと扱わない。

### Parameter編集のWorkspaceと結線済みscope依存を整理（2026-11-12）

開始基準developはc471611cf7ead7268bedc9c13e9ca2344cd115e0、作業branchはcodex/parameter-workspace-readers。開始週枠残量53%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentWorkspace.readEditingScopeは、既存の完成binding参照から現在の結線済みmodelそのものを返す。Hatch番号／Sketch配列の既定readerも同じ照会を使い、既存の初期化前ReferenceError・完成公開・失敗時の前回参照保持・raw binding生成の無公開を維持する。追加のslot・model copy・cacheは作らない。Workspaceを直接activate／restoreした場合とbinding.activateした場合の区別、実model／Solverの同一性も変えない。

ParameterEditingFeature.prepareForWorkspaceはcurrentNamespace未指定時に既存documentWorkspace.workspace.currentの実関数を一度取得し、名前空間準備と削除guardへそのまま渡す。currentScope未指定時は操作ごとにDocumentWorkspace.readEditingScopeをmember・ゼロ引数で呼ぶ遅延readerをParameterEditorへ渡す。reader名currentScope・arity 0、余分な引数の無視・返値／元例外を維持し、Feature生成時にはreadEditingScopeのlookupも行わない。NamespaceはWorkspaceの現在値、式参照候補は結線済みscopeを読む従来の違いを保持する。

明示currentNamespace／currentScopeはown／継承とundefined／nullを含め優先し、fallback ownerを読まない。ParameterEditor・ParameterApplication・DeletionGuard、既存のbinding／採番・外観reader・namespace更新・draftの確定／復元の全処理本体、raw生成API、UI・履歴・保存形式v26は不変。新file・global・registry・全体contextを追加しない。新しいscopeモデルではなく、既存Document ownerからの狭い照会を共有する。フォルダ配置も既存ownerに合致しているため維持する。

app.jsは1,169→1,168行（1行減）、非空白736→735行。root200→199文・360→359束縛、構築422行・109文、別名77→76行・bind35行・test hooks151行。currentParameterNamespaceの別名とParameter向けscope中継を除き、editingScopeBindingの初期化前root consumerは1→0か所となった。他の後段依存がすべて解消したという意味ではない。rootの後段可変参照・代入を追加せず、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体51件が成功。実Document binding照会のguard・scope切替・Workspace復元・再構築失敗時の保持を確認した。実ParameterEditorの式候補表示と名前空間準備／削除guardへ既定readerを接続し、Workspaceとbound modelの読取り先が混ざらないことを検証した。名前空間の関数同一性と一度の取得、scope readerのcold／live lookup・receiver／ゼロ引数・元例外、明示／継承overrideとinvalid値を保持することも確認した。ソース逆変換で既存Parameter・scope本体と他のroot接続は不変。

構文639ファイル・全単体2,655件・関連単体51件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E185件（7file、2.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は保存準備・Sketch移動等に残るreadEditingScopeの指定を、受け手が保持するDocumentWorkspaceと照合する。今回の照会を便利な全app contextへ広げず、Workspace.currentとbound scopeの区別・完成公開の時機・明示readerを維持する。巨大bootstrapや余白削除で数百行へ達したと扱わない。

### Hatch採番とSketch外観の結線済みscope照会をDocumentへ移管（2026-11-12）

開始基準developはe36e8ee2d66fe4de4ee89b84682457d610552b9c、作業branchはcodex/workspace-bound-scope-reads。開始週枠残量53%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentWorkspaceは、同じWorkspaceで最後に完成したcreateEditingScopeの実EditingScopeBinding参照を保持し、既定のnextHatchIndexとcurrentSketchesをそのcurrentから操作時に読む。app.jsは二つの後段binding参照callbackを組み立てない。採番は既存DocumentIds／GeometryIds、外観解決はGeometryReadServices、現在scopeとSolverの結線はEditingScopeBindingが引き続き所有する。

binding→model queries→insertion→immutable cohort完成の従来順を保ち、全段階が成功してから実bindingの完成参照だけを公開する。最初の完成前は元のeditingScopeBinding初期化前ReferenceError、再構築失敗時は以前の完成参照を維持する。raw createScopeBindingでは公開しない。親／read context生成時にはscope・Sketch配列・Hatch番号を読まない。default callbackの名前nextHatchIndex／currentSketches・arity 0、実scopeのgetter receiver・返値／元例外と余分な引数の無視を保持する。実modelや配列のcopy・cacheは作らない。

Workspaceを直接activate／restoreしただけでは結線先を切り替えず、最後にboundとなったscopeのSketch配列・Hatch番号を使う。binding.activateが切り替えた実scopeを両方の読取りとSolverが共有する。予約処理はgeometry／attachments確保→Hatch番号読取→scope counter確保の元の順序を保ち、未初期化やgetter失敗時にも先行した予約を戻さない。明示readerはown／継承とundefined／nullを含め優先する。raw createGeometryReadServices／createScopeBindingと各native constructor本体、UI・操作・履歴・保存形式v26は不変。新file・global・汎用setter・registry・全体contextは追加しない。Document側の完成参照を一つ追加するが、scope値を二重所有しない。フォルダ配置は既存ownerに合致しているため維持する。

app.jsは1,170→1,169行（1行減）、非空白737→736行。root200文・360束縛、構築423→422行・109文、別名77行・bind35行・test hooks151行。ASTで初期化前のeditingScopeBinding参照は3→1か所となり、Hatch番号・Sketch配列の二中継がなくなった。Parameter編集向けの遅延scope readerは残る。rootの後段可変参照・代入を追加せず、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体46件が成功。実Hatch counter・外観reader・Workspace・Solverを使い、直接activate／restoreとbinding切替を区別した。未完成時の部分予約、native binding／query／insertion各段階での未公開と再構築失敗時の前回参照、raw binding生成の無公開、scope getterのreceiver／元例外、明示／継承readerと低水準生成APIの保持も確認した。ソース逆変換で既存scope・予約処理本体と他のroot接続は不変。

構文639ファイル・全単体2,652件・関連単体46件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E187件（7file、2.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築422行・109文と、Parameter編集向けの後段scope readerを監査する。今回の二つのreaderが要求するbound scopeをWorkspace.currentへ置換しない。完成済みbinding参照を保持する責務と、model値を複製・cacheする責務を混同せず、巨大contextでrootを短くしない。

### 重複拘束数の表示照会を解析ownerへ移管（2026-11-12）

開始基準developはa823a365ca789623e0b92c521c77617e36791de2、作業branchはcodex/solving-duplicate-count。開始週枠残量54%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchSolvingFeature.prepareのreadDuplicateCountは、既存の完成解析recordが保持する実contextのConstraintRedundancyから現在のcountを返す。app.jsはこの狭い照会をPresentationへ渡し、後段のconstraintRedundancyを捕捉するcallbackを組み立てない。countの保持・更新と拘束の分類は既存ConstraintRedundancy／ConstraintAnalysisに残し、表示側へ移さない。

完成解析recordには既存analysisと同じnative context参照を保持する。Contextは通常経路・注記drag付き経路ともimmutableな値プロパティのcohortであり、生成・公開時にredundancyやcountを先読みしない。readDuplicateCountはcount getterを実redundancy receiverで一回だけ読み、値・元例外をそのまま返す。最初のContext完成前は元のconstraintRedundancy初期化前ReferenceErrorを保ち、失敗したContext再構築では以前の完成recordを保持する。追加の可変slot・数値cacheやモデルsnapshotは作らない。

照会は現在のcached countを読むだけで、Workspace切替時にも解析を自動実行しない。通常のrefreshが件数を更新するまで以前の値を表示する従来の時機を維持する。戻り値の変換やゼロ補完はせず、callback名readDuplicateCount・arity 0と余分な引数の無視を保つ。既存のrefreshConstraintAnalysis、native context／solver／解析・重複判定の全本体、raw生成API、モデル・ID／scope／履歴・UI・保存形式v26は不変。新file・global・registry・全体contextは追加しない。既存の解析ownerに収まるためフォルダ配置も維持する。

app.jsは1,170→1,170行（0行変化）、非空白737行。root200文・359→360束縛、構築423行・109文、別名77行・bind35行・test hooks151行は不変。関数値を受け取るreadonly照会が一つ増えるが、既存の後段可変参照・代入は追加しない。ASTで旧constraintRedundancyの初期化前consumerは表示callback一か所だけと確認し、その遅延依存を所有者の完成recordへ移した。新たな未束縛参照なし。行数だけの削減は行わず、200〜500行の全体目標は未完了。

関連単体33件が成功。両native Context経路で実ConstraintRedundancyとApplicationFeedbackを接続し、cached countが0→1→Workspace置換後も1→通常refresh後0となること、表示messageとerror class、仮想注記scopeとWorkspaceの区別を確認した。構築中のcount／モデル非読取、live getterのreceiver・値／元例外、未初期化guard、準備／build／analysis取得失敗時の前回record保持、独立した準備ownerも検証した。ソース逆変換で既存解析・求解本体と他のroot接続は不変。

構文639ファイル・全単体2,649件・関連単体33件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E140件（5file、2.1m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築423行・109文の既存ownerへの中継と後段const参照を監査する。今回のreadDuplicateCountのような操作時読取りでは、cached状態を更新するAPIと照会APIを混同しない。新しいslotでroot参照を隠すだけの分割や、通常モデルを所有するtest registry／巨大contextは導入しない。

### 実行バージョン表示の再表示参照をPresentationへ移管（2026-11-12）

開始基準developはd04461897502fbc3397c9e47b8fe08c8caa8c65b、作業branchはcodex/presentation-runtime-version。開始週枠残量54%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

PresentationFeature.createはrefreshVersionを未指定の場合、同じFeatureのcreateStartupが完成・公開した実RuntimeVersionViewへ言語変更時の再表示を委譲する。app.jsは表示Viewの後段束縛を持たず、再表示callbackを組み立てない。現在のRuntimeVersionView.renderをmember・ゼロ引数で呼び、返値と元例外をそのまま返す。default callbackの名前refreshVersion・arity 0、初期化前の元ReferenceErrorを維持する。

createStartupは実View生成→ApplicationSettingsの二つの設定関数取得→既存initialize関数と返却cohortの完成、という従来の生成順を保ち、その完成参照だけをprivateに公開する。native constructorや設定getterが失敗した場合は以前の完成Viewを保持し、明示undefined／nullの生成結果と未初期化を区別する。呼出し時のrender取得・receiver／引数／返値・例外、初期化のUI→描画→通知→言語→theme→バージョン読込→resize→surface開始の順を変えない。

明示したrefreshVersionはown／継承とundefined／nullを含め優先し、そのままApplicationSettingsへ渡す。raw createStartupの返すversionView／initializeも維持する。UIの完成参照をPresentationへ移すだけで、Git情報の検証・保持・DOM再表示はRuntimeVersionView、言語／theme・保存設定はApplicationSettingsが所有する。新file・global・model state／cache・registry・全体contextは追加しない。UI・操作・履歴・保存形式v26は不変。フォルダ配置は既存ownerに合致しているため変更しない。

app.jsは1,170→1,170行（0行変化）、非空白737行。root200文・360→359束縛、構築423行・109文、別名77行・bind35行・test hooks151行は不変。旧runtimeVersionViewのroot consumerは初期Presentationへ渡した再表示callback一か所だけであることをASTで確認し、その遅延依存を所有者内へ収めた。新たな未束縛参照なし。行数だけの削減は行わず、200〜500行の全体目標は未完了。

関連単体54件が成功。実ApplicationSettingsとRuntimeVersionViewの言語変更で、同じGit情報・dirty表示・unavailable表示が保持／翻訳されることを確認した。未完成時のguard、constructor中と設定getter中の公開時機、以前の完成View保持、実receiver・ゼロ引数・返値／元例外、明示／継承overrideを検証した。既存startupの初期化順・各段階失敗時の部分状態テストも実行した。ソース逆変換で再表示参照の所有以外の既存Startup／表示本体と他のroot接続は不変。

構文639ファイル・全単体2,647件・関連単体54件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E122件（5file、1.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築423行・109文について、同じownerが持つ依存の中継と後段のconst参照を再監査する。UI参照の所有が自然に収まる今回のような境界を優先し、単なるfile移動や巨大contextでrootを短くしない。初期化段階を守るためだけの余分なslot／callbackを増やさない。

### 幾何計算のorientation既定値を各機能へ接続（2026-11-12）

開始基準developは4e87d70d81b11c42550106f4f918b3263d137fa0、作業branchはcodex/geometry-tolerance-defaults。開始週枠残量55%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

app.jsによるMIN_ORIENTATION_LENGTHの取出しと四つの生成先への指定をやめ、既存GeometryKernelの同じ定数を各機能の既定値にする。BasicDrawingTools.prepareGeometryForSolver・準備済みeditingのcreateCircleCenterCross、ConstraintEditing.prepareDimensionValuesのcreateForEditing、GeometryDragFeature.createForWorkspaceが対象。定数の値1e-9と、Solverから別途得る線分最小長の計算・許容誤差・求解の数値方針は変更しない。

位置引数の作図長は第二引数を省略した場合だけ既定にし、明示undefined／null／0／個別値を元のcreateLengthPolicyへそのまま渡す。Solver.minLineLengthを先に一度読み、次に省略時のKernel定数を取得して元のMath.max／fallbackを使う。object入力の三入口ではキーの存在で判定し、own／継承を問わず明示undefined／null／0／個別値を保持する。明示値があればKernel既定値を読まない。親Feature生成時に数値を先読み・cacheせず、従来の各生成段階で接続する。

個別GeometryCreation／CircleCenterCrossCommand／ConstraintSolvePreparation／GeometryDragPlan等の低水準生成APIと全計算・操作本体、native actor・scope／ID／Selection／履歴・部分失敗・UI・保存形式v26は不変。新file・global・state／guard・registry・全体contextや別の数値定数は追加しない。静的な幾何定義への依存を既存namespaceに明示し、個別検証の値注入を維持する。フォルダ配置は既存ownerに合致しているため変更しない。

app.jsは1,172→1,170行（2行減）、非空白739→737行。root200文・361→360束縛、構築424→423行・109文、別名78→77行。bind35行・test hooks151行は不変。新たな未束縛参照なし。行数差より、四つの数値既定値の中継をappから除く責務整理を成果とする。200〜500行の全体目標は未完了。

関連単体141件が成功。省略と元の定数注入が同じnative長さ・寸法編集・point dragを生むこと、live scopeと幾何同一性・履歴を維持すること、明示／継承値を保持し既定値を読まないことを検証した。Solver getter失敗時にKernelを読まない順序も確認した。ソース逆変換で既定値解決以外の計算・command本体と他のroot接続は不変。

構文639ファイル・全単体2,644件・関連単体141件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E152件（7file、14.3m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

検証終了後、差分確認で検出したBasicDrawingTools単体file末尾の余分な改行一つだけを除去した。直前hashがE2E開始snapshotと一致し、trimEnd前後の実行ソースが同一であることを照合した。

次は残る構築423行・109文について既存ownerへの依存指定の重複と段階的公開を調べる。四つの通常生成入口へ既定値を置いた今回の変更を、独立した数値方針変更やSolver修正として扱わない。残る機能の生成順・遅延readerを監査し、巨大contextやwrapper追加だけで目標に近づけない。

### Sketch Treeの共有アイコンと固定操作の結線（2026-11-12）

開始基準developは1f79a36027a5c6fe06c1418d245ec546a6759b54、作業branchはcodex/sketch-tree-fixed-assembly。開始週枠残量55%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchEditingFeature.prepareNavigationが返すediting.createTreeWithFixedControlsは、既存Toolbarの実アイコン生成→提供された固定操作factory→実Tree生成をまとめる。アイコンはToolbarへのmember・ゼロ引数呼出し、固定操作factoryはbare・一引数で呼ぶ。依存readerを各段階で呼び、固定操作のoperand→選択factoryの取出し→Tree依存取得という従来順序を保つ。Treeの生成・完成公開は既存createTreeForPresentationを使い、context menuのstartはappの従来位置に残す。

返すcohortは実icons・実Treeと後段の固定選択factoryそのものを保持する。固定操作／固定選択のstate・Solver・scopeは既存ConstraintEditingに残し、Treeに移さない。固定選択は同じ後段で一度生成する。rootの早期参照をASTで調べ、旧境界内のicons／operand参照はTree optionsだけで、固定選択factoryの外部consumerは後段のみと確認した。Tree optionsのreaderはroot公開前の二つの実actorを仮引数で受け、未完成root束縛を参照しない。

native TreeのController／View／Menuと固定操作・アイコン生成本体は不変。固定操作の先行公開をTree生成失敗時にも巻き戻さず、以前の完成Tree contextを保持する。scope／model／ID／Selection・UI・履歴・保存形式v26、raw生成APIを変えない。新file・global・state／guard・registry・全体contextは追加しない。生成順維持のため二つの依存readerを追加する負担はあるが、全アプリを渡さず同じTree構築段階に限定する。

app.jsは1,176→1,172行（4行減）、非空白739行は不変。root202→200文・362→361束縛、構築111→109文・424行。別名78行・bind35行・test hooks151行は不変。行数差は結線をまとめた際の区切り整理であり、実質の成果は三つの構築呼出しの順序を同じownerに置き、rootのoperand参照を除いたことである。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体83件が成功。実Treeへの固定解除portと同一actorの接続、bound viewと操作scopeの区別、実activation・menu起動、固定選択の後段初期化を確認した。icons→依存reader→固定操作→operand／選択factory取得→Tree依存reader→native Treeの順と各段階失敗時の先行公開・以前のTree保持も検証した。ソース逆変換で既存処理本体と他のroot接続は不変。

構文639ファイル・全単体2,640件・関連単体83件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E171件（8file、2.6m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築424行・109文について、既存ownerの共有依存と生成・公開・bind段階を再監査する。単に依存objectをまとめたり巨大contextへ渡して行数を達成しない。今回も設定行は減っていないため、数百行に到達したと扱わない。

### 共有確認ダイアログの所有とBlock command構築を整理（2026-11-12）

開始基準developは54e25c1a5be3e1e58fb5d9009934568d9f9a670d、作業branchはcodex/block-command-assembly。開始週枠残量56%、検証後55%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

PresentationFeatureが共有ChoiceDialogの生成と要求入口を所有する。DocumentFileはPresentationのrequestChoiceへ接続し、rootの後段dialog参照を持たない。実dialogのshowをmember・一引数で呼び、Promise・結果・元例外を返す。生成前のReferenceError、生成失敗時の以前の完成参照、明示undefined／null生成後のTypeErrorを維持する。新しい状態はUIの完成参照だけで、選択肢・pending処理は既存ChoiceDialogに残す。

BlockEditingFeature.prepareCommandsWithViewのcreateWithSelectionは、実selection query→提供されたdialog factory→遅延command依存reader→既存command生成の順で接続する。factoryはbareゼロ引数、readerはbare二引数で同じqueryとdialogを受け、元のoptionsをそのまま既存createForFeatureへ渡す。完成した実queryと実commandsをimmutableなcohortで返す。root readerの仮引数が未完成のroot束縛を参照しないようにし、native dialogのlistener登録とcommand依存取得の前後関係を維持する。

旧境界の早期consumerはDocumentFileの遅延dialog要求一か所で、queryはcommand optionsだけが参照していた。dialog生成失敗時の以前の完成参照、command生成／updater取得失敗時の以前のupdater、既存の部分状態と元例外を維持する。native query・ChoiceDialog・Definition／Completion・Viewの本体と生の生成API、実actor同一性、scope／ID／UI・履歴・保存形式v26は不変。新file・global・registry・全体contextは追加しない。

app.jsは1,181→1,176行（5行減）、非空白740→739行。root204→202文・363→362束縛、構築425→424行・113→111文。別名78行・bind35行・test hooks151行は不変。行数差には不要になった区切りも含むが、成果はUI完成参照の所有移管とroot構築二文の統合である。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体80件が成功。実ChoiceDialogの表示・選択・取消・重複要求拒否、実Block commandとViewの共有・編集開始と取消復元を確認した。生成順、receiver／引数・返値・actor同一性、未完成時と各段階失敗時の公開状態も検証した。ソース逆変換で既存処理本体と他のroot接続は不変。

構文639ファイル・全単体2,638件・関連単体80件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E178件（7file、2.6m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築424行・111文の生成順と早期consumerを監査する。同じownerの結線だけをまとめ、診断のためだけの製品slotや全command／driver registryは導入しない。分離の数を固定せず、実際の依存と責務で判断する。

### Geometry dragと拘束・寸法入力を同じpointerで結線（2026-11-12）

開始基準developはd9b997cd896474d19e60bcdb67befc7c3057c476、作業branchはcodex/drag-input-composition。開始週枠残量56%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

GeometryDragFeature.prepareが返すcreateWithConstraintInputForWorkspaceは、既存の投影対応Geometry dragを完成・公開して実commandを取り出し、その後で提供された拘束／寸法入力factoryを呼ぶ。input factoryへは同じpointer・clearSnap・recordHistoryをbare・一引数で渡し、実Geometry feature／command・input・dimension draggingをimmutableなcohortで返す。app.jsはこの生成順とpointer／履歴の二重指定を担当せず、既存ownerの入口へ接続する。

GeometryのPlan／Solver／Editing／Command・Derived entry、ConstraintCommandInput→DimensionDragFeatureのnative生成順と全処理本体は不変。Geometry完成のprivate公開はinput生成前に行う。input factory／input取得／dragging取得が失敗したときも先行公開のGeometryを巻き戻さず、Geometry生成自体の失敗なら以前のprepared ownerを保持しinputを作らない。各actorと元例外・getterの読取順・実pointer・履歴callbackを維持する。rootのgeometryDragFeature／geometryDragは返却後の公開へ移るが、旧境界内のGeometry feature参照はcommandの取出しだけで、実commandを消費する外部callbackはなかった。早期のGeometry query／resetは従来から準備ownerを参照し、Dimension commandのroot公開位置は入力完成後のままである。rawの各生成API・寸法入力factory・mode／session／model／履歴／UI・保存形式v26を変えない。新file・global・可変slot／guard・registry・全体contextを追加しない。

app.jsは1,184→1,181行（3行減）、非空白742→740行。root206→204文・363束縛、構築426→425行・114→113文、別名79→78行。bind35行、test hooks151行は不変。rootの可変参照は追加せず、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体81件が成功。実Geometry dragの生成・Point操作と既存のConstraint／Dimension入力単体を実行した。新しい境界ではGeometryを先に公開すること、bare一引数と三つのport／返却actor同一性、input→draggingの取得順、生成時のscope／scale／pointer非読取、Point操作の履歴一回を確認した。native Geometry生成失敗・input生成／返却getter失敗での元例外・既存sessionと段階的公開の保持も確認した。ソース逆変換で既存Geometry／入力の本体と他のroot接続は不変。

構文639ファイル・全単体2,634件・関連単体81件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E180件（7file、4.7m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築425行・113文について、同じownerでの生成と早期consumerを照合する。寸法描画Layerと矩形選択は現時点で分け、診断callbackのためだけのslotは追加しない。今回のdrag結線へmode遷移や数値処理を移さず、既存Geometry／Constraint／Dimension各ownerとprivate完成公開を維持する。全command／driver registryや巨大contextを導入せず、全体目標は未完了として継続する。

### 投影metadataの公開を所有者へ移し、投影編集から作図構築を接続（2026-11-12）

開始基準developは13651bdf774c901b78d53547164a32bf74e7d622、作業branchはcodex/authoring-projection-boundary。開始週枠残量57%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchProjectionFeature.createModelEditingForConstructionは既存の実Projection editorを生成し、完成した同期capabilityをConstruction向けに公開して同じeditorを返す。synchronizeConstructionMetadataはそのcapabilityだけを読み、未初期化時の元ReferenceErrorとbare・ゼロ引数・戻り値／元例外を保持する。同期関数は完成時に一度取得して保持し、raw createModelEditingは公開状態を変えない。計算と投影モデルの更新は既存SketchProjectionEditingが所有する。

BasicDrawingTools.prepareの準備済みGeometryが返すcreateAuthoringWithProjectionForEditingは、同じ実Geometryとreferencesで投影editorを完成・公開し、その後で既存の作図機能を一度生成する。返すcohortは実authoringと実projectionEditingを保持し、actorを複製・再生成しない。Geometryのroot公開は従来の位置のままとし、app.jsはこの段階の二つのfactoryを順に呼ぶ代わりに既存ownerの入口へ接続する。

AST参照を照合し、旧authoring完成前にmetadata同期を遅延参照する外部consumerはConstructionの一か所だけと確認した。rootのmetadata別名はcohort返却後に移るが、このconsumerは生成前から用意されたFeatureのguard付きportを使い、投影editor完成後・作図constructor中にも同期できる。未完成editor／同期capabilityの取得失敗では以前のcapabilityを保持し、作図の途中失敗では先行公開されたmetadataを戻さず、以前の完成済みauthoringを保持する。これは元の段階的公開であり、新しい一括rollbackを追加しない。rawの投影editor・Geometry／Authoring生成API、全native constructor本体と順序、model／ID／scope／Snap／commandの実体、UI・履歴・保存形式v26は不変。新file・global・model state・registry・全体contextは追加しない。Feature内の小さな完成capability参照を既存モデル状態と混同しない。

app.jsは1,186→1,184行（2行減）、非空白744→742行。root207→206文・363束縛、構築428→426行・115→114文。別名79行、bind35行、test hooks151行は不変。rootの可変参照は追加せず、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体81件が成功。実Geometry・Projection editor・Snap・作図commandによる旧順序との比較で、全actor同一性とscope／ID／line操作を確認した。作図constructor中のmetadata利用、投影生成・Snap／Spline／Line／Slot生成失敗の公開状態、以前のauthoring保持、元guard・callback名／arity・bareゼロ引数・元例外・capability取得失敗とraw APIの無副作用を検証した。実Construction切替で投影Splineのmetadata同期とGeometry同一性・通知／描画／履歴順も確認した。ソース逆変換で既存native factory／操作本体は不変。

構文639ファイル・全単体2,631件・関連単体81件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E192件（8file、2.8m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残る構築426行・114文について、今回と同じく実際の早期consumerと所有者内の完成公開を照合して境界を選ぶ。Geometry実体の生成まで一括化せず、既存BasicDrawingToolsとProjection Featureのraw API・guard・partial publicationを維持する。Canvas／Solve、全command／全driverのregistryへ広げない。200〜500行への全体目標は未完了。

### SketchTreeのstyle観測を既存Documentのブラウザへ接続（2026-11-12）

開始基準developはe432aea89177e0937e135bef7a0404ecb6cd975d、作業branchはcodex/sketch-tree-style-observation。開始週枠残量57%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchTreeTestDriver.createForWorkspaceはgetComputedStyle未指定の場合、既存documentのdefaultViewから操作時に現在のnative関数を取り出して使う。app.jsはブラウザstyle取得callbackを組み立てず、既存のDocumentと機能ownerを渡す。新しいfactory入口やbrowser contextを追加しない。

通常callbackは元と同じ名前getComputedStyle・arity 1で、native関数をbare・一引数で呼び、戻り値と元例外を返す。生成中はdefaultView／getComputedStyleを取得しない。明示callbackはundefined／nullと継承プロパティを含め優先し、その場合はDocumentのbrowserを読まない。raw createBrowserApiと各fixture／observationへ既定値を追加しない。行がない場合の空色文字列・row class false、実DOM行の選択、subtree生成→参照更新→fit→UI→描画→観測の順、モデル・Viewport・root Document定義とlive Workspaceの区別、失敗時の部分状態、公開する八APIの順・実関数を維持する。新file・global・state／cache・registry・全体contextを追加せず、製品feature・UI・履歴・保存形式v26は不変。

app.jsは1,186→1,186行（0行変化）、非空白744行。root207文・363束縛、構築428行・115文、別名79行、bind35行、test hooks151行は不変。getComputedStyleのroot直接参照がなくなり、新たな未束縛参照なし。行数減ではなく、既存Documentが持つbrowser依存の中継を省いた単位である。200〜500行の全体目標は未完了。

関連単体6件が成功。raw／明示Workspace／既定Workspaceの実Geometry・Sketch・Viewportを比較し、全八API・全fixtureとscope／reset／references／fit／draw／DOM／CSSの失敗時の部分モデルを照合した。実subtree fixtureで生成時のbrowser非取得、最新native関数・bare一引数・同じDOM行・返却style、browser／関数getter／呼出失敗の元例外、明示callbackの優先、行なし時のbrowser非取得を確認した。ソース逆変換で既存fixture／observationとappの他の接続は不変を確認した。

構文639ファイル・全単体2,625件・関連単体6件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E129件（3file、1.9m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は構築428行・115文とtest driver構築151行について、同じEditing ownerに属する生成の境界と途中のactor消費を再確認する。既定値や一callbackの移管だけを反復せず、実際の状態所有と公開段階を保ちながら接続を減らせる機能単位を選ぶ。すでに見送った全command registry・全driver context・Canvas／context取得の一括化を根拠なく再導入しない。browser I/Oを候補にする場合もFile／fetch／performanceの取得時点・同じ実型・bare呼出し／constructor引数・明示overrideを先に確認する。全体目標は未完了。

### テストAPIの有効条件と公開をBrowserTestApiへ集約（2026-11-12）

開始基準developはbd70b901915f8e3ff1f1e1385c8c92f9fd3f4706、作業branchはcodex/browser-test-publication。開始週枠残量58%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

BrowserTestApi.installForBrowser(window, createApi)が、現在URLのtestパラメータの存在を確認し、必要な場合だけfactoryを呼んで完成APIをwindow.__jot2dTestへ公開する。app.jsのcreateTestApiは機能別driverの構築と既存createFromSupportRecordsへの接続だけを担当する。公開呼出しは従来どおりDocument編集resetの構築後、式入力highlight導入と空Document開始の前に置く。

factoryはbare・ゼロ引数で呼び、完成した実APIを包み直さず代入する。test／test=0／test=falseを含め、値でなくnative URLSearchParams.hasによる存在判定を維持する。判定は呼出しごとに現在URLを読み、未指定ではfactoryを呼ばず、以前の公開値も削除しない。構築中と構築失敗時には以前の公開APIを保持し、公開setter失敗も元例外のまま伝える。返却値は以前のinstallerと同じundefined。通常起動では既存BrowserTestApiによる条件確認だけを行い、テストdriverを生成しない。raw create／createWithProperties／createFromSupportRecordsは純粋な組立てのままである。生成するdriver・順序・公開名・descriptor・関数identity・receiver／引数／結果・collision優先順は不変。新file・global・state／cache・registry・全体contextを追加せず、製品featureにtesting依存を導入しない。UI・履歴・保存形式v26は不変。

app.jsは1,187→1,186行（1行減）、非空白745→744行。root207文・363束縛、構築428行・115文、別名79行、bind35行は不変。条件付きtest hooksは152→151行。URLSearchParamsのroot直接参照がなくなり、新たな未束縛参照なし。監査toolは生成だけを行うcreateTestApiも従来のinstallTestHooksと同じtestHooks分類として計測する。200〜500行の全体目標は未完了。

関連単体20件が成功。実公開契約の全groupを使い、通常起動の生成省略、parser→location→search→factory→公開の順序、最新URLの再読取り、native query解釈、実APIの同一性と可変性、callbackのbare／ゼロ引数と実公開後のreceiver・結果、各段階の元例外と以前の公開値保持を確認した。既存公開組立てとapp内の全driver構築本体はソース逆変換で不変を確認した。

構文639ファイル・全単体2,622件・関連単体20件と通常ja/light・en/dark・test起動とcontest=1／test=0の計5条件が成功。関連E2E173件（6file、2.6m、exit 0）が成功。710入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はSketchTreeTestDriverのブラウザstyle観測へ渡すgetComputedStyle callbackを確認する。既存のWorkspace入口が操作時のbrowser依存を持てるか、callbackの取得時機・bare receiver・一引数・戻り値と例外、明示callbackの優先を検証する。全driverの共通browser contextやregistryは作らず、単一portを渡し直すだけなら見送る。151行のdriver構築、構築428行と公開段階の依存は残り、全体目標は未完了。

### 通常Solverの実装選択をDocumentWorkspaceへ集約（2026-11-12）

開始基準developはc3a2ef37a6e8e5ed01d4a7f5507e8086ea088f11、作業branchはcodex/workspace-solver-construction。開始週枠残量58%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentWorkspaceのReadContextが返すcreateEditingScopeは、Solverプロパティの指定がない場合にGeometrySolver.ConstraintSolverを選び、既存のscope binding・model query・constraint insertionを構築する。app.jsはSolverクラスを取得・中継せず、Sketch切替のclose／resetを接続する。

独自Solverと明示undefined／nullは、継承プロパティの場合も既存どおり優先し、無効なクラスは同じnative生成で失敗する。raw createScopeBinding／EditingScopeBinding.createへ既定値を追加しない。通常クラスの読取りはcreateEditingScope呼出時だけ行い、Workspace／ReadContextの準備では取得も生成もしない。Solverは初期のWorkspace実体を一引数で受け、binding→DimensionQueries→Insertionの順に一度ずつ生成する。以後のscope切替では同じSolverのmodelを更新する。束縛済み編集対象と現在WorkspaceによるSketch／Parameter割当の区別、close→move reset→activate→model→read cache→projectionの順、失敗時の既存部分状態を維持する。新file・global・可変state／cache・全体contextを追加せず、Solver計算・UI・履歴・保存形式v26は不変。

app.jsは1,191→1,187行（4行減）、非空白749→745行。root208→207文・364→363束縛、別名・設定82→79行、構築429→428行（115文）。bind35行とtest hooks152行は不変。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体37件が成功。既存のscope構築・現在Workspaceとの乖離・切替／挿入失敗の比較へ通常既定の入口を加えた。実ConstraintSolverを継承したconstructorで初期モデルの同一性・一引数・生成一回・切替後の同じSolverを確認し、初期準備時のクラス非取得、constructor失敗の元例外と既存binding保持、独自／無効クラス・継承プロパティの優先、raw入口の未指定失敗を確認した。既存binding・query・insertionの処理本体はソース逆変換で不変を確認した。

構文639ファイル・全単体2,618件・関連単体37件と通常ja/light・en/dark・test起動が成功。関連E2E178件（6file、2.6m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

test hooks152行は今回も再確認した。AnnotationTestDriverへ渡すcurrentScope・selection・draw・bounds・layout・anchor等の七portを、六つのowner指定へ置き換えるだけの新入口は、依存の集約効果よりAPIと読み手の負担が増えるため採用しなかった。機能別driverを丸ごと移すregistryも作らない。代わりに既存DocumentWorkspace自身が実際に行うSolver生成の通常実装選択を移管した。

次はtest hookの有効条件とwindowへの公開を、既存BrowserTestApiの公開責務と照合する。callback生成と実行を区別し、Document編集resetの構築完了後にだけ現在URLを読む順序、通常起動でテスト部品を生成しないこと、構築失敗時に以前の公開APIを保持することを確認する。152行のdriver構築を巨大contextへ移さず、既存の公開名と返却actorを維持する。Canvas／context取得の2行は公開順判断に従い維持する。構築428行が残り、全体目標は未完了。

### Canvas初期倍率とテスト観測のCSS単位依存を所有者へ集約（2026-11-12）

開始基準developは77f0fdd5b04d0d8ac0fca052b878949d6b14d131、作業branchはcodex/canvas-display-scale。開始週枠残量58%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasDisplay.prepareForWorkspaceが返すcreateForBrowserは、initialScaleの指定がない場合に既存Appearance.CSS_PX_PER_MMを使い、既存createForEditingへ接続する。CanvasTestDriver.createBrowserSupportForWorkspaceもcssPxPerMm未指定の場合だけ同じ実定数を使う。app.jsは表示単位定数を所有・中継せず、通常のCanvas構築とテスト支援の入口を接続する。

明示された倍率は0・undefined・nullを含め優先する。raw createForEditing／CanvasDisplay.createとCanvasTestDriverのScene／DisplaySupport／ZoomObservationには既定値を追加しない。既存定数96/25.4を複製せず、通常の初期倍率、初期倍率に比例するズーム上下限、100%表示、空図面のfit、DPR・PNG一時viewportと復元の計算は既存Viewport／Surface／Exportが所有する。Canvasの段階的生成・公開順、操作・履歴・UI・保存形式v26は不変。新file・global・可変state・全体contextを追加しない。

app.jsは1,194→1,191行（3行減）、非空白752→749行。root209→208文・365→364束縛、別名・設定85→82行。構築429行・115文、bind35行、test hooks152行は不変。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体83件が成功。実Canvas WorkspaceとViewport／Navigation／Surface／Exportによる既存入口と通常入口の比較で、初期値・上下限・百分率・空図面fit・DPR bitmap・PNG後のviewportとbitmap復元、同じ実Viewport、生成失敗の元例外と部分生成順を確認した。テスト支援は未指定時だけAppearanceを一度読み、既存ZoomObservationへ接続すること、明示値とraw未指定を保持することを確認した。

構文639ファイル・全単体2,616件・関連単体83件と通常ja/light・en/dark・test起動が成功。関連E2E139件（7file、2.1m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は残るtest hooks152行の入力を、既存の機能別TestDriverがすでに所有する構築・照会単位と突き合わせる。製品コードへのテスト依存や全driverを集める巨大registryを導入せず、重複した依存指定の削減と状態所有が一致する境界を選ぶ。Canvas／context取得の2行は公開順判断に従い維持する。構築429行が残り、全体目標は未完了。

### 寸法入力focusのbrowserフレーム接続をCanvasDisplayへ集約（2026-11-12）

開始基準developは2f8abd72b9538b505c6653bc248a1b1c8b3ed2ac、作業branchはcodex/dimension-browser-frame。開始週枠残量59%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasDisplayの準備済みdisplayが返すcreateEditingWorkspaceForBrowserは、同じbrowser windowのrequestAnimationFrameを操作時に読むscheduleFrameを既定として、既存Editing Workspace生成へ接続する。返値は既存生成の実Workspaceであり、app.jsは寸法入力のframe callbackを組み立てない。

生成中はbrowser frame API・モデル・pending・listenerを読み書きせず、予約も行わない。scheduleFrameは元と同じ名前・arity 1で、現在のnative APIをbare・一引数で呼び、戻り値・元例外を返す。明示dimensionInput.scheduleFrameはundefined／nullを含め優先する。raw createEditingWorkspace、Surface→export→Layout→DimensionDisplay→DimensionInputの順序、Workspace全体完成後のProperties用layout公開を変えない。予約後の最新pending／buffer／Viewportに対する同期とfocus／select、非表示時のfocus省略、入力のguard・履歴・UI・保存形式v26は既存View／Controllerのままである。既存application/canvas_display.jsへ配置し、新file・global・state／frame slot・全体contextを追加しない。

app.jsは1,194→1,194行（0行変化）、非空白752行。root209文・365束縛、構築429行・115文、bind35行・別名85行・test hooks152行は不変。requestAnimationFrameのglobal直接参照がなくなり、新たな未束縛参照なし。行数減ではなく寸法入力表示のbrowser依存を整理した単位であり、200〜500行の全体目標は未完了。

関連単体76件が成功。実Workspace／DimensionDisplay／DimensionInput／View／Controllerを使い、生成時のframe API非取得、同じ入力element、予約後に変更されたpending値・Viewportでの同期→focus→select、元例外と前入力状態の保持、callbackのmetadata・bare receiver・一引数・返却ID 0、明示undefined／nullの優先を確認した。ソース逆変換で既存Canvasと寸法入力の生成・操作本体は不変、rootはWorkspace入口とframe指定の置換だけである。

構文639ファイル・全単体2,612件・関連単体76件と通常ja/light・en/dark・test起動が成功。関連E2E187件（7file、2.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は通常ViewportのinitialScaleとCanvasテストへ渡すCSS_PX_PER_MMの所有を確認する。既存Appearanceの実定数を共有する通常構築の既定値として閉じられるか、rawの未指定値と明示override、描画／export／DPRを検証する。異なる数値閾値やモデル単位を統合しない。Canvas／context取得の2行は前単位の公開順判断に従い維持する。構築429行とtest hooks152行は残り、全体目標は未完了。

### Pointerフレーム予約と取消のbrowser接続をCanvasInteractionFeatureへ集約（2026-11-12）

開始基準developは00b6dd3be0587747ba655eeb4e66e2fcff0813c1、作業branchはcodex/pointer-browser-frames。開始週枠残量60%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasInteractionFeatureの操作sessionが返すcreateMoveSchedulerForBrowserは、同じbrowserのrequestAnimationFrame／cancelAnimationFrameを操作時に読むrequestFrame／cancelFrameを既定として、既存createMoveSchedulerForEditingへ接続する。app.jsは予約・取消のcallbackを組み立てず、既存profile・Geometry read cache・寸法入力同期とbrowserを渡す。

生成中はbrowserのframe API・input binding・モデル・scopeを読み書きせず、listenerも登録しない。callbackは元と同じ名前・arity 1で、毎回取得したnative APIをbare・一引数で呼び、戻り値と元例外を返す。Frame ID 0、coalescing、queued pointer copy、flush／discard、reentrant move、profile／cache／入力処理／寸法同期の順序と入力完成前guardは既存PointerMoveSchedulerとInput lifecycleが所有する。明示requestFrame／cancelFrameはundefined／nullを含め優先し、raw APIは変更しない。実scheduler／入力bindingを作り直さず、新しいstate／queue／frame slot・file・global／全体contextを追加しない。既存application/canvas_interaction_feature.jsへ配置し、UI・Pointer操作・履歴・保存形式v26は不変。

app.jsは1,196→1,194行（2行減）、非空白754→752行。root209文・365束縛は不変。構築431→429行・115文、bind35行・別名85行・test hooks152行は不変。cancelAnimationFrameのglobal直接参照がなくなり、新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体50件が成功。実PointerMoveSchedulerと既存Input lifecycleを、raw／Editing／Workspace／browser経路で比較し、初期化前guard・binding公開とlistener順・各失敗時の部分公開・再生成失敗後の前binding保持を確認した。browserのAPI取得時機、bare receiver・一引数、ID 0、入力coalescingとdiscard、getter／関数例外時のqueued／scheduled状態、明示undefined／nullの優先も検証した。ソース逆変換で既存scheduler生成・入力生成／bind・guard／公開・操作本体は不変、rootは宣言したbrowser接続置換だけである。

構文639ファイル・全単体2,610件・関連単体50件と通常ja/light・en/dark・test起動が成功。関連E2E194件（7file、4.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

Canvas DOM取得とcontext取得の2行は今回そのまま残した。rootのcanvas公開がgetContextより先であり、単一の完成pairを返すfactoryへまとめると公開時機が変わる。段階APIや保持層を増やして1行を減らす案は採らず、既存の構築・接続として維持する。次はCanvasの寸法入力scheduleFrameなどに残るbrowser callbackと、既に各表示ownerが持つviewport／surfaceの結線を確認する。構築429行とtest hooks152行は残り、全体目標は未完了。

### 参照画像のbrowser生成factoryをReferenceImageFeatureへ集約（2026-11-12）

開始基準developはa41d23d5e77a4f105d49f868913c0556a828b1b0、作業branchはcodex/reference-image-browser-factory。開始週枠残量60%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

ReferenceImageFeature.createForBrowserWorkspaceは、明示したbrowser windowのImageをnewするcreateImageを既定として既存Workspace生成へ接続する。実constructorはRendererが画像resourceを必要とした時点で取得し、app.jsはImage生成factoryを持たない。既存create／createForWorkspaceは引き続き明示factoryを受け取る。

生成中や画像がないprepareImagesではImage constructorを読み出さない。同じRenderer cacheを使い、cache missごとに現在のbrowser.Imageをnew・無引数で呼ぶ。factory名createImage・arity 0、実resourceの同一性、load listener・decode・描画・cache clearと失敗後の再取得を維持する。getter／constructorの元例外はそのまま透過する。明示createImageはundefined／nullを含め既定値より優先し、表示resourceの生成ではbrowser constructorを読まない。読み込み用の画像decode・resizeと表示用Renderer、Workspace importとbound editing display、Selection・較正・visibility・入力bindを従来のownerに残す。既存application/reference_image_feature.jsに配置し、新file／global／state・cache・全体contextを追加しない。UI・操作・PNG出力・履歴・保存形式v26は不変。

app.jsは1,196→1,196行（0行変化）、非空白754行。root209文・365束縛、構築431行・115文、bind35行・別名85行・test hooks152行は不変。Imageのglobal constructor直接参照がなくなり、新たな未束縛参照なし。行数減ではなくbrowser resource生成の所有を整理した単位で、200〜500行の全体目標は未完了。

関連単体17件が成功。raw／Workspace／browser構成で実Renderer／Layer／Interaction／Inputを使い、scope置換・Selection・import／較正／visibility／resource準備と生成失敗を比較した。browser既定factoryではconstructorの遅延取得とnew.target／無引数、実resource／load／描画参照、cache reuse・clear後のconstructor差替え、getter／constructor失敗と再取得、明示undefined／nullの優先を確認した。ソース逆変換で既存Image featureと生成・操作本体は不変、rootはbrowser入口とfactory指定の削除だけである。

構文639ファイル・全単体2,608件・関連単体17件と通常ja/light・en/dark・test起動が成功。関連E2E190件（7file、2.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は起動時のCanvas DOM取得と2D context取得をCanvas表示ownerへ閉じられるか確認する。実canvas／ctxの同一性と、他のUI・Viewport生成より前の取得順・例外を維持する。構築431行とtest hooks152行は残り、browser callbackを移しただけで数百行へ達したと扱わない。

### Canvas式参照の接続をParameterEditorへ集約（2026-11-12）

開始基準developは1e55d0e92a1d258549304f1a70f391c3e66354da、作業branchはcodex/parameter-canvas-reference。開始週枠残量61%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

ParameterEditorのcreateReferenceInputForCanvasは、既存editorが持つbrowser windowのHTMLTextAreaElement、操作時に現在の編集scopeを読むcurrentNamespace、同じViewportのcanvasPointを既存ExpressionInputControllerへ接続する。app.jsは入力型・scope読取りのcallback・座標関数を組み立てず、CanvasとViewport、既存入力欄・Pending・hit queryを渡す。

入力型と座標関数は従来の参照入力生成段階で取得し、scope・モデル・dialog draft・Canvas座標・listenerを生成中に読み書きしない。currentNamespaceは同名・arity 0で、editorへ渡されたcurrentScopeを操作時にbare・無引数で呼び、同じ値と元例外を返す。Workspace.currentへ置き換えず、最後にactivateされた編集scopeとParameter dialog draftの名前空間を区別する。TextAreaElement／canvasPointのown propertyがある場合はundefined／nullを含めその値を使い、対応するbrowser／Viewport getterを読まない。currentNamespaceの明示値も優先する。raw createReferenceInputとEditor／ExpressionInputControllerの本体、実draft・挿入・hit／feedback・入力Eventの順は不変。新しいstate・file・global／全体contextを作らず、既存application/parameter_editor.jsへ配置する。UI・操作・履歴・保存形式v26は変更しない。

app.jsは1,197→1,196行（1行減）、非空白755→754行。root209文・365束縛は不変。構築432→431行・115文、bind35行・別名85行・test hooks152行は不変。rootからHTMLTextAreaElementの直接参照がなくなり、DOM入力要素のconstructorをrootが渡す接続はなくなった。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体18件が成功。rawとCanvas構成の実ExpressionInputControllerで、dialog draftとCanvas namespaceの区別、同じ寸法・注記への挿入、live scope置換・日英feedback・エラー時のevent未消費と順序を比較した。browser型／Viewport関数と実controllerの参照同一性、生成中のscope非読取り、callbackの名前・arity・bare呼出し／戻り値／例外、明示undefined／nullの優先とgetter非参照も確認した。ソース逆変換で既存Parameter UI／式入力生成と操作本体は不変、rootは参照入力入口と接続の置換だけである。

構文639ファイル・全単体2,606件・関連単体18件と通常ja/light・en/dark・test起動が成功。関連E2E196件（7file、3.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はReferenceImageのbrowser生成portなど、rootに残るbrowser／描画機能の接続を確認する。Image生成の取得時機と実owner、明示factoryの差替えを維持できる場合に限り機能側へ集約する。構築431行とtest hooks152行は残り、小さな接続の除去だけで全体完了と扱わない。

### Sketch名入力と削除確認のbrowser接続をSketchEditingFeatureへ集約（2026-11-12）

開始基準developは884b423b2a83c65eceddb11425b6c4b5ef1dfe33、作業branchはcodex/sketch-browser-dialogs。開始週枠残量61%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchEditingFeature.prepareNavigationのcreateForBrowserは、明示したbrowser windowに対するpromptNameとconfirmDeletionを既定として既存の生成経路へ接続する。名前入力は従来のInteraction生成時、削除確認は従来の後段Deletion生成時に準備し、実際のprompt／confirmは操作時に呼ぶ。app.jsはSketchのbrowser dialog callbackを組み立てない。

早期prepareと各生成ではbrowserのdialog method・model・scope・DOM・listenerを新しく読み書きしない。操作時に同じbrowserの現在のmethodをmember receiverで読み、promptにはtitleとnameの二引数、confirmにはmessageの一引数を渡す。callback名・arity・戻り値・元例外、名前入力の取消／空文字／trim、確認取消、既存の権限・Root／lock・空Sketchの無確認削除・参照拒否と履歴を維持する。明示promptName／confirmDeletionはundefined／nullを含め優先し、raw createForInteraction等は変更しない。Navigationの既存完成公開、Move／Treeの実actorと入力bindの段階、scope・Selection・reset・求解を変更しない。新しいcommand・state・file・global／全体contextを作らず、既存application/sketch_editing_feature.js内のUI接続に配置する。UI・操作・保存形式v26は不変。

app.jsは1,198→1,197行（1行減）、非空白756→755行。root209文・365束縛は不変。構築433→432行・115文、bind35行・別名85行・test hooks152行は不変。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体49件が成功。実Sketch command／DeletionとNavigationを使い、生成中のmethod非取得、操作時のgetter・receiverと引数、同じSketch／Pointのidentity、名前入力取消／空文字／trimと履歴、確認取消／承認／例外、明示undefined／nullでのbrowser非参照を検証した。削除取消の比較前には既存のSketch state正規化を行い、既存正規化の副作用とGeometry削除を混同しない。ソース逆変換で既存Sketch生成・Navigation公開・Move／Tree・Deletion／resetの本体は不変、rootはbrowser入口と既存dialog callbackの置換だけである。

構文639ファイル・全単体2,604件・関連単体49件と通常ja/light・en/dark・test起動が成功。関連E2E199件（7file、3.1m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はParameter参照入力に残るHTMLTextAreaElementとbrowserイベント接続を確認する。既存Documentと編集scopeを共有し、入力型の取得／guard／Canvas参照の挿入をUI ownerへ閉じられるか検討する。構築432行とtest hooks152行は残り、段階を跨ぐ一括生成や全体contextで行数だけを縮めない。

### Properties入力のブラウザ型依存を表示先Documentへ集約（2026-11-12）

開始基準developはf2f812da5e17befdcb34e9c505083e2e14c24030、作業branchはcodex/properties-browser-types。開始週枠残量62%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

PropertiesDisplay.prepareの完成Workspaceが返すcreateEditingWithViewForBrowserは、従来のPresentation用生成を通り、編集とAppearanceUIが完成した後のView依存reader内で、表示先Document.defaultViewからHTMLTextAreaElement／HTMLInputElementを取得する。app.jsはPropertiesの入力判定に使うDOM型を個別に渡さず、同じDocumentを既存Workspaceに接続する。

早期prepareやWorkspace生成時に新しいdefaultViewの読取りを行わない。View依存readerは従来どおりbare・無引数で編集生成後に一度呼ぶ。その返値を変更せず、own propertyとして明示された型はundefined／nullを含めそのまま優先し、対応するbrowser getterを読まない。既定値は表示先Documentの型を共有する。通常アプリではこのDocumentはrootのdocumentと同じで、従来のglobal DOM型と同じ実参照である。Document／型getterや各constructorの例外を透過し、全生成が成功するまでPropertiesの完成参照を公開しない。失敗時には前のView／Appearance／Visibilityを保持し、未生成guardも維持する。既存raw生成とPresentation用入口・Controller／View／Appearanceの生成・操作本体は不変。既存application/properties_display.jsに配置し、新file／global／可変slot／全体contextを追加しない。UI・入力判定・Workspace／bound editing scope・履歴・保存形式v26は変更しない。

app.jsは1,199→1,198行（1行減）、非空白757→756行。root209文・365束縛は不変。構築434→433行・115文、bind35行・別名85行・test hooks152行は不変。rootのHTMLInputElementへの直接参照がなくなり、新たな未束縛参照なし。HTMLTextAreaElementはParameter参照入力の別接続でまだ使う。200〜500行の全体目標は未完了。

関連単体34件が成功。既存の実Properties部品を使うraw／Workspace／一括生成／Presentation／browser経路で、Selection・外観編集・入力・操作port・live scope・生成順と各失敗段階を比較した。browser型取得がPropertyEditingFeatureとAppearanceUIの後であること、実型の同一性、明示undefined／nullでのgetter非参照、取得失敗時の前完成参照保持を確認した。ソース逆変換で既存Properties生成・操作本体は不変、rootは入口変更と型指定の削除だけである。

構文639ファイル・全単体2,601件・関連単体34件と通常ja/light・en/dark・test起動が成功。関連E2E197件（7file、3.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はParameter参照入力のDOM型と、Sketch名入力・削除確認のbrowser adapterを確認する。実browser参照・操作時の取得・receiver／引数／取消と例外を保ち、該当UI機能で所有できる箇所を選ぶ。構築433行とtest hooks152行は残り、単なる引数recordの包装や巨大な別rootを導入しない。

### 削除時のprimitive作図リセットをBasicDrawingToolsへ集約（2026-11-12）

開始基準developは51c54213dc9dfa4696535f5cd2e5a5c2608ad28a、作業branchはcodex/drawing-deletion-reset。開始週枠残量62%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

BasicDrawingTools.createが返すresetForDeletionは、同じ実Line commandのreset、同じCircular commandのresetCircle／resetArcsを従来の順で呼ぶ。SelectionEditingFeature.prepareのcreateForDrawingがこの実関数をDeletionFeatureへ接続し、GeometryDeletionCommandは削除成立後の既存終了段階でresetDrawingを一度呼ぶ。app.jsと通常削除の接続は線・円コマンドの個別別名を必要としない。

終了の順序はGeometry drag→Dimension drag→Annotation drag→Pending clear→Constraint command clear→primitive作図reset→pointer preview解除→selectで維持する。許可・依存・空plan・symbolの拒否時には終了操作を行わない。resetは操作時に同じactorのmethodをmember receiver・無引数で読み、戻り値を無視して元例外を透過する。途中で失敗しても完了済みのresetを巻き戻さず、後続reset・preview・mode・モデル変更・履歴へ進まない。Rectangle／Slot／Spline／Snap等の別状態を追加でresetしない。旧raw GeometryDeletionCommandはresetDrawing未指定時に従来のlineCommand／circularCommandsを使う互換経路を持つ。新Selection入口は明示resetDrawing値を優先し、従来の完成Clipboard公開・初期化前guard・失敗時の前参照保持を維持する。新しいcommand・state・file・global・全体contextを追加せず、既存application／commands内のownerへ配置する。削除計画・Workspace／bound editing scope・求解・履歴・UI・保存形式v26は変更しない。

app.jsは1,200→1,199行（1行減）、非空白758→757行、root210→209文・束縛367→365。構築434行・115文、bind35行・test hooks152行は不変。別名86→85行・68→67文。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体87件が成功。実BasicDrawingToolsと実GeometryDeletionCommandの接続、既存DeletionFeatureと実計画／Selection／Pending／Constraint targets／Preview／Lifecycleを使う三経路（raw・Workspace構成・作図reset付き構成）の比較を行った。各resetの順・receiver・引数・途中例外、拒否時の無変更、失敗求解時の既存の履歴、mixed selectionの段階的削除、実command参照、前Clipboard保持と未生成guardを検証した。ソース逆変換で宣言したresetの委譲以外の作図・削除・Clipboard生成／操作本体は不変である。

構文639ファイル・全単体2,600件・関連単体87件と通常ja/light・en/dark・test起動が成功。関連E2E195件（7file、2.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

PropertiesとSelectionの公開順を跨ぐ一括化は行っていない。次はPropertiesが既に持つSelection query／編集操作の依存を再確認し、rootが個別に抽出している操作portを、同じ実featureから受け取れる箇所を探す。構築434行とtest hooks152行が残り、単なる引数recordの包装を分離として採用しない。

### 投影のdrag入力と操作時の拒否文をSketchProjectionFeatureへ集約（2026-11-12）

開始基準developは35e6564f8b96dcc0cd590278eb945eb2dd609fde、作業branchはcodex/projection-drag-inputs。開始週枠残量63%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchProjectionFeature.createForWorkspaceのcreateDragInputsは、同じ実projectionQueriesとprojectionBlockedMessageを凍結recordで返す。拒否文は操作時に既存applicationTextでドラッグ名を翻訳し、既存の投影形状編集拒否文を生成する。GeometryDragFeature.prepareのcreateForWorkspaceWithProjectionがこれを既存Workspace生成へ接続し、完成した同じfeatureを既存経路で公開する。app.jsは投影queryと拒否文関数を個別に抜き出したり、翻訳と拒否文を組み立てたりしない。

入力準備ではモデル・scope・言語・描画・listenerを読み書きしない。queryは実参照を共有し、native Plan／Solver／Editing／Commandの生成と投影lock判定・preview／finish・rollback・履歴は従来のownerに残す。拒否文callbackは元と同じ名前・arity 0、翻訳と文生成はbare呼出しで同じ順序・引数・戻り値・元例外を維持する。翻訳関数の実参照はWorkspace生成時に既存と共有し、言語は操作時に読む。新routeの明示projectionQueries／projectionBlockedMessageはundefined／nullを含め既定値より優先する。provider／生成失敗では完成featureの公開を更新せず、前の実drag sessionと初期化前guardを維持する。raw APIと既存生成本体は不変。既存application/sketch_projection_feature.jsとgeometry_drag_feature.jsに配置し、新file／global／全体contextや可変保持slotを追加しない。UI・操作・保存形式v26は変更しない。

app.jsは1,202→1,200行（2行減）、非空白760→758行。root210文は不変、束縛369→367。構築435→434行・115文、別名87→86行・68文、bind35行・test hooks152行は不変。新たな未束縛参照なし。200〜500行の全体目標は未完了。

関連単体30件が成功。投影の実queryと準備時の無読取り、実際の日英拒否文・言語変更・元例外、native dragの投影lock拒否時のPoint identity／座標・履歴無変更、provider失敗時の前session保持と未生成guard、明示callbackとundefined／null overrideを確認した。ソース逆変換で投影の既存生成／操作本体とdragの既存生成／公開／操作本体は不変で、rootは宣言した接続置換だけである。

構文639ファイル・全単体2,597件・関連単体30件と通常ja/light・en/dark・test起動が成功。関連E2E193件（8file、4.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はSelection編集とPropertiesの接続に残るowner由来portを確認する。構築434行とtest hooks152行は残り、大きなfactoryを単に別rootへ移さない。bootstrap-boundary-audit.mdの公開段階と、実Workspace／bound editing scopeの区別を維持する。

### 構築・公開段階の再監査（2026-11-12）

開始基準developはc4ef8442003d2fe5a1f9447054b92cf0014dd524、作業branchはcodex/composition-boundaries-review。開始週枠残量63%。製品・テスト・仕様を変更しない監査単位で、app.jsは1,202→1,202行（0行変化）。全体目標は未完了。

現物のASTと既存ownerの生成／公開契約を再確認した。構築115文・435非空白行のうち大きい上位8文は77行で、多くは既に分離されたowner間の接続である。Geometry／投影metadata／Authoring、Solve context／Viewport／checkpoint／Canvas Workspace、作図commandの各生成段階、入力とFileの公開前後を一括化しない。根拠・現物行・採らない案と次候補は[構築・公開段階の再監査](bootstrap-boundary-audit.md)の先頭節に記録した。

次はSketchProjectionFeatureが持つqueryとドラッグ拒否文の組立てを狭いdrag capabilityとして共有できるか調べる。Geometry drag全体の所有はGeometryDragFeatureに残し、通常操作時の翻訳・既存raw APIと明示override・callback契約・拒否時の無変更を検証する。新しい全command registryや巨大contextを作らない。

監査toolの単体6件が成功。製品コードは不変で、前単位の構文639／全単体2,594／関連E2E150成功を再実行の結果と混同しない。最新全E2Eは未実施。mainはc2edef1を維持し、停止時の全体検証後に最後に反映する。

### ファイル操作のControls接続とPNG公開後の開始をDocumentFileFeatureへ集約（2026-11-12）

開始基準developは2efecaf2f9e3e64d5b5806f7aad0334625a71047、作業branchはcodex/file-export-controls。開始週枠残量63%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentFileFeature.prepareのcreateForWorkspaceが返すprepareExportControlsは、同じ完成File featureのDocument controlsをbindし、共有File session・文書名・参照画像準備・Canvas snap・pointer flushを既存PNG factoryへ接続する。返すpngはfactoryが返した実recordで、startを別に返す。app.jsはpng.commandを従来の位置で公開した後にstartを呼び、同じPNG lifecycleのstart、同じDXF featureのcontrols bindを順に実行する。

Document controlsのbindより前に参照画像のprepareImagesを読まず、PNG factoryはbare・一引数、既存optionsの順序と実関数・sessionを維持する。snapは操作時に同じdrawingSnap.findをmember receiver・二引数で呼び、結果・元例外を透過する。PNG commandの公開をstart前に残し、各段階の例外や途中まで登録されたlistenerを巻き戻さない。繰返し呼出しは各native ownerの既存規則に従い、新しい開始済みflagを追加しない。PNG描画／mode・画像入力・DXF変換／権限・Document command／File sessionの状態は各ownerに残す。無関係な参照画像入力やSketch Treeのbindを取り込まず、CanvasDisplay／PngExport／DocumentFileControls／DXF commandの生成・操作本体は不変。保存形式v26・UI・操作・履歴を変えず、既存src/application/document_file.jsに配置し、新file／global／全体contextを追加しない。

app.jsは1,205→1,202行（3行減）、非空白763→760行、root212→210文。束縛369は不変。構築436→435行・115文は不変、bind37→35行・13→11文、別名87行・test hooks152行は不変。新たな未束縛参照なし。関連するファイル操作の接続を既存ownerへ集約した単位であり、200〜500行の全体目標は未完了。

関連単体55件が成功。新旧の接続を実Document controls・PNG lifecycle／command・DXF controlsへ接続して比較し、同じsession・実PNG record・live文書名・snapのreceiver／引数／戻り値／例外、command公開前の無起動と公開後の開始、busy時の拒否、実ボタンの動作、native再開始規則を確認した。Document bind／listener登録／画像port取得／PNG生成／PNG start／DXF bindの各失敗で、例外同一性・公開状態・登録済みlistenerの挙動が従来と一致する。ソース逆変換で既存File生成本体は不変、rootは宣言した接続置換だけである。

構文639ファイル・全単体2,594件・関連単体55件と通常ja/light・en/dark・test起動が成功。関連E2E150件（7file、2.2m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はDocument／WorkspaceとCanvasの構築境界を再監査する。残る構築435行とtest hooks152行が主要部分で、単一callbackの移動を繰り返すだけでは数百行へ到達しない。既存feature内の生成を同じ状態ownerごとにまとめられる範囲を探し、巨大な別rootや全体contextを作らない。PNGのCanvas側factoryとFile側接続の分担は維持し、必要のない相互依存を増やさない。

### 作図最小長さの導出と線・円弧への既定値共有をGeometry作成側へ集約（2026-11-12）

開始基準developはba84b41be75428680fc01e304bcdff4b5ed8dcac、作業branchはcodex/geometry-length-policy。開始週枠残量64%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

GeometryCreation.createLengthPolicyは、従来app.jsが持っていたMath.max(minimumOrientationLength, solver値 || 12)の導出を担当し、通常作図で共有するminLineLength／minArcLengthを凍結recordで返す。BasicDrawingTools.prepareのprepareGeometryForSolverは、従来の導出位置でsolver.minLineLengthを一度だけ読み、同じ既定値を保持するGeometry factoryとminimumLengthを返す。後段Geometry生成は既存createPreparedGeometryを通り、実Geometry／Endpoint resolverとauthoring公開を従来の位置で作る。app.jsは導出式・円弧用の別名・作図factoryへの二重設定を持たない。

solver値の読取りと純粋なpolicy生成だけを前段で行い、モデル・scope・hit・ID・Selection・UIを生成・照会しない。solverの後続変更を再読取りせず、実Geometry生成は既存の後段で行う。|| 12によるfalsy値のfallback、Math.maxの下限・型変換・非有限値・元例外を維持し、新しい数値検証や閾値変更を加えない。後段factoryの明示minLineLength／minArcLengthは0／null／undefinedを含め既定値より優先し、raw createGeometry等の独立した線・円弧設定と未指定値も維持する。既存GeometryCreationとBasicDrawingToolsの生成・修復・求解・履歴本体、現在Workspace／bound editing scope・Point identity・constructorの順は不変。方向判定のMIN_ORIENTATION_LENGTH、求解条件、Viewport側の処理を統合せず、既存箇所へ同じ値を渡す。保存形式v26は不変。既存editing／geometry_creation.jsとapplication／basic_drawing_tools.jsに配置し、新file／global／全体contextを追加しない。

app.jsは1,207→1,205行（2行減）、非空白765→763行、root213→212文。束縛369は不変。構築437→436行・115文は不変、別名88→87行・69→68文。bind37行・test hooks152行は不変。rootのMath直接参照がなくなり、新たな未束縛参照なし。数値policyと通常作図の既定値共有を既存ownerへ集約した単位であり、200〜500行の全体目標は未完了。

関連単体72件が成功。通常値1e-6、微小・負値、0／NaN／null／undefined／false／空文字、Infinityと文字列の従来の結果、下限・型変換例外を検証した。実GeometryのLine補正、短いArcの正規化、rawで円弧6・通常既定値4という独立設定の維持、solver getterの一度だけの読取りと後続変更の非反映、明示override、scope置換とPoint identityも確認した。getter・policy・Geometry・Endpoint resolver生成例外を透過し、失敗時にID・modelを変更せず、未生成のauthoringへのguardを維持する。ソース逆変換では宣言したpolicy準備以外のGeometry／authoring生成本体は不変で、rootのGeometry factory参照は新しい導出宣言以後である。

構文639ファイル・全単体2,592件・関連単体72件と通常ja/light・en/dark・test起動が成功。関連E2E190件（8file、3.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はファイル操作のControls結線を再監査する。現在rootにはDocumentFileFeature.bindControls→PNG生成→command公開→PngExport.start→DXF controls.bindが連続する。同じFile session・文書名・PNG factory・描画Snap・画像準備・pointer flushを既存ファイル機能で接続できるか検討する。PNG commandはstart前にrootへ公開し、開始やbindの途中例外・listenerの部分登録を変えない二段階のAPIを候補とする。PNGのCanvas描画／mode状態や画像入力は各ownerに残し、無関係なstartup処理を寄せない。構築436行とtest hooks152行は残るため、引き続き数百行へ向けた構築境界の再監査を行う。

### 通常Geometry Workspaceの判定をCanvasInteractionFeatureへ集約（2026-11-12）

開始基準developは80e0a60f8b7494f6cea989c5f57d598ec616fb3c、作業branchはcodex/geometry-workspace-policy。開始週枠残量64%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasInteractionFeature.createGeometryWorkspaceは、通常Geometry Workspace用のisGeometryModeを内部で生成し、既存のSelection edit accessへ渡す。同じ実判定関数を同じInteraction featureの凍結APIへ公開し、app.jsは各機能へそれを共有する。通常判定は従来どおり常にtrueで、Lifecycleのselect／line／block-placeなどのツールmodeとは別のWorkspace種別判定である。Selection解除も既存所有経路を使い、外側のfeature cloneや第二のInteractionを作らない。

明示したisGeometryMode callbackは元の実関数を使用し、undefined／nullも既定関数で置き換えない。旧create／createWithOwnedClearingの未指定値や公開recordは変更しない。Lifecycle→Selection／Edit access→PointUsage→Hoverの生成順、native callbackの名前・arity・同一性、guardでのbare・無引数呼出しと短絡・元例外を維持する。内部sessionが参照するfeatureとappが受け取るfeatureは同じ実体である。新しい操作modeや可変mode state、model・Selection・Pending・Pointerの複製、新file／global／全体contextを追加しない。UI・操作・履歴・保存形式v26は不変。既存src/application/canvas_interaction_feature.jsへ集約する。

app.jsは1,210→1,207行（3行減）、非空白768→765行、root214→213文。束縛369・構築437行／115文・bind37行・別名88行・test hooks152行は不変。通常処理のroot named functionと委譲はゼロとなり、条件付きinstallTestHooksは残る。これは構築やinline callbackの分離完了を意味せず、200〜500行の全体目標は未完了。

関連単体56件が成功。native生成順と実Lifecycle／Selection／Edit access／PointUsage／Hover参照、Selectionとaccessへの同じ判定関数の注入、default function名／arity、readonly公開、各ツールmodeでの従来のtrue判定を確認した。sessionからScene準備へ渡すInteractionもappの実featureと同一である。明示callbackの未評価・receiver／引数数・liveな結果・短絡・元例外、undefined／null、raw APIの違いとnative constructor例外も検証した。ソース逆変換では判定の構築・公開以外の既存Interaction生成本体は不変、rootのisGeometryMode参照はすべてfoundation宣言以後で、新たな未束縛参照なし。

構文639ファイル・全単体2,589件、通常ja/light・en/dark・test起動が成功。関連E2E252件（8file、4.5m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はMIN_LINE_LENGTH／MIN_ARC_LENGTHの導出と、Geometry作成・求解・Viewportへ渡す設定の所有を監査する。意味の異なる数値閾値を同じpolicyへ統合せず、solver値の取得時機と現在Workspace／bound editing scopeを維持する。構築437行・別名88行・test hooks152行は残る。named functionがなくなったことを全体完了とせず、数百行へ向けた機能単位の構築境界の再監査も続ける。

### Propertiesパネルの状態照会と完成layoutへの更新をUI ownerへ集約（2026-11-11）

開始基準developは018a58ce1ee780ecbf669f744760d06fd7922847、作業branchはcodex/properties-panel-layout-ports。開始週枠残量65%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasWorkspaceLayout.prepareは、操作時にDOMを読むisPropertiesCollapsedと、完成した同じlayoutへ委譲するsetPropertiesPanelCollapsedを返す。createWorkspaceは既存Canvas Workspace factoryをbare・全引数で呼び、Workspace全体が完成してからlayout参照を一度選んで公開し、元の実Workspaceをそのまま返す。BlockEditingFeature.createPlacementWithPropertiesは同じProperties portを既存Block配置commandへ接続する。app.jsはProperties用のCSS class照会とsetter委譲を持たず、レイアウト準備と完成Workspaceの生成だけを接続する。

早期prepareはDOM・viewport・モデル・listenerを生成・照会しない。状態照会は毎回同じDocumentから現在workspaceを選び、workspaceがなければfalseを返す。更新は同じ実layoutのmethodを操作時に読み、member receiver・全引数・戻り値・元例外を維持する。Layout単体が生成された時点では公開せず、後続DimensionDisplay／DimensionInputを含むWorkspace生成が完成するまでは従来のcanvasWorkspaceLayoutのReferenceErrorを維持する。factory／layout選択の失敗は前の完成参照を保持し、独立prepareや成功したundefined／null layoutを区別する。Block配置は明示callback／undefined／null overrideを優先する。既存CanvasDisplayの全生成本体・CanvasWorkspaceLayout.create・BlockPlacementCommandとraw createPlacementは不変で、実Workspace／layout／command・mode／Selection／履歴を複製しない。UI・サイズ変更時の表示中心・開閉復元・翻訳・保存形式v26を変えず、新file／global／全体contextを追加しない。

app.jsは1,212→1,210行（2行減）、非空白770→768行。root214文・369束縛は不変。構築438→437行・114→115文、委譲1→0行。bind37行・別名88行・test hooks152行は不変。DOM状態の照会と更新先の完成管理を既存UI ownerへ集約した単位であり、200〜500行の全体目標は未完了。

関連単体112件が成功。raw／既存Workspace構成／Properties付き構成で、Blockの実owner・pointer・preview・ID・配置回転・パネル復元・取消・求解例外を検証した。明示callbackのundefined／nullも維持する。実layoutのDOM・aria-label・言語変更・Canvas表示中心、状態照会の操作時取得・欠落workspace・元例外、native Workspace factoryのbare receiver・全引数・実record参照、遅延method取得・同じlayout receiver・元例外、再生成失敗時の前参照保持と独立性を確認した。実CanvasDisplayのLayout／DimensionDisplay／DimensionInputの各生成中、および三段階の生成失敗ではportが未公開のままである。ソース逆変換では既存layout・CanvasDisplay・Block配置の生成本体は不変、ASTで新たな未束縛参照なし。

構文639ファイル・全単体2,587件、通常ja/light・en/dark・test起動が成功。関連E2E180件（7file、3.2m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

通常モード判定のisGeometryModeはrootに残る。現在は常にtrueを返し、最初の利用はCanvasInteractionFeatureの生成である。既存Lifecycle／Selection accessへ渡す同じ判定を通常Geometry Workspaceの構築側で所有できるか、早期参照と各native callbackの同一性・名前・arityを監査する。新しいmodeや可変stateを追加しない。構築437行とtest hooks152行が残るため、named delegateがゼロであることを構築境界の完成とは扱わない。

### 分析更新の早期portと完成参照をSketchSolvingFeatureへ集約（2026-11-11）

開始基準developは12f6983b69936d4de5dc12157db5c64aa28d2f6b、作業branchはcodex/analysis-refresh-publication。開始週枠残量65%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchSolvingFeature.prepareは、実ownerをまだ生成せず、安定したrefreshConstraintAnalysisとReference-aware準備の入口を返す。後者は従来のprepareWithReferencesForWorkspaceを同じ位置で呼び、二つのcontext生成入口の完成時に実analysis参照をprivateに公開する。context自体は元の実recordを返し、ReferenceState／SolveState／solveAndRefreshも同じ実owner・関数を共有する。app.jsは完成分析を更新する委譲関数を持たず、返された更新portをUIや各編集機能へ接続する。

早期prepareはObject.freezeとclosureの生成だけを行い、ReferenceState／SolveState／Query／Analysis、Document・Workspace・DOM・listenerを生成・照会しない。native Reference-aware準備は同じnamespace receiver・一引数、context生成はbare・一引数で呼び、元例外を透過する。完成前には従来のconstraintAnalysisのReferenceErrorを返し、完成したundefined／null analysisはTypeErrorとして区別する。更新は操作時に同じanalysis.refreshをmember receiver・一引数で呼ぶ。未指定／undefinedは毎回新しい空record、nullや明示optionsはそのまま渡し、余分な引数を無視し、戻り値・getter例外・method例外を維持する。準備・context生成・analysis選択の失敗は前の完成参照を置き換えず、別prepareとは独立する。既存raw APIとnative生成本体、分析cache・求解条件・scopeの読取り・履歴・UI・保存形式v26を変えず、新file／global／全体contextを追加しない。

app.jsは1,212→1,212行（変化なし）、非空白770行・root214文も不変。束縛368→369、構築437→438行・113→114文、委譲2→1行。bind37行・別名88行・test hooks152行は不変。早期の準備入口を追加したため行数削減・依存数削減とは扱わず、分析の完成参照と更新portの所有を既存SketchSolvingFeatureへ集めた単位とする。200〜500行の全体目標は未完了。

関連単体68件が成功。native ownerへのアクセスを拒否した状態でも早期prepareだけは成功すること、従来の生成位置でReferenceState→SolveStateを作り、通常context／Annotation付きcontext双方で同じ実analysisを更新することを確認した。native準備・contextのreceiver／引数・実record参照、毎回の空options・明示null／options参照・余分な引数、遅延method取得と同じanalysis receiver、元例外、再生成失敗時の前参照保持・別prepareの独立性・undefined／nullを検証した。ソース逆変換では既存の求解準備とcontext生成本体は不変、ASTで新たな未束縛参照なし。

構文639ファイル・全単体2,583件、通常ja/light・en/dark・test起動が成功。関連E2E252件（8file、4.6m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

残るroot委譲はsetPropertiesPanelCollapsed、通常モード判定のisGeometryModeもrootに残る。前者はBlock配置へ渡す時点がCanvasDisplay／Workspace layoutの生成より早く、既存layoutの完成参照と接続順を監査する。同じBlock配置に渡すisPropertiesCollapsedもappがworkspaceのCSS classを読むため、状態照会と更新をlayoutの責務として一緒に確認する。純粋な準備の層を際限なく増やさず、既存CanvasDisplay内で初期化段階を整理できるか確認する。構築438行とtest hooks152行が残るため、委譲の移動だけで数百行へ到達するとは見積もらない。

### 拘束注記ドラッグの求解scopeと分析無効化を求解contextへ集約（2026-11-11）

開始基準developは220c7fbc310ad6a1d8fabce2d76631e8f593bd9c、作業branchはcodex/annotation-solve-context。開始週枠残量66%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchSolvingFeatureのWorkspace準備が返すcreateContextWithAnnotationDragは、既存Annotation factoryへGeometryDragのbuild／beginと分析無効化portを接続し、実AnnotationDragを生成してから既存の求解contextを構築する。実dragのscope／追加variablesをSolveScopeQueryへ渡し、完成した同じcontextのanalysisを無効化する。返す凍結recordは既存contextの実owner／関数と同じannotationDragを共有する。app.jsはこの求解対象と分析への折返しcallbackを仲介しない。

Annotation factoryはbare・一引数で、buildPlan／beginGeometryDrag／invalidateAnalysisを従来のkey順と同じ実参照で渡す。Annotation→ScopeQuery→Analysisの生成順と、後段のcreateSolving・SolveState／ReferenceState共有は不変。context完成前には従来のconstraintAnalysisのReferenceErrorを返し、完成したundefined／null analysisはTypeErrorとして区別する。無効化時に同じ実analysis.invalidateをmember・無引数で呼び、戻り値と元例外を透過する。生成失敗はそのcontextのportを未完成のまま保ち、別の完成済みcontextへ影響しない。Annotation dragのsession、仮想scope・追加variables・同期・終了時の更新順は既存AnnotationDragが引き続き所有する。旧createContextForWorkspace等と既存生成本体を維持し、model・scope・analysisを複製せず新file／global／全体contextを追加しない。UI・求解条件・履歴・保存形式v26は不変。

app.jsは1,214→1,212行（2行減）、非空白772→770行、root215→214文。束縛368は不変。構築439→437行・114→113文、bind37行・別名88行・委譲2行・test hooks152行は不変。関連する求解scopeと分析への通知を既存SketchSolvingFeatureへ集約した単位であり、200〜500行の全体目標は未完了。

関連単体65件が成功。実AnnotationDragを用いて、旧明示構成と新context構成の補助点・追加variables・モデルidentity・文字位置同期・ドラッグ中のWorkspace置換・終了時の解除とUI通知順を比較した。native actor共有、factoryのreceiver／引数／key順、生成三段階での初期化前guard、Annotation／Query／Analysis生成例外、遅延method取得・同じanalysis receiver・無引数・戻り値・元例外、context間の独立性とundefined／nullを検証した。ソース逆変換では既存context・AnnotationFeature・AnnotationDrag・SolveScopeQuery・ConstraintAnalysis本体は不変、ASTで新たな未束縛参照なし。

構文639ファイル・全単体2,580件、通常ja/light・en/dark・test起動が成功。関連E2E252件（8file、4.6m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次はrootに残るrefreshConstraintAnalysisの所有と初期化順を監査する。presentation.bindUIへ渡す時点はSketchSolvingFeatureのReferenceState／SolveState準備より早いため、native owner生成を前倒ししない方法を検討する。単にcallbackを隠すのでなく、同じ完成analysisを更新する入口の責務と共有を確認する。構築437行とtest hooks152行は残り、数百行への目標は維持する。

### 補助Geometryの描画設定を描画ownerと観測で共有（2026-11-11）

開始基準developはda9a781b091ee14d2a1060cdc343fb7debfaa896、作業branchはcodex/construction-paint-configuration。開始週枠残量66%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasDisplayのWorkspaceが返すcreateSceneWithAppearanceは、既定の補助Geometry透明度0.72を既存Scene生成へ渡す。GeometryDisplayは実GeometryPresentationへ渡したconstructionAlphaを凍結APIのreadonly値として公開する。PropertiesTestDriver.createBrowserSupportForDisplayはその実設定を既存Workspace用支援へ共有する。app.jsは透明度の定義と、通常描画・テスト支援への二重注入を持たない。

新しいScene生成入口でも明示したconstructionAlphaは0・null・undefinedを含め既定値より優先する。既存createSceneForEditingとGeometryDisplay.createの未指定値はundefinedのままで、raw APIへ既定値を追加しない。テスト支援の新入口も明示overrideを優先し、その場合はdisplayの設定を読まない。旧createBrowserSupportForWorkspace等は変更せず、既存の実Scene／GeometryPresentation／renderer／支援recordと生成本体を維持する。設定の参照以外に生成時のmodel・DOM照会を追加せず、現在scope・可視性・選択・Hover・通常／PNG描画順・元例外を維持する。UI・履歴・保存形式v26は不変。既存application内のCanvasDisplay／GeometryDisplayとtesting内のPropertiesTestDriverに配置し、新file／global／全体contextを追加しない。

app.jsは1,216→1,214行（2行減）、非空白774→772行、root216→215文・369→368束縛。構築440→439行、ASTの固定policy値分類1→0行（最小線長の式などは残る）。bind37行・別名88行・委譲2行・test hooks152行は不変。実描画の設定を通常描画と観測へ共有する所有関係を優先し、200〜500行の全体目標は未完了とする。

関連単体77件が成功。新しい既定Scene入口が実GeometryDisplayを共有すること、既定0.72と明示値0／0.34／null／undefined、raw APIの未指定値を照合した。実描画APIのreadonly設定と通常／exportのCanvas stroke alphaを比較し、通常Geometryには係数を掛けないことを確認した。Properties支援では同じ設定を観測し、旧APIの未指定値、設定getter例外、明示override時のgetter無照会を検証した。ソース逆変換では既存の描画・Scene・支援生成本体は不変、ASTで新たな未束縛参照なし。正式な外観仕様の補助Geometry不透明度72%と一致する。

構文639ファイル・全単体2,578件、通常ja/light・en/dark・test起動が成功。関連E2E207件（9file、3.6m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は拘束されたAnnotation dragと求解contextの結線を監査する。現在appはdrag用のGeometryDrag preparation・analysis.invalidate callbackを接続し、生成したdragのscope／追加variablesをSketchSolvingFeatureへ渡す。求解contextがこの追加scopeと自身のanalysis無効化を組み立てられるか、native factoryのbare call・初期化前guard・構築順を確認する。異なる機能を隣接しているだけでまとめず、構築439行とtest hooks152行が残ることを引き続き明記する。

### 編集の許容誤差と受理判定をSketchSolvingで対にして生成（2026-11-11）

開始基準developはbd51e907056392d871d274a21773276b04f1e285、作業branchはcodex/solve-acceptance-policy。開始週枠残量66%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchSolving.createEditingPolicyは、現在の編集受入れ許容誤差1e-4と、その値を使う既存createResultAcceptanceの実判定関数を一組の凍結recordとして返す。app.jsは許容誤差を定義せず、同じpolicyから得た値と関数を既存の求解・拘束・寸法・Block編集へ接続する。policyの所有先は既存src/solver/sketch_solving.jsとし、描画透明度や最小線長など別責務の設定を混ぜない。

判定関数の生成位置は従来のまま。既存createResultAcceptanceを同じnamespace receiver・一引数で一度だけ呼び、生成された実関数をそのまま共有し、生成時に結果を評価しない。Boolean(result)かつ有限のerrorNormが許容誤差以下というinclusive判定、result.successを条件にしない契約、元のgetter例外を維持する。既存raw createResultAcceptanceの明示した任意の許容誤差・undefined／nullも変更しない。求解アルゴリズム・反復条件・状態・復元・履歴・UI・保存形式v26は不変。新file／global／sessionを増やさない。

app.jsは1,217→1,216行（1行減）、非空白775→774行、root217→216文。束縛369、構築440行・bind37行・別名88行・委譲2行・test hooks152行は不変。root独自のpolicy値は2→1行となった。行数よりも許容誤差と判定関数の不一致を防ぐ所有関係を優先した単位であり、200〜500行の全体目標は未完了。

関連単体29件が成功。閾値ちょうど／直上、0・負値・NaN・Infinity・型違い・結果なし、successと残差が一致しない結果、getter例外を旧判定と比較した。native factoryのreceiver・引数・呼出回数・実関数参照・元例外、生成時の未評価、旧APIのundefined／nullの違いも検証した。ソースの逆変換では既存求解・受理判定本体は不変、ASTで新たな未束縛参照なし。

構文639ファイル・全単体2,575件、通常ja/light・en/dark・test起動が成功。関連E2E190件（8file、3.3m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

今回、描画透明度・最小線長は受理policyへ混ぜず維持した。引き続き構築440行と条件付きtest hooks152行が残る。次は描画の既定値と実描画ownerが保持する設定を照合し、テスト支援にもapp独自の値を重複注入せず実設定を共有できるか検討する。単なる定数の移動や巨大な別bootstrapを目標達成とは扱わない。

### Hatch・Stack・Frameの段階的な準備と公開をCanvasDisplayへ集約（2026-11-11）

開始基準developは74605420cb198553a14d3a5aa163f5dc10967dfd、作業branchはcodex/canvas-hatch-frame-assembly。開始週枠残量67%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasDisplay.prepareRenderingが返すprepareHatchFrameは、同じSceneのcreateHatchRenderingを呼んで実Hatch layerを返し、後段のprepareFrameで実DrawingStackを生成する。さらに完成したStackを使うFrame factoryと、同じprepareRenderingの描画用完成参照への公開を接続する。app.jsはHatch生成factoryとFrame公開factoryを別々に保持・中継せず、この描画準備の入口を使用する。

Hatch content／layerの生成、DrawingStackの準備、Frameの生成と完成後の公開は従来の別々の位置で行い、生成中にモデルや描画状態を照会しない。各native factoryは従来と同じbare call・引数で呼び、実layer／Stack／Frame bundleを複製しない。通常描画とPNG出力、Hatch previewとDrawingStackのpreview除外、現在scope・可視性・描画順・model identityは既存実装が所有する。生成失敗は前の完成Frameを保持し、未公開guardと実renderer.drawのmember receiver・無引数・戻り値・元例外を維持する。旧createHatchRendering／prepareFrame／createFrameなどのAPIと既存生成本体は変更せず、新file／global／全体contextを追加しない。UI・履歴・保存形式v26は不変。

app.jsは1,217→1,217行（変化なし）、非空白775行・root217文も不変。root束縛370→369。構築440行・bind37行・別名88行・委譲2行・test hooks152行は不変。行数削減とは扱わず、Hatch→Stack→Frame→公開の接続を既存描画ownerへ集めた単位とする。200〜500行の全体目標は未完了。

関連単体61件が成功。明示的な従来経路と既存prepared経路で、実Hatch preview・描画順paint・置換された現在図形の描画結果が一致した。新しい公開接続経路では同じnative layer／Stack／Frameの共有と描画portへの公開を確認した。native layer／Stack／Frame参照、三段階の生成順、bare receiverと引数数、Hatch／Stack／Frame／renderer選択での例外と前Frame保持、独立した準備の未公開guardも確認した。構文639ファイル・全単体2,573件、通常ja/light・en/dark・test起動が成功。ソースの逆変換では既存描画生成本体は不変、ASTで新たな未束縛参照なし。

関連E2E207件（9file、3.6m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。この単位では全E2E未実施。

次は、rootに残る描画ポリシー・拘束許容誤差などの判断と、単に機能を接続する処理を区別して再監査する。構築440行と条件付きtest hooks152行が残るため、委譲の移動だけで数百行へ到達するとは見積もらない。初期化順を維持できる機能単位を検討し、巨大な別bootstrapや全体contextへ移す案は採用しない。

### 選択解除の完成参照をSelection自身へ集約（2026-11-11）

開始基準developは12426b4027a8df65a64cc13e689e0938a5c65a8c、作業branchはcodex/selection-clearing-ownership。開始週枠残量67%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasSelectionFeature.createEditingWithOwnedClearingは、既存Selectionと後段で生成する選択解除actorへの安定したclearSelectionを所有する。CanvasInteractionFeature.createWithOwnedClearingは同じ関数をidentity選択と公開portへ共有する。app.jsは生成時に自分のclearSelectionを逆向きに渡さず、戻されたportを各機能へ接続する。後段presentationのhighlight／clearing／documentResetを従来の順で完成してから、実clearing参照を公開する。

生成前のReferenceError、成功したundefined／null actorのTypeErrorを区別し、生成失敗は前の完成参照を保持する。解除時に実actor.clearを読み、同じmember receiver・無引数で呼び、戻り値と元例外を透過する。Selection／Hover／拘束対象sessionやモデルを複製せず、解除は拘束対象のoperandsを空にするがcommand自体は取り消さない。旧create／createEditingと外部clearSelection callbackの契約・公開recordを維持する。既存src/application/canvas_selection_feature.jsとcanvas_interaction_feature.jsへ集約し、新しいfileやglobalを増やさない。UI・履歴・保存形式v26は不変。

app.jsは1,218→1,217行（1行減）、非空白776→775行。root218→217文・371→370束縛、委譲3→2行。構築440行・bind37行・別名88行・test hooks152行は不変。小さな行数削減より、Selection自身へのrootからの逆向き参照を解消したことを成果とする。200〜500行の全体目標は未完了。

関連単体54件が成功。旧経路と所有経路で実Selection・Hover・拘束対象への効果とinactive Sketch選択を比較した。生成前guard、後段DocumentReset生成までの未公開、constructor失敗時の前参照保持、独立性、undefined／null、member receiver・引数数・getter取得時機・戻り値・元例外を検証した。構文639ファイル・全単体2,571件が成功。通常ja/light・en/dark・test起動でエラーなし。ASTと逆変換による比較では宣言した集約以外の生成本体とnative選択解除kernelは不変、新たな未束縛参照なし。

関連E2E192件（9file、3.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。電源接続後の実行であり、電源が以前の性能失敗の原因だったとは断定しない。この単位では全E2E未実施。

### 共有regionsの完成参照と画像向け判定を既存CanvasHitInteractionへ集約（2026-11-11）

開始基準developはc764487cded1c42d420bdef7212ef5fa365e85a2、作業branchはcodex/canvas-region-query-publication（develop統合・Push後に削除）。開始週枠残量68%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasHitInteraction.prepareSceneWithAnnotationsForWorkspaceは、画像向けの安定したhitReferenceImageAtと、従来と同じScene生成を行うcreateSceneを返す。実createQueriesが全queryを完成し、返すrecordのregionsを選んだ後だけ内部完了recordを更新する。画像・Hover・Canvas press／contextは同じ実regionsを使い、画像用の別queryや判定規則を作らない。Operation sessionsのprepareSceneWithAnnotationsは実Read services／Interaction／Sessionsを共有して、このprepared recordをそのまま返す。

app.jsはregionHitQueryの保持と画像向けの委譲を持たない。準備は画像機能生成の直前、Sceneと実queryの生成は従来の位置で行う。完成前には同じregionHitQueryのReferenceErrorを返し、完成したundefined／null regionsはTypeErrorとして区別する。実regions.hitReferenceImageAtを操作時にmember・全引数で呼び、返値と元例外を透過する。生成失敗は前の完成参照を保持し、prepareごとの参照は独立する。旧Scene生成APIとSessionのcreateSceneWithAnnotationsは維持し、実Scene／query recordをcloneしない。画像の配列逆順・回転後のinclusive境界・可視性・activeOnlyと現在scope／mode／Pendingの照会、UI・履歴・保存形式v26は不変。既存application内のCanvasHitInteraction／CanvasInteractionFeatureへ集約し、新しいfileやglobalを加えない。

app.jsは1,218→1,218行（変化なし）、非空白776行・root218文・構文依存辺1,046も不変。root束縛372→371、委譲4→3行、構築439→440行。bind37行・別名88行・test hooks152行は不変。初期化時の準備が増えたため行数削減とは扱わず、完成参照と画像への中継を既存query ownerへ集めた単位とする。200〜500行の全体目標は未完了。

関連単体93件が成功。旧経路とprepared経路で注記queryの引数・policy・例外・model参照も比較し、実画像queryの重なり順・回転境界・可視性・activeOnly・scope置換、生成前guardを確認した。getterの操作時取得、同じ実regions receiver・全引数・返値と元例外、四段階のquery生成失敗時の前参照保持、再生成成功後の切替、独立性とundefined／nullのTypeErrorも照合した。Sessionの新prepareはscopeを読まず実ownerを共有し、元factory返値・receiver・一引数と元例外を保つ。browser比較では画像生成中／policy／regions／geometry生成中／query record完成直前の五つのReferenceError、完成後の同じ実regions receiver・四引数、native optionのkey順／function名／arity、旧APIの名前／arityと公開204項目が一致した。通常ja/light・en/dark・test起動も成功。宣言した集約以外の生成本体と、native hit algorithm／ReferenceImageFeature／Interaction sourceは不変、新たな未束縛参照なし。

構文639file・全単体2,569件と関連E2E160件（7file、2.3m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### 保存形式の定義とwriter設定の共有を保存ownerへ集約（2026-11-11）

開始基準developは328b53209d4cb31c5d5a020de3f3d4c1174a4de1、作業branchはcodex/document-format-policy（develop統合・Push後に削除）。開始週枠残量69%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

現行の保存形式番号26はDocumentSnapshot.CURRENT_VERSIONで定義する。DocumentWorkspaceのRead contextが返すcreatePersistenceForWorkspaceは、この既定値と明示optionから既存createPersistenceを呼び、同じnative保存componentsを返す。components.versionは対応するwriterへ渡した生成時の値をreadonlyで公開する。app.jsは保存形式番号を定義せず、投影のテスト支援にも生成済みcomponents.versionを渡す。

旧createPersistence／DocumentSnapshot.createWriter／codec APIのversion指定は変更せず、rawで未指定ならundefinedを維持する。Workspace用の新入口でも、明示したversionはundefined／nullを含め既定値より優先する。新入口の未指定時だけ現行26を採用する。writer／codec／loading／preparationをcloneせず、完成後の公開順、現在Document／Workspaceの読取り、元例外・参照同一性を維持する。保存JSONのfield・version・読込移行・UI・履歴は不変で、既存src/persistence/document_snapshot.jsとsrc/application/document_workspace.jsへ配置し、新しいglobalやfileを加えない。

app.jsは1,219→1,218行（1行減）、非空白777→776行。root219→218文・373→372束縛、構文依存辺1,048→1,046。policy values3→2行、構築439行・bind37行・別名88行・委譲4行・test hooks152行は不変。形式の知識を保存ownerへ移し、native writer設定との一致を保つ単位であり、200〜500行の全体目標は未完了。

関連単体44件が成功。実codec／writer／loaderで従来の明示26と新入口の既定26のJSON、Geometry／Constraintの参照を保つ読込、model非変更と生成中のscope無照会を比較した。明示undefined／null／27とraw未指定、writerへの実値・同じnative writer返却、readonly metadata、現行定義の不変とraw writerの明示0等も確認した。browser比較では生成前・writer生成中・components公開前の三つのReferenceError、同じ実writerとnative optionのkey順／function名／arity、通常reloadの26と明示25、保存時刻以外の三つの実JSONと公開204項目が一致した。ja/light・en/dark・test起動も成功。宣言した集約以外のroot／Workspaceと、raw Snapshot／writer・loader・投影支援本体のsourceは不変、新たな未束縛参照やapp.jsのglobal依存なし。保存仕様の冒頭だけ25と残っていた誤記を、同じ仕様の構造表・共通配置項目・互換性仕様と実装に一致する26へ訂正した。

構文639file・全単体2,566件と関連E2E198件（7file、2.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### Canvas入力の生成・gesture準備とPointer／Keyboard共有操作の接続を既存ownerへ集約（2026-11-11）

開始基準developは8ce2a2a3336789486b9e173e4c60aef37de7dfc0、作業branchはcodex/canvas-input-preparation（develop統合・Push後に削除）。開始週枠残量69%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasInteractionFeatureのOperation sessionsが返すprepareInputForEditingは、既存createEditingInputで実入力featureを生成した後にreadGestureOptionsをbare・無引数で一度読み、同じ実featureのpreparePointerForEditingへ渡す。返すのは元のprepared recordで、app.jsは中間canvasEditingInputを保持しない。生成失敗時に後段readerやBlank gestureを作らず、gestureの公開は既存preparePointerForEditingが担当する。

prepared recordのbindForWorkspaceは既存bindForEditingへ委譲し、Pointer binding→寸法入力bindの後だけreadKeyboardOwnersをbare・無引数で呼ぶ。既存KeyboardInput.createWorkspaceOptionsへメニュー／file／history等のownerと、Pointerに渡した同じSpline・Hatch・Block配置、準備時の同じSpline editingを渡す。app.jsはこの四つをKeyboardへ重複接続せず、KeyboardInputの設定生成も直接呼ばない。deleteSelectionを含む設定のkey順・native callback参照は維持する。

入力・gesture・binding・Keyboardのstateは既存ownerに残し、実actorやprepared recordをcloneしない。既存createEditingInput／preparePointerForEditing／createBinding／bindForEditing等のraw API、入力生成→Blank準備→公開→Pointer／寸法／Keyboard接続の順、元例外・途中登録・再生成失敗時の前bindingとgesture保持、現在scope・Selection・Pendingを入力時に読む契約を維持する。新しい全体context／state holder／flagやfileは加えず、既存src/application/canvas_interaction_feature.jsに配置する。UI・履歴・保存形式v26は不変。

app.jsは1,222→1,219行（3行減）、非空白779→777行。root220→219文・374→373束縛、構文依存辺1,053→1,048。構築440→439行、bind38→37行、別名・設定88行・委譲4行・test hooks152行は不変。中間featureの保持とKeyboardへの共有操作の再接続をrootから除いた単位であり、200〜500行の全体目標は未完了。

関連単体47件が成功。実input／Blank gestureによる旧手順と新prepareの比較で、七つの入力生成段階とreader／Blank生成の失敗順・元例外、遅延readerの無引数と生成失敗後の非実行、同じ実gestureと候補reset、生成失敗時の前gesture保持を確認した。既存の入力lifecycle比較へWorkspace経路を追加し、八段階の接続失敗、部分公開・scheduler target・再生成と共有actor参照を照合した。browser比較では生成からWindow接続まで14段階、14の実参照、bare／member receiver・引数数、五つのnative設定recordのkey順・function名／arityと公開204項目が一致した。ja/light・en/dark・test起動も成功。rootの中間featureは準備一箇所にしか使われず、Blank aliasの一参照も完成後にあることをlexical dependencyで照合した。宣言した集約以外のCanvasInteractionFeature／rootと、native command input／Canvas binding／Keyboard／Blank gesture sourceは不変、新たな未束縛参照なし。

構文639file・全単体2,564件と関連E2E153件（8file、2.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。性能を含むE2Eは他の検証終了後に実行し、矩形選択は183msで基準内だった。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### Canvas描画実体の完成参照と描画入口を既存CanvasDisplayへ集約（2026-11-11）

開始基準developは29623426fb586988f72b71dd032732285bbc2718、作業branchはcodex/canvas-frame-publication（develop統合・Push後に削除）。開始週枠残量70%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasDisplay.prepareRenderingは、安定したdrawCanvasとcreateFrameを返し、既存factoryが完成したFrame bundleのframeを一度選んで内部完了recordへ保持する。factoryはbare・全引数で呼び、返されたnative bundleをそのままapp.jsとCanvasテストへ共有する。app.jsはcanvasFrameRendererの別名と描画委譲を持たず、Frame生成と既存ownerへの接続だけを行う。

準備はdrawCanvasを最初に渡すpresentation.bindCanvasの直前、実Frameの生成は旧位置のままである。未生成時は従来のcanvasFrameRendererのReferenceErrorを保ち、成功したundefined／null rendererはTypeErrorとして区別する。描画ごとに実renderer.drawを読み、同じmember receiver・無引数で呼び、返値と元例外を透過する。factory／frame field取得の失敗は前の完成rendererを置き換えない。Frame／Viewport／Selection／描画modelは複製せず、通常／exportの描画順、surface／Frame rendererとCanvasDisplayの既存生成本体、UI・履歴・保存形式v26を維持する。新moduleは作らず既存src/application/canvas_display.jsへ集約する。

app.jsは1,223→1,222行（1行減）、非空白780→779行。root221→220文・374束縛は同数、構文依存辺1,054→1,053。別名・設定89→88行、構築439→440行、委譲5→4行、bind38行・test hooks152行は不変。行数削減より、完成した描画実体への参照と描画入口を既存表示ownerへ集めた単位であり、200〜500行の全体目標は未完了。

関連単体59件が成功。実Frame rendererで旧経路と新入口の通常描画／PNG出力／失敗後の復元を比較し、生成前guard、bare factoryの全引数、実bundle返却、field一度選択、member draw・無引数・返値・元例外と入力引数無視、生成失敗時の前renderer保持、独立性、undefined／nullのTypeErrorを確認した。browser比較で準備後／renderer生成中／bundle完成直前の三つのReferenceError、同じnative rendererと凍結bundle／readonly frame、生成一回、実drawのmember receiver・引数なし、function名／arityと公開204項目が一致した。ja/light・en/dark・test起動も成功。rootのdrawCanvas全二参照が新宣言後であることをlexical dependencyで確認し、宣言した集約以外のroot／CanvasDisplayとnative surface／export／Presentation sourceは不変、新たな未束縛参照なし。

初回の関連E2Eは矩形選択267ms（基準250ms未満）で停止し、9成功・1失敗・160未実施だった。他の検証との同時実行があったため、終了後に変更前／後／後／前の固定ABBA比較を行い、全四回が成功した。矩形選択は変更前234／198ms、変更後216／165msで、継続的な悪化は再現しなかった。同時実行だけが原因とは断定せず、初回log／receiptをinitial名で保存し、同じ関連170件を単独実行した。閾値・期待値・sourceは変えていない。

構文639file・全単体2,563件と単独再検証の関連E2E170件（6file、3.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。再検証時の矩形選択は199msで基準内だった。初回失敗を最終成功と混同せず、失敗・固定比較・再検証の各証跡を保持する。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### キーボードのメニュー判定とWorkspace設定を既存KeyboardInputへ集約（2026-11-11）

開始基準developはdec1e41754b8bc5bc497ca786fd68a68d7f8ff5e、作業branchはcodex/keyboard-workspace-routing（develop統合・Push後に削除）。開始週枠残量70%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

KeyboardInput.createWorkspaceOptionsは、既存Sketch navigationのcloseContext、Canvas menuのDOM参照とclose関数、file／historyの実操作からキーボード用menus／shortcutsを組み立てる。Canvas表示判定は入力時にhiddenを読み、null／undefined menuの短絡結果も従来どおり返す。copy／pasteは既存のnative clipboard優先を維持する。app.jsはUI判定やshortcut対応表を直接持たず、既存ownerとcommandを渡す。

設定生成は従来のreadKeyboardOptions callback内で行い、Pointer bindingと寸法入力のbindが終わる前には実行しない。生成中に操作状態やmenu.hiddenを照会せず、同じ実関数をmutableな設定recordへ渡す。既存createWorkspaceShortcutsを同じnamespace receiver・一引数で呼び、元例外を透過する。raw KeyboardInput.create／shortcuts、Canvas入力の接続・公開順、keydown controllerとlistener lifetimeは不変。UI・履歴・保存形式v26を変えず、既存src/application/keyboard_input.jsへ配置する。

app.jsは1,225→1,223行（2行減）、非空白782→780行。root221文・374束縛・構文依存辺1,054は不変で、bind区分40→38行。rootの依存数が減ったとは扱わず、キーボード固有のUI設定を所有者へ集約した単位とする。全体の200〜500行目標は未完了。

関連単体46件が成功。実KeyboardInput／keydown controllerで旧手動設定と新入口を比較し、Sketch menu→Canvas menu→pending取消の優先、入力時のhidden照会、保存／履歴操作、native clipboard、listener解除、hidden照会とshortcut生成の元例外、欠落menuの短絡値を確認した。browser比較ではPointer接続→寸法入力接続→shortcuts→keyboard生成→開始の順、11の実参照、namespace／member receiver・引数数、全設定key順・function名／arity、入力時の表示判定と公開204項目が一致した。ja/light・en/dark・test起動も成功。旧rootへ逆変換でき、追加した設定生成以外のKeyboardInput本体／shortcut生成、Canvas入力とkeydown controller sourceは不変、新たな未束縛参照なし。

構文639file・全単体2,560件と関連E2E125件（6file、2.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### 拘束操作の接続開始を既存ConstraintEditingへ集約（2026-11-11）

開始基準developは87ef156fef6c54b3cc9cb2c097a43729fb4b95b7、作業branchはcodex/constraint-controls-binding（develop統合・Push後に削除）。開始週枠残量70%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

ConstraintEditing.createControlsが返すbindForEditingは、既存createBindingをbare・無引数で呼び、返された実ConstraintControlsView bindingのbindをmember・無引数で呼ぶ。app.jsは固定選択commandの準備後・Canvas window接続前という従来の位置で開始だけを依頼する。操作command・UI listenerの生成と接続手順は既存ConstraintEditingに集約し、新しいファイルや全体contextを追加しない。

旧createBinding／viewとnative command／UIの実装は維持する。生成時にはlive scope・Selectionを照会せず、元の例外と部分listener登録、dispose／再接続、繰返し開始時の新binding生成を変えない。独自のstarted flag・rollbackを加えず、操作状態は既存session／Selection、listener状態は既存UI bindingが所有する。UI・履歴・保存形式v26とapplication／ui／commandsの配置は不変。

app.jsは1,226→1,225行（1行減）、非空白783→782行、root222→221文・375→374束縛、構文依存辺1,055→1,054。単独でbindにしか使わないconstraintControlBindingをrootから除いた。全体の200〜500行目標は未完了。

関連単体52件が成功。既存の実メニュー／固定／寸法／Selection操作を旧手動経路と新入口で比較し、接続解除と再接続、command／binding生成失敗と途中listener登録の元例外・残存状態、繰返し開始時の二つの実接続を確認した。browser比較で固定準備完了→接続生成→操作command→UI binding→実体完成→bind→window接続の順、同じ実commandの二操作、裸／member receiver・引数数、凍結実体と公開204項目が一致した。通常ja/light・en/dark・test起動も成功。宣言した集約を逆変換すると元のroot／ConstraintEditingと一致し、native command／UI sourceは不変、新たな未束縛参照なし。

構文639file・全単体2,558件と関連E2E169件（9file、14.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。過去の全体589件成功（f0a7954）とは区別し、今回は全E2E未実施。

### Toolbar Workspaceと作図接続の連続開始を既存Presentationへ集約（2026-11-11）

開始基準developはdefa78348f81cba9a91f0ac6eec348032dccb766、作業branchはcodex/workspace-drawing-startup（develop統合・Push後に削除）。開始週枠残量71%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

PresentationFeature.createToolbarのprepareWorkspaceが返すstartWithDrawingToolsは、同じWorkspace recordのstart、createDrawingBinding、返された実drawingToolBindingのbindをこの順にmember・無引数で呼ぶ。app.jsはcloseAppMenusを従来の位置で公開した後にこの入口を呼び、作図bindingの生成・保持・bindを直接持たない。内部で生成するbindingは元のToolbarView実体で、直後のDocument file controls接続も以前と同じ位置に残す。

旧start／createDrawingBindingはそのまま残し、旧startに暗黙の作図接続を追加しない。新入口はnative ownerの開始・生成・bindをそのまま調整し、独自のstarted flag・rollback・再試行を持たない。各段階の元例外、後続を実行しない境界と部分listener登録、手動の同じ三段階を繰り返したときの既存挙動、buttonのDOM receiver／event・typed instance引数・guardを維持する。完了したWorkspace recordをself参照して同じmember receiverを保ち、同じ実bindingへ接続する。UI・履歴・保存形式v26、既存Presentation／Toolbar／Menu／Flyoutのstate所有とapplication／ui配置を変えない。

app.jsは1,228→1,226行（2行減）、非空白785→783行、root224→222文・376→375束縛、構文依存辺1,057→1,055。構築115→114文／441→440行、bind14→13文／41→40行。委譲5行・test hooks152行は不変。rootのdrawingToolBindingはbind一箇所にしか使われておらず、既存owner内の開始処理へ移した。全体の200〜500行目標は未完了。

関連単体41件が成功。実Toolbar／Menu／Flyoutを使う既存比較へ新入口を追加し、全作図・編集buttonのreceiver／event・返値・guardと例外、10段階の生成／開始失敗・部分listener登録を比較した。繰返し開始でも旧手動三段階と同じnative start回数・新binding生成・listener数を照合し、旧startだけでは作図接続を生成しないことも維持した。browser比較ではWorkspace完了→開始→作図生成→実体完了→bind→File controlsという順、三member receiver・無引数、closeAppMenusの公開前ReferenceErrorと開始時公開済み、旧API／native optionの関数名・arity、実bindingとWorkspaceの凍結、公開204項目が一致。ja/light・en/dark・test起動も成功。宣言した開始集約を逆変換すると元のPresentation sourceと一致し、三つのnative UI actor sourceは不変、新たな未束縛参照なし。構文639file・全単体2,555件と関連E2E201件（11file、2.7m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る機能生成・接続とbind／startの境界を、状態owner・依存と公開時点から評価する。今回のWorkspace開始＋作図接続や既存Block／Document resetの公開を再実施しない。別ownerの入力接続をまとめるだけの汎用bootstrapや、新たなstarted flag・巨大contextを作らない。root変数の全参照を確認し、ただの薄いwrapperの量産やblank削除で数百行へ到達したことにせず、全体目標を維持する。

### 前回：Block表示更新の完成参照とvoidコールバックを既存ownerへ集約（2026-11-11）

開始基準developは1181e18ed11e022d968ba6c80202515860d124b8、作業branchはcodex/block-view-update-publication（develop統合・Push後に削除）。開始週枠残量74%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

BlockEditingFeature.prepareCommandsWithViewは安定したupdateBlockUIと、実Block featureを受け取るcreateForFeatureを返す。後者は既存feature.createCommandsWithViewを同じmember receiver・一引数で呼び、完成した実command recordのupdateView関数を一度選んで内部完了recordへ保持する。Block feature／definition／completion／command record／Viewは包み直さず、元の実体をそのまま返し共有する。app.jsは後段updateBlockView bindingとvoid委譲を持たず、Presentation／Block configuration／Instance editingの三箇所へ同じ安定関数を渡す。

公開前は元のupdateBlockViewのReferenceErrorを保ち、完成後のundefined／null updaterはTypeErrorとして未生成と区別する。updateBlockUIは保持した実関数をbare・無引数で呼び、返値を返さない従来のvoid契約と元例外を維持する。生成やfield取得の失敗は前updaterを保持し、prepareごとの参照は独立する。View生成前のprepareBlocks→render失敗、View生成・再生成と失敗時の前View保持は既存createCommandsWithViewが担当したままである。actorの生成位置、初期化前guard、live scope／Session／Documentの所有、操作・履歴・UI・保存形式v26、旧create／createForWorkspace／createCommandsWithView APIと既存application／ui配置を維持する。新しいmodelやlistener、全体contextを作らない。

app.jsは1,228→1,228行（変化なし）、非空白785行、root224文・376束縛、構文依存辺1,057のまま。委譲6→5行、準備呼出しの追加により構築114→115文／440→441行となる。bind41行・test hooks152行は不変。分類・総行数を削減成果として装わず、Blockの実updaterの保持と公開を同じownerへ寄せる単位である。全体の200〜500行目標は未完了。

関連単体34件が成功。既存の実Block session／command／View比較にprepared経路を追加し、最新Viewへの編集・取消・refresh、View再生成失敗、生成前guard、View前の準備とTypeError、void返値と元例外を確認した。新単体ではmember factory・一引数、実record返却、fieldの一度取得、bare無引数更新、生成／field取得失敗時の前updater保持、独立性、undefined／null updaterのTypeErrorを照合した。browser比較では三箇所での同じ関数、五時点のReferenceError、同じnative factory receiver・一引数、bare無引数更新と実View render receiver、五つの実参照と五fieldのreadonly、関数名／arity／prototype、native optionと公開204項目が一致。ja/light・en/dark・test起動も成功。元のBlock組立て本体と三つのnative actor sourceは不変、新たな未束縛参照なし。構文639file・全単体2,554件と関連E2E504件（40file、8.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る機能生成・接続とtest hooksを、状態owner・依存と公開時点から評価する。具体的にはworkspaceControls.start→createDrawingBinding→drawingToolBinding.bindの連続した開始段階を既存Presentation ownerへ集約できるか確認する。drawingToolBindingのlexical referenceはbindの一箇所だけだった。新しいstate flagを作らず、同じmember receiver・実binding・例外と部分listener登録、closeAppMenus公開後という順序を保てる場合に限って採用する。今回のBlock更新公開やDocument reset公開、既存Properties／Tree／Contextの接続は再実施しない。既存のView／command recordを包み直す統合や、作図command集合の監査で見送ったregistry化・後段同時生成を避ける。行数だけの薄いwrapperや巨大context、別の巨大bootstrap、blank削除で数百行の達成を装わず、全体目標を維持する。

### 前回：Document resetの完成参照と安定コールバックを既存ownerへ集約（2026-11-11）

開始基準developは360efc73fbd096f78baacdab03ab9a8d9c55580c、作業branchはcodex/document-reset-publication（develop統合・Push後に削除）。開始週枠残量75%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

DocumentEditingReset.prepareは、createForWorkspaceが成功した実reset actorだけを内部の完了recordへ保持し、安定したresetModelState関数を返す。app.jsはこの関数をDocument applicationと各TestDriverへ共有し、後段のdocumentEditingReset bindingを読む委譲を持たない。準備は旧委譲宣言位置で行い、22箇所への公開より前であることをlexical referenceで確認した。実actorの生成位置はCommand panel構築後・test hooks／expression highlight／Document起動前のまま。

生成前には従来と同じdocumentEditingResetのReferenceErrorを投げる。成功したundefined／nullと未生成を完了recordで区別し、生成後は元のTypeErrorを保つ。reset時だけ実actor.resetを読み、同じmember receiver・引数なしで呼び、返値・元例外を透過する。raw factoryは同じnamespace receiverと全引数で呼ぶ。生成失敗は前actorを保持し、prepareごとの参照は独立する。Document／Selection／ID／各commandの状態は既存ownerが保持し、reset処理順・部分失敗・二段階のcontent／defaults初期化、旧create／createForWorkspace API、UI・履歴・保存形式v26は不変。新しいmodelやlistenerは作らず、既存application配置を使う。

app.jsは1,228→1,228行（変化なし）、非空白785行、root224文・376束縛、構文依存辺1,057のまま。rootの一行委譲は7→6行。AST分類は後段const生成から早期prepare生成＋後段callへ変わり、構築446→440行・otherCalls23→30行となるが、実際の行数削減ではない。bind41行・test hooks152行は不変。全体の200〜500行目標は未完了。

関連単体9件が成功。既存の実Document／Workspace／Selection／IDと各resetの比較へprepared経路を追加し、全副作用の失敗境界・最後のImage reset・二段階初期化・繰返し・Block scopeの保持を確認した。新たに生成前guard、生成失敗後の前actor保持、遅延method取得・member receiver・無引数・返値／例外・入力引数の無視、独立性、undefined／null／methodなしのTypeErrorを照合した。browser比較では公開→実生成→生成完了→起動reset、三時点の同じReferenceError、22箇所での同じコールバック、native factoryのnamespace receiver・一引数とresetの実actor receiver・無引数、関数名／arity／prototype、native optionと公開204項目が一致。ja/light・en/dark・test起動も成功。元のreset組立て本体と三つの状態owner sourceは不変、新たな未束縛参照なし。構文639file・全単体2,552件と関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る機能生成・接続とtest hooksを、状態owner・依存と公開時点から評価する。構築分類の6行減を総行数減少や責務の大量分離と誤解しない。今回のDocument reset公開や既存Properties／Tree／Contextの接続を再実施しない。作図command集合の監査で見送ったregistry化・後段同時生成、巨大context・別の巨大bootstrap・薄いwrapperの量産を避け、数百行の全体目標を維持する。

### 前回：Properties表示入力を既存ownerから遅延選択（2026-11-11）

開始基準developは511788a67c5800dec93778198ad5e9be9e5d677b、作業branchはcodex/properties-view-owner-inputs（develop統合・Push後に削除）。開始週枠残量76%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

PropertiesDisplay.createEditingWithViewForPresentationは、編集機能とAppearance UIの生成後にreadViewOwnersをbare・引数なしで一度呼び、実Block layoutのsnappedBlockRotation、Authoring feedbackのhatchRegionErrorText／geometryInstanceTypeLabel、Parameter editorのinstallExpressionInputHighlightsを選ぶ。同じ関数と残る明示入力を従来のcreateViewForWorkspaceへ渡し、生成時の表示値・scope・Selectionをsnapshot化しない。app.jsはlayout／feedback／parameterEditorを渡し、表示用四関数の選択を持たない。通常の数式highlight開始にも使う既存aliasは残し、起動時のbare呼出しを変えない。

prepareの新入口と旧createEditingWithViewForWorkspaceは同じpublish処理を使い、実editing／Appearance UI／Viewの完成後に、生成元Selectionとともに既存completed bindingへ公開する。編集生成→入力reader→View生成→公開の順と、各段階の例外・部分状態、失敗時の以前のView／外観編集の保持を維持する。新しいstateや別のcontrollerは作らず、旧APIのreceiver・引数（追加引数を含む）・返値も維持する。通常のPropertyEditing／Appearance UI／Controller／View本体、live操作対象と複数scope、UI・履歴・保存形式v26と既存application／editing／ui配置を変えない。

app.jsは1,229→1,228行（1行減）、非空白786→785行。root224文・376束縛、構文依存辺1,057は不変。構築447→446行、別名・設定89行・bind41行・委譲7行・test hooks152行は不変。行数・依存辺の大幅削減を装わず、表示入力の選択と完成時公開をPropertiesの責務へ揃える単位である。全体の200〜500行目標は未完了。

関連単体25件が成功。既存の実Properties／Selection／操作比較に新入口を加え、現在scopeと選択／表示operationの区別、外観・lock・guard付き操作、七つの生成段階とreaderの失敗、owner field取得失敗とView生成失敗後の旧View保持を照合した。browser比較では七constructorとreaderの順、bare・引数なし・一度のreader、公開前appearanceEditingのReferenceError、四fieldのreadonlyと六つの実参照、native option key順・function名／arityと公開204項目が一致。ja/light・en/dark・test起動も成功。宣言した変更を逆変換すると旧Properties組立てsourceと一致し、四つのnative UI／編集owner sourceは不変、新たな未束縛参照なし。構文639file・全単体2,550件と関連E2E218件（8file、3.5m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る通常機能の構築446行とtest hooks152行を、状態owner・依存と生成／公開時点から評価する。今回のProperties四関数の遅延選択・完成時公開や、既存のTree／Context／Clipboard接続は再実施しない。直前の作図command集合の監査で見送ったregistry化・後段同時生成を繰り返さず、巨大contextや薄いwrapperの量産、blank削除によって数百行の目標達成を装わない。

### 前回：作図コマンド集合の境界再監査（2026-11-11）

基準developは94b065322e57db90b8d5cbbf71ce6649c405fcd1、記録branchはcodex/drawing-command-boundary-audit（develop統合・Push後に削除）。開始週枠残量77%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

基準はdevelop 94b065322e57db90b8d5cbbf71ce6649c405fcd1、app.jsのGit blobはe1649b02cc3839cfa8c3a40a973d52c5b3adabf2。現物のBabel lexical bindingとObjectExpressionを照合した。app.jsは1,229行／非空白786行、root224文・376束縛、構築114文／447非空白行、条件付きtest hooks152行。この監査では製品・テストを変更せず、app.jsは1,229→1,229行（変化なし）。実装の分離単位として数えない。

Canvas入力のdrawingCommandsはcenterline／circleCenterCross／fillet／trim／offsetの5項目、Toolbarのdrawingはcenterline／circleCenterCross／projection／instances／fillet／blockCreation／offset／spline／hatchの9項目。共通はcenterline／circleCenterCross／fillet／offsetの4項目であり、同じ集合の二重構築ではない。生のactor参照を渡し、各消費側が既存click／start等を選ぶ現在の契約を確認した。

詳細な利用表・三案の比較・却下理由は[境界監査](bootstrap-boundary-audit.md)の先頭を参照する。製品とテストの差分がなく、app blob不変とAST計数・集合の共通4項目を確認した。今回はテストを再実行しておらず、直前の構文639file／全単体2,549件／関連E2E218件成功（94b0653）を新しい実行結果とは扱わない。正式仕様の変更はない。

次はPropertiesDisplay.createEditingWithViewForWorkspaceのediting生成→readViewOptions→view生成→成功時公開の境界を現物で確認する。表示callbackに残るfeedback／layout／parameter editor由来のfield選択と、操作owner・DOM型入力、既に捕捉したownerの重複を区別する。callbackを早期評価せず、旧viewを保持する失敗境界を維持する。新しいwrapperやcontextの追加は未決定で、実質的な依存整理の利益がない場合は採用しない。今回見送った単純なcommand集合化・registry化・後段同時生成を再提案だけで繰り返さず、全体の200〜500行目標を縮小しない。

### 前回：Sketch Treeの表示依存選択を既存Sketch機能へ集約（2026-11-11）

開始基準developは09708b9e5bd5cdce0f0276b5d86a78ce5a6df40a、作業branchはcodex/sketch-tree-presentation-owners（develop統合・Push後に削除）。開始週枠残量77%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchEditingFeature.createForInteractionが返すcreateTreeForPresentationは、既存Properties Selection・Constraint analysis／redundancy／reference state・Sketch Projection・Toolbar icons・Authoring feedback・Fixed-state queryから、Tree用objectOptionsの10項目を選ぶ。app.jsは実ownerを渡し、isHidden／投影照会／アイコン／ラベル／固定照会のfield選択とテスト専用ではないvisibility別名を持たない。個々のmodel／constraint／表示値は読まず、同じ実関数・recordを既存createTreeForEditingへ渡す。

prepareNavigation経由でも新入口の成功した実Treeだけを既存contextへ公開する。field選択やTree生成の失敗は以前のController／Menuを保持し、完成前のものを公開しない。旧createTreeForEditing／createTree、実Tree／Objects／View本体、別々のDocument・bound view・dimension scope、live Selection／Hover／Block state、元例外・receiver／引数、生成→公開→明示startの段階、UI・履歴・保存形式v26を維持する。新たなview state・cache・listenerや全体contextを作らず、既存application／ui配置を使う。

app.jsは1,231→1,229行（2行減）、非空白788→786行、root225→224文・377→376束縛、構文依存辺1,058→1,057。構築448→447行、別名・設定90→89行。bind41行・委譲7行・条件付きtest hooks152行は不変。表示10項目の組立てがSketch側へ移り、appに新しいまとめ用contextは追加しない。全体の200〜500行目標は未完了。

関連単体26件が成功。既存の実Tree／Geometry／Selection／Hover比較に新入口を加え、live scopeの区別、可視性・lock・moveの実操作と一履歴、field選択失敗とTree生成失敗後の旧Controller保持・次の成功時の切替を確認した。browser比較では10項目の実参照、七つのreadonly field、Tree生成→完了→Menu開始、同じ実View／Menu receiver・引数なし、sketchTreeView生成前ReferenceError、native option key順・function名／arityと公開204項目が一致。ja/light・en/dark・test起動も成功。旧Sketch関数本体と三つのnative Tree owner sourceは不変、新たな未束縛参照なし。構文639file・全単体2,549件と関連E2E218件（9file、4.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は通常機能の構築447行と条件付きtest hooks152行を、状態owner・依存・生成時点から再評価する。具体的な次候補はBasicDrawingTools由来のコマンドをCanvas入力・Toolbar等へ繰り返し再梱包している箇所である。同じ実actorを共有する既存ownerの契約へ揃えられるか確認し、初期化前guardを失う早期評価や全体context化を避ける。今回のTree表示10項目やContext取消／start、Clipboard等の既存接続を再分離しない。readonlyの関数を別のaliasへ移すだけの単位を量産せず、共有関数の通常用途とtest用途を区別する。既存の途中公開を消す一括factory、巨大contextや別の巨大bootstrap、blank削除で数百行の達成を装わない。

### 前回：Canvas Contextの取消準備と操作公開・開始を既存ownerへ集約（2026-11-11）

開始基準developは4fb50e1cf8b31bb94c251f330f6689a83c275a47、作業branchはcodex/context-interaction-lifecycle（develop統合・Push後に削除）。開始週枠残量78%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

CanvasContextInteraction.createMenuForWorkspaceのSceneはprepareInteractionを持つ。既存operationSessions.createCommandCancellationを同じ段階で呼び、Context専用の取消機能をclosureへ保持してstartInteractionを返す。取消は同じCanvasCommandCancellationが担当し、Context側でmodeやpending、drawing stateを複製しない。Block placementのreadonly restorePropertiesPanelとPresentationの同じupdateUIを選び、app.jsはその関数別名と取消recordを保持しない。

startInteractionは既存createInteractionの成功後に同じ実Controller.startをmember・引数なしで呼び、実操作recordを返す。取消準備→外部の描画順操作生成→操作生成・成功時公開→listener開始の順を維持する。取消生成失敗では後続を始めず、操作生成失敗では以前の公開操作を保持し、listener登録失敗では新操作と既存の部分登録を残す。独自のstarted flagやrollbackを追加せず、native Controllerの重複開始・disposeを利用する。旧createInteraction／Scene API、通常取消・Keyboardの別ポリシー、例外、receiver／引数、live Selection／scope／pointer、UI・保存形式v26は不変。既存src/application／commands／uiの配置で責務が一致し、新しいbootstrapやフォルダは作らない。

app.jsは1,233→1,231行（2行減）、非空白790→788行、root226→225文・378→377束縛、構文依存辺1,062→1,058。別名・設定91→90行。構築448行・bind41行・委譲7行・test hooks152行は不変。呼出し名がstartへ変わったためASTのotherCallsは35→23行、startupCallsは5→16行へ分類が移るが、実際の削減は2行である。全体の200〜500行目標は未完了。

関連単体23件が成功。実Menu／Context Actions／Cancellationを使い、旧接続との操作順、取消全段階、操作の成功時公開、生成失敗と部分listener登録失敗、重複startとdisposeを照合した。browser比較では取消→描画順→Interaction→Actions→公開→startの六段階、六つの実参照とrestore fieldのreadonly、同じController receiver・引数なし・公開済み操作、closeAppMenus生成前ReferenceError、native option key順・function名／arityと公開204項目が一致。ja/light・en/dark・test起動も成功。既存Context関数本体と五つのnative owner sourceは不変、新たな未束縛参照なし。構文639file・全単体2,548件と関連E2E193件（8file、3.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る通常機能の構築・接続を、共有ownerと生成・公開段階から再評価する。今回のContext取消・startや、Clipboard／寸法等のテスト接続を再実施しない。Sketch Treeの表示依存も候補だが、関数別名を渡し直すだけの細分化を目的にせず、責務と依存が実際に整理できる場合に限る。巨大contextや別の巨大bootstrapを作らず、未到達の行数をblank削除で埋めない。

### 前回：Clipboardを使うテスト支援の入力を実ownerから共有（2026-11-11）

開始基準developはc22ab5022d0949e6746efd4c2dba75d25c271c78、作業branchはcodex/clipboard-test-owner-inputs（develop統合・Push後に削除）。開始週枠残量78%。mainはc2edef1を維持し、停止時に最新全体検証後、最後に反映する。

SketchProjectionTestDriverとSplineTestDriverのcreateBrowserSupportForWorkspaceが、既存ClipboardFeatureから同じsessionを選び、Splineでは同じcopyableSelectionPayload関数も選んで既存createForWorkspaceへ渡す。app.jsは実ClipboardFeatureを共有し、テスト専用の二別名を持たない。コピー・貼付けの既存callback、選択した関数の参照・receiver・引数と順、現在Workspaceとbound editing scopeの区別、例外と途中状態を維持する。session.payloadは操作時に読む既存getterのままで、payload・貼付け回数の複製や新たな状態ownerを作らない。通常ClipboardFeature／ClipboardSession、旧driver本体・旧API、生成・公開・bind／start順、UI・保存形式v26とclassic script読込順は不変。既存src/testingとsrc/application／editingの配置を使い、新規フォルダは不要と判断した。

app.jsは1,234→1,233行（1行減）、非空白791→790行、root227→226文・380→378束縛、構文依存辺1,064→1,062。別名・設定92→91行。構築448行・bind41行・委譲7行・条件付きtest hooks152行は不変。全体の200〜500行目標は未完了。

関連単体9件が成功。既存の実Geometry／Selectionと操作・生成失敗比較を新経路へ拡張し、native ClipboardSessionの差替え・貼付け計数・失敗copy時の保持・clearを追加検証した。browser前後比較で二支援の生成順、五つの実参照、二fieldのreadonly、同じlive session／payload getter、option key順・function名／arity、公開204項目が一致。ja/light・en/dark・test起動も成功。旧driver本体と通常Clipboard ownerは不変、新たな未束縛参照なし。構文639file・全単体2,546件と関連E2E504件（40file、9.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は通常機能の構築・接続448行を中心に、既存ownerの完成・公開時点と依存を再評価する。テスト専用の別名数を残タスク数と見なさず、今回の二Clipboard接続や既存の寸法・Properties・Block・Canvas支援を再分離しない。巨大context、別の巨大bootstrap、blank削除や薄いdelegateの量産で目標達成としない。

### 前回：寸法テストの保存・外観入力を実ownerから共有（2026-11-11）

開始基準developは7837bd6eafc4f4733aa3d299cea95cef765620c8、作業branchはcodex/dimension-test-persistence-inputs（develop統合・Push後に削除）。開始週枠残量79%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

DimensionTestDriver.createBrowserSupportFromOwners（src/testing/dimension_test_driver.js）が、実Geometry read servicesからGeometry外観と寸法外観を別々に選び、実Persistence componentsのdimensions.serializeを既存createBrowserSupportForWorkspaceへ接続する。Geometry外観はfixtureの可視性照会へ、寸法外観は第三引数として表示支援へ渡す。固定Documentを返すreaderと、操作時に読むWorkspace.currentを混同せず、従来のfixture→interaction→displayの順・実recordを保つ。旧三引数APIはそのまま残す。

GeometryDragTestDriver.createForWorkspaceが返すcreateResponsiveFromPersistence（src/testing/geometry_drag_test_driver.js）は、同じPersistence componentsのensureDimensionDefaultsを選び、既存createResponsiveForEditingへ渡す。型constructorの捕捉、実Geometry参照とreset→寸法補完→求解→log→fit→draw→履歴→serialize、例外と途中状態、既存execution三入口と旧responsive APIを維持する。補完関数は既存readEditingScopeを呼ぶ同じ関数で、現在Workspaceへの独断の置換や新しい補完処理は作らない。

app.jsは既存createPersistenceの返す同じ凍結recordをpersistenceComponentsとして保持し、通常Application用のcreateDocumentApplicationは同じ実関数のbare呼出し用別名に残す。serializeDimension／ensureDimensionDefaults／dimensionAppearanceのテスト専用別名を持たず、各TestDriverは必要なreadonly fieldのみを選ぶ。実recordは既にDocumentWorkspace側でも保持しており、model・writer・codec・loadingのコピーや新しいstateは作らない。Application生成前guard、生成・公開・bind／start段階、function参照・key順・receiver／引数と元例外、UI・保存形式v26、既存application／persistence／testing配置と読込順を維持する。

app.jsは1,234→1,234行（変化なし）、非空白791行のまま。root226→227文・382→380束縛、構文依存辺1,063→1,064。実Persistence recordと、通常Applicationの既存bindingを別々に保持するため一文・一辺が増える一方、三つのテスト専用別名を除いて実record一つへ置き換える。構築449→448非空白行、別名・設定91→92行、bind41行・委譲7行・test hooks152行は不変。test専用のroot bindingは15→12個だが、残タスク数ではない。行数・辺数の減少を装わず、全体の200〜500行目標は未完了。

関連単体24件・全単体2,545件・構文639fileが成功。既存の寸法比較とresponsive比較へowner入力経路を追加し、固定Documentと現在Workspaceの分離、実Geometry／Selection／投影参照、表示依存と型constructorの生成失敗、実サンプルのreset→補完→求解→表示→履歴順と途中状態を照合した。browser比較ではPersistence→Application→Dimension→responsiveの生成順、Application factoryの生成前ReferenceErrorとbare一引数呼出し、七つの実参照と六fieldのreadonly、別々のGeometry／寸法外観、同じ実支援result、optionのkey順・function名／arityと公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。旧二driver本体とPersistence生成ownerは不変で、新しい未束縛参照もない。

関連E2E504件（40file、9.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る生成・接続を、既存ownerと公開時点から評価する。今回のPersistence record／寸法外観／responsive補完、Properties／Block／Canvasテスト支援、Document起動／Canvas入力ライフサイクルを再実施しない。テスト専用という理由だけで共有historyやcommandを機械的に動かさず、巨大contextや別の巨大bootstrap、単純な別名移動・blank削除で数百行へ到達したことにしない。



### 前回：Propertiesテストの関数選択を実ownerから組み立てる（2026-11-11）

開始基準developは98837c7d28e20e80614bf326e4058b8ef1bb53ca、作業branchはcodex/properties-test-owner-inputs（develop統合・Push後に削除）。開始週枠残量80%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

PropertiesTestDriver.createBrowserSupportForWorkspace（src/testing/properties_test_driver.js）が、実Properties Selection／Drawing fit／Constraint insertion／Fixed-state queryから、selectedDisplayTarget／fitAllGeometryToViewport／push／assignSketch／findLineFixedConstraintを選び、既存createBrowserSupportへ接続する。app.jsは実ownerを渡し、テスト専用のselectedPropertiesTarget別名と五関数の対応選択を持たない。通常UIの選択可視性関数は従来どおり残す。

五fieldは実ownerのreadonly data propertyで、同じ実関数をwrap・bind・実行せず、従来のkey順で渡す。選択対象値、scope、Geometry、hover、外観、倍率、履歴や設定をsnapshot化せず、既存支援が操作時に読む。十一支援は従来の生成順と完了時の凍結recordを維持し、途中失敗では未完成recordやBrowser APIを公開しない。旧createBrowserSupport／createBrowserFactoriesと個別fixture、元例外・途中状態、Geometry／Selection同一性、描画・取消・履歴・保存形式v26、通常機能のstate所有と生成・公開・bind／start、既存testing配置と読込順を変えない。Geometry外観と寸法外観の別ownerも混同しない。新しいmodel・cache・listenerや全体contextは追加しない。

app.jsは1,235→1,234行（1行減）、非空白792→791行、root226文のまま・383→382束縛、構文依存辺1,063のまま。別名・設定92→91行。構築114文／449行・bind41行・委譲7行・test hooks152行は不変。test hooks内だけから使うroot bindingは16→15個だが、これは残タスク数を意味しない。行数の小さな変化を全体目標への到達とは扱わず、200〜500行の目標は未完了。

関連単体8件・全単体2,545件・構文639fileが成功。既存の比較・生成失敗テストにowner入力経路を追加し、生成時のmodel／scope／DOM／履歴無照会、支援の独立性と完成前の失敗、現在Workspace／Selection／hover／style／theme／履歴の観測、複数選択fixtureと外観編集の元例外・途中状態を照合した。browser比較では十一支援の生成順、五つの実関数参照と五fieldのreadonly、同じ実支援result、optionのkey順・function名／arityと公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。旧driver本体は不変で、新しい未束縛参照もない。

関連E2E504件（40file、8.4m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残るテスト専用の入力選択と通常機能の生成・接続を、既存ownerと公開時点から評価する。寸法外観はGeometry外観とは別のownerであり、現在のDimensionTestDriver第三引数とWorkspace／固定Documentの読取りを維持してから判断する。今回のProperties入力、Block／Canvasブラウザ支援や起動・入力ライフサイクルを再実施しない。巨大contextや別の巨大bootstrap、単純な別名移動やblank削除で数百行へ到達したことにしない。



### 前回：Blockの寸法ケースと公開recordの組立てを既存TestDriverへ集約（2026-11-11）

開始基準developはddb9c0683a2c4678e7de2a04fadf1627f20170ff、作業branchはcodex/block-browser-support（develop統合・Push後に削除）。開始週枠残量81%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

BlockTestDriver.createBrowserSupportForWorkspace（src/testing/block_test_driver.js）が、既存createForWorkspaceで実支援を生成した後、同じ支援のcreateDimensionCasesを呼び、従来BrowserTestApiが受け取るblockTestSupport／blockTestActionsの二fieldを持つ凍結recordを返す。app.jsは実Dimension placement／Read-only dimension／Geometry readのownerを渡し、寸法ケース用四関数の選択と二支援の再梱包を持たない。テスト専用のblockCatalog別名も除く。

実defaultDimensionForTarget／forPlacement／add／blockDefinitionByIdを、従来の四key順・同じ参照で選ぶ。選択対象とcatalogは実ownerのreadonly data propertyで、生成時のscope読取りやsnapshotを追加しない。createDimensionCasesのmember receiverは同じ実支援で、返す二つの支援も同じnative recordのまま。支援→寸法ケース→後続Dimension TestDriver→Browser API公開の順、未完成時に公開しない境界、操作時のcurrent scope・Geometry／投影参照、元例外と途中状態、採番・求解・履歴・UI・保存形式v26を維持する。生のcreateForWorkspace／createBrowserSupport／createDimensionCasesと個別fixture、通常機能のstate所有と生成・bind／start、既存testing配置・読込順を変えない。Completion commandは三つのTestDriverで使うため今回の別名除去対象とせず、全体contextや新たなmodel・cache・listenerは追加しない。

app.jsは1,238→1,235行（3行減）、非空白795→792行、root226文のまま・384→383束縛、構文依存辺1,063のまま。test hooks155→152行。別名・設定92行、構築114文／449行・bind41行・委譲7行は不変。test hooks内だけから使うroot bindingは17→16個だが、これは残タスク数を意味しない。全体の200〜500行目標は未完了。

関連単体11件・全単体2,545件・構文639fileが成功。既存三比較テストへbrowser組立て経路を加え、生成時のscope無照会と二支援の凍結record、実Geometry／投影参照・scope／solver／hoverの観測、寸法作成と配置の引数、取消／求解／読込の元例外・途中状態を確認した。browser比較では支援→寸法ケースの生成順、実参照六項目、五fieldのreadonly、同じ実支援をreceiverにしたケース生成、既存支援／actionとoptionのkey順・function名／arity、公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。旧driver本体は不変で、新しい未束縛参照もない。

関連E2E504件（40file、7.8m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残るテスト専用の入力選択と、通常機能の生成・接続を既存ownerの完成境界から評価する。今回のBlock支援、前回のCanvasテスト支援、Document起動／Canvas入力ライフサイクルを再実施しない。test専用という理由だけで可変readerや共有commandを機械的に置換せず、公開時点・guard・現在scopeを維持する。巨大context、別の巨大bootstrap、単純な別名移動やblank削除で数百行へ到達したことにしない。



### 前回：Canvasテスト専用の関数選択を実ownerから組み立てる（2026-11-11）

開始基準developはeb17cf523214ea102de0c6f8848b96d4f718a48a、作業branchはcodex/canvas-test-owner-inputs（develop統合・Push後に削除）。開始週枠残量81%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

CanvasTestDriver.createBrowserSupportForWorkspace（src/testing/canvas_test_driver.js）は、実Block editing／placement、注記renderer、Frame bundle、Scene queriesからCanvasテスト支援の関数を選び、既存createBrowserSupportForSceneへ渡す。Sketch定数、型、Spline評価も同じ既存namespaceから選ぶ。app.jsはテスト専用のROOT_SKETCH_ID／DEFAULT_SKETCH_ID／blockDefinitionEditing／drawAnnotationLeader／hitArcEndpoint／hitSpline／drawSelectionRect別名を持たない。通常機能のstateや操作をtestingへ移さず、旧createBrowserSupportForScene／createForScene／個別fixtureは維持する。

Frameは既存createCanvasFrameが返す同じ凍結bundleを保持し、通常のcanvasFrameRendererは同じframe fieldから取得する。描画時には従来の同名bindingを読み、生成前のReferenceErrorも変えない。実関数をwrap・bind・実行せず、従来のblocks三fieldとhits七fieldを同じkey順・参照で接続する。必要fieldは実ownerのreadonly data propertyで、テスト生成時の選択でも同じ値になる。scope／倍率／Selection／hover／pending／Documentは既存支援が操作時に読む。生成・公開・bind／start段階、通常起動でtest支援を生成しない条件、公開204項目、描画・履歴・取消・保存形式v26と既存testing／application／rendering配置・読込順を保つ。全体contextや追加のmodel・cache・listenerは作らない。

app.jsは1,241→1,238行（3行減）、非空白798→795行、root227→226文・390→384束縛、構文依存辺1,065→1,063。テスト専用の七別名を除き、実Frame bundle一つの保持を加えたためroot束縛は差引六つ減る。別名・設定93→92行、test hooks157→155行。構築114文／449行、bind41行・委譲7行は不変。全体の200〜500行目標は未完了。

関連単体21件・全単体2,545件・構文639fileが成功。既存の二つのScene比較テストへowner入力経路を加え、生成時のscope無照会、同じ描画支援・現在scope／pending／Selection／表示状態の観測、実profiler／PointerMoveSchedulerの計測とflush／生成失敗の同一性を確認した。新しい期待値や性能基準には変更していない。browser比較では実参照16項目、14fieldのreadonly、同じ実Frameと支援result、旧frame bindingの生成前ReferenceError、option／blocks／hitsのkey順・function名／arityと公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。旧driver本体とCanvasDisplay／CanvasSurface sourceは不変で、新しい未束縛参照もない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

再監査でtest hooks内だけから参照されるroot bindingは24→17個。これは残作業17単位という意味ではない。次は残る照会・fixture・操作の入力選択を、既存TestDriverの責務と実ownerから判断する。Canvas WorkspaceとSceneの一括生成は途中aliasの公開時点を変えるため採用しない。今回のCanvasテスト接続、Document起動、Canvas入力ライフサイクル等を再実施せず、巨大contextや単純な移動に置き換えない。



### 前回：空Documentの保存基準と起動時読込の開始を既存File Featureへ集約（2026-11-11）

開始基準developはc6c104a603e6765b3b4c0e1e00e1c03faa74efda、作業branchはcodex/document-startup-lifecycle（develop統合・Push後に削除）。開始週枠残量82%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

DocumentFileFeature.prepareが返すcreateForWorkspace（src/application/document_file.js）は、startForEmptyDocumentを公開する。app.jsのtest hooks公開・式入力装飾後の同じ段階から、既存resetModelStateとinitializePresentationだけを明示portとして渡す。入口はリセット→表示初期化（従来の新規Documentメッセージ）→実履歴のresetDocument("起動")→実markCheckpoint("new")→同じ完成Feature.start()の順で実行する。空Documentの保存基準を作ってから起動時のリンク読込を始め、別のbootstrapや全体contextは作らない。

reset／表示初期化／履歴／checkpointは従来のbare呼出しと零／一引数を保つ。startは同じ外側の凍結完成Featureをmember receiverとして零引数で呼ぶ。履歴のresetDocumentは実controllerのreadonly data propertyで、同じ実関数を選び、checkpointのdefault serializeも既存処理に残す。起動例外はそのまま伝え、すでに終えたreset／履歴／checkpointやlistener開始状態を巻き戻さない。新入口は初期化全体の実行済みflagを追加せず、native startのlistener重複防止・dispose後の再起動、voidの起動時非同期読込を維持する。生のcreate／start／markCheckpoint／保存読込、Document／History／File sessionの状態所有、UI・保存形式v26、既存application／persistence／UI配置と読込順は不変。

app.jsは1,245→1,241行（4行減）、非空白802→798行、root231→227文・391→390束縛、構文依存辺1,067→1,065。その他call38→35行、起動6→5行。構築114文／449行・bind41行・別名設定93行・委譲7行・test hooks157行は不変。全体の200〜500行目標は未完了。

関連単体18件・全単体2,545件・構文639fileが成功。追加三単体は実DocumentFileFeature／History snapshot／File session／Status／Command／browser EventTargetを用いる旧手順比較で、初期化と起動時読込の順、dirty判定とbeforeunload、六段階の同期例外・途中状態、重複start時の明示初期化とlistener非重複、dispose後の再起動を確認した。browser比較では実reset→表示初期化→履歴→checkpoint→Feature.start→startup openの順、bare／member receiverと引数数、履歴関数のreadonly、初期保存状態・タイトル・履歴snapshotと公開204項目が一致した。保存データも実行時刻savedAtだけを除いて一致した。通常ja/light・en/darkとtest起動も成功。既存ownerの宣言した変更を逆変換すると旧sourceと一致し、四つのnative actor sourceは不変で、新しい未束縛参照もない。

関連E2E147件（unified-ui／file-safety／document-bookmarks／application-menus／phase0-characterization／dxf-importの6file、2.2m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次は残る生成・接続449非空白行とbind41行を、公開時点とownerの依存から引き続き評価する。今回のDocument起動、前回のCanvas入力接続と完成実体保持、ReferenceImage／Parameterテスト組立ては再実施しない。起動やcallbackを一つの巨大contextへまとめず、200〜500行へ到達したとは扱わない。



### 前回：Canvas入力の実体保持と接続ライフサイクルを生成ownerへ集約（2026-11-11）

開始基準developは1b273fd056c69f9309066f0dc544fb715eaf43d6、作業branchはcodex/canvas-input-lifecycle（develop統合・Push後に削除）。開始週枠残量82%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

CanvasInteractionFeature（src/application/canvas_interaction_feature.js）のoperation sessionsが、既存preparePointerForEditing.createBindingで成功して返された実CanvasInputBindingをprivateに保持する。新しいcreateMoveSchedulerForEditingは、その実体を遅延して読む既存createMoveSchedulerを生成する。app.jsからreadInput callbackと入力実体のroot保持を外し、生成ownerとスケジューラの参照先を揃える。生のcreateMoveSchedulerは明示readerを受ける従来APIとして維持する。

bindForEditing(pointerOptions, readKeyboardOptions, dimensionInput)は、同じcreateBinding→実binding.bind→寸法input.bind→readKeyboardOptionsのbare零引数呼出し→既存createKeyboard→実keyboard.startの順で接続し、同じ実bindingを返す。Keyboard optionsとショートカットは寸法bindの後に初めて作る。blank gestureの既存成功時公開、query／pointer接続→実入力生成、入力公開→最初のlistener登録という順を維持する。早期readerは旧canvasInputBindingのReferenceErrorを保ち、実入力生成失敗では前の成功を保持する。入力生成後のbind／寸法bind／Keyboard生成・start失敗では、公開済み入力・登録済みlistenerを巻き戻したり自動disposeしたりしない。

実PointerMoveScheduler／CanvasInputBinding／DimensionInput／KeyboardInputのmodel・listener・stateや処理は複製しない。member receiver、引数、返値・元例外、移動後にpendingを読む順・同期flush／discard、現在scope・Geometry参照、UI・取消・履歴・保存形式v26を維持する。新しいglobal contextやsetter登録口を作らず、同じsessionごとの実factoryと完成境界で所有する。既存application／UI配置と読込順は不変。

app.jsは1,250→1,245行（5行減）、非空白806→802行、root235→231文・393→391束縛、構文依存辺1,072→1,067。構築分類は116文／466行から114文／449行、bind分類は15文／27行から14文／41行、起動分類は7→6行。二つの生成とbind／startが一つの接続呼出しになったため分類も変化しており、構築分類の17行減を実削減量とは扱わない。別名・設定93行、委譲7行、test hooks157行は不変。全体の200〜500行目標は未完了。

関連単体39件・全単体2,542件・構文639fileが成功。追加三単体は実PointerMoveSchedulerと既存入力fixtureを使い、旧接続との順序比較、生成前guard、八段階の元例外・途中公開状態、生成失敗時の前実体保持・成功時の切替、移動失敗後の継続とsession間の独立性を確認する。browserの旧root／旧module比較では、Pointer生成→bind→寸法bind→ショートカット→Keyboard生成→start、生成前ReferenceErrorの文言、bind時の実入力参照・member receiver／一引数、同じ実scheduler・optionのkey／function名／arityと公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。宣言したowner変更を逆変換すると旧sourceと一致し、四つのnative actor sourceは不変。新しい未束縛参照もない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。

次はこの再監査を基に、Canvas／Workspace等の残る生成・公開・bind段階をowner単位で評価する。今回のPointer／Keyboard接続やReferenceImage／Parameterテスト組立てを再実施しない。単純な別名整理だけで数百行へ届くとは見積もらず、巨大bootstrap／全体contextやblank削除へ置き換えない。



### 前回：参照画像テスト支援のWorkspace／Block command接続を既存TestDriverへ集約（2026-11-11）

開始基準developはf22f42c796876406665be78c2bb9e14d5abd41da、作業branchはcodex/reference-image-test-assembly（develop統合・Push後に削除）。開始週枠残量83%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

ReferenceImageTestDriver.createForWorkspace（src/testing/reference_image_test_driver.js）が、実DocumentWorkspaceのworkspace.currentと、既存BlockDefinitionCommand.open／BlockCompletionCommand.completeを選び、従来のcreateBrowserSupportへ接続する。app.jsは実ownerを渡し、テスト専用のopenBlockDefinitionEditor／completeBlockDefinitionEdit別名を持たない。通常入力にも使うenterBlockDefinitionEditは維持する。

選択対象三fieldは実ownerのown readonly data propertyで、同じ実関数をwrap・bind・実行せず渡す。fixture／観測／画像importと完成済み凍結supportは従来のfactoryが生成する。現在scopeとlive Block画像は操作時に読み、reset抑止、Geometry参照、fetch→Blob→File→bare importerの非同期順、Block完了→serialize→structuredCloneの順と元例外・途中状態を保つ。生のcreateBrowserSupport／createObservation／createImport／createBlockFixture、test-mode判定と公開204項目、生成位置、通常機能の状態所有、UI・保存形式v26と既存testing配置・読込順は不変。

app.jsは1,251→1,250行（1行減）、root235文・393束縛、依存辺1,072。全体目標は未完了。次は生成・接続466非空白行と条件付きtest hooks157行の依存を再監査し、既存ownerの生成・公開・bind／startの段階を維持できる機能単位を選ぶ。小さな別名整理の反復だけで数百行へ届くとは見積もらない。巨大bootstrap／全体contextへの移動や単なるblank行削除は行わない。完了済みReferenceImage／Parameter組立て等を再実施しない。

構文639file・全単体2,539件・関連E2E147件（reference-images／blocks／unified-uiの3file、2.3m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。旧・新両経路の単体6件はscope／live Block切替、SelectionとGeometry参照、reset抑止、fetch／Blob／File／import各失敗と元例外、完了失敗時の未serializeと成功時のcloneを検証する。browser比較で実参照12項目、選択対象三fieldのreadonly、同じ実support resultと公開204項目が一致し、通常ja/light・en/darkとtest起動も成功した。既存driver本体の不変と新しい未束縛参照がないことも照合済み。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。



### 前回：Parameterテスト支援の関数選択を既存TestDriverへ集約（2026-11-11）

開始基準developは0eadc4877280ee1fe65b6b60c1998d79d83639c9、作業branchはcodex/parameter-test-assembly（develop統合・Push後に削除）。開始週枠残量83%。mainはc2edef1を維持し、停止条件到達時に最新全体検証後、最後に反映する。

ParameterTestDriver.createForWorkspace（src/testing/parameter_test_driver.js）が、DocumentWorkspace／Geometry read／Block editing／Block selection／Constraint insertion／Dimension placement／Presentationの既存ownerから、Parameter fixture・観測・操作に必要な関数を選び、従来のcreateBrowserSupportへ接続する。app.jsはownerと操作portを渡し、テスト専用のblockSelectionGeometry／blockSelectionBoundsCenter別名を持たない。通常機能をtestingへ移さず、既存createBrowserSupport／createFixture／createObservation／createInteractionは維持する。

実関数をwrap・bind・実行せず、同じfixture／observation／interactionの凍結resultを返す。選択対象11fieldは実ownerのown readonly data propertyで、遅いfield選択でも同じ参照になる。現在scopeは既存workspace.currentが操作時に読み、Document定義の追記、ID採番、Block選択と寸法削除、履歴・UI順・元例外と途中状態を維持する。生成位置、test-mode判定、公開204項目、通常の初期化と保存形式v26、既存testing配置・読込順は不変。アプリ全体contextや通常機能の状態を持つ別のtesting ownerは作らない。

app.jsは1,253→1,251行（2行減）、root236文・395束縛、依存辺1,075。全体目標は未完了。次は残る生成・接続をowner単位で再監査する。ReferenceImageのテスト準備も候補だが、通常機能の状態所有と初期化順を先に確認する。完了済みParameter組立てやAnnotation checkpoint等を再実施しない。

構文639file・全単体2,536件・関連E2E115件（unified-ui／free-text-input-drag／parameter-dialog-controllerの3file、1.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。旧・新両経路の単体6件は現在scopeの切替、Geometry／Selection参照、ID採番・定義追記、寸法削除と各失敗時の途中状態を確認する。browser比較で実関数・owner参照21項目、選択対象11fieldのreadonly、同じ実support resultと公開204項目が一致し、通常ja/light・en/darkとtest起動も成功した。生の既存driver本体の不変と新しい未束縛参照がないことを確認した。最新の全体589件成功（f0a7954、30.0分）とは区別し、今回は全E2E未実施。



### 前回：注記Editorのcheckpoint field選択を既存生成ownerへ集約（2026-11-11）

開始基準developは3d5d212ce37a3401ba489d5a209350ed6a33b547、作業branchはcodex/annotation-editor-checkpoint（develop統合・Push後に削除）。開始時の週枠残量84%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時はGit・usageを確認し、今回のEditor checkpoint、Context候補表示、Properties三port、Pending取消、Selection Clipboard等の完了済み分離を再実施しない。rootの七委譲はhitReferenceImageAt／refreshConstraintAnalysis／resetModelState／clearSelection／setPropertiesPanelCollapsed／drawCanvas／updateBlockUI。次は必要なfield選択と実生成・完成境界をowner単位で評価し、単なる別名・小関数移動や巨大全体contextにしない。value checkpoint本体とGeometry membership／ID rollbackを再抽出・統合しない。

AnnotationFeature.prepareが返すcreateEditorForCheckpoint（src/application/annotation_feature.js）は、実EditingCheckpointのcaptureValues／restoreValuesを注記Editorのcapture／restoreへ選択し、既存createEditorForEditingへ接続する。app.jsはcheckpoint自体を渡し、この接続だけのためのsnapshotModelState／restoreModelState別名を持たない。Editorとcheckpointを保持する別のcontrollerや登録setterは作らず、従来の生成・成功時公開をそのまま用いる。

document／host／capture／restoreと後続optionsの順を維持し、選択する実関数を包み直し・bind・実行せずに渡す。checkpointの二fieldは凍結recordのown readonly data propertyで、早いroot別名から生成時の選択へ移しても同じ関数になる。後にoptionsを展開するため、明示されたcapture／restore／resetDrag等の値（null／undefinedを含む）による上書きも維持する。既存createEditorForEditingと生のcreate／createForEditing／createEditorは変更しない。未生成Featureのguard、入力のfield読取り・Parameter／Controller生成の例外、前の完成済みEditor保持と実Editor resultの返却を維持する。

実checkpoint、AnnotationParameterCommandとAnnotationInputControllerの処理は変更しない。captureはbare零引数、restoreはbare一引数で呼ばれる同じ関数のままで、操作時のcurrent scope、値のrollbackとGeometry／AnnotationのObject同一性、Parameter値・採番index、projection→analysis無効化を保持する。value checkpointをgeometry membership／ID allocation checkpointへ置き換えず、履歴・UI・保存形式v26と既存application／editing配置・読込順も維持する。

app.jsは1,254→1,253行（1行減）、非空白810→809行、root238→237文・399→397束縛、構文依存辺1,078→1,077。別名・設定96→95行。構築116文／466非空白行、委譲7行・test hooks158行は不変。rootの二つの部分function別名を、実checkpointの引渡しとEditor側の選択へ整理した。200〜500行の全体目標は未完了。

関連単体41件・全単体2,533件・構文639fileが成功。追加二単体は、実GeometrySolver.Point／EditingCheckpoint／AnnotationParameterCommandを使う旧接続との比較、生成時のscope無照会、Parameter変更失敗後のPoint・Annotation参照と値・index復元、projection／analysis順、明示callback上書きと入力／Controller生成失敗後のEditor保持を確認する。browserの旧root／旧module比較では、実checkpoint二fieldのreadonly、実関数参照と組立て・Parameter・Controllerの生成順、optionのkey／descriptor／name／arity、同じ実Editor result、capture／restoreのbare receiverと引数数、公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに加え、製品へ残さない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### Context Menu候補表示の七関数の接続を既存ownerへ集約（2026-11-11）

開始基準developは6002325e7d9d8246d7ee87759f9c3c9a629176fe、作業branchはcodex/context-candidate-presentation（develop統合・Push後に削除）。開始時の週枠残量85%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時はGit・usageを確認し、今回のContext候補表示、Properties三port、Pending取消、Selection Clipboard、Keyboard等の完了済み分離を再実施しない。rootの七委譲はhitReferenceImageAt／refreshConstraintAnalysis／resetModelState／clearSelection／setPropertiesPanelCollapsed／drawCanvas／updateBlockUI。次は実生成・完成境界と必要なfield選択をowner単位で評価する。static formatterの七関数をrootで再配線する今回の責務は既存Context Menuへ統合済みとし、UIラベル・icon本体や候補queryを再抽出しない。

CanvasContextInteraction.createMenuForWorkspaceが返すcreateSceneForPresentation（src/application/canvas_context_interaction.js）は、実Toolbar iconsとAuthoringFeedback record、保持済みPresentationから候補表示の七関数を選び、既存createSceneForEditingへ接続する。数値は既存NumberDisplay.formatDisplayNumber、Hatch外観は既存HatchData.hatchAppearanceForDisplayを使う。app.jsは実icons／feedbackを渡し、formatter選択と候補表示recordの対応を直接持たない。従来のcreateSceneForEditingと限定capabilityの生APIは維持する。

選ぶtoolbarSvgMarkup／formatDisplayNumber／constraintToolbarIcon／localizedConstraintName／geometryInstanceTypeLabel／hatchPatternTypeLabel／hatchAppearanceForDisplayのkey順と実function参照を維持し、包み直したり生成時に実行したりしない。実Toolbar iconsの二field、実AuthoringFeedbackの二field、Presentation.constraintFeedback.localizedConstraintName、NumberDisplay／HatchDataの関数は凍結recordのown readonly data propertyである。classic loaderで先に読み込む同じ静的namespaceを使い、遅いfield選択でも同じ関数になる。localeや候補値は各関数を表示時に呼んで評価し、表示結果のsnapshotを持たない。

rootは同じ実Toolbar iconsを保持し、Sketch Treeへは必要な元の関数を選択して渡す。Query→候補formatter→後段Interactionの生成と別々の成功時公開、native controllerのstart／dispose、hoverと選択、候補ranking、編集guard・取消・元例外と途中状態を維持する。UI record読取りやQuery／formatter生成の失敗時には前のmenu presentationを残す。必要fieldだけを読み、余分なfeedback fieldを列挙・評価しない。新しいmodel・scope・Selection・menu state・listenerやglobal contextは作らず、既存application／UI配置、保存形式v26とUI挙動を保つ。

app.jsは1,257→1,254行（3行減）、非空白813→810行、root240→238文・402→399束縛、構文依存辺1,081→1,078。別名・設定98→96行、構築116文／467→466非空白行。委譲7行・test hooks158行は不変。rootの数値／Hatch formatter二別名とアイコン二別名を、既存表示ownerの選択と一つの実recordへ整理した。200〜500行の全体目標は未完了。

関連単体62件・全単体2,531件・構文639fileが成功。追加二単体は、旧owned経路と七関数参照・実formatterの出力・数値とlive言語の一致、unused fieldの非読取り、UI／Query／formatter失敗後の表示・選択とlistener終了を検証する。既存の構築順／候補選択・hover・guard／例外比較にも新経路を加えた。単一候補をmenu open時に選ぶ既存挙動を基準とし、失敗後もその選択を保つ。browserの旧root／旧module比較では七つのreadonly field・全formatter関数参照、実icons／feedback共有、Sketch Treeの同じicon関数、Query→formatterの生成順、ja／enの候補表示と公開204項目のkey／descriptor／型／name／arityが一致した。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに加え、製品へ残さない。

関連E2E504件（40file、8.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### Propertiesの完成componentと三つの遅延入口を既存ownerへ集約（2026-11-11）

開始基準developは44a2b7e07960a4296cf7d51494b5bd165d94f4a2、作業branchはcodex/properties-preparation-owner（develop統合・Push後に削除）。開始時の週枠残量85%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時はGit・usageを確認し、Properties三port、Pending取消、Selection Clipboard、Keyboard、Annotation等の完了済み分離を再実施しない。rootに残る七委譲はhitReferenceImageAt／refreshConstraintAnalysis／resetModelState／clearSelection／setPropertiesPanelCollapsed／drawCanvas／updateBlockUI。次は既存ownerが実生成・完成境界を持つcohortを評価する。Propertiesは三つの関連入口を同じ完成境界で扱う準備であり、各callback一つのためにprepareやwrapperを一律追加する方針ではない。Queryの結果や巨大なアプリcontextを保持しない。

PropertiesDisplay.prepare（src/application/properties_display.js）は、Properties表示・外観編集参照・選択可視性操作を同じ完成境界で公開する。早期prepareはclosureと凍結portだけを作り、createForWorkspaceは従来位置で生の同名factoryを同じnamespace receiver・一引数で呼ぶ。準備用recordではcreateEditingWithViewForWorkspaceだけを包み、同じbare builderへ全引数を転送する。実Editor／AppearanceUI／Viewを含む同じ凍結resultをそのまま返し、すべて完成した後にだけView／AppearanceEditing／Visibility commandと、そのViewを生成したselectionのquery関数をprivateな組として保持する。

render portは旧renderPropertiesと同じarrow・零引数で、実View.renderのmethod読取り→同じselectedDisplayTargetのbare零引数呼出し→実Viewをreceiverとする一引数renderを維持する。readAppearanceも同名のarrow・零引数で同じ実AppearanceEditingを返し、toggleSelectedVisibilityは同名の通常関数で実Visibility.toggleをmember receiver・零引数で呼ぶ。余剰引数の破棄、返値・元例外と、未完成時の旧propertiesView／appearanceEditing／selectionVisibilityCommandの初期化前ReferenceErrorを保つ。Editorだけ完成した時点やView生成直後のraw result返却前にも公開せず、途中失敗で前の完成済みcomponentを置き換えない。

作り直したworkspaceを準備しただけでは現在Viewを切り替えず、成功した各builderに対応するselection queryとcomponentの組を保持する。別prepareの状態も独立する。Queryの結果・model・Selection・scope・Viewの複製や新しいlistener／setterは作らず、裸のcreateForWorkspace／各factoryと実component APIは維持する。凍結resultのediting／view／appearanceUI、編集recordのappearanceEditing／visibility、workspaceのselectionとqueryはown readonly data fieldであり、root取出しの直前または後段へ移しても同じ参照になる。rootのselectedPropertiesTargetは既存test driverへ渡す実queryとして残す。共有Appearance UI、操作時のscope・選択／表示の別policy、UI・保存形式v26と生成→公開→bind／start順を維持する。

app.jsは1,258→1,257行（1行減）、非空白814→813行、root240文は不変。束縛405→402、構文依存辺1,082→1,081、委譲8→7行。構築115→116文／467非空白行、別名・設定98行・test hooks158行は不変。早期準備と一つのbuilder wrapperは増えるが、三つの関連する入口と一つの完成境界に限定する。実View／編集actorのfacadeや巨大contextは作らず、既存application／UI／editing配置を維持する。200〜500行の全体目標は未完了。

関連単体32件・全単体2,529件・構文639fileが成功。追加三単体は、method→target→renderの順・receiver／引数／返値／例外、実Viewと外観・可視性・ロック入力の旧rootとのsnapshot一致、workspace再準備と失敗後の対応component保持・独立ownerを検証する。既存の七constructorとview-optionsの各失敗比較にもprepared経路を追加し、途中で三portが未公開なことを確認した。browserの旧root／旧module比較では九つのguard、七つのreadonly field、実result自体の返却、query・外観の同一参照、portのname／arity／arrow種別、生成順・呼出し／同じ例外、公開204項目が一致した。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに挿入し、製品sourceへ残さない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### Pending取消入口を実session生成ownerへ集約（2026-11-11）

開始基準developは37e106be8550e4fe7f1e5d915587f27335ca5117、作業branchはcodex/pending-cancellation-owner（develop統合・Push後に削除）。開始時の週枠残量86%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時はGit・usageを照合し、今回のPending取消と直前のSelection Clipboard／Keyboard／Annotation／BlockLayoutの分離を再実施しない。rootに残る八委譲はhitReferenceImageAt／refreshConstraintAnalysis／resetModelState／clearSelection／setPropertiesPanelCollapsed／drawCanvas／toggleSelectedVisibility／updateBlockUI。refreshConstraintAnalysisはUI bindがSketchSolvingFeatureの準備より早く、単独移管のためだけに新しい早期prepareやwrapperを重ねる案は今回は見送った。次は所有先と生成段階をcohort全体で評価し、巨大contextや単純な別file移動にしない。

CanvasInteractionFeature.create（src/application/canvas_interaction_feature.js）はcancelPendingCommandを公開し、同じfeatureが完成させた実PendingCommandSessionへ取消を依頼する。DrawingPreview→Pending→Constraint target→Pointerの既存生成順を保ち、操作session recordの凍結が成功した後にだけ、その実Pending参照をprivateに保持する。app.jsは早期に同じportを選び、Sketch Projection／Derived Instance／Annotationへ接続し、pendingCommandSessionを捕捉するrootの転送関数を持たない。

portは旧cancelPendingCommandと同名・arity=1で、messageを実Pending.cancelへmember receiver・一引数で渡す。undefinedによるnative既定message、null／空文字、余剰引数の破棄、元の返値・例外を維持する。session完成前には旧pendingCommandSessionの初期化前ReferenceErrorを出し、途中でPendingだけ生成済みでも取消しない。四段いずれかの生成失敗では前に完成した参照を保持し、成功した再生成後は新しいsessionを対象とする。独立したfeature間で参照を共有しない。

実Pending／target／Pointer／previewと返却session recordは従来のままで、新しい操作state・Pending複製・scope snapshot・listenerやsetter／wrapper controllerを追加しない。既存の各session内部callbackはそのsessionのPendingを参照するままで、今回のportへ一律に置き換えない。現在appのsession builder呼出しは一箇所だけで、同じ実Pendingを選ぶ。空取消のplacement解除、注記／PNGの専用ownerへの委譲、Offsetのresetとpointer解除、通常入力・hint・Toolbar等の順序、失敗時の部分更新、UIと保存形式v26を維持する。既存application／editing配置と読込順は変更しない。

app.jsは1,259→1,258行（1行減）、非空白815→814行。root241→240文・405束縛、構文依存辺1,083→1,082、委譲9→8行。構築115文／467非空白行、別名・設定98行、test hooks158行は不変。新しい上位組立て層を作らず、生成成功時の参照と取消を同じownerへ揃えた。200〜500行の全体目標は未完了。

関連単体42件・全単体2,526件・構文639fileが成功。追加三単体は、最終Pointer生成時点までのguard、native receiver／一message／返値／元例外、通常・空・注記・PNG・Offsetの取消とhint既定値、hide失敗後の部分状態、各constructor失敗と成功再生成・独立ownerを確認する。実browserでも旧root／旧CanvasInteractionFeatureと比較し、早期・途中guard、各consumerの同一port、凍結sessionの同じPending、既存feature fieldと公開204項目のkey／descriptor／型／name／arity、生成順・取消呼出しと同じ例外が一致した。featureには新しい取消操作一fieldだけを追加する。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに挿入し、製品へ残さない。

関連E2E504件（40file、8.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### Clipboardの早期操作と実Command生成をSelection編集へ集約（2026-11-11）

開始基準developは693877c71b462c0e686b0041974ab457fc7515a4、作業branchはcodex/selection-clipboard-preparation（develop統合・Push後に削除）。開始時の週枠残量86%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時はGit・usageを確認し、今回のSelection Clipboard操作、Keyboard設定、Annotation／BlockLayoutの分離を再実施しない。rootに残る九つの委譲は、hitReferenceImageAt／refreshConstraintAnalysis／resetModelState／clearSelection／setPropertiesPanelCollapsed／drawCanvas／toggleSelectedVisibility／cancelPendingCommand／updateBlockUI。次は既存生成ownerとの結線・未生成guardを監査し、共通stateや巨大全体contextへ集約せず、既存ownerが生成と更新を持つ境界を選ぶ。

SelectionEditingFeature.prepare（src/application/selection_editing_feature.js）は、早期に渡すcopy／paste portと後段の実Selection編集生成を同じownerで接続する。createForEditingは従来位置で生の同名factoryを同じnamespace receiver・一引数で呼び、成功した実Clipboard command参照だけを保持し、返された実deletion／clipboard recordをそのまま返す。外で作ったcomponentをsetter登録する方式ではなく、payload・cut・paste回数・scope・modelを複製しない。

copy portは旧copySelectionToClipboardと同名・同じoptions={}の既定値で、実Command.copyをmember receiver・一引数で呼ぶ。paste portも旧pasteGeometryClipboardと同名で、実Command.pasteを零引数で呼ぶ。明示null／undefined、余剰引数の破棄、返値・元例外を維持する。未生成時には、実methodやmodelを読む前に旧clipboardCommandの初期化前ReferenceErrorを出す。Deletion／Clipboardいずれの生成失敗でも前に成功したCommandを置き換えず、別prepare間は独立する。早期prepareはclosureと凍結portだけを作り、scope・Selection・DOMやCommandを照会・生成しない。

生のSelectionEditingFeature.createForEditingとDeletion／Clipboard各factory・操作実装は変更しない。実Selection recordのclipboardと実Clipboard recordのcommandは凍結own data propertyであり、Command参照の捕捉を従来rootの取出し直前へ移しても同じ実体になる。Reference Imageのネイティブ入力、Context Menu、Keyboardとtest hooksへ同じ安定portを渡す。削除のWorkspace.currentとコピー／貼付けのbound editingScope.current、Cut拒否・例外後のpayload保持、paste失敗の限定rollback、保存形式v26と通常UIを維持する。配置は既存application／commands／editingのままとし、新module・global・listenerは追加しない。

app.jsは1,260→1,259行（1行減）、非空白815行は不変。root242→241文・405束縛、構文依存辺1,087→1,083、委譲11→9行。早期準備一文の追加で構築114→115文／465→467非空白行、別名・設定98行とtest hooks158行は不変。行数だけを減らす分割ではなく、実生成と操作portの所有を同じ機能へ揃える。200〜500行の全体目標は未完了。

関連単体24件・全単体2,523件・構文639fileが成功。追加三単体は、旧guard・引数／既定値・receiver／返値／元例外、失敗後の前回Commandと独立ownerの保持、実ClipboardCommand／ClipboardSessionを使う旧root委譲との比較を検証する。拒否Cutと削除例外後のpayload、異なるWorkspace／bound scope、paste成功とfinish失敗時のmodel rollback後に回数を戻さない挙動を元のまま照合した。browserでは早期guard、consumer間の同一port、実record・callbackのname／arity・公開204項目のkey／descriptor／型、生成順とnative receiver／引数数／返値／同じ例外が前後一致した。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに挿入し、製品には残さない。

関連E2E504件（40file、8.9m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### 保存・履歴・Clipboardショートカット設定を入力側へ集約（2026-11-11）

開始基準developは87c366cc47a345ddcf0dc80a2c92ac5fae2991b7、作業branchはcodex/keyboard-shortcut-assembly（develop統合・Push後に削除）。週枠残量87%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。再開時は最新Git・usageを確認し、今回のKeyboard設定と直前のAnnotation／BlockLayoutの分離を再実施しない。次は残る構築・接続cohortを監査し、同じownerの入力再配線と初期化段階を整理する。単なるdriver用上位wrapperや巨大全体contextは作らない。

KeyboardInput.createWorkspaceShortcuts（src/application/keyboard_input.js）が、実DocumentFileFeatureのsave／saveAs、実HistoryControllerのundo／redo、明示copy／paste callbackとnative clipboard方針を既存の八field recordへまとめる。app.jsは実files／historyとコピー・貼付けの入口を渡し、八fieldの対応とnativePaste／nativeCopy=trueを直接管理しない。rootの保存専用二別名を除く。既存createとKeyboardInteractionControllerのroutingは変更せず、元の関数を包まずに同じ順序で選ぶ。返却は従来どおりObject prototypeの通常の可変own data propertyで、凍結やgetter化を追加しない。

DocumentFileFeature.save／saveAsとHistoryController.undo／redoは凍結recordのown readonly data fieldであり、早期root別名からKeyboard生成時の同じ実record読取りへ移しても値は変わらない。save／saveAs／copy／paste／nativePaste／nativeCopy／undo／redoのkey順、callbackのObject同一性、receiver・引数・返値・元例外、現在Document／Block履歴の選択は維持する。作成時に保存や履歴操作を実行せず、Clipboardのネイティブイベント処理も移さない。生成→明示start／disposeのlistener管理と入力優先順、UI、保存形式v26は不変。新しいfile・global・state・wrapper controllerは不要である。

app.jsは1,261→1,260行（1行減）、非空白816→815行。root242文・構築114文／465非空白行は不変、束縛407→405、別名・設定99→98行。構文依存辺1,087、委譲11行・test hooks158行は不変。行数だけのための新しい上位wrapperを作らず、既存application／UI配置を維持する。200〜500行の全体目標は未完了。

関連単体46件・全単体2,520件・構文639fileが成功。追加した一単体は実KeyboardInput／KeyboardInteractionControllerで旧設定と生成recordを比較し、保存・別名保存・repeat抑制・Ctrl／MetaのUndo／Redo、ネイティブcopy／cut／pasteの非介入、重複start防止・dispose後の非実行と再startを検証する。実ブラウザでも四つのreadonly field・選択する同じ実関数・recordのkey／descriptor／型、生成順、実Keyboard APIと公開204項目を旧root／旧moduleと比較して一致した。通常ja/light・en/darkとtest起動も成功。診断は一時responseだけに加え、製品sourceへ残さない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。 最新の全体589件成功（f0a7954、30.0分）とは区別する。

### 注記リサイズ可否の同期を既存AnnotationFeatureへ集約（2026-11-11）

開始基準developは5ed081975c1e09eb676ef84b8d6932f9df6c58ef、作業branchはcodex/annotation-resize-policy（develop統合・Push後に削除）。週枠残量87%。mainはc2edef1を維持し、停止時の最新全体検証後に最後に反映する。次回は最新Git・usage・本sectionを照合し、完了済み分離を再実施しない。現在のAnnotation UI判定は既存ownerへ統合済みとして扱い、残る機能ごとの組立て・状態所有と初期化境界を監査する。

AnnotationFeature.prepareのsyncResizeSelectionが、実Dragに対応するInteractionのLifecycleとOperationSessionsのPending／拘束targetを使ってリサイズ可否を同期する。app.jsは既存UIへこの遅延portを渡し、条件式を直接持たない。Dragのmethod読取り後、select mode→Pending不在→拘束target不在の順に短絡評価し、実Dragをreceiverとしてboolean一引数で呼ぶ。返値・元例外を維持し、Drag未生成時は状態を読む前に旧annotationDragの初期化前ReferenceErrorを出す。

成功した実Featureと、その生成時のsession／判定関数の組をowner内部に保持し、実Dragを生成した組と対応づける。Featureの再生成後や新Drag生成失敗時も、既存Dragは自分の生成時のcontextで同期する。既存の生Feature／Editor／Drag API自体は置き換えず、そのまま返す。mode／Pending／targetの値をsnapshotとして複製しない。早期prepareやFeature／Drag生成時に条件を読まない。新しいmodel・listener・globalやsetter登録APIは追加しない。

app.jsは1,261→1,261行（0行変化）、非空白816行、root242文・407束縛のまま。構文依存辺は1,089→1,087。行数圧縮ではなく、UIと注記操作状態の判定をowner側へ移した。既存application／commands／editing配置を維持し、新fileやloader変更は不要。200〜500行の全体目標は未完了。

追加単体4件は、初期化guard・truthiness・短絡順序・method receiver／一引数／返値／同じ例外、実Dragのhandle解除と非再有効化、Feature再生成と失敗時のcontext対応を検証する。関連単体44件・全単体2,519件・構文639fileが成功。実browserの一時response診断では旧root／旧AnnotationFeatureと変更後を比較し、実native recordの生成順、初期化前guard、可否5条件、receiverと引数数、Feature／Drag／公開204項目のkey・descriptor・型が一致した。共有するInteraction.lifecycleとsessions.pending／targetsは凍結recordのown readonly data fieldで、root別名と同じ実体である。通常ja/light・en/darkとtest起動も成功。診断は製品sourceに残さない。

関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。今回の関連検証を最後の全体589件成功（f0a7954、30.0分）と区別する。

### 実BlockLayoutを共有し再梱包を整理（2026-11-11）

GeometryReadServices.createBlockLayoutが返す同じ実APIを、Block配置とDerived Instance編集へ共有する。rootのblockLocalGeometryBounds／blockInstanceDisplayCenter／blockInstanceTranslationForAnchor／snappedBlockRotationの四別名と、二つの二項目recordへの再梱包を除いた。生成位置・factory・model／scope・注記readerは変えず、BlockLayoutの現在定義・enabled Sketch・鏡像・中心・境界と各既存consumerの計算に手を加えない。新しいprepare／holder／adapterやmutable app contextを作らず、元のapplication／geometry配置を維持する。

BlockLayoutのblockLocalGeometryBounds／blockInstanceDisplayCenter／blockInstanceTranslationForAnchor／snappedBlockRotationは、凍結recordのown readonly data fieldである。appは四つの重複別名と二つの部分recordへの再梱包を持たず、BlockEditingFeature.createPlacementへlayout、DerivedInstanceFeatureのcreateEditingWithTransformsへblockLayoutとして実APIを共有する。前者は回転とanchor平行移動、後者はlocal boundsと回転の各二fieldだけを読み、recordの列挙・identity比較・書込み・保存や別の転送をしない。他の単機能callback先には、同じ実recordから選択した元の関数だけを渡す。getterや可変snapshotへの同じ置換を一般化しない。

app.jsは1,261→1,261行（0行変化）、非空白816行のまま。root242文・構築114文／465非空白行は不変、束縛410→407（3減）。構文依存辺1,089、別名・設定99行、委譲11行、test hooks158行も不変。九つの旧参照のうち四つを二つの実record引渡しへ揃え、残る五つは同じownerのfield参照へ替えた。行数の圧縮を成果として扱わず、200〜500行の全体目標は未完了。

対象を逆展開したroot全体のASTが基準d43ab4cと一致し、src／tests／loader／toolsとfree identifier集合も不変である。二consumerのlayout参照は二fieldを取り出す一箇所だけで、arguments／evalによる別観測もないことを確認した。実browserのapp responseにだけ読取り用診断を挿入し、四fieldが凍結own data propertyであること、両consumerへ実BlockLayout自体が渡ること、選択する元のfunction参照・Object prototype・生成順、公開テスト204項目のkey／descriptor／型が前後一致することを照合した。未使用の二fieldの存在・freezeをconsumerは観測しない。診断は製品sourceやE2Eへ残さない。既存テストは実BlockLayoutを受ける経路を既に検証しており、forwardingだけを固定する新規テストは追加しない。

関連単体40件・全単体2,515件・通常二経路とtest一経路の起動が成功。構文639fileは成功（exit 0）。関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。今回の関連検証を、最後の全体589件成功（f0a7954、30.0分）と区別する。

基準develop d43ab4c、作業branch codex/block-layout-record、開始時週枠残量88%。証跡はTEMP cad-block-layout-record-{before,after,audit,selection,source-hashes}.jsonとfocused／check／unit／smoke／e2e.logへ保持する。実APIを受ける既存consumerを使えば新たなBlock準備factoryやlayout保持setterは不要である。次も小さな再梱包を減らすだけで全体目標を達成したと扱わず、既存ownerによる機能単位の生成・接続を確認する。週枠残量50%未満で新規分離を止め、develop先行・main最後で反映する方針を維持する。

### 最新：線つぶれ検出Queryの組立てを求解contextへ集約（2026-11-11）

SketchSolvingFeature.createContextForWorkspaceは、共有するScope query・元のConstraintReferences.constraintGraphNodes・minimumLengthから、createLineCollapseQueryで既存LineCollapseQueryを生成する。生成は明示的な零引数呼出し時だけで、context生成時にはLineCollapseQueryのnamespaceを先読みせず、Queryのためのmodel／scope読取りも行わない。prepareForWorkspaceからのcontextも同じbuilderを公開し、app.jsは従来の段階で実Queryを受け取り、拘束確定へそのまま渡す。実Queryを保持するsetter／cacheや新しいsolver・model・mutable app contextは追加しない。

LineCollapseQuery.createは同じnamespace receiver・一引数で呼び、connectedComponentFromSeeds／constraintGraphNodes／localSolveLines／minLineLengthのkey順・実値とfunction参照を維持する。探索のScope queryは従来のAnnotation仮scopeを読む同じ実体を使い、起点は元のraw constraintGraphNodesを使う。Scope query内部のannotationGeometryNodes対応wrapperを検出起点へ流用しない。minimumLengthはrootからcontextへ既に渡された同じ最小長を使い、閾値・計算式と生LineCollapseQueryは変更しない。

実factoryが返す凍結Queryをそのまま返し、findのsnapshot／Point／LineのObject同一性、指定Sketch・live scope、短絡と元例外、返値・無変更を維持する。context→円中心十字→Query→Spline編集の既存生成順、factory失敗時の後続停止・test API未公開、UIと保存形式v26も保つ。配置は既存application／constraintsのままとし、新file・loader／test一覧変更は不要である。

app.jsは1,263→1,261行（2行減）、非空白818→816行。root242文は不変、束縛409→410（明示builderの一つ増）、構文依存辺1,091→1,089。構築114文／467→465非空白行、別名・設定99行、委譲11行、test hooks158行。rootが個々のgraph入力と最小長を再配線する責務を既存求解contextへ集約した。200〜500行の全体目標は未完了。

新規二テストで、context生成時にLineCollapseQuery namespaceが存在しなくてもcoldに完成すること、raw起点とAnnotation仮scopeの区別、同じ実Scope query／最小長、native QueryのObject同一性、snapshotとPoint／Lineの参照、Sketch・scope・長さのlive変更と無変更、constructor／graph例外の同一性、既存Queryを保持したままの再生成と短絡を確認した。対象を逆展開したroot ASTが基準781ec6fと一致し、新builder／公開property以外の求解Feature本体、raw Query・Solver／loader／E2E、free identifier集合も不変である。実browserのapp／module responseだけへ診断を挿入し、四入力の実値／参照・receiver・引数数／key／prototype、三つのown readonly graph field、native Queryの実identity、生成順と強制例外時の停止点、既存context公開項目と公開テスト204項目のkey／descriptor／型を前後照合した。診断は製品sourceと通常E2Eには残さない。

関連単体20件・全単体2,515件・通常二経路とtest一経路の起動が成功。構文639fileは成功（exit 0）。関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。今回の関連検証を、最後の全体589件成功（f0a7954、30.0分）と区別する。

基準develop 781ec6f、作業branch codex/solve-context-collapse-query、開始時週枠残量89%。証跡はTEMP cad-solve-context-collapse-{before,after,before-failure,after-failure,audit,selection,source-hashes}.jsonとfocused／check／unit／smoke／e2e.logへ保持する。全体目標は未完了で、新規分離は週枠残量50%未満で停止し、develop先行・main最後の反映を行う。

今回、拘束確定と固定Selectionの六依存を一括で束ねる案は採用しなかった。生成段階が異なる二操作を共有optionsや後段holderで結び付けることになり、削れるroot配線に対して結合を増やす。まず既存Scope query ownerが既に持つ依存で完結する上記Query生成を集約した。次もprivate部品の公開・新しいsetterや一律wrapperを増やさず、機能単位の生成・接続を整理する。

### 最新：作図メッセージ生成をPresentationへ接続（2026-11-11）

PresentationFeature.createAuthoringFeedback（src/application/presentation_feature.js）は、同じ実ApplicationSettingsのapplicationTextを既存AuthoringFeedback.createへ接続し、実フォーマッターrecordをそのまま返す。生成は明示的な呼出し時だけで、Presentation生成時の先読み・cache・新しいstate／listenerは追加しない。app.jsは従来の段階で零引数のbuilderを呼び、Hatch／Offsetの診断とHatch／Instanceの種別labelを実recordから各機能へ渡す。表示設定を別途注入し直したり、四つの文言関数をroot別名として再管理したりしない。

生AuthoringFeedback.createは同じnamespace receiver・一引数で呼び、引数applicationTextは同じ実functionである。原formatterのbodyとfallback・result読取り順、二文字列の裸callback呼出し、返値・元例外、呼出し時の言語切替を維持する。recordをfacadeで包まず、反復生成は従来の生factoryと同じ独立recordを返す。Presentation生成→作図formatter生成→Document生成の段階と、失敗時の後続初期化・test API未公開を保つ。UI・保存形式v26とloader／folder構成は変更しない。

app側のApplicationSettings／Constraint feedbackとlocalizedConstraintNameの重複別名も除き、実Presentationのown readonly data propertyを通して同じowner／functionを参照する。実SettingsのapplicationText、実ConstraintFeedbackのlocalizedConstraintNameと四formatterも凍結recordのown readonly data fieldであることを確認した。getter・可変snapshotへの同じ置換を一般化しない。Tooltipのmember receiverや、consumerへ渡す裸のfunction identity・引数key・初期化順を変えない。

app.jsは1,264→1,263行（1行減）、非空白819→818行。root243→242文・415→409束縛（6減）、構文依存辺1,092→1,091。構築114文／467非空白行、委譲11行、test hooks158行は不変。別名・設定100→99行。新moduleや汎用app contextを作らず、表示用依存の組立てを既存Presentationへ集める一単位であり、200〜500行の全体目標は未完了。

二つの追加単体で、明示生成までのcoldなnamespace参照、同じ実設定と実record／callback、後の言語切替・独立性、constructor／formatterの元例外と再生成を確認する。対象変更を逆展開したroot ASTが基準deec69aと一致し、新methodとexport propertyを除くPresentation本体AST・free identifier集合も不変である。実browserではapp／module responseだけに診断を挿入し、生成順、raw factoryのreceiver・引数数／key／prototype・applicationTextの参照、八つのreadonly data field、既存Presentation公開項目と公開テスト204項目のkey／descriptor／型を前後照合した。強制したraw factory例外も同じ実Errorで停止し、Document初期化とtest API公開へ進まない。診断を製品sourceやE2Eへ残さない。

関連単体42件・全単体2,513件・通常二経路とtest一経路の起動が成功。構文639fileは成功（exit 0）。関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。終了後に空白行末の二文字だけを整形し、AST・行数不変と整形後のapp構文を確認した。今回の関連検証を、最後の全体589件成功（f0a7954、30.0分）と区別する。

基準develop deec69a、作業branch codex/presentation-authoring-feedback、開始時週枠残量89%。証跡はTEMP cad-presentation-authoring-feedback-{before,after,before-failure,after-failure,audit,selection,source-hashes}.jsonとfocused／check／unit／smoke／e2e.logへ保持する。mainは週枠残量50%未満で新規分離を止める際の最後に反映する。

今回、Canvas Frameのpreview部品を公開recordへ追加し、テストのlayer配線を減らす案は採用しなかった。root数行の配線に対して通常描画APIの内部部品公開とadapterを増やすため、現時点では境界改善に見合わない。既存Frame／CanvasRenderProbe／CanvasTestDriverのままとする。次も実ownerが既に持つ依存を使える生成・接続を優先し、新しいprivate部品公開や一律wrapper、単なる変数移動で数百行を達成しようとしない。

### 最新：Canvasの実Scene recordを共有（2026-11-11）

app.jsはCanvasDisplay.createSceneForEditingが返す実SceneをcanvasSceneとして保持し、そのreadonly fieldを必要な機能へ直接渡す。CanvasTestDriver.createBrowserSupportForSceneのdisplayにも同じ実Sceneを渡し、app側のbounds／fit／geometryだけを詰め直す中間objectを作らない。どの表示fieldを使用するかは既存CanvasTestDriver.createForSceneが担当する。同factoryはdisplayのbounds／fit／geometryだけを一度取出し、三field以外の列挙・identity比較・書込みや保存はしない。生のfactoryと公開テストAPIは変更しない。

共有するSceneはGeometry／Overlay／Bounds／Fit／commandTargets／Sketch style／Frame／Hatch生成の八つのown readonly data propertyを持つ凍結recordである。getter・可変snapshotへの置換を同じ読取り移動として扱わない。sketchPresentation／interactionOverlay／drawingBounds／drawingFitのroot別名を除き、同じ実ownerのfieldを参照する。早期CanvasRenderProbeから参照されるgeometryDisplayの別名は従来と同じ段階へ残し、未生成時の同名ReferenceErrorを維持する。createHatchRenderingも裸のfactory呼出しを保つため別名を残す。新しいfacade・中継module・mutable app context・model／cache／listenerは追加しない。

実Sceneの生成位置・引数・生成順と他機能への実APIの同一性、現在scopeの遅延参照、裸関数／member receiver・引数の個数・返値と元例外、公開→bind／startの順、UIと保存形式v26を維持する。folder／loader／test一覧の変更は不要で、既存CanvasDisplayとCanvasTestDriverの責務を使う。

app.jsは1,264→1,264行（0行変化）、非空白819行のまま。四別名・22参照を整理し、うち二参照を含むdisplay再梱包を実Sceneで置換した。root束縛418→415、root文242→243、構文依存辺1,090→1,092。Scene保持と残る二別名の宣言を分けるためroot文・辺は増える。構築468→467非空白行、別名・設定99→100行、委譲11行とtest hooks158行は不変。行数・辺数の減少を成果として装わず、所有者の実recordと利用側の表示契約へ接続を揃える一単位である。200〜500行の全体目標は未完了。

変更を逆展開したroot全体のASTが基準bd96aa7と一致し、native factoryの位置・引数・順、他module／test／loader・free identifier集合が不変なことを照合した。CanvasTestDriverのdisplay読取りは三fieldの一箇所だけである。実browserのapp／driver responseにだけ読取り用診断を挿入し、実Scene八fieldのfreeze／own data descriptor、三fieldが同じ実体であること、変更後のdisplayが実Sceneそのものであること、geometryDisplay初期化前ReferenceError、公開204項目のkey／descriptor／型が前後で一致することを確認した。診断は製品sourceや通常E2Eへ残さない。

全単体2,511件、通常二経路とtest一経路の起動が成功。構文639fileは成功（exit 0）。関連E2E504件（40file、9.0m、exit 0）が成功。709入力と開始HEAD不変、一覧504件とfilter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。今回の関連検証を、最後の全体589件成功（f0a7954、30.0分）と区別する。

基準develop bd96aa7、作業branch codex/canvas-scene-record、開始時週枠残量90%。証跡はTEMP cad-canvas-scene-record-{before,after,audit,selection,source-hashes}.jsonとcheck／unit／smoke／e2e.logへ保持する。200〜500行への全体目標は未完了で、新規分離は週枠残量50%未満で停止し、developの後、mainを最後に反映する。次も一律wrapperや同じprivate schemaの二重管理を避け、機能単位の生成・接続と、実ownerの完成recordを共有できる境界を優先して確認する。

### 最新：生成元の系譜による構築・接続の再監査（2026-11-11）

基準develop 6eed90d、作業branch codex/composition-construction-audit。app.jsは1,264→1,264行（0行変化）、非空白819行。製品分離の一単位として数えない。監査toolへconstructionOriginsを追加し、段階的なfactory／別名を実行せずに追えるようにした。詳細・生成元別の計測・次のCanvas実Scene recordの候補と検証条件は[構築依存の再監査](bootstrap-boundary-audit.md)の先頭を参照する。

構築114文／468非空白行が中心であり、CanvasInteraction由来15生成・74行・21束縛、CanvasDisplay由来10生成・49行・37束縛は複数段階に分かれる。同じnamespaceという理由だけで一つの巨大factoryへ集めない。一律中継moduleや微小delegateだけの分離を繰り返すのではなく、実ownerの完成recordと限定した利用契約の共有を次に検討する。候補の実装はまだ行っていない。

監査関連6件・全単体2,511件成功。構文639fileは成功（exit 0）。旧監査field全体の同値と製品／E2E不変を照合した。この単位ではE2Eを再実行せず、直前6eed90dの関連504件と最後の全体589件成功を今回の再実行として扱わない。週枠残量50%未満で新規分離を停止し、検証・Commit／Push・developの後、mainを最後に反映する方針を維持する。

### 最新：履歴の段階的生成と早期操作port（2026-11-11）

HistoryController.prepare（src/editing/history_controller.js）は、早期に渡すrecord／createBlockHistoryと後段の実履歴生成を同じownerで接続する。prepareはclosureと凍結portだけを生成し、model／scope／DOMを読まず、履歴stackを作らない。createForWorkspaceは従来位置で同名の生factoryを同じnamespace receiver・一引数で呼び、成功した実featureをそのまま返す。外部生成物をsetterで登録する方式や、別の履歴stack／session／app contextは追加しない。

recordは既定label「変更」と一引数、createBlockHistoryは零引数を維持し、実featureをmember receiverとして呼ぶ。返値・元例外・余剰引数の破棄、生成前の旧historyFeature初期化前ReferenceErrorを維持する。生成失敗では完成済みfeatureを置き換えず、準備単位は独立する。Document／Blockの履歴選択、復元中の記録抑止、profiling、上限80・同一snapshot／Undo／Redo・通知順と保存形式v26は既存の実APIに残す。app.jsは早期portを接続して後段に実featureを生成し、実controllerを従来どおり共有する。新fileやloader／test一覧変更はない。

app.jsは1,265→1,264行（1行減）、非空白820→819行。root243→242文、417→418束縛、依存辺1,091→1,090。二つのhoisted委譲を一つのcold準備に置換したため、委譲13→11行、構築467→468行となる。別名・設定99行とtest hooks158行は不変。束縛数の増加を隠さず、行数削減より初期化と操作の所有を優先する。200〜500行の全体目標は未完了。

履歴関連21件・構文639file・全単体2,508件・通常二経路とtest経路の起動が成功。新規三テストは実Document／Block stackとlive scope・復元抑止・profiling・元例外、coldな生成と成功時のみの公開・独立性、receiver／引数数／既定値／返値を確認する。既存の期待値は変更しない。準備生成・旧二関数とnative factory呼出しを逆展開したroot ASTが基準と同じこと、生history APIのASTとfree identifier集合が不変なことも照合した。関連E2E504件（40file、9.0m、exit 0）も成功。709入力と開始HEAD不変、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。全体589件の直近成功はdevelop f0a7954（30.0分）であり、この単位の関連検証とは区別する。

基準develop 141a63a、作業branch codex/history-preparation、開始時週枠残量90%。証跡はTEMP cad-history-preparation-{focused,check,unit,smoke,e2e}.logとaudit／selection／source-hashes JSON。mainは残量50%未満での停止時の最後に反映する。

今回、共通五依存を十九driverへ補う汎用BrowserTestSupport案は不採用とした。試算ではapp.jsが9行減る一方で190行の中継moduleが増え、各driver schemaを二重管理する。製品source／loaderへは導入しない。今後も一律wrapperや微小な委譲移動を繰り返すのでなく、実ownerが同時に構築・接続できる機能群と依存の共有を先に再監査する。単に行数を稼ぐ新bootstrapや巨大contextを作らない。

### 最新：実support recordからの公開契約生成をBrowserTestApiへ集約（2026-11-11）

BrowserTestApi.createFromSupportRecordsは、実driverのsupport recordから既存の公開契約を組み立てる。Canvasのdisplay／rendering／観測、Constraintのconstraints／referenceCases、Documentのdocuments／Sketch削除、Trimの三fixture、Splineのsetup／transfer、画像とParameterの各APIへの対応づけをsrc/testing/browser_test_api.jsが担当する。app.jsは実recordを渡し、別driverへの接続に必要なCanvas displayとconstraint status readerのみを引き続き明示的に受け渡す。driverの生成やtest-mode判定、window.__jot2dTestへの代入はapp.jsの元の段階に残す。

対象は実起動でObject.isFrozen=true、own data property・writable=false／configurable=falseと確認した七record・二十一項目に限定する。これらの値の読取りを後段へ移しても実API／callbackの参照は同じである。getter・可変snapshotへ同じ整理を一般化しない。各groupの対応づけ後は既存createWithPropertiesを一引数で呼び、call(this, ...)により呼出し元のfactory receiverを渡す。従来のcreate／createWithPropertiesは変更しない。公開Objectのprototype・全keyの順序／属性／実function同一性、leaf lookup／spreadの順序と衝突時の優先、元例外とRHS完了後の公開を維持する。callbackを包み直したり、組立て時に実行したりしない。

この境界はテストAPIの対応づけだけを担当し、model／scope／Selection／sessionやDOM、履歴、実driverの生成は所有しない。汎用app contextや新しいmodel・cache・listenerは追加しない。通常二経路では公開APIを生成せず、test queryのある既存経路でだけ同じ位置に公開する。既存UIと保存形式v26、script loader／一覧は維持する。

app.jsは1,269→1,265行（4行減）、非空白824→820行。test hooks162→158行、同scopeの束縛39→28（11減）。root243文・417束縛・構文依存辺1,091、構築467行・別名／設定99行・委譲13行は不変。原driver生成は二十のwindow直接呼出しのcallee／引数／順序が同一で、二つのbareな後段creatorも変更していない。全test setupを別の大きなbootstrapへ移さず、公開に必要なprivate項目の知識を実契約ownerへ集める一単位である。200〜500行の全体目標は未完了。

新規二テストで、全key／descriptor／function参照・prototype・lookup順・spread衝突の優先、liveな返値・引数・public receiver、失敗時の同じ例外／読取り順と未公開を検証する。実起動では七factoryの実戻り値をそのまま返す読取り用captureを別browserのapp responseへ挿入し、二十一data項目を前後で照合した。同じ実recordから基準e150be6の旧公開式を実行した結果と、新公開APIの全204項目のkey／属性／prototype／値参照が一致することも照合した。診断は製品sourceや通常E2Eには残さない。新methodとnamespaceへの公開を除くASTは基準と等しく、root十三編集／既存test-mode guard／公開位置／free identifier集合とload・E2E一覧も不変である。

構文639file・全単体2,505件・関連E2E504件（40file、8.9m、exit 0）が成功。709入力と開始HEAD不変、一覧504件、CAD filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合済み。基準develop e150be6、作業branch codex/browser-support-publication、開始時週枠残量92%。構文639file・公開関連10件・全単体2,505件・起動3経路が成功。関連40file・504件の成功と、709入力・開始HEAD不変を確認した。今回の公開204項目の実参照同一性と生成不変の証明を伴う関連検証を、直前e150be6の関連504件成功（8.9分）および最後の全体589件成功（develop f0a7954、30.0分）と区別する。証跡はTEMP cad-browser-support-publication-{focused,check,unit,smoke,e2e}.logとbefore／after／audit／selection／source-hashes JSONに保持する。週枠残量50%未満で新規分離を停止し、mainは停止時の最後に反映する。

### 最新：Annotationの生成とbounds・resize・reset・syncを実component ownerへ集約（2026-11-11）

AnnotationFeature.prepareは、注記の既存生成段階と遅延操作の接続を担当する。prepareForWorkspaceの既存query／constrained drag／Featureの段階は維持し、成功した実Featureのみを保持する。createEditorForEditing／createDragForEditingは同じ実Featureのfactoryをmember receiverで呼び、成功した実Editor record／Dragのみを保持して、その実recordをそのまま返す。raw Featureを複製したfacadeで置き換えず、他機能は従来どおり実APIを直接受け取る。生成に失敗した場合は前に完成したcomponentを置き換えない。setterで外からcomponentを登録する方式にはしない。

annotationBoundsは実spatialへ全引数をmember callし、resizeEnabledは実Dragへ一引数、resetDragとsyncInputは実Drag／実Editorのcontrollerへ零引数をmember callする。返値・元例外・余剰引数の破棄、Workspace／bound editing scope、実componentのObject同一性を維持する。未生成時は、bounds／Feature reader／Editor・Drag生成で旧annotationFeature、resize／resetで旧annotationDrag、syncで旧annotationInputControllerの初期化前ReferenceErrorを維持する。Editor recordのcontrollerはObject.freezeしたown data propertyであり、root aliasからの読取りを同じ完成recordのfield読取りへ移しても対象は変わらない。

prepared createConstrainedDragForFeatureの既定readFeature、Feature生成の既定resizeEnabled、Editor生成の既定resetDragは実ownerの遅延portへ接続する。default propertyより後にoptionsを展開し、明示callback／undefined／nullによる上書きを維持する。native query・Feature・Editor・Dragの生成位置と公開→bind／start順は変えない。早期prepareはclosureとfrozen APIだけを生成し、model・DOM・viewport／scopeや未完成componentを読まない。モード／Pending／拘束targetを組み合わせるresize UI条件はapp.jsに残す。生のcreate／createForEditing／prepareForWorkspace等は変更せず、新しいmodel・Selection・scope・cache・listener／global contextは追加しない。UIと保存形式v26も維持する。

app.jsは1,271→1,269行（2行減）、非空白826→824行。root243文・417束縛は不変、構文依存辺1,094→1,091、構築468→467行・委譲14→13行。別名／設定99行・test hooks162行は不変。構築文112→113は早期のcold prepare一つを追加した分であり、native componentの生成を移動したり増やしたりしていない。減行よりも五つの遅延接続を実生成ownerへ寄せる単位であり、200〜500行の全体目標は未完了。

新規四テストは、未生成時guardとcoldな生成順・実record同一性、native constrained dragのvirtual geometry／leader移動とlive scale／元例外、実member receiver・引数・返値、factory失敗時の完成component保持とcontext独立性、明示callback／undefined／nullの上書きを検証する。callback上書きfixtureはケースごとに生成し、freeze済みrendererを再構築する初期fixtureの問題のみ修正した。既存の期待値は緩めていない。新しいprepare関数とnamespaceへの公開だけを除いたASTが基準と等しく、全ての従来APIは不変。root十四編集・free identifier集合・load／E2E一覧不変も照合した。

構文639file・全単体2,503件・関連E2E504件（40file、8.9m、exit 0）が成功。709入力と開始HEAD不変、一覧504件、CAD filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合済み。基準develop f0a7954、作業branch codex/annotation-component-ownership、開始時週枠残量92%。構文639file・注記関連27件・全単体2,503件・通常二経路／test一経路の起動が成功。注記専用のanchor／display-sizeを含む関連40file・504件の成功と、709入力・開始HEAD不変を確認した。直前の全体589件成功（develop f0a7954、code b2905a1のtree、30.0分）と今回の関連検証を区別する。証跡はTEMP cad-annotation-component-ownership-{focused,check,unit,smoke,e2e}.logとaudit／selection／source-hashes JSONに保持する。週枠残量50%未満で新規分離を停止し、mainは停止時の最後に反映する。

### 最新：単一機能の固定既定値を各組立てownerへ移管（2026-11-11）

app.jsから単一の機能へ渡していた固定の既定値は、その機能の組立てAPIが担当する。共有の数値基準、実行時に求める最小長、保存version等の接続はapp側に残し、全設定を別の汎用contextへ集めない。既定値を持つのは以下のapplication向け境界であり、生の計算・描画・履歴APIへ同じ変更を広げない。

| 担当 | 入力の既定値 | 意味 |
| --- | --- | --- |
| HistoryController.createForWorkspace | limit=80 | Document／Blockそれぞれの履歴上限 |
| SelectionEditingFeature.createForEditing | pasteOffsetScreenPx=24 | 貼り付けの画面上の間隔 |
| BasicDrawingToolsのediting.createCenterline | parallelTolerance=1e-5 | 中心線の平行判定に渡す許容値 |
| SketchSolvingFeatureのcontext.createSolving | maxPasses=20、relativeTolerance=1e-7 | Parameter feedbackの反復上限と収束判定 |
| GeometryDragFeature.createForWorkspace | previewMaxModelError=0.125 | native DragSolver／DragEditingへ共通で渡すモデル誤差上限 |
| CanvasDisplayのprepared workspace.createSceneForEditing | constructionExtensionScreenPx=12 | 補助線の画面上の延長量 |

前五者はdestructuringの既定値であり、未指定／undefinedに既定値を適用し、明示の数値・0・nullはそのまま保持する。Canvasの延長量はoptionsより先に既定propertyを置くため、未指定に12を補い、明示undefined／nullを含むoptionsの上書きは従来どおり保持する。各raw childへ渡す既定値、primitive／functionの同一性、引数key、生成・公開・bind／start順、Workspace／bound scopeは維持する。計算アルゴリズム、反復・許容値、UI、保存形式v26の変更はない。新しいstate・model・cache・listenerやglobal設定objectは作らない。

app.jsは1,280→1,271行（9行減）、非空白835→826行。root250→243文・424→417束縛、構文依存辺1,101→1,094。固定policy10→3行、構築470→468行、別名／設定99行・委譲14行・test hooks162行は不変。七つの固定値の受渡しを機能APIの既定値へ置き換える単位であり、200〜500行の全体目標は未完了。

六moduleの変更は六つのparameter defaultと一つのCanvas既定propertyのみであり、それらを除いたASTが基準と等しいことを照合した。rootも十三の予定編集だけと照合し、test／manifest／index／toolsは変更していない。通常起動を別browserで計測し、実EditHistory／ClipboardSession／CenterlineGeometry／ParameterStabilization／GeometryDragSolver／GeometryDragEditing／GeometryDisplayの七factoryが受ける既定値と呼出し回数が変更前後で一致し、browser errorがないことを確認した。診断wrapperは別browserのapp responseだけへ挿入し、製品sourceと通常E2Eには残さない。数値移動をなぞるだけの新テストは増やさず、既存単体と全E2Eで検証する。

構文639file・全単体2,499件・全E2E589件（50file、30.0m、exit 0）が成功。709入力と開始HEAD不変、全一覧589件、CAD filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合済み。基準develop eec3f9d、作業branch codex/feature-policy-defaults、開始時週枠残量93%。構文639file・全単体2,499件・通常二経路／test一経路の起動が成功。全50file・589件の成功と、709入力・開始HEAD不変を確認した。直前の全体589件成功（develop 0bbe1e6、27.2分）とは区別する。証跡はTEMP cad-feature-policy-defaults-{check,unit,smoke,e2e}.logとbefore／after／audit／selection／source-hashes JSONに保持する。週枠残量50%未満で新規分離を停止し、mainは停止時の最後に反映する。

### 最新：表示fitと寸法preview描画を実CanvasDisplay生成ownerへ集約（2026-11-11）

CanvasDisplay.prepareForWorkspaceから生成したDisplayは、createSceneForEditingが成功した実sceneを保持し、同じfitのfitVisibleGeometryToViewportを安定した操作入口として公開する。NavigationのfitVisibleGeometryがundefinedの場合はこの入口へ接続し、明示callbackとnullは従来どおりそのまま渡す。fitは同じmember receiverで一引数、padding既定96、返値・元例外・余剰引数の破棄を維持する。未生成時は旧drawingFitの初期化前ReferenceErrorとし、scene factory失敗で完成済みsceneを置き換えない。Bounds／viewport／visibility／現在scopeの読取りや幾何計算は従来の実fitが担当する。

同じDisplayのEditingWorkspaceは、createDimensionPreviewが成功した実previewを保持し、drawDimensionPreviewを公開する。実previewのdrawをmember receiverで零引数呼び、返値と元例外を維持する。未生成時は旧dimensionPreviewの初期化前ReferenceErrorを維持し、factory失敗では完成済みpreviewを残す。Pending・式評価・fillet描画は同じ実DimensionPreviewを使用する。実scene／previewの生成位置と、生factoryの返す実recordの同一性、公開後のbind／start順、描画・exportの順序は維持する。

これは実factoryと呼出し口を同じ既存ownerへ集める変更であり、setter-only holderや新しいmodel・Selection・scope・Pending・cacheは追加しない。原CanvasDisplay.create／createRendering、Navigation、Viewport、DimensionDisplay／DimensionPreviewの計算と描画アルゴリズムは変更しない。既存UIと保存形式v26も維持する。

app.jsは1,282→1,280行（2行減）、非空白837→835行。root252→250文・425→424束縛、構文依存辺1,105→1,101。委譲16→14行、構築471→470行、その他call37→38行、別名／設定99行・test hooks162行は不変。減行自体ではなく二つの描画操作の所有を実生成ownerへ移す単位であり、200〜500行の目標は未完了。

新規四テストではnative fitによる表示対象・現在scope・padding・viewport結果・例外、Navigationの既定／明示callback／null、失敗時の完成scene保持、native DimensionPreviewのPending／式評価／fillet、drawのreceiver・零引数・返値／元例外、preview生成失敗とworkspace独立性を確認する。新preview fixtureで欠けていた式評価依存を補って正常経路を検証した。既存期待値・閾値・timeoutは変更しない。

構文639file・全単体2,499件・関連E2E447件（38file、8.2m、exit 0）が成功。709入力と開始HEAD不変、一覧447件、CAD filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合済み。基準develop fe4a275、作業branch codex/canvas-display-operations、週枠残量94%。描画関連56件、全単体2,499件、通常二経路／test一経路の起動が成功。五つのroot編集だけであること、原create／createRenderingとNavigation／Viewport／DimensionDisplay／DimensionPreviewの不変、free identifier集合不変をsourceとASTで照合した。関連38file・447件の成功と、709入力・開始HEAD不変を確認した。直前全体589件成功（develop 0bbe1e6、27.2分）と今回の関連検証を区別する。証跡はTEMP cad-canvas-display-operations-{focused,check,unit,smoke,e2e}.logとaudit／selection／source-hashes JSONに保持する。週枠残量50%未満で新規分離を停止し、mainは停止時の最後に反映する。

### 最新：Parameter編集の削除guard・editor・適用処理を専用の組立てへ統合（2026-11-11）

ParameterEditingFeature（src/application/parameter_editing_feature.js）は、同じDocumentWorkspaceとPresentationを用いるパラメータ編集の生成・接続を担当する。prepareForWorkspaceで既存ParameterApplication.createDeletionGuardと実ParameterEditor.createForWorkspaceをこの順に生成し、guardと実editorを公開する。createApplicationは従来の後段位置で実ParameterApplication.createForWorkspaceを呼び、成功した実applicationのみを保持する。計算・復元・Blockへの伝播は既存ParameterApplication、dialog draft／DOM入力は既存ParameterEditorが所有し、組立て側へ複製しない。

prepareNamespaceと削除guardは捕捉したWorkspaceのcurrent関数を裸で呼び、編集UIには別のcurrentScope／readBlockEditorを遅延readerとして渡す。現在scopeと固定Documentを混同しない。languageは表示時に読む。editorのapplyDraftは同じ実applicationをmember receiverで呼び、全引数・返値・元例外をそのまま通す。生成前は旧parameterApplicationの初期化前ReferenceErrorを維持し、factory失敗では前に完成したapplicationを置き換えない。生成順・後段の適用処理生成位置・publish後のbind／start順は維持する。従来の二つのfactoryおよび生APIは変更しない。

ParameterNamespaceの公開値と適用factoryの完成recordはObject.freezeしたown data propertyであり、dimensionUsesExpressionとapplication／stabilizeDocumentの受渡しの読取り順変更は実関数・値を変えない。getterや可変値snapshotへの一般化はしない。新しいmodel・Selection・scope・cache・dialog draft・DOM listenerや汎用app contextは追加しない。UIと保存形式v26の変更はない。

app.jsは1,288→1,282行（6行減）、非空白843→837行。root253→252文・束縛425は不変、構文依存辺1,111→1,105、構築474→471行・別名／設定102→99行。委譲16行・test hooks162行は不変。二つの生成と後段適用接続を既存ownerへ渡す一単位であり、200〜500行の全体目標は未完了。

新規三テストは、実editor／dialog適用とnative ParameterApplicationを通した成功・求解失敗復元、Workspace／編集scope／明示namespaceとlive language、実applicationのreceiver・余剰引数・返値・元例外・失敗時公開・独立contextを検証する。新規test fixtureのensure関数に不要なbare-call前提がありnative applicationの正常member callで失敗したため、その前提のみ除いた。製品処理はこの検証修正のためには変更していない。

関連447件が成功（38file、7.8m、exit 0）。709入力と開始HEAD不変、一覧447件、CAD filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合済み。基準develop 0bbe1e6、作業branch codex/parameter-editing-assembly、週枠残量94%。構文639file・全単体2,495件・起動3経路が成功。関連38file・447件の成功と、709入力・開始HEAD不変を確認した。直前全体589件成功（b2619b0のtree、develop 0bbe1e6、27.2分）と今回の関連検証を区別する。TEMP cad-parameter-editing-{check,unit,smoke,e2e}.logとaudit／source-hashes／selection JSONに証跡を保持する。停止条件は週枠残量50%未満、mainは停止時の最後に反映する。

### 最新：読取・描画APIの重複別名28個を実所有元への参照へ整理（2026-11-11）

app.jsは、ConstraintReferences／SketchContext／Block catalog・projection／Geometry reads・creation／constraint insertion／Solve scope query／Viewport・Canvas surface／workspace layout／Dimension placement／Geometry display・bounds・fit等の実APIから、関数値を他機能へ渡す箇所で所有元のdata propertyを明示して読む。28個の重複した別名（未参照2個を含む）を外し、45参照を同じowner.propertyへ接続する。Object shorthandは元の引数名を保つ明示keyへ展開し、各子factoryが受け取る名前と実関数値を維持する。分離済みownerとの依存を明確にする段階であり、関数本体や機能の再分割を行わない。

対象は、実アプリの読取り専用診断でObject.isFrozen=true、own data property、関数値、writable=false／configurable=false、旧別名との同一性を確認した28値に限定する。getter、可変値のsnapshot、直接call／tag／new、所有元bindingのshadowは対象外。参照は宣言後のrootの値受渡し、または全体構築後に一度だけ呼ぶinstallTestHooks内に限定する。data propertyの読取り位置は別名の束縛時から受渡し時へ移るが、値は同じ変更不可の実関数であり、model読取りやcallbackを早期実行しない。裸／member call・返値／例外、引数key、Workspace／bound scope、factory／公開／bind／start順、既存UIと保存形式v26を維持する。新しいstate・model・scope・cache・listener／wrapper／登録setterや汎用app contextを追加しない。

app.jsは1,308→1,288行（20行減）、非空白863→843行。root268→253文・453→425束縛、別名／設定122→102行。構築474行・委譲16行・その他call37行・条件付きtest hooks162行は不変。構文依存辺1,138→1,111。十五の別名宣言を除き、一つの部分patternを維持した。空行削除や圧縮による減行ではなく、重複した値の束縛を取り除いた分である。200〜500行の全体目標は未完了。

基準bc39e2bのASTで対象bindingの全参照・callee／scope／初期化段階を確認し、値だけを同じreadonly propertyへ展開して純粋な別名宣言を除いたASTが変更後と一致することを照合した。編集planのbefore／after hash、全28 APIの前後のdata property descriptor、原module／test／一覧の不変、新しい未使用／未束縛参照なしも照合した。既存自動テストと実起動で検証し、変換をなぞるだけの単体テストは追加しない。診断は別browserのresponseへ読取りだけのprobeを挿入して行い、製品sourceや通常起動へprobeを残さない。構文637file・全単体2,492件・全E2E589件が成功（50file、27.2m、exit 0）。E2E実行中の707入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。28のreadonly function descriptorを前後で照合し、別名を展開したAST等価性・引数key／scope／callee receiver／初期化段階・原module／test／一覧の不変を確認した。TEMP cad-read-display-aliases-{check,unit,e2e,proof,smoke,before,after}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop bc39e2b、作業branch codex/read-display-port-aliases、開始時週枠残量95%。構文637file・全単体2,492件・起動3経路と前後の28 readonly property診断は成功済み。全50file・589件のE2Eが成功（27.2m）。707入力と開始HEADを固定し、TEMP cad-read-display-aliases-{check,unit,e2e,proof,smoke,before,after}.logとdescriptor／編集plan JSONに証跡を保持する。runnerはcad-read-display-aliases-run.ps1。全runner終了を回収済み。既存の全体検証7557059の全589件成功（27.2分）とは区別する。停止条件は週枠残量50%未満、mainは停止時に最新全体検証後、最後に反映・develop同期する。

### 最新：Sketch切替reset／表示切替／TreeとMenuの接続をnavigation生成ownerへ統合（2026-11-11）

SketchEditingFeature.prepareNavigation（src/application/sketch_editing_feature.js）は、従来のMoveとMenuに加え、実createForInteractionが返した完成editing／resetと、実createTreeForEditingが返した完成Tree recordを所有する。clearInteractionForSketchChange／toggleSketchVisibility／isSidebarHighlightedElement／startContextを安定した操作入口として提供し、closeContextは同じTreeの実menuへ接続する。rootのreset・Tree Controller・Menu・表示切替関数の四別名と三つの委譲、Tree hoverとKeyboardの局所bridgeを外す。実Tree viewは表示更新・幅・creation bindに必要なためrootに残す。

resetは同じreset.clearをmember receiverで零引数、表示切替は実commandのtoggleVisibilityを裸関数として一引数、強調照会は同じControllerのisHighlightedElementを一引数、hover clear・Menu start／closeは同じ実体をmember receiverで零引数呼出しする。返値・元例外・余剰引数の破棄と、未完成時の旧sketchInteractionReset／toggleSketchVisibilityCommand／sketchTreeController／sketchContextControllerの初期化前ReferenceErrorを維持する。従来からoptionalなclose／Move resetと、未生成moving照会のTypeErrorは維持する。

prepared creatorのclearInteractionForSketchChange／clearTreeHover省略時だけ所有元の入口を接続し、明示した関数・undefinedを含むoptionsはspreadで従来どおり優先する。raw createForInteraction等のAPIは不変。編集・Treeの実factoryが成功した後だけ完成実体を保持し、初回失敗では未完成のまま、後続の生成失敗では以前の実体を保持する。Move生成・input bind、Tree生成・Menu startは同じroot位置で行い、完成後のstart例外でも実体を消さない。新しいreset／Controller／Menu／Selection／model・scope・listener／cacheや登録setter、汎用app contextを作らず、Workspace／bound scope・状態変更／履歴／UIと保存形式v26は各既存ownerに残す。

app.jsは1,310→1,308行（2行減）、非空白865→863行。root270→268文・457→453束縛。委譲19→16行、別名／設定121→122行、構築474行・その他call37行・条件付きtest hooks162行は不変。構文依存辺1,142→1,138。実componentの生成と操作入口の所有元を揃えた段階であり、200〜500行の全体目標は未完了。

SketchEditingFeature単体へ4件を追加。初期化guardと明示callback／undefined優先、実activateによる同じSelection／pointerとreset順・途中失敗、実commandの裸呼出し、Tree Controller／Menuのmember receiver・引数数／返値と元例外、独立したprepare、編集／Treeの初回と再構築失敗時に完成実体だけを保持する境界を確認する。root十編集以外とraw SketchCommand／Tree／View／Menu本体の不変、元のparameter／引数と裸toggle、callback優先のspread順、新しい未使用／未束縛／初期化前root参照なしを照合した。構文637file・全単体2,492件・focused25件・関連E2E447件が成功（38file、7.7m、exit 0）。E2E実行中の707入力と開始HEAD不変、選択38fileの一覧447件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-sketch-navigation-ownership-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、直近の全体検証7557059の全589件成功（27.2分）とは区別する。

基準develop 44ac8f1、作業branch codex/sketch-navigation-ownership、開始時週枠残量96%。構文637file・全単体2,492件・focused25件・起動3経路は成功済み。関連38file・447件が成功（7.7m）。707入力と開始HEADを固定し、TEMP cad-sketch-navigation-ownership-{check,unit,focused,e2e,proof,smoke}.logに証跡を保持する。runnerはcad-sketch-navigation-ownership-run.ps1。全runner終了を回収済み。直近の全体検証7557059の全589件成功（27.2分）とは区別する。停止条件は週枠残量50%未満、mainは停止時に最新全体検証後、最後に反映・develop同期する。

### 最新：Toolbarの選択照会と編集可否の組立てをPresentationへ集約（2026-11-11）

PresentationFeature.createToolbar().prepareControls().createForSelection（src/application/presentation_feature.js）は、PropertiesDisplayが返す実selection照会と実SketchContextを受け、visibilityTargets／visibilityIsHiddenとcanEditSketch／constraintSketchId／elementSketchIdを既存Toolbar Viewへ接続する。対象のkindがconstraintの場合だけconstraintSketchId、それ以外はelementSketchIdを一度選び、その結果だけをcanEditSketchへ裸呼出しで渡す。旧rootの同じarrow本体・一引数・条件分岐と返値／元例外を維持し、新しい編集可否の規則やfallbackを追加しない。

既存createPreparedControlsへ同じ選択照会関数と同じcursor.updateを渡し、同じ位置でView→CommandStatusを生成して完成後だけ公開する。早期のbutton registry／Cursor生成、DOM再照会回避、既存createControls API、syncFlyoutsの省略時のdefaultと明示時の関数、raw ToolbarView／Cursor／PropertiesDisplay／SketchContextは維持する。生成時に選択・model／Sketchを読まず、表示更新時の照会・Sketch種別の迂回・permission短絡・Hidden表示／disable・履歴／flyout／cursorの順序はraw Viewに残す。原例外と部分DOM更新、Workspaceを操作時に読む既存Sketch関数を維持し、Selection／View／model・listener・cacheを複製しない。UI・操作・保存形式v26は不変。

app.jsは1,313→1,310行（3行減）、非空白868→865行。root269→270文（選択照会recordの別名宣言を追加）、460→457束縛。構築474行・別名／設定121行・委譲19行・条件付きtest hooks162行は不変、その他call40→37行。構文依存辺1,141→1,142であり、すべての構文指標が減るとは扱わない。rootから三つのSketch照会とvisibilityTargetsの別名を外し、共有selection recordを渡して表示機能が同じ依存を選ぶ構成へ整理した段階で、200〜500行の全体目標は未完了。

PresentationFeature単体へ3件を追加。raw接続と新しい組立てで、実View／Status／Cursor、liveな選択・permission／Hidden変更、Sketch迂回、拘束／Geometryの所属選択と短絡・一引数の裸呼出し、non-geometry／空選択、照会例外と部分DOM更新、flyoutの既存default、cold構築とView→Statusの元例外を比較する。root五編集以外と既存Toolbar／Properties／Sketch／Cursorの不変、旧permission arrowのAST同一、新しい未使用／未束縛／初期化前selection参照なしを照合した。構文637file・全単体2,488件・focused38件・関連E2E447件が成功（38file、7.7m、exit 0）。E2E実行中の707入力と開始HEAD不変、選択38fileの一覧447件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-toolbar-selection-assembly-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、直近の全体検証7557059の全589件成功（27.2分）とは区別する。

基準develop a8946b6、作業branch codex/toolbar-selection-assembly、開始時週枠残量96%。構文637file・全単体2,488件・focused38件・起動3経路は成功済み。関連38file・447件が成功（7.7m）。707入力と開始HEADを固定し、TEMP cad-toolbar-selection-assembly-{check,unit,focused,e2e,proof,smoke}.logに証跡を保持する。runnerはcad-toolbar-selection-assembly-run.ps1。全runner終了を回収済み。直近の全体検証7557059の全589件成功（27.2分）とは区別する。停止条件は週枠残量50%未満、mainは停止時に最新全体検証後、最後に反映・develop同期する。

### 最新：Canvasの表示・作図・性能観測の組立てをCanvasTestDriverへ集約（2026-11-11）

CanvasTestDriver.createBrowserSupportForScene（src/testing/canvas_test_driver.js）は、既存createForSceneによるdisplay／rendering支援を生成した後、同じCanvasViewControls・Lifecycle／OperationSessions・DrawingSnap・Workspace・Document persistence・Commit・Selection reader・profiler／schedulerから既存のviewObservation／authoringObservation／interactionProfilingTestApiを生成し、実APIを凍結recordで返す。追加のobservations入力はこのCanvas観測に必要な六つの既存owner／readerに限定し、他domainのtest fixtureや汎用app contextを受け取らない。raw createForSceneと各個別create API・観測計算・public browser test API名を維持する。

三つの観測APIの確保は、従来の別々の位置から同じcreateForScene直後へ前進する。各raw constructorは関数／methodとObject.freezeによるAPIの確保だけで、model／scope／DOM・計測器を読んだりcallbackを実行したりしないことをASTとcold構築テストで照合した。全test constructorの絶対位置が不変とは扱わない。観測時のWorkspace.current読取り順、作図pending／targets・snap／Centerlineのlive値、metadata serialize／decorateと性能readerの裸呼出し、選択の実reader、pointer flush→profiler startのmember呼出し順・元例外を維持する。実display／renderingの同一性を保ち、model／Selection／session／計測器・cacheを複製しない。rootのtest query条件内でだけ生成し、全test支援完成後の一回の__jot2dTest公開、通常起動・UI・操作・保存形式v26は不変。

app.jsは1,316→1,313行（3行減）、非空白871→868行。条件付きtest hooks165→162行。root269文・460束縛、構築474行・別名／設定121行・委譲19行は不変。構文依存辺1,143→1,141。Canvas観測の構築と共有依存の選択を既存testing ownerへ揃えた段階であり、200〜500行の全体目標は未完了。

CanvasTestDriver単体へ2件を追加。raw構成と新しい組立てでcoldな生成、liveなscope／mode／pending／view変更、観測結果と読取り順の一致・pointer snapshotの独立、実profiler／scheduler、失敗flush時の既存profile保持、scene構築の元例外を検証する。root五編集以外、raw scene／三観測本体の不変、全scene入力と三観測の各入力が同じowner／関数であること、三観測constructorがObject.freeze以外の操作を行わないことを照合した。構文637file・全単体2,485件・focused14件・関連E2E447件が成功（38file、7.7m、exit 0）。E2E実行中の707入力と開始HEAD不変、選択38fileの一覧447件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-canvas-test-observation-assembly-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、直近の全体検証7557059の全589件成功（27.2分）とは区別する。

基準develop 6b35b90、作業branch codex/canvas-test-observation-assembly、開始時週枠残量97%。構文637file・全単体2,485件・focused14件・起動3経路は成功済み。関連38file・447件が成功（7.7m）。707入力と開始HEADを固定し、TEMP cad-canvas-test-observation-assembly-{check,unit,focused,e2e,proof,smoke}.logに証跡を保持する。runnerはcad-canvas-test-observation-assembly-run.ps1。全runner終了を回収済み。直近の全体検証7557059の全589件成功（27.2分）とは区別する。停止条件は週枠残量50%未満、mainは停止時に最新全体検証後、最後に反映・develop同期する。

### 最新：拘束操作の安定した入口を実command／Viewの生成ownerへ統合（2026-11-11）

ConstraintEditing.prepare（src/application/constraint_editing.js）は、実createForWorkspaceを従来の位置で生成するcreatorと、取消／距離入力開始／距離解決開始／Controls更新／通常確定／重複除外確定／距離拘束確定の七つの安定した入口を提供する。prepare自体は関数と凍結APIを確保するだけで、Workspace／command／Viewやlistenerを生成せず、model・scope・UI・callbackを読まない。後段creatorは既存の実Workspace featureの生成が成功した後だけ同じ完成実体をprivateに保持し、実体そのものを返す。外部生成物を登録するsetterや汎用app contextを追加しない。

createForWorkspaceが従来から所有する成功済みCommit／Intentはその既存private変数に残す。追加のcommitCommand getterは同じ実commandを操作時に返し、未完成なら旧constraintCommitCommandの初期化前ReferenceErrorを送出する。prepared側にCommit stateを複製しない。七入口は旧rootと同じparameter／引数数を保ち、取消とvalue inputは一引数、distance resolutionは二引数、Controls更新は零引数で返値を捨て、三つの確定は全引数を渡す。各実command／Viewをmember receiverとして呼び、戻り値と元例外を維持する。feature生成前は旧constraintTargetCommand／dimensionPlacementCommand／constraintControlsView／constraintCommitCommandのbinding名を含むReferenceErrorを保つ。

実Target／Dimension placement／Controlsと後段Commitの生成位置・順序、完成後だけのCommit公開、拒否／部分更新／UI・履歴の手順は既存ownerに残す。初回feature構築失敗では未初期化のまま、再構築失敗では以前の完成featureを保持する。各prepareは独立し、model／Selection／session／solver・cacheを追加しない。pending取消は既存OperationSessions、固定操作は既存Fixed ownerに残す。Document reset／性能照会等に必要な実Commitのroot参照は残る。UI・操作・保存形式v26は不変。

app.jsは1,320→1,316行（4行減）、非空白875→871行。root275→269文、束縛460は不変（Controls View別名を除きcreator別名を追加）。委譲26→19行、構築471→474行（早期prepareの三行を追加）、別名・設定121行・条件付きtest hooks165行は不変。構文依存辺1,153→1,143。実componentの生成位置を保って七つのroot委譲を所有元へ揃えた段階であり、200〜500行の全体目標は未完了。

既存ConstraintEditing単体へ4件を追加。featureとCommitの二段階の初期化guard、独立したprepare、実所有commandの同一性、三つの確定の可変長引数／receiver／返値／元例外、TargetとViewの引数数・更新のvoid、初回／再構築失敗時の公開境界と成功済みCommit保持を確認する。root九編集以外、既存feature／子constructor・raw command／View本体の不変、七入口のparameter／引数／void、新しい未使用／未束縛／初期化前root参照の追加なしを照合した。構文637file・全単体2,483件・focused49件・関連E2E447件が成功（38file、7.8m、exit 0）。E2E実行中の707入力と開始HEAD不変、選択38fileの一覧447件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-operation-ownership-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、直前の基準develop 7557059の全589件成功（27.2分）とは区別する。

基準develop 7557059、作業branch codex/constraint-operation-ownership、開始時週枠残量97%。構文637file・全単体2,483件・focused49件・起動3経路は成功済み。関連は既存37fileにhead-symmetryを加えた38file・447件が成功（7.8m）。707入力と開始HEADを固定し、TEMP cad-constraint-operation-ownership-{check,unit,focused,e2e,proof,smoke}.logに証跡を保持する。runnerはcad-constraint-operation-ownership-run.ps1。全runner終了を回収済み。直前の基準develop 7557059の全589件成功（27.2分）とは区別する。停止条件は週枠残量50%未満、mainは停止時に最新全体検証後、最後に反映・develop同期する。

### 最新：参照拘束の妥当性と求解準備の組立てを求解機能へ集約（2026-11-11）

SketchSolvingFeature.prepareWithReferencesForWorkspace（src/application/sketch_solving_feature.js）は、DocumentWorkspace／Geometry read／Constraint references／solver／PointUsage／Presentationの六つの既存ownerから、実ReferenceConstraintStateと既存prepareForWorkspaceによる実求解準備をこの順に生成し、同じreferenceStateとsolveState／createContextForWorkspace／solveAndRefreshを凍結recordで返す。appは参照妥当性を別途構築せず、返された同じ実体をSketch投影・求解・Tree・Block・Document resetとtestへ共有する。参照診断のMapと求解結果のMapは別々の既存ownerに残り、第二のmodel／solver／session／解析cacheや登録setter、汎用app contextを追加しない。

ReferenceConstraintStateの生成位置は従来のまま。求解結果Mapを作るSketchSolving.createStateだけはその直後へ前進する。この二つのraw constructorはMap確保とObject.freezeによるAPI生成だけで、Workspace／Sketch・Solver・UI・callback・listenerを読んだり実行したりしないことをASTで照合した。全constructorの絶対位置が不変とは扱わない。Query／Analysis／Redundancy、後段求解とParameter構築、bind／startは従来の位置に残る。旧prepareForWorkspace／createContextForWorkspace／createForWorkspace等のAPI、各raw constructorと妥当性・求解アルゴリズムは維持する。Workspace.current、Annotation仮scope、bound editing scope、元のguard・member receiver・可変長引数・返値／例外、UI・履歴・保存形式v26は不変。

app.jsは1,323→1,320行（3行減）、非空白878→875行。root276→275文・461→460束縛。構築473→471行、別名・設定122→121行、委譲26行・条件付きtest hooks165行は不変。構文依存辺1,159→1,153。appから参照状態の三入力の選択と別個の求解準備の接続を外し、実体の生成・共有を求解機能の組立てへ揃えた段階であり、200〜500行の全体目標は未完了。

既存SketchSolvingFeature単体へ3件を追加。coldな構築とcontext間の診断／結果state独立、操作時に読むscope切替後の参照診断更新、同じReference stateをQuery／Analysis／実求解まで使うこと、初期guard、参照生成失敗時に結果stateを作らないことと元例外を検証する。root三編集以外と既存feature本体・raw妥当性／求解／Analysis／scope query実装の不変、未使用／未束縛／初期化前root参照の追加なしを照合した。構文637file・全単体2,479件・focused20件・全E2E589件が成功（50file、27.2m、exit 0）。E2E実行中の707入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-solving-reference-assembly-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop 223a953、作業branch codex/solving-reference-assembly、開始時週枠残量98%。構文637file・全単体2,479件・focused20件・起動3経路は成功済み。生成位置変更の検証として全50file・589件のE2Eを実行して成功（27.2m）。707入力と開始HEADを固定し、TEMP cad-solving-reference-assembly-{check,unit,focused,e2e,proof,smoke}.logに証跡を保持する。実行runnerはcad-solving-reference-assembly-run.ps1。全runner終了を回収済み。停止条件は週枠残量50%未満、mainは停止時に最新の全体検証後、最後に反映・develop同期する。

### 最新：DocumentApplicationと遅延load／正規化入口を生成ownerへ統合（2026-11-11）

DocumentWorkspace.createReadContextのpersistence APIがnormalizeGeometryInstance／loadModelData／readRepairMessageを提供する。normalizeは生成済み実persistence bundleの同じ正規化関数を裸関数として呼び、既存のcreateApplicationが実DocumentApplicationを従来位置で生成し、成功後だけ同じcontext内に保持して同じobjectを返す。loadと修復messageは操作時にその実componentを読む。rootのDocumentApplication保持と二つの遅延委譲・修復getter callbackを外し、History／File／Parameter／testへ同じ狭い操作APIを共有する。raw DocumentApplication／DocumentLoading／GeometryInstance codec／Snapshot実装は各既存folderに残す。

loadModelData(data, options = {})は旧rootと同じfresh default object、二引数のmember呼出し、余剰引数の破棄、返値と元例外を保つ。readRepairMessageは実componentのblockConstraintRepairMessageを毎回読む零引数のgetterで、getter receiver・動的な値・元例外を保つ。正規化はraw＋可変長引数を同じ裸関数へ渡し、元の既定resolver／index・Workspaceのactive Sketch読取りは実normalize関数が所有する。persistence生成前のnormalizeEditingGeometryInstance、Application生成前のdocumentApplicationに対応するReferenceErrorを維持する。

read contextごとに成功済み実Applicationを所有する。constructorやreadEditingScopeが失敗した場合は以前の完成Applicationを維持し、初回失敗では未生成guardを保つ。persistence bundleの再生成だけでは既存Applicationを消したり再生成したりしない。実Applicationが捕捉するbound target、load時のWorkspace活性化／reset・Tree保存復元・ID復元、失敗時の部分更新は従来のDocumentApplicationが所有する。新しいmodel／scope／session・snapshot形式・cache・listenerや外部登録setter、汎用app contextを作らない。生成・bind／start、UI・操作・保存形式v26は不変。

app.jsは1,326→1,323行（3行減）、非空白881→878行。root278→276文・462→461束縛。委譲30→26行、別名・設定121→122行、test hooks165行は不変。実createDocumentApplication呼出し自体は残り、戻り値のroot保持を外したため、その5行はAST分類上の構築からその他callへ移る（構築478→473行、その他call35→40行）。constructorの削減とは扱わない。構文依存辺1,166→1,159。実componentの生成と操作入口の所有先を揃えた段階であり、200〜500行の全体目標は未完了。

既存DocumentWorkspace単体へ4件を追加し、初期guardのbinding名、実codecでのlive正規化、実loadによる捕捉target／Tree順／Geometry参照・ID復元、member receiver・二引数・fresh default／null／余剰引数／返値・元例外、修復getterのlive読取り、context独立・初回と再構築失敗・成功後だけの公開・bundle再生成時のApplication保持を検証する。root六編集以外、既存生成と読込・正規化・保存アルゴリズム不変、元のparameter／引数／裸呼出し、未使用／未束縛／初期化前root参照の追加なしを照合した。構文637file・全単体2,476件・関連E2E445件が成功（37file、7.7m、exit 0）。関連E2E実行中の707入力と開始HEAD不変、選択37fileの一覧445件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-document-application-ownership-{check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、最後の全体検証b42e963の全589件成功（27.1分）とは区別する。

基準develop b42e963、作業branch codex/document-application-ownership、開始時週枠残量99%。関連E2Eは既存36fileにDXFを追加した37file・445件を選ぶ。直前の基準develop b42e963の全589件成功（27.1分）とは区別する。停止条件は残量50%未満、mainは停止時の最新全体検証後に最後に反映・同期する。

### 最新：選択削除とClipboardの生成・共有を選択編集の組立てへ統合（2026-11-11再開）

SelectionEditingFeature.createForEditing（src/application/selection_editing_feature.js）は、同じSelection・guard・Document／Read Services・Presentationから、既存DeletionFeatureとClipboardFeatureをこの順で生成し、実deletion／clipboardを凍結recordで返す。Cutが使うdeleteSelectionには、同じ実deletion.removeSelectionをそのまま接続する。削除計画・Geometry変更・履歴は既存削除owner、Clipboardのpayload・cut保持・paste graph・codecは各既存ownerに残る。新しいSelection・操作state・scope・Geometry・ID・snapshot・listenerは作らず、全アプリを扱えるcontextや登録setterは受け取らない。

rootは共有済みAnnotationFeature／BlockEditingFeature／DocumentWorkspaceの実persistence APIを渡し、組立て側がdimensions／renderer、Block scope ID／error、serialize／decorate／deserializeの同じ凍結data propertyを選ぶ。DocumentPersistenceはcreateReadContextが返す同じ読み取りAPIで、実codecは操作時に読む。DeletionのWorkspace.currentとClipboardのbound editingScope.current、Parameter側のWorkspace.currentを別々に保つ。45の既存子factory入力が同一参照または同じcallback本体であることを照合した。明示null／undefinedにfallbackを追加せず、裸callback・member receiver・引数数／default・返値・元例外、拒否時のpaste可能なcut payload保持、履歴・失敗復元・UI・保存形式v26を維持する。

rootの削除別名は、従来のClipboard生成前から両feature完成後の束縛へ変わる。Clipboardの七つの子constructorは関数／既存stateの確保と凍結API生成のみで、生成時にmodel・scope・DOMを読まず、操作callbackやlistenerを実行しないことを照合した。両factoryの実行順、全引数と実componentを維持し、構築失敗は元例外をそのまま伝える。未完成の組立てrecordを返したり、新たなcatch／rollbackを加えたりしない。通常bind／startとtest guard／公開順は不変。全てのalias位置が不変であるとは扱わない。

app.jsは1,333→1,326行（7行減）、非空白887→881行。root280→278文・465→462束縛、構築・接続483→478行（116→115文）、別名・設定122→121行、委譲30行・test hooks165行は不変。二つのroot factoryの計45明示入力を一つの31入力へ整理し、codec APIの一つのbindingを追加する一方、四つの不要になった中間bindingを外す。Block queryはCanvasメニュー・test hooksにも必要なため維持する。構文依存辺1,177→1,166。新しい組立て入口が一段増える負担と引き換えに、共通依存とCut／削除APIの同一性を一か所で検証できる。独立依存数が45から31へ減ったという意味ではなく、200〜500行の全体目標は未完了。

新規境界単体4件で、順序／cold生成と実owner・codec・返却objectの同一性、実ClipboardSessionによるcopy／cutの保存→削除・拒否／throw時payload保持、Workspaceとbound scopeの区別・置換、両構築失敗の元例外・順序、明示null／undefinedを検証する。root六編集以外の全文一致、全45子入力のAST上の等価性、Clipboard七constructorのcold生成、raw Deletion／Clipboard本体と子実装不変、新しい未使用／未束縛／初期化前bindingなしを照合した。indexと構文／unit明示一覧・unified UIのscript順期待へ新module／unitを追加し、既存機能の期待値・性能閾値・timeoutは変更しない。構文637file・全単体2,472件・関連単体19件・全E2E589件が成功（全50file、27.1m、exit 0）。全E2E実行中の707入力と開始HEAD不変、全件一覧589件と無filterの全件数一致、CAD三filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路もbrowser errorなし。TEMP cad-selection-editing-assembly-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存機能の期待値・性能閾値・timeoutは変更していない。

再開時は週枠残量100%、main／develop local・originともc2edef192bbbcd5a6d8620417e9c000fae706390で同期・clean。最新のユーザー指示により停止条件を残量50%未満へ戻した。基準develop c2edef1、作業branch codex/selection-editing-assembly。新moduleは選択編集の組立てとしてsrc/application/へ置き、各計算・操作stateの既存folderを維持する。全体目標はactive・未完了。mainは停止時の最新全体検証後に最後に反映・同期する。

### 停止checkpoint：週枠残量4%（2026-11-11）

usage toolの週枠usedPercent 96、残量4%を確認し、合意した5%未満の停止条件に達したため、新しい分離を停止する。全体目標は未完了であり、クレジット回復後にユーザーの再開指示で継続する。app.jsは1,333行・非空白887行、root280文・465束縛、構築・接続483行・別名／設定122行・委譲30行・test hooks165行。数百行（目安200〜500行）には未到達である。空白削除や別の巨大bootstrapへの移動で数値を合わせない。

最新実装commitは399409b6ba378945a28e0ff48a20a67d49912e74、develop統合は4358a3edfad86964ffbec7146030f4075933e443。通常の主作業場所はC:/dev/cad（develop）、このgoalのmanaged作業場所はC:/Users/osamu/.codex/worktrees/app-refactoring-resume/cad。統合済みcodex/block-layout-read-ownerはlocal／originとも削除済み。本停止記録の後、developを先にPushし、最後にmainへrelease merge／Pushして、直ちにdevelopをmainへff-only同期／Pushする。停止記録とreleaseの最終commitはGit logとlocal／originのmain・developで確認する。

最新コードで構文635file・全単体2,468件・関連単体19件・全E2E589件が成功（全50file、27.4分、exit 0）。通常二経路／test一経路もbrowser errorなし。全E2E中の705入力と開始HEAD不変、全件一覧589件一致、CAD三filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空、検証した7fileのcanonical Git blobと実装commit／develop統合の一致を確認済み。証跡はTEMP cad-block-layout-read-owner-{check,unit,focused,e2e,proof,smoke}.log、同source-hashes／selection／e2e-verified／tested-blobs JSON。本停止作業はdocsのみで、runtime／test／検証runnerの全705入力を実装commitと照合し、再実行した検証と既存の成功結果を混同しない。テスト期待値・性能閾値・timeout・Solver数値policy・保存形式v26は不変。

次の対象は構築・接続483行を中心とする依存再監査。Document reset／Canvas編集入力／Clipboard／Deletion／Sketch navigation等の明示port数が多い箇所について、共有済みowner由来の依存と、その操作に固有の入力を区別する。raw関数を任意recordへ束ねるだけでは採用しない。Geometry Read ServicesへBlock layout生成を揃えた今回のように、実生成と共有依存を同じ責務へ集める。構築順の移動が必要ならcold生成と外部callback／DOM／model副作用を調べ、観測可能な順序、live read、scopeとObject同一性、guard・引数・receiver・返値・例外を証明する。小さな遅延委譲を移すだけで200〜500行に届くとは見積もらない。

再開時は、AGENTS.mdと本方針・最新仕様／テストを読み、usageの残量、両worktreeの変更状態、fetch後のmain／develop local・originの一致と祖先関係を確認する。managed worktreeは停止後のdevelopへdetachedで置くため、main上で実装せず、最新developから新しいcodex/* branchを作りruntime-version.jsを再生成する。サブエージェント・Computer Useは使わない。1単位ごとに検証・diff確認・Commit・作業branch／develop Pushとapp.jsの行数差を報告する。現在の成果で全体完了とせず、目標を縮小しない。

### 最新：Block境界・配置照会の生成をGeometry Read Servicesへ統合（2026-11-11）

GeometryReadServices.createBlockLayout（src/application/geometry_read_services.js）は、同じservicesが生成・共有するCatalog、Block Projection、Instance ProjectionとHatch queryの実関数から既存BlockLayoutを生成する。外部入力は操作時に使うannotationBoundsの一関数に限定する。appは同じ位置でこの入口を呼び、従来の四つの境界／配置照会を受け取る。計算本体はsrc/geometry/block_layout.jsに残し、既存のapplication／geometry配置を維持する。appのInstance ProjectionとHatch primitiveの二つの中間bindingは不要になる。

実Catalog／Projection／Instance／Hatchと注記readerの同一参照、raw BlockLayout.createのmember receiver・一引数・返値・元例外を保つ。生成時にDocument・Block定義・Geometry・scope・viewport・注記を読まず、新state／cache／ID／snapshot・listener・外部代入setter・汎用app contextを作らない。通常とHatch込みの両servicesから同じ入口を使え、definition置換・enabled Sketch・再帰cycle・派生形状・注記可視性・Hatchの既存計算方針を変えない。annotationBoundsの操作時参照、Workspace scopeとbound editing scope、配置時の回転／鏡像・中心と実Geometry同一性、UI・操作・保存形式v26は不変。既存servicesとBlockLayoutのraw APIを維持する。

Hatch primitiveの関数選択はrootの早いalias宣言からBlockLayout生成入口へ揃う。従来の二地点の間は、凍結Catalog／Projection／Read APIの通常fieldの選択と関数宣言だけであり、外部callbackやawaitを含まない。Hatch関数も凍結APIの通常data propertyであり、factoryとその副作用の順を保つ。全てのfield取得位置が不変であるとは扱わない。

app.jsは1,336→1,333行（3行減）、非空白890→887行。root281→280文・467→465束縛、構築・接続485→483行、別名・設定123→122行、委譲30行・test hooks165行は不変。BlockLayout生成のroot入力5→1、構文依存辺1,179→1,177。五関数を任意recordへ束ねるのではなく、実読み取りserviceの所有依存を内部で接続する。構築文数116自体は不変であり、200〜500行の全体目標は未完了。

既存Geometry Read Services単体へ2件を加え、通常／Hatch込みのcold生成、実Block境界・配置中心・anchor・回転、注記readerの遅延と元例外、定義置換と元Geometryの同一性、raw factoryへ渡す実owner／Hatch関数の同一性・receiver・返値・失敗時の無変更を確認した。rootの三編集以外、既存services factoryとBlockLayout／Projection／Catalog／Hatch本体の全文一致、凍結metadataだけの取得位置差、未使用／未束縛／初期化前root参照の追加なしを照合した。構文635file・全単体2,468件・関連単体19件・全E2E589件が成功（50file、27.4m、exit 0）。全E2E実行中の705入力と開始HEAD不変、選択全50fileの一覧589件が無指定の全件一覧と一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-block-layout-read-owner-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop 8ce4271、作業branch codex/block-layout-read-owner、開始時週枠残量5%。全50file・589件のE2Eを選択する。停止条件に達した場合、この最新コードの全体検証後に停止記録をCommit・Pushし、developの後にmainを反映・同期して再開地点を残す。

### 最新：ヒット判定の生成をCanvas操作sessionの組立てへ統合（2026-11-11）

CanvasInteractionFeatureの操作sessionがcreateSceneWithAnnotationsを提供し、保持済みRead Services・同じ実Canvas基盤・同じ実操作sessionを既存CanvasHitInteractionへ接続する。appはDocumentWorkspace、viewport、寸法scope・表示・label、注記bounds・空間query、operand値の八入力だけを渡す。rootでRead Services／Canvas基盤／sessionの三依存を選び直さず、入力の生成とそのscope policy／hit queryを同じ既存application ownerへ揃える。Canvas描画器・GeometryHitQuery・OperandHitQuery・注記判定の実装は従来の所有先に残す。

基盤と操作sessionの凍結APIは、それぞれ従来と同じObject.freezeの結果をconstで命名して返す。二重のrecordやSelection／Pending／Target／Pointerの複製を作らず、sceneへ渡すinteractionとsessionsはappが受け取る実objectと同一である。追加の生成入口は公開後だけ呼べるため、基盤→操作session→同じ位置でのscene policy生成→後段query／入力bindの順を維持する。rootの八入力の同一参照とundefined／nullをそのまま渡し、raw factoryのmember receiver・一引数・返値・元例外を保つ。早期のscope／viewport読取り、model／session変更やlistener登録を増やさず、外部代入setter・新cache・汎用app contextを作らない。旧公開APIとヒット優先順、liveな操作mode／Pending／Target・Geometryと寸法のscope、注記activeOnlyの既存上書き規則、UI・保存形式v26は不変。

app.jsは1,337→1,336行（1行減）、非空白891→890行。root281文・467束縛は不変。構築・接続486→485行、別名・設定123行・委譲30行・test hooks165行は不変。scene生成のroot入力11→8、構文依存辺1,181→1,179。これは同じ実ownerの共有依存を、そのowner内で接続する整理であり、引数を新しい汎用recordに束ねるだけの変更ではない。一方で構築文数そのものは減っておらず、200〜500行への全体目標は未完了。

既存Canvas操作単体へ2件を追加し、raw factoryへ渡す全入力と実owner／sessionのObject同一性、返値・receiver・元例外と失敗時の無変更、実Scene／Queryのcold生成、操作mode／Pending／Targetのlive共有、scope置換・可視性・Geometry同一性・注記policy・scope例外とSelection無変更を確認した。rootの対象一箇所以外と、ownerの入口追加／凍結record命名以外、CanvasHitInteraction／GeometryHitQuery／OperandHitQuery本体の全文一致、未使用／未束縛／初期化前root参照の追加なしを照合した。構文635file・全単体2,466件・関連単体57件・関連E2E441件が成功（36file、7.6m、exit 0）。関連E2E実行中の705入力と開始HEAD不変、選択36fileの一覧441件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-canvas-scene-ownership-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、基準develop 9356788の全589件成功（27.2分）とは区別する。

基準develop 9356788、作業branch codex/canvas-scene-ownership、開始時週枠残量6%（関連E2E開始時5%）。関連E2Eは既存36file・441件を選択する。最後の全体検証9356788の全589件成功（27.2分）とは区別し、停止条件到達時は最新コードの全体検証後にdevelop→mainを反映・同期する。

### 最新：Geometryドラッグの開始・解除・描画照会を生成ownerへ統合（2026-11-11）

GeometryDragFeature.prepare（src/application/geometry_drag_feature.js）は、実ドラッグfeatureを生成しない段階で、plan構築・開始・解除の三操作と、Arc端点／Point／Centerの三つの描画照会を用意する。createForWorkspaceが同じ既存factoryを従来位置で呼び、成功した実featureだけをprivateに保持し、同じobjectを返す。実command・plan・editing・solverは従来の生成と所有を保つ。rootは注記ドラッグのbuild／begin、Canvas表示の三照会、削除とSketch切替のresetをこの入口へ接続する。Spline編集の照会は別ownerの既存callbackとして維持する。

plan構築は同じraw buildを裸関数で全引数を渡して呼び、開始は実commandへevent／planの二引数、解除は零引数、描画照会は元の固定引数でmember呼出しする。操作時のliveなscope／viewport・Object同一性、receiver・返値・元例外、生成前のbuildDragSession／geometryDrag相当のReferenceErrorを保つ。constructorが失敗しても以前の成功featureへ接続したままとし、未完成componentを公開しない。実feature公開からrootのcommand aliasまでに外部callbackやawaitを挟まない。prepareはclosureと凍結recordだけを生成し、model・scope・viewport・DOMを読書きせず、listenerを登録しない。独自drag session・Geometry・ID・snapshot・外部代入setter・汎用app contextは作らない。旧raw API・数値閾値・restore／onEnd・履歴・bind／start順、UI・保存形式v26は不変。

app.jsは1,338→1,337行（1行減）、非空白892→891行。root280→281文、467束縛不変、構築・接続487→486行、別名・設定123行・委譲30行・test hooks165行は不変。六つの狭い入口を実componentの生成ownerへ揃えた小単位であり、準備生成の一文が増えることも記録する。旧buildDragSessionの中間bindingは不要になった。行数の減少と構築複雑度の解消を同一視せず、200〜500行の全体目標は未完了。構文依存graphは全辺1,180→1,181、即時辺932→937、遅延構文辺248→244、遅延込み最大SCC191文は不変、即時SCCなし。これは実行順の安全性や実際の循環解消を証明せず、今回の所有境界の整理を依存総数削減とは扱わない。

既存Workspace単体の通常二経路にprepare経路を加えて同じ実dragの移動・scope切替・履歴・pointer cleanup・拒否・失敗／throwを検証する。追加3件で実Point sessionと描画照会／onEnd付きreset、生成前guard・cold準備、裸buildとcommand receiver／固定・可変長引数／返値／元例外、生成失敗時の旧target保持を確認した。rootの七箇所以外と既存factory／plan／editing／command／solver本体の全文一致、prepareのcold生成、raw Workspace factoryのreceiver非依存、未使用／未束縛／初期化前参照の追加なしを照合した。構文635file・全単体2,464件・関連単体15件・全E2E589件が成功（50file、27.2m、exit 0）。全E2E実行中の705入力と開始HEAD不変、選択全50fileの一覧589件が無指定の全件一覧と一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-geometry-drag-owner-ports-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop c856f8e、作業branch codex/geometry-drag-owner-ports、開始時週枠残量6%。この単位では全50file・589件のE2Eを選択する。停止条件到達時はこの検証を最新コードの根拠として停止記録を残し、developの後にmainを反映・同期する。

次の再監査は構築・接続486行を主対象とし、単純な遅延callbackの移管だけを続けない。現在のroot factory第一引数の明示property数はDocumentEditingReset 25、Canvas編集入力24、ClipboardとGeometryDrag 23、削除とSketch navigation 22。これは独立した依存数ではなく、引数recordを束ねるだけで削減したことにしない。既にあるDocumentWorkspace.createReadContextの凍結persistence API等、複数のraw依存の実所有者を確認し、生成段階とlive読取り・失敗境界を保って同じ責務の構築をまとめられる箇所を優先する。UI・モデル・操作resetが別々の責務のものを一つの万能contextへ混ぜず、追加の境界テストや構築が増えるデメリットも比較する。TEMP cad-geometry-drag-owner-ports-root-construction.{cjs,json}は今回のproperty一覧の再現資料であり、採用済み設計や削減見積りではない。

### 最新：Spline開始時の二つの解除操作を生成ownerへ統合（2026-11-11）

BasicDrawingTools.prepareのcreateSplineEditingは、同じ編集準備の実factoryを従来どおり裸関数として呼び、成功した実SplineEditCommandだけをprivateに保持し、同じobjectを返す。resetSplineEditingは操作時にその実componentのresetを零引数のmember呼出しで実行する。CanvasInteractionFeature.createは、preparePointerForEditingが実BlankCanvasGestureを生成した後にだけ同じobjectをprivateに保持し、resetBlankCandidateを公開する。こちらも操作時に同じ実componentのresetCandidateを零引数のmember呼出しで実行する。外部登録setter・独自session・Geometry・ID・snapshot・listenerや汎用app contextを追加しない。

appは二つの解除入口を既存Spline作図へ渡し、実Spline編集／Blank Gestureの生成位置と他の共有先を保つ。生成前は従来のsplineEditing／blankCanvasGesture相当のReferenceError、生成失敗時は以前の成功component、呼出しのreceiver・返値・元例外を維持する。Spline開始のresetEditing→resetBlankCandidateの順と、実reset本体は不変。Blankはcandidateだけを消してsuppressionを保持し、編集resetは実Spline編集sessionだけを解除する。明示された既存portやnullの扱いに新たなfallbackを加えない。Blank公開からrootへの返却までには関数宣言と凍結recordの生成しかなく、外部callbackやawaitを挟まない。生成・公開・bind／startの副作用順、UI・操作・履歴・保存形式v26は不変。旧raw factoryも維持する。

app.jsは1,339→1,338行（1行減）、非空白893→892行、root280文不変・465→467束縛。構築・接続488→487行、別名・設定123行、委譲30行、条件付きtest hooks165行は不変。rootの二つの解除callbackを各生成ownerの名前付き操作へ置き換えたためbindingは二つ増える。行数より所有境界を優先した小単位であり、200〜500行の全体目標は未完了。

既存BasicDrawingTools／CanvasInteractionFeature単体へ計4件を加え、実session解除とSpline開始からの接続、candidateとsuppressionの独立、生成前guard・失敗時の旧target保持、receiver・零引数・返値・例外を検証する。rootの四編集と両ownerへの追加以外の全文一致、raw SplineCommand／SplineEditCommand／BlankCanvasGesture不変、公開前後の順序、未使用／未束縛／初期化前参照の追加なしを照合した。構文635file・全単体2,461件・関連単体90件・関連E2E441件が成功（36file、7.1m、exit 0）。関連E2E実行中の705入力と開始HEAD不変、選択36fileの一覧441件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-spline-start-reset-ownership-{check,unit,focused,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、基準develop c44f5abの全589件成功（21.7分）とは区別する。

基準develop c44f5ab、作業branch codex/spline-start-reset-ownership、開始時週枠残量7%。関連E2Eは既存36file・441件を選択し、最後の全体検証c44f5abの589件成功（21.7分）と区別する。mainは停止時の最終全体検証後に最後に反映する。

### 最新：作図previewの五操作と段階生成を既存作図ownerへ集約（2026-11-10）

BasicDrawingTools.prepare（src/application/basic_drawing_tools.js）は、実componentをまだ生成せず、Geometry／Authoring／編集準備／Centerline／Trimを既存factoryで生成する段階的な入口と、五操作だけの凍結preview interfaceを返す。Geometry factoryは従来と同じ位置で呼び、createAuthoringとcreateAuthoringForEditingの成功後に実authoringを保持する。createEditingは実authoringのmember、Centerline／Trim factoryは従来どおり裸関数として呼び、成功後だけ実componentを保持して同じobjectを返す。独自の作図state・Geometry・ID・snapshot、外部代入setterや汎用app contextを作らない。

previewはsnapForDrawing(point)、linePreviewPoint(point, shiftKey)、readCenterline()、projectPointToCenterlineSupport(point)、computeTrimPreview(pointer)を提供する。Snap／Line／Trimは同じ実componentをmember呼出しし、Centerline本体は同じ参照を返し、projection helperは同じ裸関数を一引数で呼ぶ。引数の省略・余剰の扱い、返値・元例外、liveなScale／Workspace reader、生成前のauthoringTools／lineCommand／centerlineCommand／projectPointToCenterlineSupport／trimFeatureに対応するReferenceErrorを保つ。各段階の構築失敗では以前の成功componentを保持し、未完成componentを公開しない。

CanvasInteractionFeature.createOperationSessionsForAuthoring（src/application/canvas_interaction_feature.js）は、この五関数を同じ参照のまま既存createOperationSessionsへ渡す。Offset読取り・hits・取消・入力・toolbar等のその他portは変更せず、Preview→Pending→Target→Pointerの既存生成を同じ位置で行う。旧raw createOperationSessions、BasicDrawingToolsの各raw factoryと公開component APIは維持する。rootの五つのpreview callback接続とSnap／Trimの委譲、projection helperの中間bindingを外し、公開後にuser操作を受けるbind／startとtest guard／公開位置を保つ。

Lineとprojection helperの利用可能性は、実component生成成功時の公開へ揃う。従来のLine aliasまでの間は凍結APIの通常fieldの読取りと関数宣言のみで、projection aliasはCenterline生成直後の通常fieldである。外部callback呼出しやawaitを含まないことを照合し、constructorの副作用順を維持する。全てのalias宣言位置が不変とは扱わない。prepare自体はclosureと凍結recordのみを作り、Geometry作成・scope読取り・DOM／viewport照会を前倒ししない。UI・操作・保存形式v26は不変。

app.jsは1,342→1,339行（3行減）、非空白896→893行、root282→280文・465束縛不変。委譲30→28文・32→30非空白行、別名・設定124→123行、構築・接続488行とtest hooks165行は不変。rootの作図preview依存は五つの操作callbackから一つの狭いinterfaceとなり、componentの生成とそのpreview操作を同じ既存ownerへ揃えた。目安200〜500行の全体目標は未完了。

追加単体五件で、実Snap／Line／Centerline／Trimのpreview結果とScale更新、Geometry／IDの維持、生成前の拒否と後続生成失敗時の旧component保持、成功時の更新、member／裸関数のreceiverと引数・返値・元例外、Canvasへの五関数の同一参照・その他port・実sessionと構築失敗後の停止を確認する。rootは対象七編集以外が全文一致し、両moduleの旧factory本体・APIと低水準commandは変更しない。準備時のcold性、旧aliasまでの副作用なし、通常の凍結field、新しい初期化前・未使用・未束縛参照なしを照合する。構文635file・全単体2,457件・関連単体86件・全E2E589件が成功（50file、21.7m、exit 0）。全E2E実行中の705入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-preview-ports-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。実行後に追加単体file末尾の余分な空行だけを除去し、前後のAST完全一致を照合した。実行コードの変更はなく、空行除去だけによるテスト再実行は行っていない。

基準develop 6a689ea、作業branch codex/authoring-preview-ports、開始時週枠残量8%。直前の関連441件成功と、最後の全体検証4619cd2の全E2E589件成功（22.1分）を区別し、この単位では最新製品入力で全E2Eを実行する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：生成済みownerの十操作をrootへ直接接続（2026-11-10）

app.jsは、生成済みのDimensionDisplay.layout／painter.drawDimension、CanvasWorkspaceLayout.resizeCanvas、DeletionFeature.remove／removeSelection、ClipboardFeature.copyableSelectionPayload、ConstraintTargetCommand.operandClick、DimensionValueCommand.startEdit、ConstraintCommitCommand.markReference、ConstraintIntentResolver.resolveを直接選択して既存consumerへ接続する。各操作の実装は既存ownerにあり、rootの単純なmember呼出し十関数と、寸法painter／intent resolverの二つの中間bindingを外す。新しいcomponent・state・setter・module・汎用contextを追加しない。

選択する実component APIは凍結された通常fieldで、operationを呼ぶまで変わらない。対象のraw関数はthis／arguments／super／new.target／evalに依存せず、restの旧委譲は全引数を渡すもの、固定引数の旧委譲はraw関数と同じ引数・defaultを持つものに限定する。したがって裸callbackへ接続しても、内部のmember呼出し、操作時のliveなscope・既定値、返値・元例外、Geometryの同一性は維持される。rootのcallback名は既存consumerの設定名として維持するが、元のwrapperを保持するとは扱わない。bindingの全参照は各初期化完了後であり、初期化前参照が必要な他の委譲は一括置換しない。生成・公開・bind・startとtest guard／公開位置、通常UI・操作・保存形式v26は不変。

app.jsは1,348→1,342行（6行減）、非空白902→896行、root288→282文・467→465束縛。委譲40→30文・42→32非空白行、別名・設定89→93文・120→124行。構築・接続488行とtest hooks165行は不変。関数本体を別fileへ移すのではなく、既存の実操作APIと初期化順が確定した接続へ統一した。目安200〜500行の全体目標は未完了。

ASTでrootの対象十二編集以外が全文一致、各owner file本体が不変、十操作の凍結data property／receiverやargumentsへの非依存／全引数または同一parameter・default、全参照が初期化後であること、自由識別子一覧不変と新しい未使用bindingなしを照合する。既存の単体／E2Eの期待値とtest sourceは変更しない。構文635file・全単体2,452件・関連E2E441件が成功（36file、7.0m、exit 0）。関連E2E実行中の705入力と開始HEAD不変、選択36fileの一覧441件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-ready-owner-operations-{check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、最後の全体検証4619cd2の全589件成功（22.1分）とは区別する。

基準develop a8ff945、作業branch codex/ready-owner-operations、開始時週枠残量9%。今回の関連E2Eは既存の作図・取消・保存読込・UIに加え、直接選択するoperand click／startEditの固定拘束・slot寸法・bolt径操作を含めた36file・441件を選ぶ。直前の関連407件成功と、最後の全体検証4619cd2の全E2E589件成功（22.1分）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：作図用checkpointの遅延capture／restoreを生成ownerへ集約（2026-11-10）

GeometryMutationFeature.prepareForWorkspace（src/application/geometry_mutation_feature.js）は、実TransientAuthoringと後段createCheckpointに加え、作図用geometryCheckpoint（capture／restore）の安定した凍結interfaceを返す。既存位置のcreateCheckpointが実EditingCheckpointを生成し、成功したcomponentだけをprivateに公開して、その実objectを従来どおり返す。geometryCheckpointは操作時に完成済みcomponentのcaptureGeometry／restoreGeometryを選び、元と同じ裸関数呼出しで全引数・返値・元例外を保つ。raw関数をmember呼出しへ変えず、snapshotやgeometryを複製しない。

生成前は従来のsnapshotGeometryMutationState／restoreGeometryMutationStateの初期化前ReferenceErrorを維持する。初回の生成失敗では未初期化のまま、以後の生成失敗では以前の完成componentを保持する。同じ作図interfaceは次に成功したcomponentへ接続される。実EditingCheckpointの公開fieldは凍結された通常propertyであり、操作時の選択でも同じraw関数を得る。model値用captureValues／restoreValuesと、rootの実editingCheckpointの共有先は維持する。

appは一時作図とcheckpointを準備する従来の位置で作図interfaceを受け、BasicDrawingToolsへ直接渡す。後段checkpoint生成の位置は変えず、rootの二つの遅延callbackと二つのGeometry snapshot別名を外す。Workspace.current、Geometry Object同一性・配列membership・ID、Transient rollbackとの独立性、履歴復元中の短絡、投影→解析の無効化順と失敗時の部分復元は既存EditingCheckpoint／TransientAuthoringが所有する。新しいmodel・snapshot形式・採番・session・listener・汎用app contextや外部代入setterは作らない。UI・操作・保存形式v26は不変。

app.jsは1,348→1,348行（増減0）、非空白902行・root288文は不変、root束縛468→467。構築・接続488行、別名・設定120行、委譲42行、test hooks165行も不変。行数削減とは扱わず、遅延接続と実componentの生成・公開を同じownerへまとめ、root内の二つのcallbackと二つのGeometry snapshot別名を、一つの作図checkpoint依存へ整理した。目安200〜500行の全体目標は未完了。

追加単体三件で、coldなinterfaceと初期化前の拒否・初回生成失敗、実checkpointと旧裸関数接続によるscope切替／Geometry復元・ID・Transient独立性、投影／解析無効化の元例外と部分復元、全引数・bare receiver・返値・例外、再生成失敗時の旧component保持と成功時の接続更新を確認する。rootは対象三編集以外が全文一致し、EditingCheckpoint／TransientAuthoring／BasicDrawingTools／indexは不変。自由識別子一覧不変と新しい未使用bindingなしを照合した。構文635file・全単体2,452件・関連単体7件・関連E2E407件が成功（33file、6.3m、exit 0）。関連E2E実行中の705入力と開始HEAD不変、選択33fileの一覧407件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-checkpoint-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを再実行しておらず、直前4619cd2の全589件成功（22.1分）とは区別する。

基準develop 4619cd2、作業branch codex/authoring-checkpoint-ownership、開始時週枠残量9%。直前4619cd2の全E2E589件成功（22.1分）と、今回の関連33file・407件の検証を区別する。全体E2Eは停止条件到達時の正式反映前に確認し、mainは最後に反映する。

### 最新：求解state・段階生成・更新入口を既存Solver機能ownerへ集約（2026-11-10）

SketchSolvingFeature.prepareForWorkspace（src/application/sketch_solving_feature.js）は、DocumentWorkspace／Geometry read／Constraint references／Reference state／solver／PointUsage／Presentationの七つの既存ownerを受け、従来の結果state生成位置で同じSketchSolving.createStateを一度だけ呼ぶ。実solveState、後段createContextForWorkspaceと安定したsolveAndRefreshを凍結APIで返す。後段contextはAnnotation drag／minimumLength／acceptErrorの三依存を受け、保存したownerと同じstateを既存createContextForWorkspaceへ接続する。Query／Analysis／Redundancyは従来の位置で生成し、既存のraw APIを維持する。

contextのcreateSolvingは既存の生成関数を裸関数として同じ一引数で呼び、SketchSolving／ParameterStabilization／stored definition／SolveRefreshの完成後だけ実featureをprivateに公開する。返す実componentとraw APIは同じで、外部生成物を代入するsetterや汎用app contextは追加しない。親のsolveAndRefreshは操作時に同じrefresh.runをmember receiverのまま全引数で呼び、実戻り値と元例外を返す。未完成時は従来のsolveRefreshCommandの初期化前ReferenceErrorを保つ。初回生成失敗では未初期化のまま、後続のcontext／求解生成失敗では以前の完成featureを保持する。

appは同じ結果stateをDerived／Analysis／描画／編集へ共有し、求解更新commandの単独bindingと委譲関数を外す。state→Query／Analysis→checkpoint等が揃ってから求解という既存順、Annotation仮scopeとWorkspace.current、最後にactivateしたEditingScope、profiling、求解／Parameter失敗復元、UI／履歴順は変更しない。ReferenceConstraintStateと受理関数・各数値policyは従来の生成位置と値を保つ。解析更新callbackは最初の受渡しがprepared ownerより早いためrootに残し、再監査に挙げたSolver周辺全てを分離済みとは扱わない。UI・操作・保存形式v26は不変。

app.jsは1,349→1,348行（1行減）、非空白903→902行、root289→288文・468束縛不変、委譲43→42非空白行。構築・接続488行、別名・設定120行、条件付きtest hooks165行は不変。rootが保持する求解更新commandを外し、既存機能ownerが結果state・実componentの生成と更新を一緒に持つ。contextへの11入力は初期七owner＋後段三入力となり、stateをrootから再注入しない。目安200〜500行の全体目標は未完了。

追加単体三件で、coldな段階生成と同じ実state、既存contextとの求解結果／default label・profiling・履歴抑止・失敗診断・例外の比較、初期化前の拒否、初回のSolveRefresh生成失敗と後続のQuery／Analysis／SolveRefresh生成失敗時の未公開／旧feature保持、完成後commandへの全引数・receiver・返値・元例外を確認する。rootは対象四編集以外が全文一致し、旧SketchSolvingFeature本体は追加入口以外が全文一致する。新しい更新callbackの全参照はprepared ownerの生成後で、自由識別子一覧不変と新しい未使用bindingなしを照合した。構文635file・全単体2,449件・関連単体12件・全E2E589件が成功（50file、22.1m、exit 0）。全E2E実行中の705入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-solving-preparation-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop 5932dbb、作業branch codex/solving-preparation-ownership、開始時週枠残量10%。直前の製品・テスト入力は8162d28と同一で、全E2E589件成功（22.6分）を今回の検証とは区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 次の実装前の構築依存再監査（2026-11-10）

基準develop 8162d28の製品・テストは変更せず、[構築依存の再監査](bootstrap-boundary-audit.md)を更新した。app.jsは1,349行（この区切りは増減0）、非空白903行、構築488行が中心である。一文member委譲38個のうち28個は最初の参照よりowner生成が後で、一括const置換はしない。残る10個もreceiver／引数／default／返値・例外と関数取得時機の検証が必要であり、削除可能と確定していない。

次はSketchSolvingFeatureの結果state・受理policy・解析context・後段求解の段階的な生成を優先して調査する。解析callbackの受渡し108行、結果state179行、受理235行、context252行、求解367〜368行の依存を保ち、巨大holder・setter登録や一括生成で順序を隠さない。選択削除の二委譲は副候補であり、それだけで数百行へ到達すると見積もらない。正式仕様・数値閾値・UIを変更する判断は含まない。直前の全E2E589件成功は8162d28の同一製品入力に対する22.6分の実行結果で、この文書だけの区切りで再実行したとは扱わない。週枠残量10%、停止条件5%未満・main最後は不変。

### 最新：Documentブラウザテスト支援の公開セットを既存ownerへ集約（2026-11-10）

DocumentTestDriver.createBrowserSupportForWorkspace（src/testing/document_test_driver.js）は、既存createForWorkspaceが受ける九つの共通ownerと、reset／Sketch削除／循環参照／保存読込／解析／参照状態／File／計時の九つの依存から、履歴観測→Sketch削除fixture→循環参照fixture→ファイルAPIを組み立てる。返す凍結recordはdocuments（documentTestApi／readTestHistory／cyclicReferenceFixtureの同じ順）とsketchDeletionFixtureで、BrowserTestApiへ既存と同じ関数参照・field順を渡す。raw createForWorkspaceと各段階factory・各fixture APIは維持する。

appはtest query guard内の従来のDocument支援生成位置で完成セットを依頼する。以前は後段に分かれていた三factoryの位置は早まるが、支援内の相対順は維持する。13factoryの生成経路は関数・凍結recordと静的な型／関数の取得に限られ、モデル操作・DOM照会・Geometry生成・計時・File生成を行わない。固定Documentの名前とliveなWorkspace.current、実Geometry／履歴／Block編集session／file sessionは従来のraw APIで操作時に読む。importのawait、loadのclone、reset→作成→削除／循環参照のserialize→load→analysis→UIと例外時の部分状態は不変。完成前の失敗では公開セットを返さず、以前の支援を変更しない。製品の生成・bind・start、test guardと公開位置、通常UI・操作・保存形式v26を変更しない。新しいmodel・session・listener・汎用app contextや登録用setterは作らない。

app.jsは1,353→1,349行（4行減）、非空白907→903行、条件付きtest hooks169→165非空白行。root289文・468束縛、構築・接続488行、別名・設定120行、委譲43行は不変。Document支援の三つの後段bindingと公開recordの組立てを既存ownerへ移し、生成入力は9＋2＋6＋4項目から9＋9項目へ整理した。目安200〜500行の全体目標は未完了。

追加単体三件で、coldな完成セット、liveな履歴と固定Document／現在scopeの区別、実Geometryと端点参照、Sketch削除と循環参照の結果・例外・部分状態、非同期importの待機とFile session、保存snapshotのclone、最後の生成依存が失敗した時の無変更・以前の支援保持を旧段階接続と比較する。rootは対象のDocument test接続以外が全文一致し、Driverは追加入口以外が全文一致、13factoryのcoldな生成構造、自由識別子一覧不変と新しい未使用bindingなしを照合する。構文635file・全単体2,446件・関連単体12件・全E2E589件が成功（50file、22.6m、exit 0）。全E2E実行中の705入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-document-browser-support-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop 25824db、作業branch codex/document-browser-support、開始時週枠残量11%。直前25824dbの全E2E589件成功（22.2分）と今回の検証を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Toolbar表示と状態・履歴の更新入口を生成ownerへ統合（2026-11-10）

PresentationFeatureは、自身が生成に成功したToolbarをprivateに保持し、updateToolbar／updateStatusUI／updateHistoryButtonsを生成直後から安定したcallbackとして公開する。ToolbarはcreateControlsで生成した実Toolbar View／CommandStatusの凍結recordを保持し、update／updateStatusを提供する。appは従来の各位置でcreateToolbar／createControlsを実行し、返された表示部品を保持する代わりにPresentationの更新入口を接続する。外部から状態を代入するsetter、第二のView・model・session・listener、汎用app contextは追加しない。既存raw factoryと各公開部品は引き続き使用できる。

View／Status生成の順、UIRefreshへの明示callback注入、履歴生成・bind・起動の順は維持する。Toolbar表示更新は同じViewをmemberとして零引数で呼び、戻り値を捨てる。状態表示は同じStatusをmemberとして零引数で呼び、履歴は同じToolbar APIのupdateHistoryをmemberとして零引数で呼び、それぞれ実戻り値と元例外を伝播する。未生成時は従来のtoolbarView／commandStatusView／toolbarPresentationの初期化前ReferenceErrorを維持する。生成失敗では未完成のcomponentを公開せず、以前の成功したcomponentを保持する。初期化順の依存を消したとは扱わず、所有者が段階的な生成と更新の境界を持つ。UI・操作・保存形式v26は不変。

app.jsは1,356→1,353行（3行減）、非空白910→907行、root292→289文・470→468束縛。三つの委譲関数と二つの表示部品aliasを外し、更新を既存Presentation ownerへ統合した。構築分類492→488行はconst宣言から呼出し文への分類変更も含むため、単独で責務削減量とは扱わない。条件付きtest hooks169行は不変。目安200〜500行の全体目標は未完了。

追加単体四件で、生成前のcoldなcallbackと初期化前エラー、同一component・receiver・引数・戻り値・例外、再生成失敗時の旧component保持、実Toolbarを用いた旧接続との履歴・mode・表示結果一致を確認する。rootは既知の五編集以外が全文一致し、自由識別子一覧も不変。構文635file・全単体2,443件・関連単体35件・全E2E589件が成功（50file、22.2m、exit 0）。通常二経路／test一経路の起動もbrowser errorなし。全E2E実行中の705入力と開始HEAD不変、全50fileの一覧589件、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。実行後、追加した単体のmode切替をgetterへの代入から正式なsetModeと明示assertへ修正し、構文・関連単体・全単体を再実行して成功した。残る704入力は引き続き不変であり、単体fixture一箇所の強化だけを理由に全E2Eは再実行していない。TEMP cad-presentation-toolbar-updates-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存期待値・性能閾値・timeoutは変更していない。

基準develop 7f54c1c、作業branch codex/presentation-toolbar-updates、開始時週枠残量11%。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：寸法ブラウザテスト支援の共通owner接続と完成セット生成（2026-11-10）

DimensionTestDriver.createBrowserSupportForWorkspace（src/testing/dimension_test_driver.js）は、fixture設定とDocumentWorkspace／CanvasInteraction／操作sessions、操作支援の設定、Dimension appearanceを受け、既存createForEditing→createInteractionForEditing→createDisplayForEditingをこの順で呼ぶ。SketchContext・Workspace.current、同じSelection／Target／PendingとHoverを既存ownerから選び、Document readerは固定Documentの同じ参照を返す。現在Workspaceの編集scopeやgeometryAppearanceのSketch可視性を、Document defaultsとdimensionAppearanceへ混同しない。返すのはdimensionDisplaySupport／dimensionFixtureSupport／dimensionInteractionSupportの凍結recordで、BrowserTestApiが受けていた同じ三fieldと順序を保つ。

appはCanvas支援が完成した従来の寸法操作支援生成位置で、この完成セットを一度だけ依頼する。従来のfixtureと表示支援はその位置へ寄るため、全TestDriverのconstructor位置が不変とは扱わない。寸法支援内のfixture→操作→表示という相対順は維持し、32factoryの生成経路は関数・静的な支援recordを組み立てるだけで、生成時にモデル操作・DOM／倍率照会・Geometry生成を行わない。型・数値関数等のmetadata取得は新しい生成位置になり、model・scope・Document・表示／外観・Selection・sessionとViewportは既存raw APIの操作時にliveに読む。固定Document参照は実DocumentWorkspaceの凍結された通常fieldから選び、値をsnapshot化しない。

raw createForEditingと個別／段階factory、実支援のAPI・Geometry同一性、既存のfixture／編集／観測・拒否／復元／例外境界、Canvas method／viewportのfinally復元は維持する。途中失敗では完成セットもブラウザAPIも公開せず、model／Selection／既存支援を変更しない。製品の生成・bind・起動順、test query guard、window.__jot2dTestの公開位置、公開名／挿入順／関数参照、通常UI・操作・保存形式v26は不変。新しいmodel・Selection・cache・session・listenerや汎用app contextを追加しない。

app.jsは1,359→1,356行（3行減）、非空白913→910行、条件付きtest hooks172→169非空白行。root292文・472→470束縛、構築・接続492行、別名・設定120行、委譲46行は不変。共通ownerの選択と公開用の三支援の組立てを移し、rootのDocument／Hoverの二別名と、test hooks内の五束縛を一つの完成支援へ整理した。root入力は18＋11＋3項目から16＋11＋1項目となる。数百行への全体目標は未完了。

追加単体三件で、coldな三支援生成、固定Documentと切替後Workspaceの既定値の分離・live更新、同じSelection／session、実fixtureで作るGeometry／寸法と編集結果・元例外、最後の表示依存の取得が失敗した時の無変更と以前の支援保持を、旧段階接続と新しいWorkspace接続で比較する。既存の個別fixture・操作・表示・公開contract試験も維持する。ASTで元のfixture／操作／表示入力・Document reader、同じ三公開field、対象test接続と二つの不要alias以外のroot全体・順、新入口以外のDimensionTestDriver本体、32factoryのcoldな生成構造、BrowserTestApi／製品module／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体27件、構文635file・全単体2,439件・全E2E589件が成功（50file、22.1m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-dimension-browser-support-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop 5fadcc7、作業branch codex/dimension-browser-support、開始時週枠残量12%。直前5fadcc7の関連455件成功と、全体E2Eの最新基準ad7e576（589件成功、21.8m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：注記拘束dragの遅延Feature依存を既存ownerへ集約（2026-11-10）

AnnotationFeature.prepareForWorkspaceが返すcreateConstrainedDragForFeature（src/application/annotation_feature.js）は、完成後の注記Featureを返すreadFeatureとbuildPlan／beginGeometryDrag／invalidateAnalysisを受け、既存createConstrainedDragへ必要な位置・引出線表示の照会を接続する。生成時はreadFeatureを呼ばず、Featureより先に拘束dragを生成する従来の順を維持する。位置照会は操作時に同じFeatureのplacementAnchorを可変長でmember呼出しし、引出線表示は同じrendererのannotationLeaderDisplayGeometryを取り出して一引数の裸関数として呼ぶ。readFeature自体は零引数の裸関数で、対象照会ごとに一度だけ呼ぶ。

引出線表示関数の取得は、rootでFeature生成直後に取り出す形から操作時の選択へ変わる。実Feature／AnnotationDisplay／AnnotationRendererの該当APIは凍結された通常propertyであり、同じ関数参照を選ぶ。Objectの差替え用stateやsetter、第二のrenderer・model・cache・sessionは作らない。現在Workspace、Geometry参照解決と同じanchor targets、仮Geometry session、begin／同期／onEnd、Analysis／UI／描画と例外時の途中状態は既存AnnotationDragが所有する。raw createConstrainedDragと各段階APIも維持する。

appは完成Featureへの一つの遅延readerを渡し、位置／引出線表示の個別関数を取り出さない。Feature読取り・位置照会・引出線表示の元の例外、位置同期前後の仮Geometry保持と終了時解除、live倍率・注記Objectと元Geometryの参照を維持する。通常の生成・公開・bind・起動順、UI・操作・保存形式v26は不変。annotationBoundsの橋渡しは文字レイアウト・Canvas／現在倍率を持つ後段rendererに依存し、早期BlockLayoutでも必要なため残す。この単位で境界計算を複製したり、照会ownerを状態保持だけのcontainerへ移したりしない。

app.jsは1,360→1,359行（1行減）、非空白914→913行。root293→292文・474→472束縛、delegate45→44文・47→46非空白行。構築・接続492行、別名・設定120行、条件付きtest hooks172行は不変。拘束dragの構築入力は五つから四つとなり、位置delegateと引出線表示の別名を除いた。数百行への全体目標は未完了。

追加単体二件と既存三試験の三経路化で、旧raw接続・既存準備API・新しいFeature接続を比較する。Feature生成前のcoldなdrag構築、同じtargets／scope／表示API、live倍率での引出線座標と同じ注記・元Geometry、readerの零引数／裸receiver・位置member呼出し／引出線の裸一引数、reader／位置／引出線表示の同じ例外と仮Geometry保持・終了範囲、constructor失敗時の停止を確認する。単体のdrag計画・Geometry生成は限定fixtureを使い、実UI／求解は注記anchor・表示サイズを含む関連E2Eで検証する。ASTで対象二port・一delegate・一別名以外のroot全体・順、新helper以外のAnnotationFeature全体、実Feature／Display／rendererの凍結method record、raw command／renderer／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体44件、構文635file・全単体2,436件・関連E2E455件が成功（33file、7.6m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択33fileのtest list455件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-annotation-constrained-drag-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、ad7e576の全589件成功と区別する。

基準develop d3c2120、作業branch codex/annotation-constrained-drag-composition、開始時週枠残量13%。直前d3c2120の関連398件成功と、全体E2Eの最新基準ad7e576（589件成功、21.8m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Properties編集・Viewの後段組立てを同じownerへ集約（2026-11-10）

PropertiesDisplay.createForWorkspaceのcreateEditingWithViewForWorkspace（src/application/properties_display.js）は、後段の編集設定とView設定readerを受け取り、既存createEditingForWorkspace→View設定reader→既存createViewForWorkspaceの順で生成する。readerは編集機能とAppearance UIが完成してから零引数の裸関数として一度だけ呼ぶ。rootの元のView設定object literalをこのreaderへ移すことで、型や操作ownerの取得を編集生成前へ前倒ししない。返すのは実editing・appearanceUI・viewの三参照を持つ凍結recordで、query・model・操作状態や描画器の複製を作らない。

選択queryは従来どおり最初のToolbar利用直前に生成し、編集／Appearance UI→Controller／Rows／Presentation／Content／Viewは従来の後段位置と同じ順に生成する。同じPropertySelectionと操作owner、Workspace.currentとAppearanceUIのeditingScope.current、選択用と表示用の別operation readerを共有する。raw factoryと従来の段階APIは維持し、部分生成が必要な呼出側は引き続き利用できる。new bundleは全生成成功後だけ返し、rootの局所参照もその後で揃う。生成中にそれらを使うUI操作を起こさず、constructor／設定readerの元の例外・後続停止、成功済み内部componentの途中状態を変更しない。新たな復元処理・setter・可変context・cache・listener・moduleは追加しない。

appは編集結果の展開、次のView factoryの取得と個別呼出しを所有せず、同じProperties ownerに完成を依頼する。実Geometry・Selection参照、Property編集／Appearance UI／Viewと各commandの本体、guard・preview／commit・履歴と例外境界、他の生成・公開・bind・起動順は不変。通常UI・操作・保存形式v26も変更しない。

app.jsは1,361→1,360行（1行減）、非空白915→914行。root295→293文・476→474束縛、別名・設定121→120非空白行。構築・接続492行、委譲47行、条件付きtest hooks172行は不変。不要なpropertyEditing／createPropertiesViewの二別名と、二つの別段階のroot組立てを除いた。行数では小さな差だが、同じPropertiesの後段生成順と完成した公開参照を既存ownerへ集めた。数百行への全体目標は未完了。

追加単体二件と既存三試験の比較経路追加で、旧raw接続・従来のworkspace段階API・新しい組立てAPIの実表示／編集／lock・live scopeとGeometry同一性を比較する。実editing／Appearance UI／Viewの返却参照、七constructorの同じ順、View設定readerが二constructor後に裸receiver・零引数で一度だけ読まれること、七constructorと設定readerの八段階の同じ例外／後続停止、生成中のmodel／DOM／操作状態無照会を確認する。ASTで元の編集・View入力と設定object本体、対象root接続と二別名以外のroot全体／順、新組立て関数以外のPropertiesDisplay本体とraw module／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体33件、構文635file・全単体2,434件・関連E2E398件が成功（31file、6.5m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択31fileのtest list398件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-properties-editing-view-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、ad7e576の全589件成功と区別する。

基準develop ad7e576、作業branch codex/properties-editing-view-composition、開始時週枠残量14%。直前ad7e576の全E2E589件成功（21.8m）と今回の関連検証を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：拘束ブラウザテスト支援の生成と限定公開（2026-11-10）

ConstraintTestDriver.createBrowserSupport（src/testing/constraint_test_driver.js）は既存createBrowserFactoriesを使い、model support→参照線移動→依存順fixture→編集case→入力観測→intent→強制commitの七つを従来の拘束支援内の相対順で生成する。返すのはreadStatuses、五つの拘束能力をまとめたconstraints、二つのSketch間参照能力をまとめたreferenceCasesの凍結recordである。readStatusesはconstraintModelTestApi.constraintStatusesForTestと同じ実関数で、GeometryDragTestDriverもこの同じ観測を共有する。model／分析／Solver／Selection／DOM・履歴を生成時に照会せず、GeometryやIDを生成せず、新しい状態の所有者を作らない。

appは七つの生成時点と公開用の再分類を持たず、完成した拘束支援と参照caseだけを既存BrowserTestApiへ接続する。BrowserTestApi本体・公開キー順・関数参照・getter照会順・衝突優先順位は変更しない。Sketch子入力recordの二つの参照caseをspreadで受け取るが、既存raw APIは固定された名前で照会し、公開キーの順序はそのraw APIが決める。新recordと他のSketch支援のfield名は重複しない。旧createBrowserFactoriesと個別factoryは段階・部分生成用に保持する。

他TestDriverの間に分散していたcoldな七支援を最初のConstraintTestDriver生成位置へまとめるため、全テスト用constructorの位置が不変とは扱わない。既存の七creatorとその内側の18raw creatorは関数・既存支援の生成と静的な凍結method recordだけを組み立て、モデル操作は呼出時の既存ownerが行う。生成途中で失敗した場合は支援recordもブラウザAPIも公開せず、model／Selection／Solver／採番を変えない。操作の現在scope・参照Object、解析とfixtureの通知／求解順、強制Solver差替えのfinally復元は既存実装に残す。製品の生成・bind・起動順、test query guard、完成したwindow.__jot2dTestの公開位置、通常UI・保存形式v26は不変。新module・可変context・cache・session・listenerは追加しない。

app.jsは1,368→1,361行（7行減）、非空白922→915行、条件付きtest hooks179→172非空白行。root295文・476束縛、構築・接続492行、別名・設定121行、委譲47行は不変。通常機能のownerをテストへ移したのではなく、テスト支援の生成と限定公開をその既存ownerに集めた。数百行への全体目標は未完了。

追加単体二件でcold・独立した凍結支援と同じstatus関数、最後のcreatorへの入力取得が失敗した場合のmodel／Selection／Solver／ID無変更・公開なしを確認する。既存四試験は旧直接接続・段階API・新支援セットの三経路へ広げ、liveなscope／解析／status／Selection／入力／intent、参照graphの同一性とfixtureのreset・求解／表示順、強制commitの元例外と最新Solver method復元を比較する。ASTで元の七生成の相対順・入力、五つの拘束能力と二参照caseの同じ割当て、対象test hooks以外のroot全体・順、18raw creatorのcoldな構造、既存Driver本体／BrowserTestApi／製品module／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体24件、構文635file・全単体2,432件・全E2E589件が成功（50file、21.8m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-browser-support-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop cc6cc73、作業branch codex/constraint-browser-support、開始時週枠残量16%。直前cc6cc73の全E2E589件成功（22.2m）と今回の最新コードの検証を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Properties選択queryをconsumerより先に生成（2026-11-10）

appはPropertiesDisplay.createForWorkspaceによる選択queryを最初のToolbar利用直前に生成し、凍結されたPropertySelectionのvisibilityTargets／visibilityIsHidden／selectedDisplayTargetを直接取り出してToolbar・Sketchツリー・Properties表示・テスト支援へ接続する。query生成は関数宣言と静的method recordの凍結だけを行い、model・操作状態・Selection・DOMを読まない。公開query関数もthis／argumentsに依存せず、旧零引数・一引数delegateと同じ入力・返値・実Geometry参照・例外を保つ。公開recordは凍結されており、途中でmethodが交換される前提の接続ではない。

以前はToolbar生成後のさらに後段でqueryを生成し、hoisted関数で橋渡ししていた。queryを先に用意することで三つのapp側委譲とquery全体のローカル別名が不要になり、consumerは完成済みの実queryだけを受け取る。Propertiesの編集機能／AppearanceUIとController／Viewの生成は元の位置・順に残し、各段階を一括生成しない。新しい準備container・setter・可変参照・cache・listenerや汎用app contextは追加しない。queryだけは他機能に対して前倒しになるため、全constructor位置が不変とは扱わず、query生成失敗の伝播位置も新しい生成地点になる。通常の有効な起動で外部stateを照会しないこと、操作時のliveなmode／scope・Selection・lock・外観の読取りを保つことを検証する。raw module・通常UI・操作・保存形式v26は変更しない。

app.jsは1,370→1,368行（2行減）、非空白924→922行。root298→295文・477→476束縛、delegate48→45文・50→47非空白行。構築・接続は491→492行、別名・設定121行、条件付きtest hooks179行は不変。単なる別名の改称ではなく、query生成→consumer接続の順へ揃えて遅延の橋渡しを除いた。数百行への全体目標は未完了。

追加単体二件で、後段のworkspace編集・View生成前に同じ実PropertySelectionを実Toolbarへ接続し、現在の選択・非表示判定・button状態・Properties表示とGeometry参照が旧delegate接続と一致することを確認する。生成時の無照会、後段も同じqueryを維持すること、配置中Instanceと後段Selectionのlive切替、操作readerの同じ例外・最初のmode照会での停止も比較する。ASTで元のquery生成引数の一致、同constructorの前倒しと三delegateの直接接続以外のroot全体・順、PropertySelection生成のcoldな構造とqueryのthis／arguments非依存、全src／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体48件、構文635file・全単体2,430件・全E2E589件が成功（50file、22.2m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-properties-query-before-consumers-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop 058011a、作業branch codex/properties-query-before-consumers、開始時週枠残量16%。直前058011aの関連407件成功と、全体E2Eの最新基準38409ad（589件成功、22.4m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：作図プレビューの共有owner・Canvas読取接続（2026-11-10）

BasicDrawingTools.createGeometryのcreateAuthoringForEditingが返すcreatePreviewForEditing（src/application/basic_drawing_tools.js）は、保持するviewportとCanvasInteraction.lifecycleのreadMode、指定されたsurface.withCanvasStateとGeometryDisplay.traceSplinePathを既存createPreviewへ接続する。明示入力はctx・surface・GeometryDisplay・canvas・Centerline commandの五つとし、共有済みownerをrootから取り出して渡し直さない。readCanvasSizeは描画時だけ同じcanvasのclientWidth→clientHeightを読み、新しい寸法recordを返す。生成時にmode・Canvas寸法・倍率・draft・modelを読まず、リサイズ後の寸法と現在倍率をsnapshot化しない。

既存createPreviewが実AuthoringPreviewRenderer→Layerを従来順に生成し、同じrenderer／layerとFillet painterを返す。Spline／Line／Centerline等のdraft・previewとmode、幾何計算・描画命令・Canvas状態、Centerlineの短絡と投影／寸法照会の順、例外時の後続停止を既存ownerに残す。新しいmodel・preview state・cache・listenerや汎用contextは追加しない。raw createPreviewと段階API、rootの各生成・公開・bind・起動位置、通常UI・操作・保存形式v26は維持する。

app.jsは1,371→1,370行（1行減）、非空白925→924行。root298文・478→477束縛、構築・接続492→491非空白行。別名・設定121行、委譲50行、条件付きtest hooks179行は不変。プレビュー生成の構築入力は七つから五つとなり、不要になったSpline描画readerの別名を除いた。減少行数よりも、作図ownerへ接続判断とCanvas寸法readerを移したことを成果とする。数百行への全体目標は未完了。

追加単体三件でcoldな実renderer／layer生成と元の参照・順、実作図draftのLine／Centerline／Spline／Trim描画命令とmode切替の一致、リサイズと倍率変更後のCenterline範囲、Canvas getterのreceiver／width→heightの順、renderer／layer constructor・Canvas寸法／Spline描画の同じ例外と停止／Canvas状態境界を旧接続と比較する。ASTで元のCanvas寸法callback本体との一致、新factory以外のBasicDrawingTools本体、対象root接続・一別名以外のroot全体・順、raw renderer／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体63件、構文635file・全単体2,428件・関連E2E407件が成功（31file398件／6.5m、Centerline・円弧作図の専用2file9件／7.9s、いずれもexit 0）。両実行の705製品／test／検証入力と開始HEADが一致・不変、選択33fileに重複なし、test list件数一致、CAD filter三つ未設定、各receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-preview-composition-{focused,check,unit,e2e,proof,smoke}.log、同extra-*と検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、38409adの全589件成功と区別する。

基準develop 8118abb、作業branch codex/authoring-preview-composition、開始時週枠残量17%。直前8118abbの関連398件成功と、全体E2Eの最新基準38409ad（589件成功、22.4m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：派生配置の再接続対象組立てをFeatureへ移管（2026-11-10）

DerivedInstanceFeature.createForEditingの後段createEditingWithTransforms（src/application/derived_instance_feature.js）は、rebindがundefinedかつrebinding ownerが指定された場合だけ、保持するEditingScopeBindingとGeometryReadServicesから再接続callbackを生成する。操作時にbound editing scope→Block投影一覧→派生配置投影一覧の順で読み、各一覧を展開した新しい配列を同じConstraintRebinding.rebuildDocumentへ二引数でmember呼出しする。readerは零引数の裸呼出し、返値・例外はそのまま伝播する。Geometry／投影Objectの参照、同じ再接続ownerを維持し、Workspace.currentへの置換や一覧のsnapshot化はしない。

明示rebind callbackとnullを優先し、ownerが未指定なら旧undefined入力も保持する。既定callbackの生成時はscope・投影・modelを読まず、新たなmodel・cache・履歴・session・setterや汎用app contextを追加しない。Instance編集→Transformの従来の生成順と実API、既存DerivedInstanceEditing／InstanceTransformCommand／ConstraintRebindingの本体・拒否／確定／復元境界を維持する。appは実再接続ownerを渡し、対象scopeと二種の投影一覧を組み立てる詳細を持たない。通常UI・操作・保存形式v26は不変。

app.jsは1,371→1,371行（行数変化なし）、非空白925行・root298文。再接続専用の二つの投影reader別名を除き、root束縛は480→478となる。構築・接続492行、別名・設定121行、委譲50行、条件付きtest hooks179行は不変。今回の成果は再接続対象の組立てとその依存を既存Featureへ移したことであり、行数減少のための整形変更はしない。数百行への全体目標は未完了。

追加単体四件で、生成時の無照会とliveなbound scope／Workspaceの区別、Block→Instanceの参照・新配列・member receiver／二引数／返値、scope／Block／Instance／再接続の同じ例外と後続停止、実編集成功時の履歴と再接続失敗時のGeometry同一性・値の復元、明示callback／null優先を旧root接続と比較する。再接続対象の受渡し試験は限定ownerを使い、実ConstraintRebinding／保存読込とUIは既存単体・関連E2Eと区別して検証する。ASTで元callback本体との一致、対象一port・二alias以外のroot全体／順、fallback以外のFeature全体、低水準command・再接続／index／E2E不変と新しい未使用／未束縛参照なしを照合する。

関連単体28件、構文635file・全単体2,425件・関連E2E398件が成功（31file、6.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択31fileのtest list398件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-derived-rebinding-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、38409adの全589件成功と区別する。

基準develop 38409ad、作業branch codex/derived-rebinding-ownership、開始時週枠残量17%。直前38409adの全E2E589件成功（22.4m）と今回の関連検証を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Propertiesテスト支援の生成・公開接続（2026-11-10）

PropertiesTestDriver.createBrowserSupport（src/testing/properties_test_driver.js）は、既存createBrowserFactoriesへ限定依存を渡し、Properties／Sidebar／Themeの観測・fixture・appearance操作の11支援を凍結recordとして生成する。生成順はProperties内の従来の相対順を保つ。各raw creatorは関数の宣言と静的method recordの凍結のみを行い、生成時にmodel・Selection・DOM・theme・履歴を照会せず、Geometry／IDを生成しない。観測・編集は実行時の同じWorkspace.currentと既存ownerを使う。部分生成の失敗ではrecordもブラウザAPIも公開せず、既存model／Selection／採番を変更しない。個別creatorと段階的createBrowserFactoriesも維持する。

BrowserTestApi.createWithProperties（src/testing/browser_test_api.js）は、この完成済み支援と別のSelection APIを従来のcanvas／properties入力へ割り当て、既存createへ渡す。公開methodの名前・挿入順・descriptor・関数参照・衝突時の優先順位とcapability getterの照会順はraw createが所有する。通常の書換え可能な返却object、callbackのreceiver／引数／返値・例外を維持し、fixtureやappearance操作を生成時に実行しない。guardとwindow.__jot2dTestへの完成後代入はappに残す。新しいmodel・Selection・session・cache・listener・global namespaceや汎用app contextを追加しない。

appは11個の支援の展開とcanvas／propertiesへの再分類を所有しなくなる。Properties内の相対生成順は維持する一方、他TestDriverの間に分散していたcoldな支援生成を最初のProperties生成位置へまとめる。Fixed型の既定値取得もその位置になるため、すべてのテスト用constructorの呼出位置が不変とは扱わない。実起動では型namespaceはその時点で定義済みで、介在するTestDriver生成による型の差替えもなく、製品ownerの生成・bind・起動順、test query guard、API公開位置は不変。既存の段階APIは独立した生成時点が必要な呼出側向けに保持する。通常UI・操作・保存形式v26は変更しない。

app.jsは1,384→1,371行（13行減）、非空白938→925行。AST監査はroot298文・480束縛を維持し、条件付きtest hooksが192→179非空白行になる。構築・接続492行、別名・設定121行、委譲50行は不変。数百行への全体目標は未完了。

追加単体三件と既存三試験の比較経路追加で、cold／独立した支援生成と最終capability生成失敗時の無変更、実Workspace／Selection／Hover・外観／theme／履歴のlive読取り、fixtureのmodel・選択Object・通知順と失敗時の途中状態を旧直接接続・段階API・新支援APIで比較する。公開APIは旧接続との全key・descriptor・関数同一性・getter順・衝突優先順位と先頭／途中／末尾の同じ例外を比較する。ASTで11creatorのcoldな構造と相対順、対象test接続以外のroot全体・製品生成順、既存raw helper／BrowserTestApi.create／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体16件、構文635file・全単体2,421件・全E2E589件が成功（50file、22.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-properties-test-support-cohort-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop d551328、作業branch codex/properties-test-support-cohort、開始時週枠残量18%。直前d551328の関連449件成功と、全体E2Eの最新基準79b604c（589件成功、22.3m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：編集scope切替・ID予約の既存owner接続（2026-11-10）

BlockEditingFeature.createForWorkspaceは、activateScopeがundefinedのときだけ保持済みEditingScopeBindingへ可変長でactivateをmember呼出しする関数を選び、reserveScopeSequencesがundefinedのときだけDocumentWorkspace.reservation.scopeへdraft一引数で委譲する関数を選ぶ。DocumentEditingReset.createForWorkspaceもactivateEditingScopeがundefinedのときだけ受け取ったeditingScopeのactivateを同じ可変長で呼ぶ。明示callbackとnullはそのまま保持する。関数を生成した時点ではscope切替・ID予約・owner method読取りを行わず、操作時のreceiver・引数数／返値／例外を維持する。

Block編集開始／復帰とDocument resetは同じ実Workspace・EditingScopeBinding・Solver・DocumentのID ownerを使う。Geometry／Document IDの予約、host復帰前後の参照、resetの二段階と途中失敗時の残存状態は既存ownerに残す。raw createとBlockEditorSession／EditingScopeBinding／DocumentIds／reset本体、生成・公開・bind順、UI・保存形式v26は不変。新state・setter・cache・moduleや汎用contextを追加しない。readViewportとBlock履歴生成は後段ownerを遅延参照するため、rootの既存callbackを維持する。

rootのactivateEditingScope／reserveBlockEditorSequencesの二delegateと未使用のreservation別名を除き、Block構築入力は12→10となる。Document resetへは既存EditingScopeBindingを接続する。app.jsは1,386→1,384行（2行減）、非空白940→938行、root300→298文・483→480束縛。構築・接続492非空白行、別名・設定121行、委譲50行、条件付きtest hooks192行。数百行への全体目標は未完了。

追加単体四件で、実Binding／SolverとID reservationを使うBlock開始・host復帰、同じGeometry参照とhatch／annotation採番、activate／cache／予約途中の同じ例外と部分状態、可変長activationと予約一引数・member receiver／返値・明示callback／null、Document reset前の同期と失敗時の未消去を旧delegate接続と比較する。ASTで対象二delegate・一別名と対応port以外のroot全体・順、二moduleのdefaultとreset activation受渡し以外の全本体、元delegate本体／引数／returnとの一致、低水準module／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体51件、構文635file・全単体2,418件・関連E2E449件が成功（32file、7.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択32fileのtest list449件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-editing-scope-operation-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、79b604cの全589件成功と区別する。

基準develop 0ca5e5e、作業branch codex/editing-scope-operation-ownership、開始時週枠残量19%。直前0ca5e5eの修正後関連449件成功と、全体E2Eの最新基準79b604c（589件成功、22.3m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：注記editor・dragの既存owner組立て（2026-11-10）

AnnotationFeatureのcreateEditorForEditingは残りの設定をcopyし、保持するcurrentScope reader・Parameter namespaceのexpressionFromUserInput／expressionInputValue・ViewportのworldToCanvasScreenを既存createEditorへ接続する。Parameter readerはWorkspace.currentの同じ関数であり、操作時のParameter名確保と現在namespaceを読み、bound editing scopeへ置き換えない。editorの実controller／commit返却参照、構築順、guard・履歴・失敗時の復元を維持する。

createDragForEditingはconstrained.beginとpointer.captureThenMark／releaseを既存createDragへ接続する。文字サイズ変更だけは保持済みreadAppearanceをresize操作時に一度呼び、その実ownerへapplyAnnotationStyleValue(item, "textHeight", height)をmember呼出しする。appearanceはdrag生成より後に公開されるため、生成時には読まない。二引数のresize callback、三引数のstyle操作、返値・例外と後段停止、pointer関数の同一性を保つ。raw createEditor／createDragと各低水準command／controller／renderの本体・明示callback API、生成・公開・bind順、通常UI・保存形式v26は不変。新state・cache・listener・module・汎用contextは追加しない。

appからParameter reader・二つの入力変換関数・座標変換の選択と文字サイズ変更の詳細接続を除き、未使用の三別名も削除した。editorの構築入力は11→7、dragは4→2、root束縛486→483。app.jsは1,390→1,386行（4行減）、非空白944→940行、root300文。構築・接続492非空白行、別名・設定121行、委譲52行、条件付きtest hooks192行。annotationBoundsはBlockLayout生成時から必要でprepareForWorkspaceより前に渡されるため、既存hoisted橋渡しは残す。全体目標は未完了。

追加単体三件で実AnnotationParameterCommandのParameter有効化／式変更・現在Workspaceの交換／rollbackとhelper参照、appearance生成前のdrag構築と無読取り／操作ごとの実owner交換・method receiver／引数／返値／例外、各factory失敗の同じ段階と後続停止を従来接続と比較する。controllerとdrag返却参照の試験は限定stubを使い、実UIはE2Eで確認する。ASTでrootの対象二call・三別名以外のroot全体／順、二factoryとreadAppearanceの受渡し以外の既存Feature本体、元のresize callbackと同じreader先・三引数、低水準module／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

初回E2Eでは、drag生成時に後段appearanceEditingを直接渡した変更により初期化順を壊し、起動待ちtimeoutを検出した。専用wrapper配下と確認したPlaywright CLIのprocess treeだけを停止し、exit 1／listeners 0を回収した。既存readAppearanceをFeatureへ受け渡し、resize callback内でだけ読む形に修正。appearance公開前にdragを生成する回帰条件を単体に追加し、修正後は日本語通常／英語dark／testの起動三経路がbrowser errorなし。初回ログ・入力hash・receiptはTEMP cad-annotation-editing-composition-initial-*へ保持し、修正後の構文・全単体・E2Eを再実行した。初回から全成功だったとは扱わない。

関連単体44件、構文635file・全単体2,414件・関連E2E449件が成功（32file、7.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択32fileのtest list449件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-annotation-editing-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、79b604cの全589件成功と区別する。

基準develop 79b604c、作業branch codex/annotation-editing-composition、開始時週枠残量20%。直前79b604cの全E2E589件成功（22.3m）と今回の関連検証を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Hatch・描画順stackとFrameの段階的接続（2026-11-10）

CanvasDisplayのscene.createHatchRenderingが返すprepareFrameは、既存createStackを明示呼出しして同じ実DrawingStackを生成し、そのstackと接続済みのcreateFrameを凍結recordで返す。後段createFrameは設定recordをcopyし、同じHatch描画関数とstack.drawDrawingStackを同じsceneの既存createFrameへ渡す。Frame生成ごとにstackを再生成せず、Frame／overlayの実返却参照と例外をそのまま返す。描画stateを複製せず、公開setter・新しい可変参照・cache・listenerや汎用app contextを追加しない。

rootはHatch content／layerを従来位置で生成し、ReferenceImage feature生成後の従来Stack位置でprepareFrameを呼び、後段の従来Frame位置で返されたfactoryを呼ぶ。既存createStack／scene.createFrameの明示入力APIは維持する。previewを含むHatch→previewを除外した描画順stack、通常描画／export／overlayの順序と現在scope・可視性・Selection／Hover・export boundsの読取りは既存rendererが所有し、その本体は変えない。通常UI・保存形式v26を維持する。

appはdrawHatches／drawDrawingStackの二つの低水準別名を取り出してFrameへ渡し直さなくなり、Frame構築入力は14→12、root束縛488→486となる。app.jsは1,391→1,390行（1行減）、非空白945→944行、root300文。構築・接続496非空白行、別名・設定121行、委譲52行、条件付きtest hooks192行。二つの生成段階を同じ描画ownerへまとめた責務分離であり、数百行への全体目標は未完了。

追加単体三件で、同じ実stackのcoldな別段階生成とfactory返却参照、従来接続と準備済み接続の実Hatch preview／描画順painters・現在Geometry／描画結果の一致とstack再生成なし、stack／Frame／設定getterの同じ例外と成功済みstackの保持を確認する。Frame factoryの最下層返却参照の試験は限定stubを使い、既存の通常／export実描画試験と区別する。ASTで対象root接続と二別名以外のroot全体・順、prepareFrame追加以外のCanvasDisplay本体とraw renderer／index／E2E不変、同じ二つのpaint port、新しい未使用／未束縛参照なしを照合する。

関連単体80件、構文635file・全単体2,411件・全E2E589件が成功（50file、22.3m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-hatch-frame-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop 16c188d、作業branch codex/hatch-frame-composition、開始時週枠残量21%。今回の描画組立てと直近の保存・Block・拘束query整理を含む最新コードで全E2Eを実行する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：拘束編集の共有query owner接続（2026-11-10）

ConstraintEditing.createForWorkspaceは、geometryInstanceBundleとfindLineFixedConstraintがundefinedのときだけ、保持するreadServices.readsの実readerと共有fixedStateの実queryを選ぶ。明示callbackとnullをそのまま保持し、その場合はfallback ownerを照会しない。後段createFixedForWorkspaceもfixedStateがundefinedのときだけ親の同じownerを選び、明示された別ownerとnullを維持する。固定照会は既存ownerが保持するbound editing scope、Instance readerは既存GeometryReadModelのWorkspaceと投影cacheを用い、scopeを取り違えたり値をsnapshot化したりしない。

二つの既定照会と固定操作へのowner共有以外のconstructor・guard・Selection・command・解析・履歴の本体、相対生成・公開・bind順は不変。新しいstate・cache・listener・namespaceや汎用contextは追加しない。通常UI・保存形式v26を維持する。型判定とenabledの扱いは既存ConstraintReferences、Instance解決は既存read servicesが所有し、ConstraintEditing内で同じ照会を再実装しない。

rootのConstraintEditing構築入力は20→19、後段の固定操作構築入力は6→5となり、未使用のgeometryInstanceBundle別名を除いた。app.jsは1,392→1,391行（1行減）、非空白946→945行、root300文・489→488束縛。構築・接続497非空白行、別名・設定121行、委譲52行、条件付きtest hooks192行。今回の主成果は共有query ownerへの接続と構築入力・root別名の減少であり、小さな行数差を分離済み責務の件数へ換算しない。数百行への全体目標は未完了。

追加単体四件で、実LineFixedConstraintのObject照合／enabled変更とlive scope、operand／Selection間の同じquery、実Instance角度寸法開始での現在anchor・同じreaderと裸receiver／一引数・例外、明示callback／nullによるfallback無照会と後段owner override、照会取得失敗時の同じ例外と後続constructor停止を確認する。ASTでrootの対象接続と未使用別名だけの変更、二つの既定値と後段引数default以外の既存ConstraintEditing全体、低水準query／command／index／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体85件、構文635file・全単体2,408件・関連E2E398件が成功（31file、6.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択31fileのtest list398件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-query-owner-sharing-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、9f97a7fの全589件成功と区別する。

再点検では、取消・operand選択・寸法開始・control更新のcallbackが後段command生成より前に複数featureへ渡されることを確認した。これら五つの委譲だけを準備containerへ移す案は可変参照と公開境界が一つ増えるため、この単位では採用しない。rootの既存hoisted入口を残し、次も実owner／生成phaseの単位で依存を調べる。

基準develop 469104f、作業branch codex/constraint-query-owner-sharing、開始時週枠残量21%。直前469104fの関連398件成功と、全体E2Eの最新基準9f97a7f（589件成功、21.7m）を区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Block読取contextの準備・再接続組立て（2026-11-10）

DocumentWorkspace.createReadContextは、Geometry read services・保存操作の公開・Block準備と拘束再接続の組立てを同じcontextに所有する。保存操作APIのensureBlockStateは完成したpreparation.blocksをmember呼出しし、prepareBlocksがundefinedのときだけ、同じ関数をread servicesへ接続する。明示callbackとnullはそのまま保持する。privateな保存bundle参照をread services生成前に初期化するため、生成中の早期呼出しも従来のdocumentPreparationに対応するReferenceErrorとなる。read servicesは従来どおり最初の実component生成であり、Block正規化は生成時に前倒ししない。Geometry読取りはWorkspace.current、Block準備はcreatePersistenceへ渡されたbound editing scopeと現在Block editorを操作時に読む。

createRebindingは保持済みcatalog／projections／Instance projection readerと保存操作の三関数・applicationTextを従来のConstraintRebinding.createへ接続し、実際の凍結APIを返す。rootは従来の位置で生成を依頼し、codec生成・公開・bind順を維持する。createPersistenceはcodec・metadata・preparation・writer・loadingの全生成成功後だけbundleを公開し、失敗時は以前の成功bundleを維持する。公開setter・新state・cache・moduleや汎用app contextは追加しない。低水準GeometryReadServices／BlockState／ConstraintRebinding／codecの本体、Object参照と例外、UI・保存形式v26を維持する。

rootのBlock準備用hoisted関数と低水準preparation別名・Instance reader別名がなくなり、Block読取り→正規化→保存preparationの接続がappを往復しなくなった。app.jsは1,399→1,392行（7行減）、非空白953→946行、root302→300文・490→489束縛。構築・接続は498非空白行、別名・設定121行、委譲52行、条件付きtest hooks192行。行の圧縮や空白削除でなく、同じ実ownerからの接続へ置き換えた結果である。

追加単体四件でread services生成中の早期呼出しと同じ準備関数、実Block正規化／Geometry参照とbound scope切替、明示callbackの裸receiver・零引数／null・例外、公開前に生成した実再接続APIとcodec・Block投影、factoryの実owner・receiver・返値／例外を確認する。ASTで対象接続以外のroot全体・順序、元のBlock準備本体と再接続factory引数、既存ReadContext本体・全低水準module／index／E2E不変、新しい未使用／未束縛参照なしを比較する。

関連単体49件、構文635file・全単体2,404件・関連E2E398件が成功（31file、6.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択31fileのtest list398件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-block-read-context-assembly-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、9f97a7fの全589件成功と区別する。

基準develop 9f97a7f、作業branch codex/block-read-context-assembly、開始時週枠残量22%。直前9f97a7fの全E2E589件成功（21.7m）と今回の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Document読取contextによる保存操作の所有（2026-11-10）

DocumentWorkspace.createReadContextは、保持するread servicesと同じcontextにserializeConstraint／deserializeConstraint／decorateSerializedConstraint／serializeModelを公開する。既存createPersistenceがcodec・metadata・preparation・writer・loadingを従来位置で生成し、すべて成功した後にだけ完成した凍結bundleをprivate参照へ公開する。公開前の呼出しは従来の未初期化bindingに対応するReferenceError、再生成失敗時は以前の成功bundleを維持する。公開APIへのsetterは作らず、別ReadContextの保存操作とは共有しない。四入口は元のmember receiver・引数数／可変長・返値と例外を維持し、実Geometry／Workspaceとbound editing scope・保存形式v26を変えない。

rootから四つの委譲と三つの低水準component別名を除き、app.jsは1,406→1,399行（7行減）、非空白960→953行、root306→302文・493→490束縛となった。既存ownerが実factoryの生成と成功後の公開を一体で所有するため、単なる変数setterや汎用app contextは追加しない。Block準備のhoisted入口はread context自体の生成引数にも必要なためrootへ残す。寸法serializeは旧angle labelの移行とlive viewport読取りを含むため、codecの生成を前倒ししたり純粋な読取りへ置換したりしない。生成・公開・bind順、低水準codec／writer／loading本体と通常UIは不変。

追加単体四件で公開前と途中生成・初回失敗の境界、実codecによるv26の寸法／Geometry参照roundtripとWorkspace切替、四操作のmember receiver・引数数／返値／例外同一性、失敗後の旧bundle保持とReadContext間の独立を確認する。ASTで対象四delegateと三別名以外のroot全体、各委譲本体と全既存factoryの順序・内容、Block準備・保存／描画本体／index／E2E不変、新しい未使用／未束縛参照なしを比較する。

関連単体51件、構文635file・全単体2,400件・全E2E589件が成功（50file、21.7m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-persistence-context-operations-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

次の調査候補は、同じread contextのcatalog→Block準備→保存preparationの循環接続と、保持済みcatalog／projections／codecを使うConstraintRebindingの組立てである。今回は四操作の公開境界までを検証・統合し、次の単位でprepareBlocksの未指定時だけの既定接続を検討する。明示callback／null、生成中の早期呼出しとReferenceError、factoryのreceiver・引数・失敗境界を維持できるか現物で確認する。単なるdelegate追加やcontextの肥大化だけになるなら採用しない。

基準develop 54a28fb、作業branch codex/persistence-context-operations、開始時週枠残量22%。最新コードで全E2Eを実行する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：寸法入力・previewのParameter／Pending接続（2026-11-10）

CanvasDisplay.prepareForWorkspaceの寸法入力組立ては、元のdimensionInput objectをspreadして同じpendingを設定した新しい設定recordに、欠けたpropertyだけを補う。evaluateDimensionExpressionDraft／expressionFromUserInputは同じDocumentWorkspace.parametersの実関数、cancelPendingCommandは同じPending sessionへmessage一引数で委譲する入口を使う。copy結果に存在する明示callback・null・undefinedはそのまま保持し、元objectへの書込み・getter再読取りやfallback ownerの不要な照会をしない。後段workspaceのcreateDimensionPreviewは同じDimensionDisplay.createPreviewへ現在Pending reader・Fillet painter・同じ式評価を接続し、実preview APIを返す。値やscopeをsnapshot化せず、モデル・UI操作・保存形式v26は不変。

appは入力の三つの既定接続とpreviewの詳細接続を既存ownerへ戻し、未使用の式評価別名を除く。app.jsは1,408→1,406行（2行減）。後で生成するDimension command／Offset commandへのstart／submit callbackは従来どおりrootに残し、生成・公開・bind順を維持する。新しいmodel・session・cache・listener・module・app contextを作らず、低水準DimensionInput／DimensionDisplay／controller／previewの本体と注入APIは維持する。

追加単体四件でParameter関数と実Pending ownerの共有、取消のreceiver／一引数制限／戻り値と例外、明示overrideと既定ownerの無照会、同じ実preview API・現在Pending読取り・constructor例外、Parameter default取得失敗の停止位置を確認する。ASTでrootの対象接続と未使用別名だけの変更、元objectのcopyと既存Canvas本体不変、欠けたown propertyだけの補完、元の取消callbackとpreview portの一致、新しい未使用／未束縛参照なしを照合する。Parameter namespaceの実関数は既存の凍結APIであり、入力・previewで評価規則を再実装しない。

関連単体65件、構文635file・全単体2,396件・関連E2E328件が成功（24file、5.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択24fileのtest list328件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-dimension-input-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、a504620の全589件成功と区別する。

基準develop a504620、作業branch codex/dimension-input-composition、開始時週枠残量23%。全体E2Eの最新基準a504620（589件成功）と今回の関連検証を区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。数百行への全体目標は未完了。

### 最新：dragテスト実行・応答性fixtureのWorkspace組立て（2026-11-10）

GeometryDragTestDriver.createForWorkspaceはDocumentWorkspace.workspace.current、既存Geometry／scope query／drag feature／Solverと、明示されたmodelTypes・arc endpoint計算・時計・拘束観測から従来のcreateExecutionSupportを生成する。executionは従来の三公開APIだけを持つ実APIであり、BrowserTestApiへ新たなfactoryを漏らさない。後段createResponsiveForEditingは同じGeometryのaddPoint／addLine、明示されたConstraintInsertion／Presentation／DrawingFitと、後段で明示されたmodelTypes・reset／寸法既定値／求解／履歴／serializeから従来の応答性fixtureを生成する。二段階の生成位置と公開順を変えず、型をDriverのglobalから直接取得しない。通常機能・既存Driver本体・BrowserTestApi・保存形式v26は不変で、新しいmodel／scope／session／cache・module・汎用contextを作らない。

appの二つのtest構築を既存ownerへまとめ、使われなくなったvectorNorm／sketchSolveConstraints／addPoint／addLineの別名を除く。app.jsは1,409→1,408行（1行減）。実行支援の九入力はWorkspace等のownerを含む九入力へ、後段fixtureの十二入力は九入力へ整理し、行数以上に依存の供給元と生成段階を明確にする。nowの生callback、Solver receiver、現在scope／Geometry／sessionの同一性、preview→final→正規化→誤差／status観測、fixtureの求解→fit→draw→履歴reset→serializeと例外／途中状態を維持する。

追加単体三件で、既存の三実行ルートの結果・観測順・現在scope・対象なし／session拒否／preview例外を新旧比較する。後段fixtureでは共有Point／Line／Constraint参照、型の生成時捕捉、再reset、型取得失敗後の既存execution保持、求解例外の後続停止を確認する。ASTで二構築と未使用別名だけのroot変更、全低水準port・時計本体の一致、既存Driver／通常機能／BrowserTestApi／E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体12件、構文635file・全単体2,392件・全E2E589件が成功（50file、22.2m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-drag-test-workspace-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop e4b91d0、作業branch codex/drag-test-workspace、開始時週枠残量24%。三実行ルートを使う全九E2E fileを確認し、重いdrag回帰も含めて今回は全E2Eを実行する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：toolbarアイコン生成のPresentation所有（2026-11-10）

PresentationFeature.createToolbarのcreateIconsは、保持済みdocumentと既存DimensionQueriesの寸法判定・GeometrySolverの型を既存ToolbarView.createIconsへ接続し、その実View APIをそのまま返す。親toolbarの生成時には型・分類・DOMを読まず、元の後段位置で六constructorを選ぶ。DimensionQueriesの分類関数は凍結された既存namespaceの同じ関数を用いる。SVG取得・class付与・欠損fallback・拘束型／寸法／名前patternの優先順とDOMの操作時読取りは引き続きToolbarViewが所有し、低水準createIconsの明示入力APIは不変。新しいstate・cache・listener・module・contextを作らず、起動・bind順と通常UI・保存形式v26を維持する。

appからアイコン構築の具体的入力と未使用の寸法判定別名を除いた。app.jsは1,414→1,409行（5行減）。TreeとCanvas候補へ渡す二つの実APIと関数参照は従来どおり保持する。型の選択はapplication層の既存toolbar組立てに置き、UI leafへ新しいmodel namespace依存を追加しない。

追加単体二件でcoldな親／icon生成、同じ実View API・型／分類関数・document、現在SVGの差替え、固定優先と寸法判定、selector／namespace／constructorの例外、失敗後の既存toolbar保持と再生成を確認する。ASTでrootの対象call・未使用別名だけの変更、三portと元View factory呼出し・返却の一致、他のPresentation本体・ToolbarView・E2E不変、新しい未使用／未束縛参照なしを照合する。製品sourceのDimensionQueries代入が既存の凍結namespace定義のみであることも確認する。

関連単体48件、構文635file・全単体2,389件・関連E2E352件が成功（25file、5.7m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択25fileのtest list352件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-toolbar-icon-composition-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、6f64d18の全589件成功と区別する。

基準develop 584df7d、作業branch codex/toolbar-icon-composition、開始時週枠残量25%。全体E2Eの最新基準6f64d18（589件成功）と今回の関連検証を区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。数百行への全体目標は未完了。

### 最新：描画・dragの固定状態query owner共有（2026-11-10）

CanvasDisplayのcreateSceneForEditingとGeometryDragFeature.createForWorkspaceは、明示callbackがundefinedのときだけ、受け取ったfixedState ownerの既存関数を選ぶ。dragのBlock world変換も未指定時だけ既存readServices.projections.blockWorldPointを選ぶ。appは同じConstraintReferences.createFixedStateの凍結query ownerを共有し、固定照会のbound editing scopeをWorkspace.currentへ置き換えない。実queryのenabled／Object照合、操作時のscope読取り、描画・plan・solver・commandの本体と生成順、明示callback／null・戻り値・例外は維持する。新しいstate・cache・listener・module・wrapper ownerを作らず、保存形式v26も不変。

六つの個別接続を二つのowner接続へ置き換え、不要になったrootのblockWorldPoint／pointLockedByLineFixed別名を除いた。app.jsは1,414→1,414行（増減0）。行を詰めず、root束縛500→498、Canvas scene構築のroot入力18→17、drag構築27→24とする。行数・機能の分離済み件数を水増しせず、今回は既存の責務境界に沿った依存整理である。数百行という全体目標は未完了。

追加単体四件で実Line／Arc endpoint固定拘束によるdrag拒否、有効flag変更とscope交換、Block pivotへの同じInstance／local center／receiver、実point描画の固定色とSelection identity、明示callback／nullで既定ownerを読まない短絡を確認する。ASTでrootの対象port置換と未使用別名だけの変更、六つの既定値追加だけの変更、既存factory・下位処理・E2E不変、新しい未使用／未束縛参照なしを照合する。

関連単体57件、構文635file・全単体2,387件・関連E2E328件が成功（24file、5.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択24fileのtest list328件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-shared-fixed-state-queries-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、6f64d18の全589件成功と区別する。

基準develop 6f64d18、作業branch codex/shared-fixed-state-queries、開始時週枠残量25%。全体E2Eの最新基準6f64d18（589件成功）と今回の関連検証を区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Workspace hit照会入口と現在operandの所有（2026-11-10）

CanvasHitInteraction.createSceneForWorkspaceの後段createQueriesは、従来どおり実region／dimension／instance／geometry／operand queryを生成した後、hitDimension・hitBlockInstance・hitConstraintOperandを同じquery groupへ公開する。前二者は元のquery memberへ可変長委譲し、operandは元の生関数へ現在Target sessionのoperandsを同じ一回のgetter読取りで渡す。hitsの省略／undefinedで毎回新しいObjectを生成し、明示nullと余分な引数の扱い、receiver・戻り値・例外と後続停止を保持する。既存query・press／hover・rectangleのObject同一性と生成順、Workspaceとdimension scopeの差は変えない。Reference Imageの早期接続用hoisted入口は必要なままrootへ残す。新state・cache・listener・module・contextは作らず、低水準createScene／各query API・通常UI・保存形式v26は不変。app.jsは1,418→1,414行（4行減）。rootの三委譲／現在operand判断と不要なquery別名を除く。

追加単体二件でqueryのcold生成、member／生関数のreceiver、可変長委譲とoperandの四引数制限、現在operandsの参照同一性とgetter順、fresh default／明示null、各段階の例外と後続停止、実対称拘束でのoperand段階によるhit優先順位とSelection無変更を確認する。ASTで三関数の引数・既定値・本体の完全一致、rootの対象委譲／別名だけの変更、既存scene／query本体・E2E不変、新しい未使用／未束縛参照なしを照合する。移動先のconst公開より前にrootから三入口を参照する箇所がないことも確認する。

関連単体32件、構文635file・全単体2,383件・全E2E589件が成功（50file、22.3m、exit 0）。705製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-workspace-hit-queries-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。今回の最新コードで全体成功を確認したが、数百行への全体目標は未完了。

基準develop f77a95e、作業branch codex/workspace-hit-queries、開始時週枠残量26%。全体目標は未完了。全E2Eを今回の最新コードで実行し、結果を前回4b33718の全体基準と区別して保持する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：拘束入力・寸法dragのWorkspace依存共有（2026-11-10）

再監査の基準403b0fdではapp.jsは1,419行／非空白973行、root311文・503束縛、構築116文／504非空白行、test hooks192非空白行だった。小さな委譲や空白の除去だけで200〜500行へ到達できるとは見積もらない。主要構築の入力・出口と今回の選定理由は[構築境界の再監査](feature-construction-boundaries.md)へ追記した。

ConstraintEditing.createForWorkspaceがinput.createWithDraggingForWorkspaceを提供する。親が保持済みのviewport・DocumentWorkspaceのWorkspace.current／Sketch query・read services・Presentation.updateUIを従来のcreateWithDraggingへ接続し、後段の明示入力をpointer・clearSnap・recordHistoryの三つに限定する。旧八portから五つの再注入を除き、実CommandInput→実DimensionDragFeatureの生成順と公開位置、Selection／Pending／Target／寸法配置・倍率の共有、current scopeのlive読取り、戻り値・例外・途中状態を維持する。低水準createWithDragging／createFeature等はそのまま残す。新state・cache・listener・module・汎用contextは作らず、保存形式v26も不変。app.jsは1,419→1,418行（1行減）。行数より五つの重複依存の除去を目的とする。

追加単体二件でcold生成、同じowner／session／Selection／viewport、可視性とscope切替、実寸法のグループdragと一回の履歴、二constructorの例外と後続停止を新旧比較する。ASTでrootの対象adapter名・五port除去だけの変更、八つの低水準入力の一致、既存factory本体・E2E不変と新しい未使用／未束縛参照なしを照合する。

関連単体41件、構文635file・全単体2,381件・関連E2E251件が成功（10file、4.0m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択10fileのtest list251件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-input-workspace-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、4b33718の全589件成功と区別する。

基準develop 403b0fd、作業branch codex/constraint-input-workspace、開始時週枠残量26%。全体目標は未完了。全体E2Eの最新基準4b33718と今回の関連検証は区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Clipboardテスト支援のWorkspace組立て（2026-11-10）

ClipboardTestDriver.createForWorkspaceはDocumentWorkspaceのDocument／現在scope／Sketch query／Document IDsと、既存Geometry・GeometryReadServices・Selection・Clipboard session・Block編集・Presentationを従来のcreateSupportへ接続する。定義の追加先は固定Documentのその時点のblockDefinitions配列、Instanceの挿入先はWorkspace.current、採番は同じDocument IDsのblockInstanceとする。元のappend／allocate callbackの引数・member receiver・戻り値・例外を保持し、明示された履歴／serialize／reset／寸法配置callbackと三公開APIをそのまま使う。既存fixture／観測本体・test gate・生成順、通常機能・保存形式v26は不変で、新state・module・namespace・contextは作らない。app.jsは1,421→1,419行（2行減）。Document IDの最後の直接利用がtest側へ移るため、rootの未使用別名も除く。

既存authoring-test-workspace.test.jsへ三つの境界テストを追加した。実Geometry／Constraint／DocumentWorkspace／IDs／Selection／Clipboard sessionと従来のraw組立てを比較し、cold生成、同じ選択Object、scope切替後のDocument定義追加とInstance挿入、配列差替え、Document採番、八つの失敗段階での例外同一性と途中状態／後続停止を確認する。投影とBlock定義生成はこの比較用fixtureの限定stubであり、そのGeometry変換自体の単体検証を代替しない。ASTでrootの対象callと未使用ID別名だけの変更、全port／二callback本体の対応、既存Driver本体・通常機能・E2E不変と新しい未使用／未束縛参照なしを照合する。

関連単体7件、構文635file・全単体2,379件・関連E2E209件が成功（6file、3.0m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択6fileのtest list209件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-clipboard-test-workspace-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、4b33718の全589件成功と区別する。

基準develop f455e86、作業branch codex/clipboard-test-workspace、開始時週枠残量27%。全体目標は未完了。全体E2Eの最新基準4b33718と今回の関連検証は区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Block handle方針のhit／描画ownerへの移管（2026-11-10）

GeometryHitQuery.createInstancesが無効なBlock回転handleのnull判定を所有し、CanvasHitInteractionのscene createInteractionが未指定時だけ接続する。GeometryDisplayがBlock handle描画stageを所有し、従来どおりGeometryもSelectionも読まずCanvasSurfaceのstroke resetだけを行う。CanvasDisplayのscene createFrameが未指定時だけ同じGeometryDisplayの関数を使う。明示callbackとnull override、低水準APIは維持する。rootの互換用二関数と二つの冗長な接続を除き、testのdash観測にも同じ描画関数を共有する。通常描画のdimension直前のstage、export時の非実行、resetの戻り値の無視と例外伝播、生成・bind順を変えない。新しいstate・module・listener・contextは作らず、保存形式v26も不変。app.jsは1,425→1,421行（4行減）。

追加単体4件で無効handleの無照会、stroke resetのみの実行と元例外／途中状態、sceneの既定関数と明示callback・null、通常frameの描画順とexport分岐を確認する。ASTで元の二関数の完全一致、rootの対象関数・接続だけの変更、既存ownerの本体不変と二つの既定値追加を照合する。移動した無効hit関数の既存未使用引数x／y以外に新しい未使用束縛はなく、新しい未束縛参照もない。

関連単体90件、構文635file・全単体2,376件・関連E2E328件が成功（24file、5.3m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択24fileのtest list328件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-block-handle-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、4b33718の全589件成功と区別する。

基準develop c41f66e、作業branch codex/block-handle-ownership、開始時週枠残量27%。全体目標は未完了。全体E2Eの最新基準4b33718と今回の関連検証は区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：文字入力判定と拘束control focusのUI所有（2026-11-10）

KeyboardInteractionController.isTextEditingTargetは、HTMLInputElement／HTMLTextAreaElement／isContentEditableによる従来の判定を共有する。KeyboardInputとReferenceImageInputは未指定時だけこのUI関数を選び、明示callback（nullを含む）をそのまま保持する。ConstraintControlsView.createFocusは拘束control／Fixのfocus解除を所有し、ConstraintEditing.createForEditingが未指定時だけ接続する。生成時にDOM／型を照会せず、元のinstanceofのrealmと動的な型参照、短絡・生の戻り値、activeElementの各read／selector／blur receiver、undefined返却と例外／後続停止を維持する。既存controller／Clipboard／拘束commandの処理本体と相対生成・bind順、通常UI・保存形式v26は不変。新state・listenerやDOM cache、汎用contextを作らない。 app.jsは1,428→1,425行（3行減）。重複した文字入力判定二つとfocus解除のDOM判断をrootから除き、既存UI moduleとapplication adapterを使用する。新file・namespaceは追加しない。

追加単体5件でDOM型の操作時取得、Input／TextAreaの短絡、editable値の非Boolean保持、instanceof／getterの例外、Keyboard／画像入力が同じ既定関数を使うことと明示override、focus生成時無照会、activeElement三readとmatches／blurのreceiver・返値、各段階の例外と後続停止を確認した。ASTで元の二つの判定式とfocus本体の完全一致、rootの三callback除去だけの変更、application側の三つの既定値追加だけの変更と既存本体／E2E不変を照合した。追加のplatform globalsはUI側の既存DOM型だけで、新しい未使用／未束縛参照はない。関連単体62件、構文635file・全単体2,372件・関連E2E306件が成功（22file、4.4m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択22fileのtest list306件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-ui-focus-policy-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のUI期待値・性能閾値・timeoutは変更していない。全E2Eはこの単位で再実行しておらず、4b33718の全589件成功と区別する。

基準develop 29c7753、作業branch codex/ui-focus-policy、開始時週枠残量28%。全体目標は未完了。最新全体基準4b33718と今回の関連検証を区別し、mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Dimension操作テスト支援の後段組立て（2026-11-10）

DimensionTestDriver.createForEditingのcreateInteractionForEditingは、保持済みのGeometry・寸法配置・scope／Selection／sessionを使い、後段のCanvas座標、寸法値編集、fit、参照graph、Solver、checkpoint、解析とdragを既存createInteractionへ接続する。型・数値関数は既存namespaceから選び、rootの未使用aliasと寸法開始delegateを除く。編集／寸法開始のmethod receiver、解析refreshの既定Objectと一引数、戻り値・例外を保つ。raw factory、生成順、凍結されたplacement／selection公開APIと参照同一性、live scope・pending／drag・入力状態を維持する。通常機能／index／E2E・保存形式v26は不変で、独自model・Selection・履歴・cacheや汎用contextを作らない。 app.jsは1,433→1,428行（5行減）。既存moduleと単体fileを拡張し、新fileやnamespaceを追加しない。

追加単体2件で生成時無照会、実scope交換とSelection identity、寸法編集のreceiver／返値／例外、layout／座標、pending pointerのcopyとdrag観測、viewport→UI→drawと既存公開groupを新旧比較した。ASTでrootの対象接続・未使用alias／delegateだけの変更、全portと三callbackの引数／既定値／本体の対応、既存Driver本体・通常機能・E2E不変、新しい未使用／未束縛参照なしを照合した。関連単体13件、構文635file・全単体2,367件・関連E2E246件が成功（11file、4.4m、exit 0）。実公開APIを利用する全9fileとphase0／file-safetyを選び、性能テストは構文／単体の終了後に実行した。705製品／test／検証入力と開始HEAD不変、test list246件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-dimension-interaction-assembly-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。全E2Eはこの単位で再実行しておらず、4b33718の全589件成功と区別する。

基準develop f4e4f16、作業branch codex/dimension-interaction-assembly、開始時週枠残量28%。全体目標は未完了。全体E2Eの最新基準4b33718と今回の関連検証は区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Hatch／描画順のテスト専用Workspace組立て（2026-11-10）

HatchTestDriver.createForWorkspaceとDrawingOrderTestDriver.createForWorkspaceは、既存のHatch／描画順のfixture・観測APIへDocumentWorkspace、Geometry、read services、Selection／lifecycle、Presentation、fit、Block／Clipboardの実ownerを接続する。型・定数・Hatch codec・GeometryRefとDocument定義への追加を各TestDriver内で選び、rootはテスト専用の低水準aliasを持たない。固定Documentの最新blockDefinitions配列とWorkspace.currentを分け、Clipboardのcopy／paste receiver・引数／戻り値・例外を保持する。旧factoryの生成順、既存の凍結公開APIと実Geometry／Selection／投影参照、境界修復前の無効状態・通知／履歴順は変更しない。CanvasTestDriverは従来と同じPoint／Lineだけを既存Solver namespaceから読む。test query guardとhook公開位置、通常機能・index／読込方式・保存形式v26は不変。新たなmodel／cache／sessionや汎用app contextを追加しない。 app.jsは1,445→1,433行（12行減）。既存の二つのTestDriverへ集約し、新しい製品moduleやnamespaceは作らない。追加fileは対応単体一つで、標準の単体／構文一覧へ登録した。

追加単体4件で実GeometryCreation／GeometryReadServices・Hatch境界計算・Block投影・描画順を使い、生成時の無照会、公開名／順序、穴つきHatch・表示倍率・境界差替え後の修復待ち状態、固定Documentへの定義追加と現在WorkspaceへのInstance追加、scope交換後の照会、実Selection／Geometry identity、描画順の変更と履歴観測、Clipboard receiverと失敗時の後続停止を新旧比較した。ASTでrootの二組立て・Canvas型の同値選択・未使用alias10個だけの変更、両factoryのport／callback本体の対応、既存TestDriver本体／公開APIと通常機能／index／E2E不変、新しい未使用／未束縛参照なしを照合した。関連単体22件、構文635file・全単体2,365件・関連E2E281件が成功（18file、4.0m、exit 0）。705製品／test／検証入力と開始HEAD不変、選択18fileのtest list281件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-test-workspace-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存の期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前4b33718の全589件成功とは区別する。

基準develop 4b33718、作業branch codex/authoring-test-workspace、開始時週枠残量29%。4b33718の全E2E589件成功と今回の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Geometry編集の準備とcheckpointの組立て（2026-11-10）

GeometryMutationFeature（src/application/geometry_mutation_feature.js）は、一時作図と後段のGeometry編集checkpointを同じDocumentWorkspace・GeometryIds・Selection・History・解析／投影cache ownerへ接続する。prepareForWorkspaceは実TransientAuthoringのみを生成して返し、rootの既存位置で呼ぶcreateCheckpointが実EditingCheckpointを生成する。独自snapshot／採番／履歴・transaction stateを作らず、Workspace.currentをbound editing scopeや固定Documentで置換しない。仮作図rollbackの経路ごとのGeometry／Selection／採番とprovisional履歴の扱い、履歴復元中の短絡、checkpointの投影→解析無効化の順、返値・例外時の途中状態を維持する。既存二moduleの算法と公開API、通常UI・保存形式v26は不変。 app.jsは1,449→1,445行（4行減）。新fileはapplication内の機能組立て一つと対応単体一つ。従来のsrc/editing/transient_authoring.jsとcheckpoint.jsはそのまま状態・復元処理を所有する。rootの二つの生成位置と相対順を保ち、createCheckpointを作図準備時に暗黙実行しない。

追加単体4件で実TransientAuthoring／EditingCheckpointとGeometryIds・Geometry型を使い、coldな二段階生成と実体identity、Workspace交換、仮PointのSelection／採番／履歴復元、履歴復元中の短絡、checkpointの参照同一性・membership／採番復元、一時Line状態との独立、生成／投影／解析／履歴失敗の例外と途中反映を新旧比較した。indexは遅延namespaceを一つ追加し、他script順・読込方式を維持する。ASTでrootの二生成箇所と未使用History aliasだけの変更、port／callback本体の対応、既存算法・Solver／保存不変、新しい未使用／未束縛参照なしを照合した。初回全E2Eは511成功・1失敗・77未実行（21.1分、exit 1、fail-fast停止）。file URL Helpの厳密な読込script期待一覧に新moduleの追加が漏れ、期待337に対して実338になったためで、既存対象を削除せず新moduleを一つ追加した。E2Eの他のassertion／閾値・timeoutは不変。初回ログとreceiptはTEMP cad-geometry-mutation-assembly-*に保持する。新module／単体も標準検証一覧へ追加し、修正後の関連単体16件、構文634file・全単体2,361件・修正後の全E2E589件が成功（50file、22.1m、exit 0）。新moduleと単体を標準検証一覧へ追加し、以前の検証対象は全て維持した。修正したfile URL読込一覧の単独E2Eも成功（worker終了後に残った専用serverだけを識別して終了し、同runnerのexit 0を回収）。704製品／test／検証入力と開始HEAD不変、全50fileのtest listと無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を確認した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-geometry-mutation-verified-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。初回の失敗を隠さず、修正後の結果と区別する。全体目標は未完了。

基準develop 5edba2f、作業branch codex/geometry-mutation-assembly、開始時週枠残量30%。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：固定操作の段階的なWorkspace組立て（2026-11-10）

ConstraintEditing.createForWorkspaceのcreateFixedForWorkspaceは、既存のOperand／Selection固定commandへDocumentWorkspace・共通operand・Sketch投影guard・固定状態query・SelectionHighlightとcheckpoint／insertion／solving／catalog／Presentationを段階的に接続する。単独対象の生成後に実operandを公開し、後段createSelectionForWorkspaceが成功した時だけ既存fixedSelectionを更新する。Workspace.currentとbound editing scopeを混同せず、元のGeometry・Selection・checkpoint・Solver／履歴を共有する。裸のcallback、引数と返値・例外、guard／snapshot／復元／通知順、失敗時の以前のcommandを維持する。旧createFixedEditing／createSelectionとFixedToggleCommand本体、通常UI・保存形式v26は不変。新state／setter／cache・汎用contextや新fileを追加しない。 app.jsは1,450→1,449行（1行減）。rootでは既存ownerを接続し、低水準の依存選択を既存ConstraintEditingへ集める。

追加単体3件で実FixedToggleCommandを使い、二段階のcold生成、同じScope／Selection／Geometry・checkpoint／Solver、Block固定と履歴、Line固定追加／解除、投影guard拒否とcallback例外、生成失敗時の以前のOperand／Selectionを新旧比較した。ASTでrootの変更範囲と両段のport対応・生成順、既存factory本体・FixedToggle／Solver／保存／E2E不変、新しい未使用／未束縛参照なしを照合する。関連単体66件、構文632file・全単体2,357件・関連E2E273件が成功（15file、4.1m、exit 0）。追加の固定専用E2E12件も成功（2file、exit 0）。二つの実行とも702製品／test／検証入力と開始HEAD不変、test list一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-fixed-editing-assembly-{focused,check,unit,e2e,proof,smoke}.log、cad-fixed-editing-cases-e2e.logと検証JSONに証跡を保持する。全E2Eの再実行ではなく、45cc3a7の全589件成功とは区別する。

基準develop 34f939d、作業branch codex/fixed-editing-assembly、開始時週枠残量31%。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：注記の作図スナップ候補の所有（2026-11-10）

AnnotationFeature.drawingAnchorsが、liveなGeometryReadServicesの注記一覧からSketch可視性と注記visibleを絞り、既存placementAnchorで作図スナップ候補を生成する。rootは完成したreaderをDrawingSnapへ接続し、注記一覧と可視性のraw aliasを保持しない。filter完了後にmapする順、非表示の短絡、投影／inactive Sketchを含む元の候補方針、注記Objectの同一性と新しい候補record、bare callbackと例外を維持する。生成時にscope／注記／座標を読まず、新cache・state・modelを追加しない。従来factory／描画／DrawingSnapの再判定／保存形式v26とUIを変更しない。 app.jsは1,451→1,450行（1行減）。既存AnnotationFeatureに責務を集め、新fileやフォルダを増やさない。

追加単体3件でliveな一覧と位置の変更、hidden／visibleの短絡、filter→mapの段階順、Symbolを含むspread、inactive／locked／Block projectionのidentity、照会・可視性・座標取得の例外同一性を旧callbackと比較した。実DrawingSnapも使い、一覧交換／非表示後の候補と元の注記参照、miss時の入力同一性を確認する。AST比較でrootは二つのreader aliasと候補callbackだけの変更、AnnotationFeatureはquery／visibility portだけの追加、旧算法・既存生成順・raw API・index・保存／描画／Geometry／command・E2E不変、新しい未使用／未束縛参照なしを確認した。関連単体34件、構文632file・全単体2,354件・関連E2E331件が成功（13file、5.3m、exit 0）。702製品／test／検証入力と開始HEAD不変、選択13fileのtest list331件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-annotation-snap-sources-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。全E2Eの再実行ではなく、45cc3a7の全589件成功とは区別する。

基準develop 8260409、作業branch codex/annotation-snap-sources、開始時週枠残量31%。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Toolbar／Workspace controlsの段階的な組立て（2026-11-10）

toolbarPresentation.prepareWorkspaceが編集Toolbar bindingの生成と既存Workspace controlsの準備を同じPresentation owner内で行い、実close／startと後段createDrawingBindingを返す。rootはcloseAppMenusを公開してstartし、その後に実描画bindingを生成・bindする。既存のcreateEditingBinding／createDrawingBinding／prepareWorkspaceControlsは維持する。新しいUI session・model・登録用setterを作らない。

rootはcenterline／cross／projection／instances／fillet／Block作成／offset／spline／Hatchの実commandを限定したdrawing recordで渡す。開始handlerをどのmethodから取得するかはPresentation側が所有する。七つの旧handler別名を削除した。開始methodは凍結APIのdata propertyで、後段で選択しても旧別名と同じ関数となる。直接登録されるDOM handlerのthis／eventと返値、型指定されるInstance開始の裸呼出し、fillet／offsetのbind時のhandler選択はraw ToolbarViewのままである。

app.jsは1,456→1,451行（5行減）。編集生成→編集bind→Canvas controls bind→menu生成→close公開→navigation／layout／Parameter／appearance／settings／Block起動→描画生成／bindの順を保つ。再startで描画bindingを暗黙再生成せず、部分登録や元の例外を隠さない。AST比較で対象cohortと七別名以外のroot全体・相対順、引数recordとhandler対応、既存Presentation／raw ToolbarView／Menus／Flyouts／command／保存／index／全E2E不変、新しい未使用／未束縛参照なしを確認した。関連単体46件、構文632file・全単体2,351件・関連E2E273件が成功（15file、4.0m、exit 0）。四つの追加単体で編集準備→close公開→Workspace start→描画生成／bindの順、直接DOM handlerのidentity／this／event／返値とtyped Instance開始、delete guard、各構築・起動例外と部分登録、既存start繰返しと暗黙の描画再生成なしを新旧比較した。702製品／test／検証入力と開始HEAD不変、選択15fileのtest list273件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-toolbar-workspace-assembly-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存機能の期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前45cc3a7の全589件成功とは区別する。

基準develop 45cc3a7、作業branch codex/toolbar-workspace-assembly、開始時週枠残量32%。直前45cc3a7の全E2E589件成功（22.1分）と今回の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Canvas pointer構築の二段階所有（2026-11-10）

CanvasInteractionFeatureのcreateEditingInputが返すpreparePointerForEditingは、同じauthoring・Lifecycle／Pending／Constraint target・offsetから実BlankCanvasGestureを生成して返す。後段createBindingが同じScene query／Hover・Instance sourceでpress／hoverを生成し、既存Pointer sessionへ接続した後、明示された実CanvasDisplay factoryで未bindのnative bindingを直接返す。入力機能に必要な固定componentだけを選択して保持し、設定object全体やapp contextを保持しない。

rootは空白操作を公開してから後段へ進み、native bindingを公開してからbindする。dimensionInput.bind→keyboard生成／startも従来位置に残す。空白操作のreset callbackとscheduler.readInputのTDZ境界、pointer構築失敗時の以前のcontroller、接続後のnative生成失敗と部分イベント登録を維持する。新しいmodel／session／cache・公開setterは作らない。既存bindPointer／createKeyboardを維持し、raw CanvasCommandInputs／PointerInteractionController／CanvasInputBinding／BlankCanvasGestureは変更しない。

app.jsは1,468→1,456行（12行減）。rootに残っていたScene query・Pointer controller・native bindingの関係を実入力featureが組み立て、rootのpress／hover／空白判定の中間別名を除いた。AST比較で対象cohort以外のroot全体と相対順、四つの引数recordの対応、既存本体とraw input／保存／index／全E2E不変、新しい未使用／未束縛参照なしを確認した。関連単体87件、構文632file・全単体2,347件・全E2E589件が成功（50file、22.1m、exit 0）。五つの追加単体で空白操作の先行公開、同じScene／Pointer session／nativeのidentity、生成中のcallbackとTDZ、panel→PNGの優先順・座標／移動・keyboard取消、各構築例外と以前のcontroller、native生成失敗後のPointer接続、bind失敗時の部分登録を新旧比較した。702製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-canvas-pointer-assembly-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存のAPI key列挙の期待値には新methodを追加したが、既存機能の期待値・性能閾値・timeoutは変更していない。全体目標は未完了。

基準develop ade455f、作業branch codex/canvas-pointer-assembly、開始時週枠残量33%。[構築境界の監査](feature-construction-boundaries.md)で選んだ二段階案を実装した。監査の旧行番号は基準4e80981のsnapshotとして保持する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：機能単位の構築境界の再監査（2026-11-10）

基準develop 4e80981で、残る構築・接続を機能単位で比較した。[構築境界の再監査](feature-construction-boundaries.md)に入力／出力、生成・bind順、初期化途中のcallbackと失敗時の公開状態を記録した。Canvas pointerの範囲は非空白22行・root入力33束縛に対し、外部利用はblankCanvasGesture／canvasInputBindingの二つ。既存CanvasInteractionFeatureの入力featureへ二段階でまとめる案を次の実装候補とする。native bindとdimension bindはrootの従来位置に残す。

Propertiesは既に同じfeatureが段階生成を所有し、単一bag化だけでは依存が減らない。起動は言語／Canvas／file lifecycleを横断するためFileFeatureへ一括移管しない。監査は構文分類であり、callbackの同期実行や動的な生成順の証明とは区別する。製品・テスト・tool・正式仕様は変更していない。app.jsは1,468→1,468行（0行変化）。提案は未実装、全体目標は継続中。

作業branch codex/feature-construction-audit、開始時週枠残量33%。次は上記のCanvas入力案を実コードと新旧比較で検証し、実装・検証・Commit／Pushを別の単位として行う。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Hatch authoringの共有owner接続（2026-11-10）

BasicDrawingTools.createGeometry().createAuthoringForEditingが返すcreateHatchForEditingは、同じread servicesのHatch照会、interaction.lifecycle.readMode、sessions.pointer.readLastPointerとDocumentWorkspace.documentIdsを既存createHatchへ接続する。rootは後段のupdateStatusUI／hatchRegionErrorTextだけを渡す。raw createHatchと実Hatch commandを維持し、新しいcommand／session・採番・preview／Selection・cacheを作らない。

Hatchの生成位置はSketch Move input bind後の従来位置を保つ。mode／pointer／scopeと採番値は操作時に読み、親authoringと同じPreview・Selection・Sketchを使う。Geometry IDsとDocument IDsを混同せず、scope交換後も同じDocument counterを使う。ガード拒否、照会・採番・生成例外、callback receiver、返値と履歴のまとまりは従来どおりである。

app.jsは1,471→1,468行（3行減）。rootの生成引数は六つから二つへ減った。AST比較で対象Hatch生成以外のroot全体と相対順、所有側の追加factory以外の既存本体・API、raw Hatch command／保存／index／全E2E不変、新しい未束縛参照なしを確認した。関連単体51件、構文632file・全単体2,342件・全E2E589件が成功（50file、22.1m、exit 0）。三つの追加単体でraw／owned生成の実commandの比較、mode／pointer・scope交換と同じPreview／Selection、Document採番・Geometry counter不変、ガードと照会／採番・生成失敗の例外境界と実返値identityを確認した。702製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧の一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-hatch-authoring-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全体目標は未完了。

基準develop a2a769f、作業branch codex/hatch-authoring-ownership、開始時週枠残量34%。Sketch navigationとPNG exportの参照所有を含む最新状態で全E2Eを実行する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

次の優先作業は構築依存の再監査とする。現在app.jsは非空白1,019行、root325文／536束縛で、構築・接続118文／515行、test hooks202行、delegate60文／70行を占める（TEMP cad-hatch-authoring-ownership-audit.json）。後段可変参照は解消済みであり、小さい接続を追加分離するだけでは数百行へ収束すると見積もらない。既存featureが所有すべき複数componentの生成・接続を対象に、入力／出力、共有owner、生成・bind・start順と例外境界を調べて候補を比較する。起動時のDocument reset→Presentation初期化→履歴→file checkpoint／startも調査候補だが、FileFeatureへ移すことを先に決定しない。実コードではPresentation初期化が言語／テーマ・version読取り・Canvas resize／surface.startを含み、FileFeature.startはbeforeunloadとstartup document読込を始めるため、一括移管はFileFeatureの責務を広げる。複数featureの起動順としてrootに残す案も比較する。巨大context・単なるcall列の移動・行数目的の圧縮は採用しない。

### 最新：PNG exportの段階的な参照所有（2026-11-10）

PngExport.prepareが実export featureの生成・成功後の保持とreadCommand／cancel／startを所有する。CanvasDisplayのcreatePngExportは既定では従来のPngExportを使い、明示された実export componentにも同じ依存を渡せる。rootは早期のread／cancelを同じownerへ接続し、後段で実commandをconstとして受け取る。外部setterや任意factoryの登録は設けず、mode session・描画buffer・保存transactionを複製しない。

生成前のreadCommandはnull、cancelは従来どおりnullのcancel読取りで例外となる。生成が完了するまで旧featureを保持し、完了後はstart前に新featureを公開する。bind失敗による自動巻戻しは加えない。start／cancelは実componentへのmember callで、返値・元の例外を保つ。実commandはraw createが返す凍結featureのdata propertyであり、遅延readは同じidentityを返す。raw PngExport.create・PNG command・保存とcapture復元の処理、rootでの生成／start順を維持する。

app.jsは1,472→1,471行（1行減）。rootの最後のletと公開用代入がなくなった。AST比較で対象参照・factory接続以外のroot全体と相対順、raw PNG factory不変、CanvasDisplayの既存依存不変、後段constへの早期参照なし、新しい未束縛参照なしを確認した。関連単体49件、構文632file・全単体2,339件・関連E2E262件が成功（13file、3.9m、exit 0）。追加五単体で初期null／cancel例外、明示start前の無動作、四つの構築失敗境界、start失敗時の新command保持、cancelのreceiver・返値・例外同一性、実CanvasDisplay経由での保存と同じbitmap／viewport復元を確認した。700製品／test入力と開始HEAD不変、選択13fileのtest list262件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-png-export-lifecycle-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、a6912a5の全589件成功とは区別する。

基準develop 232bb45、作業branch codex/png-export-lifecycle、開始時週枠残量35%。直近a6912a5の全E2E589件成功（22.1分）と今回の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Sketch navigationの段階的な参照所有（2026-11-10）

SketchEditingFeature.prepareNavigationが、後段で生成される実Sketch Move commandとTree context menuの参照を所有する。早期のcloseContext／resetMoveとreadMovingを公開し、createForInteractionの同じ実featureからcreateMoveWithInput／createTreeForEditingを呼ぶ。参照は各factoryの成功後にのみ公開する。外部setterは設けず、commandの操作stateやmenu sessionを複製しない。既存raw create／createForInteractionは変更しない。

rootは早期のscope bindingとPresentationへ同じ意味の入口を渡し、後段では実command／menuをconstとして受け取る。初期化前のoptional close／resetは無操作、readMovingは従来どおり未生成のactive読取りで例外となる。生成失敗は以前の参照を保ち、生成後のinput.bind／menu.start失敗では新しい参照を保つ。publish→bind／startの相対順、member receiver・返値・元の例外、Workspace切替・Selectionと履歴の動作を維持する。

app.jsは1,475→1,472行（3行減）。rootの可変component参照を二つ減らし、残るletはPNG export commandだけ。AST比較で対象参照・factory入口・公開位置以外のroot全体と相対順、raw factoryの全体不変、早期callbackのoptional member call／active読取り対応、新しい未束縛参照なしを確認した。関連単体21件、構文632file・全単体2,334件・関連E2E278件が成功（15file、4.4m、exit 0）。追加四単体で初期化前の境界、実Moveの公開と入力bind、command／input構築失敗とbind失敗の違い、実menuの公開とstart／closeの返値・receiver・例外、再構築失敗時の旧参照、workspaceごとの独立性を確認した。700製品／test入力と開始HEAD不変、選択15fileのtest list278件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-sketch-navigation-ownership-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前a6912a5の全589件成功とは区別する。

基準develop a6912a5、作業branch codex/sketch-navigation-ownership、開始時週枠残量35%。直前a6912a5の全E2E589件成功（22.1分）と今回の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Splineブラウザ支援のWorkspace組立て（2026-11-10）

SplineTestDriver.createForWorkspaceが、隣接していたsetup／transferの生成を同じGeometry・Workspace・SelectionとBlock機能から組み立て、実APIをsetup／transferとして返す。既存create／createTransferはそのまま維持する。Spline拘束型と注記styleの選択、採番、Documentへの定義追加も同じ実ownerから取得し、rootの個別部品選択を減らす。Clipboardの入口は既存の関数を明示入力として保持する。

setupのreadSplineはbound editing scope、transferはWorkspace.currentを従来どおり使う。mode／Spline編集session、採番・モデル・DOMは操作時に読み、Geometry同一性、裸callback／member receiver、例外の短絡、setup→transferの生成順を維持する。通常起動では生成せずtest queryの条件内に残す。新しいモデル・Selection・clipboard session・cache・listenerは作らない。.jot2d v26の形式と移行、BrowserTestApi・全E2Eは変更しない。

app.jsは1,485→1,475行（10行減）。不要になった三つのimport別名も除去した。AST比較で対象二factoryとimport以外のroot全体・相対順、既存raw factoryの全体、所有側の全引数値／callbackの対応一致、新しい未束縛参照なしを確認した。新しい単体fileは構文・全単体の明示一覧に追加した。新旧比較単体3件、構文632file・全単体2,330件・全E2E589件が成功（50file、22.1m、exit 0）。実Geometryを使ったsetup／観測／拘束追加とtransferの返値・callback順・receiver、bound scopeとWorkspaceの分離、mode／編集sessionの遅延読取り、各失敗境界の例外同一性を確認した。702製品／test／検証入力と開始HEAD不変、全50fileのtest list589件と無filter一覧の一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-spline-browser-support-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全体目標は未完了。

基準develop 8208e1a、作業branch codex/spline-browser-support、開始時週枠残量36%。全体目標は未完了。直近の注記hit・Instance正規化を含む最新状態で全E2Eを実行する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：編集Instance正規化のWorkspace既定値（2026-11-10）

DocumentWorkspace.createReadContext().createPersistenceが、既存GeometryInstance codecと同じWorkspaceのSketchContextを接続し、normalizeGeometryInstanceを公開する。Sketch指定がfalseyなら操作時のactiveSketchIdをString化する従来の既定resolverを所有する。raw geometryInstances APIとDocumentLoadingの明示resolverは維持し、保存検査に編集時の既定値を混ぜない。.jot2d v26の形式・移行・幾何モデルは変更しない。

app.jsの早期利用されるhoisted関数は(raw, ...args)の委譲として残す。元のarity 1、引数既定値、呼出しごとのresolver生成、裸activeSketchId呼出し、codecのmember receiverと三引数制限、返値・例外を保つ。現在のWorkspaceとbound preparation scopeを混同せず、create時にSketchを読まない。既存Sketch照会の不足項目補完も維持する。モデル・session・cache・listenerを追加せず、既存module内で責務を整理する。

app.jsは1,487→1,485行（2行減）。AST比較でrootの対象別名と委譲関数以外の全体・相対順、所有側の既定値と関数本体の一致、既存API、raw persistence／index／全E2Eの不変、新しい未束縛参照なしを確認した。関連単体24件、構文631file・全単体2,327件・関連E2E244件が成功（9file、3.7m、exit 0）。三つの追加単体でWorkspace切替とbound scopeとの分離、旧rootとの既定値・返値・例外比較、codec receiver・三引数・fresh resolver・遅延Sketch読取りを確認した。699製品／test入力と開始HEAD不変、選択9fileのtest list244件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-editing-instance-normalization-{focused,check,unit,e2e,proof,smoke}.logと検証JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、2d1d487の全589件成功とは区別する。

基準develop b313085、作業branch codex/editing-instance-normalization、開始時週枠残量36%。全体目標は未完了。mainは停止条件到達時に最新の全体検証を行って最後に反映する。

### 最新：注記hitのScene scopeポリシー（2026-11-10）

CanvasHitInteraction.createSceneWithAnnotationsForWorkspaceで、raw Annotation spatial queryと同じSceneのScope Policyを接続する。通常選択時は全Sketch、mode／pending／constraint操作中はactiveOnlyを既定とし、caller optionsを後から展開する従来の関数本体をそのまま所有側へ移した。返すhitAnnotationElementをScene内部query・Parameter参照入力・Browser注記支援で共有する。

raw注記queryとordinarySelectionModeの裸呼出し、三引数への制限、options既定値{}とnull／明示undefined／Symbol key、policyの毎回読取りと短絡順、返値・例外を維持する。既存raw AnnotationSpatialQueryとGeometryHitQueryは不変で、可視性・注記参照と部位判定はそのownerに残す。新しいmode／pending／selection・cache・listener・edit guardは作らない。createSceneとcreateQueriesは従来同様にモデルを読まず、raw Scene／Workspace factoryも維持する。

app.jsは1,490→1,487行（3行減）、非空白1,041→1,038行。rootのhit判定本体とraw query別名を除き、ordinarySelectionModeは描画順の後段入力にも使うため同じpolicyから保持する。AST比較でscoped hit関数全体の一致、対象構築・別名以外のroot全体と相対順、既存module API・raw spatial／hit query・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。

関連単体21件、構文631file・全単体2,324件・関連E2E331件が成功（13file、5.2m、exit 0）。三つの新旧比較で裸query・引数制限・既定options／上書きとpolicyの短絡読取順・元の例外、実注記identityと選択／操作中／可視性／モデル差替え、policy／geometry構築失敗時の無読取りを確認した。内部queryと公開判定で同じpolicyを使い、ロックの独自filterを加えていない。699製品／test入力と開始HEAD不変、選択13fileのtest list331件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-annotation-hit-policy-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前2d1d487の全589件成功とは区別する。全体目標は未完了。

基準developは2d1d487、作業branchはcodex/annotation-hit-policy、開始時週枠残量37%。前節で未実装とした注記hitのscope境界を今回実装した。注記・式入力・引出線・Sketch権限／投影・Block／Hatch／派生・UI・保存読込の関連13fileを選択した。直前2d1d487の全E2E589件成功（21.8分）と今回変更後の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Document編集resetの所有者依存（2026-11-10）

DocumentEditingReset.createForWorkspaceが、同じDocumentWorkspaceのDocument／Geometry IDs／Document IDs、read servicesのBlock投影／Hatch cache、CanvasInteractionのLifecycle、OperationSessionsのPending／Target、Block editor sessionとConstraint Commitの性能解除を、既存createへ接続する。rootは同じ関係の低水準部品を別々に選択せず、残る実componentとflush／scope切替の入口だけを明示する。

実reset controllerを直接返し、新しい状態・session・cache・listener・guard／fallbackは追加しない。Document scopeへ戻る位置、content clearとdefaults resetの二段階、画像操作の前後二回のreset、採番・Selection・Block draftとの参照関係を保つ。裸のselect／性能解除／投影invalidateは生成時に同じ関数を捕捉し、member reset／clearは同じcomponentを操作時に読む。確定例外で追加の復元を行わず、既存の例外短絡と部分更新を維持する。

app.jsは1,491→1,490行（1行減）、非空白1,042→1,041行。reset構築入力は30→25項目。AST比較で対象構築以外のroot全体と起動順、reset本体・旧API、DocumentWorkspace／Workspace・index・全E2E不変、所有者からの十一依存の参照、新しい未使用／未束縛参照なしを確認した。rootは全owner生成後・test hooksと起動resetの前の位置で生成する。

次の候補（未実装）は注記hitのscope既定値。appのhitAnnotationElementはraw Annotation spatial queryへactiveOnly: !ordinarySelectionMode()を付け、caller optionsを後から展開している。既存CanvasHitInteractionはpolicyをquery生成より先に作り、createQueriesまでsceneを読まないため、raw注記queryと同じpolicyを所有側で接続する境界を検証できる。rootの利用先はSceneへの接続・後段Parameter参照入力・Browser注記支援で、候補採用時には原queryの裸呼出し、options既定値と上書き順、policyの毎回読取り、通常選択／操作中のSketch範囲と実注記参照、constructor無読取りを新旧比較する。ordinarySelectionModeは描画順の後段入力にも使われるので保持する。現在のreset単位へこの変更は含めず、全E2E中のソースは固定する。

関連単体6件、構文631file・全単体2,321件・全E2E589件が成功（50file、21.8m、exit 0）。三つの新旧比較で実Document／採番・Block scopeと配列参照、再reset、既存fixtureで記録するcallbackの各失敗地点とdefaults後の最後の画像reset失敗、裸／member receiver・零引数・捕捉時機、低水準の不整合overrideを所有者で置き換えることを確認した。699製品／test入力と開始HEAD不変、無指定test listと選択50fileの589件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-document-reset-owners-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回のreset所有者接続の変更後の全体検証であり、数百行への全体目標の達成とは区別する。

基準developは58f0556、作業branchはcodex/document-reset-owners、開始時週枠残量37%。起動／新規／読込の共通resetを通るため、今回変更後の全E2E589件（50file）を選択した。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Canvas Context Menuの段階的な生成と公開（2026-11-10）

CanvasContextInteraction.createMenuForWorkspaceが、同じDocumentWorkspace／read services・CanvasInteraction・Presentationの上で早期Menu→後段query／候補表示→操作実体の生成を接続する。候補表示と操作の内部参照は各factoryが正常に返ってから公開し、生成失敗では以前の完成済み参照を保持する。Menuの遅延getterをrootへ戻さず、command構築位置とcontroller.startの位置は従来どおり分ける。

二つの内部参照は実表示関数と実操作APIを指し、Selection／Hover／pointer・mode／pending・モデル・listenerを複製しない。既存のraw Menu／Scene／Interaction factoryは維持し、owned APIから公開手順を迂回するraw生成口を返さない。候補表示の実関数は従来どおり返し、Browserのauthoring観測にも同じ関数を渡す。supported operationは従来同様に必要な生成後に呼び、新しい早期実行guardやfallbackを追加しない。

app.jsは1,492→1,491行（1行減）、非空白1,043→1,042行。初期Menu入力は9→8項目、Scene入力は9→5項目。操作実体のroot参照と二つの遅延getterを除き、同じ実Menu Controller／elementと実Interactionを元のphaseで生成する。AST比較で対象構築・入力・操作参照以外のroot全体と相対順、旧module API、Menu／Actions／Presentation・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。

関連単体15件、構文631file・全単体2,318件・関連E2E276件が成功（12file、3.8m、exit 0）。既存Scene比較五件をraw／既存／ownedの三経路で行い、cold生成・構築順・実Geometry／pointer・Spline順位・Hover復元・guard／寸法更新・callback捕捉と例外を確認した。二件の追加テストで実Menuへの表示・操作の段階別公開、query／formatter／action生成失敗時の以前の公開先保持、Menuを閉じてから最新Undoを実行する順とdispose後のlistener解除を確認した。699製品／test入力と開始HEAD不変、選択12fileのtest list276件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-canvas-context-owned-stages-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、57d5a4bの全589件成功とは区別する。全体目標は未完了。

基準developはdc8bcde、作業branchはcodex/canvas-context-owned-stages、開始時週枠残量38%。既存Scene比較五件へ新入口を加え、実Context Menuを使う描画順・Hatch・Sketch編集／移動／権限・Spline・UI／可視性とBlock・注記・保存読込の関連12fileを選択した。57d5a4bの全E2E589件成功（21.4分）と今回変更後の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Offset作図の共有owner接続（2026-11-10）

BasicDrawingTools.createGeometryのcreateAuthoringForEditingが返す作図機能にcreateOffsetForEditingを追加した。既に共有するPending session・viewport・Lifecycle・Presentation通知を使い、Offsetの実featureを元の位置で生成する。後段ではeditingScope・placement／source selection・value input・Canvas surface／描画・commit／エラー表示・Analysisだけを渡す。Workspace.currentへ置き換えず、従来のeditingScope.currentを操作時に読む。

prepareStartはLifecycle.prepareのmember receiver・offset一引数・返値／例外、解析invalidateはmember零引数・void返値／例外を維持する。surface.withCanvasStateとreadMode、Selection通知は同じ実関数参照を渡す。親のGeometry・IDs・Selection／Preview・値入力・mode／pendingを共有し、新しい状態・session・cache・listenerは作らない。Offset作成はcheckpointの前、Fillet／Cross／Spline／Trim等の段階とは別のまま。旧createOffsetと全raw API、計算・確定拒否復元・例外時の部分更新は変更しない。

app.jsは1,494→1,492行（2行減）、非空白1,045→1,043行。Offset構築入力は15→10項目。AST比較で対象構築以外のroot全体と相対順、既存module API、Offset feature／command／construction／preview／chain・index・全E2E不変、callback引数・返値式、新しい未使用／未束縛参照なしを確認した。

関連単体48件、構文631file・全単体2,316件・関連E2E290件が成功（10file、5.0m、exit 0）。三つの新旧比較でcold生成・実owner参照・bound scopeの独立と差替え・callback引数／receiver／返値／例外、実Offsetの計画と生成・確定拒否時の配列／ID復元・確定例外時の部分更新、constructor失敗を確認した。699製品／test入力と開始HEAD不変、選択10fileのtest list290件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-offset-owners-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、57d5a4bの全589件成功とは区別する。全体目標は未完了。

基準developは89c70be、作業branchはcodex/authoring-offset-owners、開始時週枠残量38%。Offset計算・Solver本体は不変で、今回の共有依存とbound scopeを実単体比較で検証し、操作性能・注記・派生・寸法・権限・Block／UI・保存読込の関連10fileを選択した。直前57d5a4bの全E2E589件成功（21.4分）と、今回変更後の関連検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Block commandと後段Viewの共有接続（2026-11-10）

BlockEditingFeature.createForWorkspaceにcreateCommandsWithViewを追加した。親が共有するCanvasInteraction／Presentation／Sketchを使い、既存のDefinition→Completion commandを元の位置で生成する。実Viewは後段のcreateViewで生成し、完成後だけ内部参照を公開する。commandのclose／editor-activeと更新は同じ完成済みViewを読み、rootからreadView／updateBlockUIを戻し渡ししない。

更新はprepareBlocksを裸の零引数で呼ぶ→実View.renderをmemberとして呼ぶ、という従来順とvoid返値・例外短絡を保つ。View生成は元と同じ裸のfactory呼出しで、localizeApplicationUIは親のimmutable settingsの同じ関数を渡す。失敗した再生成では以前の完成済みViewを保持する。唯一の内部参照は実componentを指し、モデル・編集session・UI state・cache・listenerを複製しない。rootはcommand生成→後段View生成→既存bind／startの相対順を保つ。

app.jsは1,497→1,494行（3行減）、非空白1,048→1,045行。command構築入力は20→16項目で、localizeApplicationUIのroot別名とView更新本体を所有者へ整理した。AST比較で対象構築・入力・更新委譲以外のroot全体と相対順、旧module API、Definition／Completion／Editor Session／BlockView・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。

関連単体29件、構文631file・全単体2,313件・関連E2E243件が成功（12file、3.4m、exit 0）。三つの新旧比較でcommand／Viewのcold生成、prepare→renderのreceiver・零引数・void返値／例外短絡、実Viewと同じ編集sessionのenter／cancel／creation・表示更新、再生成失敗後の以前の公開先保持を確認した。699製品／test入力と開始HEAD不変、選択12fileのtest list243件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-block-command-view-ownership-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前57d5a4bの全589件成功とは区別する。全体目標は未完了。

基準developは57d5a4b、作業branchはcodex/block-command-view-ownership、開始時週枠残量39%。直前57d5a4bの全E2E589件成功（21.4分）とは別に、今回変更後のBlock・固定／投影・編集scope・Properties／UI・Parameter・Spline・保存読込の関連12fileを選択した。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Canvas入力の共有実体と後段接続（2026-11-10）

CanvasInteractionFeatureのOperationSessionsにcreateEditingInputを追加した。同じ実CanvasCommandInputs featureを一度だけ生成し、pointer接続とkeyboard生成をその実体に閉じたimmutable APIとして返す。rootが入力featureを再び選択して渡す二つのfactory接続を除き、Reference Image／Fillet／Offsetの五つの重複入力を初期の実ownerから共有する。rootは元の位置で入力を生成し、Blank Gesture／hit query後にpointerを接続、native inputとDimension inputのbind後にkeyboardを生成・startする。

pointer接続は同じSession pointer・DrawingPreview・Selection identityを使い、keyboardも同じPending／Target session・Lifecycle・pointer読取りへ接続する。実pointer／KeyboardInputの返却、receiver・例外と個別bind／start／disposeの所有は従来のまま。新しいmodel／mode／pending／pointer／cache／listenerや汎用contextを作らず、raw createInputForEditing／bindEditingPointer／createKeyboardForEditingも維持する。

app.jsは1,499→1,497行（2行減）、非空白1,050→1,048行。AST比較で対象構築・接続の置換以外のroot全体と相対順、旧module API、CanvasCommandInputs／Pointer controller／KeyboardInput・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。入力実体を外から再接続できないAPIとし、同じ機能に紐付く初期ownerを再注入させない。

再集計は330文・542binding、非空白1,048行。構築532行、別名／設定142行、委譲74行、test hooks210行が中心である（TEMP cad-canvas-editing-input-ownership-audit.json）。構文依存の集計であり、runtime初期化順やmodule境界の証明ではない。次の分離はこの構築部の実ownerとphaseを優先し、行数だけの委譲移動や一括bootstrapへ縮退させない。

関連単体22件、構文631file・全単体2,310件・全E2E589件が成功（50file、21.4m、exit 0）。二つの追加テストで同一feature・Session pointer／Preview／identity・command参照、生成時のlistenerなし、実pointerによる注記配置、keyboard取消順・Offset確定時の最新pointer・start／disposeを確認した。既存の生成失敗比較は新入口も含め、同じ例外と後段未実行を確認した。699製品／test入力と開始HEAD不変、無指定test listと選択50fileの589件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-canvas-editing-input-ownership-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回の入力所有変更後の全体検証であり、全体の数百行への目標達成とは区別する。

基準developは72168e9、作業branchはcodex/canvas-editing-input-ownership、開始時週枠残量40%。Canvas入力全般へ関わる共通接続のため、今回変更後の全E2E589件（50file）を選択した。同じ生存sessionの終了まで待ち、元のテスト基準・timeoutは変えない。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Sketch削除の共有owner接続（2026-11-10）

SketchEditingFeature.createForInteractionのeditingへcreateDeletionForEditingを追加した。既に共有するPresentation／Sketch／Workspaceと、後段のDeletionFeature・symbol guard・Solve State／Solving・Analysis・確認callbackから実SketchDeletionCommandを元の位置で生成する。Geometry keyとAnnotation削除判定は既存namespaceから取得する。root専用の参照拒否委譲と三つの未使用別名を除き、削除固有の依存入力を10→6項目にした。

参照拒否は二引数のmember呼出し、Analysis invalidateは返値なし、refreshはoptions既定値{}と一引数のmember呼出しを保つ。Solve State消去と求解は元の裸関数参照のまま。操作時のWorkspace scopeと既存Selection／Sketch／Geometry参照、削除拒否・確認・履歴・例外時の部分更新は実commandが所有し、共通rollbackを追加しない。旧createDeletionと全raw API、UI／保存形式v26を維持する。

app.jsは1,504→1,499行（5行減）、非空白1,055→1,050行。AST比較で削除構築・専用委譲・不要別名以外のrootと既存module API不変、削除command／Sketch command／Tree controller・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。

関連単体17件、構文631file・全単体2,308件・関連E2E244件が成功（10file、3.5m、exit 0）。三つの新旧比較でcold生成・実owner参照・引数／既定値・receiver／返値／例外、操作時のWorkspace差替え、ロック／参照／symbol／確認拒否と成功時のGeometry同一性・一履歴、constructor／消去／解析／求解／refresh失敗時の部分更新を確認した。699製品／test入力と開始HEAD不変、選択10fileのtest list244件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-sketch-deletion-owners-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、cc97d9eの全589件成功とは区別する。全体目標は未完了。

基準developは75bfab2、作業branchはcodex/sketch-deletion-owners、開始時週枠残量40%。削除・Sketch移動／権限／投影・派生コピー・Block・UI・保存読込の関連10fileを選択した。直前の関連E2E234件と、この単位の変更後検証を区別する。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：読み取り専用寸法の共有入口（2026-11-10）

ConstraintEditing.createForWorkspaceが、完成済みCommit supportから読み取り専用寸法の候補照会・追加を接続し、immutableなreadOnlyDimensions（forPlacement／add）として公開する。通常のDimensionPlacementと既存Block Browser test driverには同じ関数参照を渡す。rootから二つのcallback入力・委譲と専用Query別名を除き、CommitとQueryの組合せを再注入させない。三つの既存component参照を使い、新しいmodel／session／cache／listenerは作らない。

候補照会は四引数・optionsの既定値{}、追加は全引数を実method receiverへ返値・例外ごと委譲する。Commit／Intent生成が途中で失敗したときは以前の完成済みsupportを使い、再生成成功後は両入口が新supportを読む。生成・bind／startの順序、raw factory、求解／履歴／保存形式v26は維持する。

app.jsは1,507→1,504行（3行減）、非空白1,058→1,055行。初期構築入力は22→20項目。二つのroot委譲とdimensionReadOnlyQuery bindingを除いた。AST比較で、対象構築・二委譲・Browser入口以外のroot、owned factoryの追加部分以外のmodule、Commit／Query／Placement／Block driver・index・全E2E不変、新しい未使用／未束縛参照なしを確認した。

関連単体36件、構文631file・全単体2,305件・関連E2E234件が成功（10file、3.3m、exit 0）。二つの新旧比較で同一関数参照、引数・既定値・receiver・返値・例外と再生成失敗時の公開先保持、実候補分類・Geometry参照・操作時の実測値・読み取り専用挿入と履歴を確認した。699製品／test入力と開始HEAD不変、選択10fileのtest list234件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-read-only-ownership-{focused,check,unit,e2e,proof,smoke}.logとsource-hashes／selection／filter-environment／e2e-receipt／last-run JSONに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。この単位では全E2Eを実行しておらず、直前の全589件成功とは区別する。全体目標は未完了。

基準developはcc97d9e、作業branchはcodex/constraint-read-only-ownership、開始時週枠残量40%。直前の全E2E589件成功はcc97d9eと同じ製品treeの検証であり、今回変更後の関連検証とは区別する。今回の対象は同じCommit supportを使う二callbackに限定し、寸法・Block・UI・保存読込・Sketch投影／編集guardの関連10fileを選んだ。全体目標は未完了。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：拘束編集の内部command生成と公開（2026-11-10）

ConstraintEditing.createForWorkspaceが、同じDocumentWorkspaceと操作sessionの上でTarget／Selection／Controlsを生成し、後段で自ら生成するCommit＋Intent・固定operand・固定Selectionへ六つのcallbackを内部接続する。三つの内部参照は実componentへの参照であり、Document／Selection／sessionや履歴stateを複製しない。CommitはIntent resolverまで全生成が成功してから、固定operandと固定Selectionもそれぞれのfactoryが正常に返ってから公開する。再生成のconstructor失敗では以前の完成済み参照を保つ。rootは従来の別々の位置でfactoryを呼び、Fixed operand→Tree→Commit＋Intent→UI接続→Fixed Selection→Constraint bindingの相対順を変えない。

app.jsは1,511→1,507行（4行減）、非空白1,062→1,058行。初期構築入力は28→22項目で、Commit構築のWorkspace再注入も除いた。root専用のcommitConstraintResolution／addConstraint／toggleGeometryFixedOperand／toggleSelectedFixedの四委譲を所有者へ移し、未使用になる固定Selection commandのroot bindingも除いた。rootは335文・550binding。Intent resolverのroot参照とresolveConstraintIntentは既存Browser test driverで使うため保持する。全体目標は未完了。

TEMP cad-constraint-command-ownership-proof.cjsで対象構築・四委譲以外のroot AST、六callbackの引数と返値式（共有ownerの参照名を正規化）、旧ConstraintEditing API・raw Commit／Intent／Fixed／Target／DimensionPlacement・index.html不変、未使用binding・新しい未束縛参照なしを確認した。三件の新旧比較でreceiver・可変長／限定引数・返値／例外・session取消、Commit／Intent／固定operand／固定Selection constructor失敗後の以前の公開先保持、実Selection→Intent→Commitの確定と求解拒否復元・履歴／計測を検証する。

新しいowned APIでは公開手順を迂回するcreateCommit／createCommitForWorkspaceを返さない。既存のcreateForEditingと低水準factoryは別入口として維持する。次は残る構築groupと機能間接続を実owner・生成phaseから整理し、巨大contextやsetterだけのbridgeを加えない。数百行への目標は未完了であり、今回の内部command公開を全工程の完了としない。

関連単体34件、構文631file・全単体2,303件・全E2E589件が成功（50file、22.3m、exit 0）。三件の新旧比較で六callbackのreceiver／引数制限／可変長／返値／例外、session取消、Commit／Intent／固定operand／固定Selectionの生成失敗後の以前の公開先保持、実Selection→Intent→Commitの確定・求解拒否復元と履歴／計測を確認した。699製品／test入力と開始HEAD不変、無指定test listと50fileの589件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-constraint-command-ownership-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回の内部command公開とcallback所有変更後の現物で全体検証したが、数百行への全体目標の達成とは区別する。

基準developは8dcc3f8、作業branchはcodex/constraint-command-ownership。開始時週枠残量42%。拘束操作全体に関わる戻り配線の所有変更のため、今回変更後の全E2E589件を選択した。同じ生存sessionを完了まで確認して待ち、終了結果を回収した。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：TrimとCenterlineの作図編集owner接続（2026-11-10）

BasicDrawingTools.createAuthoringForEditingの後段createEditingへ、createCenterline／createTrimを追加した。既に接続済みのcheckpoint・Parameter安定化・解析・Projection／編集guardと数値方針を再利用し、Centerlineはcommit入口とparallel tolerance、TrimはConstraintReferencesとhit queryだけを後段で受ける。元の別々の位置で同じ実command／featureを生成し、Offset・Fillet・Cross・Splineの生成順も変えない。TrimのWorkspace scopeとSplineのbound editing scopeを統合せず、Centerlineは専用Constructionのarray／point・line ID部分rollback、Trimは実geometry checkpointをそれぞれ使い続ける。Centerlineの解析invalidateは返値なし、Trimは返値ありとし、refreshの既定options・一引数・member receiver・返値／例外を維持する。

app.jsは1,515→1,511行（4行減）、非空白1,066→1,062行。二生成の入力は3／9→2／2項目（合計12→4）。共通段階の入力11項目を増やさず、rootのsketchEditAccess／guardSketchEdit別名を除いた。rootは339文・555binding。既存raw authoring factory・createEditingの既存三機能・各command APIを維持し、新state・cache・listener・汎用contextや共通transactionへの置換を加えない。全体目標は未完了。

TEMP cad-authoring-trim-centerline-proof.cjsで二呼出し・二aliasと戻り値の二method以外のroot AST、各port、旧Authoring APIとraw Trim／Centerline実装・index.html不変、未使用binding・新しい未束縛参照なしを確認した。三件の旧接続比較では実Trim query／editing／command・Centerline geometry／construction／command・実Geometry／EditingCheckpointを使い、coldな別段階生成・実APIと共有owner、Workspaceとbound scopeの区別、invalidate／refreshの返値・引数、実切断／中心線拘束・guard／求解／commit拒否とID・履歴、constructor／求解／commit例外の途中状態を検証する。

次は残る構築group・別名と機能間接続を実owner・生成phaseから整理する。ここで共通依存を再利用してもrootには多数の構築が残り、細かなport追加やtest hooks移動だけで200〜500行へ到達したとはしない。

関連単体45件、構文631file・全単体2,300件・関連E2E219件が成功（10file、3.1m、exit 0）。三件の実Trim query／editing／command・Centerline geometry／construction／commandとGeometry／Checkpointの旧接続比較でcold生成・共有API・異なるscope、callbackの返値／既定値／引数、実切断・中心線拘束とguard／求解／commit拒否・ID／履歴、constructor／求解／commit例外の途中状態を確認した。699製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-trim-centerline-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。直近07f5936の全E2E589件成功（21.6m）とは別の今回変更後の関連検証であり、全体目標は未完了。

基準developは41b78d1、作業branchはcodex/authoring-trim-centerline。開始時週枠残量42%。直近の全E2E589件成功は07f5936（21.6m）の証跡で、今回変更後の関連検証と区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Selectionと重なり順の共通owner（2026-11-10）

CanvasSelectionFeature.createEditingが返すcreateDrawingOrderは、同じSelection・scope query・Sketch query・編集access・描画／翻訳／hintを既存DrawingOrderCommandへ接続する。最後にbindしたeditingScopeとordinarySelectionMode、UI更新・履歴記録は明示入力に残す。currentScopeは呼出時のeditingScope.currentを読み、Document Workspace.currentへ統合しない。active優先／非active Sketchの逆順走査、選択Sketchの順序変更、guardの既定operation、配列・Geometry同一性とdrawingOrderのみの更新、通知・履歴・例外時の途中状態はraw commandが所有する。元の後段位置で実commandを一度生成し、新state・Selection・cache・listenerや汎用contextは作らない。

app.jsは1,517→1,515行（2行減）、非空白1,068→1,066行。生成入力は11→4項目。rootのselectionScopeQuery／selectionSketchId／guardSelectionEdit別名を除き、rootは340文・555bindingになった。生のDrawingOrder／DrawingOrderCommandと既存CanvasSelectionFeature APIを維持し、createEditingに生成methodだけを加える。全体目標は未完了。

TEMP cad-selection-drawing-order-proof.cjsで置換呼出しと三別名以外のroot AST、四port・返す三APIのbinding、既存SelectionFeature・raw order／command・CanvasInteraction・index.html不変、未使用binding・新しい未束縛参照なしを確認した。三件の新旧比較は実DrawingOrderCommand／CanvasSelection／EditAccessを使い、cold生成・実APIとguard／query参照、Workspaceと異なるbound scope・Block切替・inactive選択、四操作と無効操作／lock／空選択、配列・オブジェクト同一性とUI／履歴、constructor／scope／ordinary queryとUI・draw・history・hint例外の途中状態を検証する。

削除と固定操作は既に専用ownerが別々のscopeと生成段階を保持しているため、同じ編集用contextへまとめていない。次は残る構築groupと機能間の接続を実owner・phaseから整理する。共有依存をまとめてもrootには構築と別名が多く残り、細かなport追加やtest hooksの移動だけで200〜500行へ届いたとはしない。

関連単体11件、構文631file・全単体2,297件・関連E2E207件が成功（10file、3.0m、exit 0）。三件の実DrawingOrderCommand／Selection／EditAccess比較でcold生成・共有API、bound scopeとWorkspaceの区別・Block切替・inactive選択、四操作とguard／無効action／空選択、配列・オブジェクト同一性・通知／履歴、constructor／query／UI・draw・history・hint例外時の途中状態を確認した。699製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-selection-drawing-order-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。直近07f5936の全E2E589件成功（21.6m）とは別の今回変更後の関連検証であり、全体目標は未完了。

基準developは522f801、作業branchはcodex/selection-drawing-order。開始時週枠残量42%。直近の全E2E589件成功は07f5936（21.6m）の証跡で、今回変更後の関連検証と区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：DocumentとDXFの共有Workspace接続（2026-11-10）

DocumentFileFeature.prepareのcreateForWorkspaceが、元のDocument／History／Presentationを保持したcreateDxfForWorkspaceを公開する。DXFの後段生成は同じraw createDxfForEditingへ委譲し、DocumentWorkspace・UI更新・履歴記録を親の実ownerから接続する。rootで二度目のDocumentWorkspaceを選択させず、Geometry・CanvasInteraction・操作session・最小長・Selection消去だけを後段入力とする。履歴委譲の既定label・一引数・member receiver・返値／例外は元のroot関数と一致させる。共有File Session、モデル更新・非同期guard再確認・rollback・dirty判定・controlの後段bind／disposeは既存ownerのまま維持する。

app.jsは1,517→1,517行、非空白1,068→1,068行。DXF生成の入力は8→5項目。行数を減らすための整形や別の巨大bootstrap化は行っていない。新state・listener・Session・modelや汎用contextを追加せず、既存create／prepare／createForWorkspace／createDxf／createDxfForEditingと公開method参照を維持する。全体目標は未完了。

TEMP cad-document-import-workspace-proof.cjsで、DXF呼出し以外のroot AST、残した五port、履歴delegateの既定値・関数body（captured owner名以外）、既存module API／DXF parser・command／FileControls・FileSession・index.html不変、未使用binding・新しい未束縛参照なしを確認した。三件の新旧比較では実DXF parser／import command／Geometryと共有File Sessionを使い、coldな生成・実API／IDs／scope・後段bind／dispose、取込と履歴receiver・checkpointのdirty化、permission／busy／待機中scope変更の拒否、constructor例外と完了通知失敗後の既存処理を検証する。

Document load／snapshotとPNG renderingはそれぞれ既存のDocumentApplication／DocumentWorkspace／Canvas側に残す。File／Document／Canvasを一つの大きいcontextへ束ねる案は採用していない。次は残る構築groupと機能間接続を実ownerと生成phaseから検討し、委譲移動や入力の袋詰めだけで200〜500行に届いたと扱わない。

関連単体15件、構文631file・全単体2,294件・関連E2E200件が成功（8file、2.8m、exit 0）。三件の新旧比較で実DXF取込と共有Session／Document／Geometry／IDs、cold生成と後段control bind／dispose、履歴receiver・一引数とdirty checkpoint、permission／busy／非同期scope変更の拒否、constructor例外と通知失敗後のrollback／busy復帰を確認した。699製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-document-import-workspace-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。直近07f5936の全E2E589件成功（21.6m）とは別の今回変更後の関連検証であり、全体目標は未完了。

基準developは4a29e62、作業branchはcodex/document-import-workspace。開始時週枠残量43%。直近の全E2E589件成功は07f5936（21.6m）の証跡で、今回変更後の関連検証と区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：Workspace UIの準備と起動（2026-11-10）

PresentationFeature.prepareWorkspaceControlsへ、連続していたWorkspace UIの接続・起動を集約した。prepareは既存editing binding→Canvas view controlsのbind→同じToolNavigation生成を行い、元のmenu close関数とstartを返す。rootはcloseAppMenusを受け取ってからstartを呼び、navigation start（menu→flyout）→layout bind→Parameter editor start→Appearance UI start→ApplicationSettings start→Block view bindの順を保つ。keyboard／window接続はこの前、drawing toolbar／file controls／PNG等はこの後のまま。各componentは既存の実体とlistener／stateを所有し、追加のglobal・model・listener・起動flagや汎用contextを作らない。

app.jsは1,521→1,517行（4行減）、非空白1,072→1,068行。連続10文を準備・close受取り・起動の段階へ接続し、component入力は7項目。rootは341文・558binding。単なる空白削除を行わず、既存Properties／Tree／Blockの構築・scope・モデル編集責務は移さない。全体目標は未完了。

TEMP cad-workspace-ui-startup-proof.cjsで対象10文の連続性、各component port、残るroot ASTと既存Presentation API・raw menu／flyout／Toolbar／BlockView・index.html不変、未使用binding・新しい未束縛参照なしを確認した。三件の新旧比較は実Menu／ToolFlyoutsを使い、準備時の二bindとmenu生成・起動までのlistener状態、close関数同一性と後続開始前の公開、ツールclick／Escape／外側クリック、receiver・引数・11段階の例外と既設listener／部分状態を検証する。

Propertiesの三生成は既存moduleが共有依存とscopeを保持しており、現時点で単に統合しても34項目の入力や依存の多いcontextを移すだけになるため追加wrapperを見送った。Tree／Blockのモデル編集ownerと独自の生成・start段階も保持する。今後は残る構築・別名とfeature間接続を実owner・phaseから整理し、細かなport追加やtest hooks全体の移動で200〜500行に到達したと扱わない。

関連単体25件、構文631file・全単体2,291件・関連E2E266件が成功（17file、3.8m、exit 0）。三件の実menu／flyout比較で、prepare時のbindとmenu生成・start前のclose公開、listener状態・実ツールclick／Escape／外側クリック、component methodのreceiver／零引数と11段階の起動例外・既接続listener／部分状態を検証した。699製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-workspace-ui-startup-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。直近07f5936の全E2E589件成功（21.6m）とは別の今回変更後の関連検証であり、全体目標は未完了。

基準developはf175a2a、作業branchはcodex/workspace-ui-startup。開始時週枠残量43%。全体目標は未完了。直近の全E2E589件成功は07f5936（21.6m）の証跡で、今回変更後の関連検証と区別する。mainは停止条件到達時の最新全体検証後に最後に反映する。

### 最新：作図編集の共通依存と生成段階（2026-11-10）

BasicDrawingTools.createAuthoringForEditingが返すcreateEditingは、既に共有するDocumentWorkspace・CanvasInteraction・操作sessionからLifecycle／Selection／pending／pointerを使い、後段のcheckpoint・求解・Parameter安定化・解析・編集scopeとFillet用依存を接続する。Filletは元の位置で生成し、円中心十字とSpline編集は返したfactoryを元の別々の位置で呼ぶ。Offsetはcheckpoint生成前のまま保持し、三コマンドを早期に一括生成しない。共有のGeometry・IDs・Selection・実checkpointを維持し、geometry snapshotとvalue snapshot、Workspaceとbound editing scope、安定化／求解のbare callback、analysis／Solver／Lifecycleのmember receiver、Filletの無返値invalidateとcrossの返値を使い分ける。

app.jsは1,529→1,521行（8行減）、非空白1,080→1,072行。対象の入力は13／6／8→11／2／2項目（合計27→15）。selectedElementCountのroot別名を除いた。rootは348文・558bindingで、後段factory二つの明示接続によりbinding数自体は一つ増える。新global・操作state・listener・setter-only bridgeや汎用contextは作らず、既存raw factory／個別create API・通常UI・保存形式を維持する。全体目標は未完了。

TEMP cad-authoring-editing-stages-proof.cjsで変更対象外のroot ASTとraw作図実装・三command・index.html不変、未使用binding・新しい未束縛参照なしを確認した。四件の旧接続比較は、実Fillet／Cross／Splineと実EditingCheckpointを使い、coldな別段階生成・参照同一性・constructor例外停止、scope／active IDのlive読取り・callback receiver／既定値／引数／返値／例外、実Geometry・pending・ID／履歴、求解拒否復元と例外時の途中状態を検証する。

関連単体42件、構文631file・全単体2,288件・関連E2E260件が成功（13file、3.7m、exit 0）。四件の実owner比較でcoldな別段階生成・実API／checkpoint共有・constructor例外、live scope・active ID・callback receiver／既定値／引数／返値／例外、実Fillet／Cross／SplineのGeometry・pending・IDs／履歴と求解拒否復元・例外時の途中状態を検証した。699製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。通常二経路／test一経路の起動もbrowser errorなし。TEMP cad-authoring-editing-stages-{focused,check,unit,e2e,proof,smoke}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。直前07f5936の全E2E589件成功（21.6m）とは別の今回変更後の関連検証であり、全体目標は未完了。

基準developは07f5936、作業branchはcodex/authoring-editing-stages。開始時週枠残量44%。直前07f5936の全E2E589件成功（21.6m）とは今回の関連検証を区別する。次はWorkspace UIの生成・bind／start境界、構築と別名の残存依存を検討する。細かなport追加やtest hooksの丸ごと移動に目標を縮小せず、巨大な代替bootstrapも作らない。mainは停止条件到達時の全体検証後に最後に反映する。

### 最新：寸法値編集の段階的な組立て（2026-11-10）

ConstraintEditing.prepareDimensionValuesが、実FirstDimensionScalingを従来のDrawingBounds直後に生成する。返したcreateForEditingをOffset・checkpoint・安定化・Instance編集の準備後に呼び、実ConstraintSolvePreparation→既存createDimensionValuesの順で一度だけ生成する。Workspace.current・Sketch query・bounds・最小長を前後で共有し、同じpreparationを値編集commandとともに返す。拘束確定とOffset test supportはその同じ実体を受け、preparationの処理ownerはSolver層のまま。後段依存のsetter・新state・汎用context・listenerを追加せず、三つのraw factoryと既存API、callbackのreceiver・引数・既定値・返値・例外、独自scopeとrollback境界を維持する。

app.jsは1,532→1,529行（3行減）、非空白1,083→1,080行。rootの三生成を二段階へ接続し、入力は6／5／20→4／19項目（合計31→23）。共有依存の重複を除き、hasDirectRadiusDimension・sketchGeometryBounds・scaleSketchForFirstDimensionのroot別名を内部接続へ整理した。rootは349文・557binding、構築545行・別名等150行・委譲83行・test hooks209行。ここだけで200〜500行に届くとはせず、全体目標は未完了。

TEMP cad-dimension-editing-stages-proof.cjsで置換対象以外のroot ASTと三raw実装・旧ConstraintEditing API・index.html不変、未使用binding・新しい未束縛参照なしを確認した。四件の実owner比較ではcoldな二段階生成とconstructor例外停止、共通API参照、live Workspace／別のediting query、viewport methodのreceiver・引数とactive既定値、実Geometryの拡縮・挿入拒否、既存寸法の求解拒否復元・例外時の未復元と一時step norm復帰を検証する。

関連単体31件、構文631file・全単体2,284件・全E2E589件が成功（50file、21.6m、exit 0）。四件の旧接続比較を追加し、二段階のcold生成・実API同一性・生成例外、live scopeの区別・実Geometryと寸法配置の拡縮・guard／挿入拒否、求解拒否の復元・求解例外時の部分更新とstep norm復帰を確認した。699製品／test入力と開始HEAD不変、無指定test listと50fileの589件一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-dimension-editing-stages-{focused,check,unit,e2e,proof}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存テスト期待値・性能閾値・timeoutは変更していない。今回の共有準備接続変更後の現物で全体検証したが、数百行への全体目標の達成とは区別する。

基準developは7cc4a80、作業branchはcodex/dimension-editing-stages。開始時週枠残量44%。mainは停止条件到達時の全体検証後に最後に反映する。次はAuthoring tool群のcheckpoint／安定化／guardと生成phase、Workspace UIの生成・bind／start境界を再検討する。細かなport追加やtest hooksの丸ごと移動に目標を縮小せず、巨大な代替bootstrapも作らない。

### 最新：構築・遅延依存の再監査（2026-11-10、基準7d6ccc9）

app.jsの残存構造を再監査し、[監査結果](bootstrap-boundary-audit.md)と[再生成可能なJSON](composition-root-audit.json)へ記録した。1,532行・非空白1,083行のまま。root351文・559binding、call／new初期化547行・別名等151行・委譲83行・test hooks209行を確認した。単純なadapter追加だけで数百行へ届くとはせず、次は既存ConstraintEditingの構築境界で初回寸法scaleと後段の共通求解準備→値編集commandを段階的に接続する原型を検証する。生成時機・共有実体・独自scopeを維持し、setter-only bridgeや巨大contextを作らない。全体目標は未完了。

構文631file・全単体2,280件が成功（exit 0）。追加の監査三件でscope／shadowing・構文上の参照段階・代入先／循環・LF／CRLF・行coverageと非対応entrypoint拒否を検証した。CLI再生成結果と保存JSONの一致、app.jsのGit blob・行数・hash、351文／559bindingと次の候補位置も照合した。CAD実装・index.html・E2E・packageに差分はなく、E2Eは今回再実行していない。正式なモジュール構成仕様へ開発用toolの役割と静的解析の限界を追記した。TEMP cad-composition-boundary-review-{check,unit,proof}.logに証跡を保持する。全体目標は未完了。


### 最新：寸法走査と選択範囲のCanvas owner接続（2026-11-10）

CanvasDisplay.prepareForWorkspaceの後段workspaceがcreateDimensionTraversalを公開し、実DimensionDisplayの同じcreateTraversalへSketch判定・Geometry外観・Selection・hover・pending・export frame・ConstraintStatus表示・既存label readerを接続する。注記を含む描画用currentScopeと後段DimensionDragのreader、式判定だけは明示portに残し、通常Workspace.currentへ置き換えない。生成時にscope・Sketch・Selection・hover／drag・pending／export／表示状態を読まず、元の位置で実SelectionBounds→Layerを生成する。inactive色は既存GeometryPresentation定数を使う。raw DimensionDisplay／DimensionPresentationのin-place sort・active判定cache・可視性短絡・highlight／編集中／export抑制・label／式判定の順と呼出し回数、metrics／layout、例外時の途中sort／Canvas save状態を変更しない。新model・state・cache・listenerや汎用contextを追加せず、既存display／workspace APIと通常UI・保存形式を維持する。

app.jsは1,537→1,532行（5行減）、非空白1,088→1,083行。走査生成の入力は14→3項目。寸法走査専用alias四つをrootから除いた。TEMP cad-dimension-traversal-owners-proof.cjsで三port・他root／既存Canvas ASTとraw寸法実装不変、未使用binding・新しい未束縛参照なし、直接依存の初期化順を確認した。全体目標は未完了。

関連単体41件、構文629file・全単体2,277件・関連E2E440件が成功（29file、6.9m、exit 0）。実DimensionPresentation Layer／SelectionBoundsと実metrics／layoutにpainter／label probeを接続した三件を追加し、cold生成と実API／Selection／label reader同一性、独自描画scope、in-place sort、現在のhover／drag／pending／export／表示flag、式判定、boundsのactive／hidden短絡、二constructor・七reader／paint段階の例外と途中sort／未restore save状態を旧接続と比較した。698製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-dimension-traversal-owners-{focused,check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutを変更せず、全E2Eの代替結果とは扱わない。全体目標は未完了。


### 最新：Block Browser検証APIのWorkspace接続（2026-11-10）

BlockTestDriver.createForWorkspaceは、DocumentWorkspace・GeometryReadServices・Block編集・CanvasInteraction／operation session・Presentation・viewport／Solverと実command群から、従来のcreateBrowserSupportへ限定依存を接続する。Document定義とWorkspace.current、同じSelection・Block editor／chain・placement・hover／target session・投影bundle・GeometryRefを共有し、Solver.getVariablesとplacement.setAnchorのreceiver、裸のcommand関数と座標変換を保つ。構築時にはscope・定義・mode・Solver変数・DOMを読まず、creation→editor actions→observations→rejectionの元の生成順と後段createDimensionCasesを維持する。reset二API・観測五API・寸法／lifecycle十三APIの名前／順序、実Geometry・投影参照、配置数値変換と既定値、取消・求解・読込の例外／途中状態を変更しない。型とGeometryRef関数は既存namespaceから取得し、旧factory・実support APIも維持する。通常のBlock編集とtest query guard／公開位置、保存形式を変更せず、追加model・Selection・session・cache・listenerや汎用contextを作らない。

app.jsは1,543→1,537行（6行減）、非空白1,094→1,088行。supportの入力は39→26項目。Block検証専用alias五つをrootから除いた。TEMP cad-block-browser-owners-proof.cjsで八callback portと他root・既存Block driver AST不変、未使用binding・新しい未束縛参照なし、hook install前の依存初期化を確認した。全体目標は未完了。

関連単体11件、構文629file・全単体2,274件・関連E2E233件が成功（11file、3.2m、exit 0）。実Geometry／Selectionを使う三件の旧接続比較を追加し、cold生成と二reset／五観測／十三actionの公開順、Geometry参照、scope／hover／Solver変数のlive観測、投影寸法・入れ子拘束・子Geometry、配置の数値変換／receiver／返値、取消・求解・load例外の同一性と途中stateを検証した。698製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-block-browser-owners-{focused,check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutは変更せず、直前5d4e17fの全E2E589件成功（21.5m）とは別の関連検証として扱う。全体目標は未完了。


### 最新：Document Browser検証APIの共有Workspace接続（2026-11-10）

DocumentTestDriver.createForWorkspaceは、同じDocumentWorkspace・GeometryCreation・Presentation・History・Block編集session・補助線設定・File feature／sessionとDOMを共有して履歴観測を準備し、元の後段でSketch削除・循環参照・File APIを生成する。Root／Default Sketch定数、Geometry型／参照とfileNameStemは既存namespaceから解決し、モデル／scope／履歴・名前・DOMは生成時に読まない。履歴観測の実state関数、固定Documentのlive名、Workspace.current、Geometryの参照、確認なし削除の第二引数false、循環fixtureの構築→serialize→load→解析→UI→参照エラー／badge読取り順を維持する。解析refreshの既定Object・一引数／member receiver、referenceState.errorReasonsのreceiver、importのawait後の名前とclock読取り、File／structuredClone・loadの既定引数とcatch境界を変えない。実history observation／fixture／File APIと全公開名・順序を保ち、raw factoryも維持する。test query guardと四つの生成位置、通常起動と保存形式は変更せず、新model・履歴・state・cache・listenerや汎用contextを追加しない。

app.jsは1,545→1,543行（2行減）、非空白1,096→1,094行。四箇所の入力は4／8／14／14→9／2／6／4項目（合計40→21）。Document検証専用alias四つをrootから除いた。TEMP cad-document-browser-owners-proof.cjsで他root・既存Document driver AST不変、未使用binding・新しい未束縛参照なし、hook install前の依存初期化を確認した。全体目標は未完了。

関連単体9件、構文629file・全単体2,271件・全E2E589件が成功（50file、21.5m、exit 0）。三件の旧接続比較を追加し、非同期File import／load／観測の公開順・clone・失敗境界、coldな段階生成、履歴／scope／DOMのlive読取り、実Geometry参照、確認なし削除と循環fixture reload順、十五段階の例外と途中modelを検証した。698製品／test入力と開始HEAD不変、無指定test listと50fileの589件が一致、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-document-browser-owners-{focused,check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutは変更していない。共通load helper接続変更後の現物で全体検証したが、数百行への全体目標の達成とは区別する。


### 最新：Properties三段階のWorkspace接続（2026-11-10）

PropertiesDisplay.createForWorkspaceは、DocumentWorkspace・GeometryReadServices・CanvasInteraction・Presentationと既存の配置操作ownerを共有し、元の選択query生成を行う。後段createEditingForWorkspaceで編集scope・checkpoint・Parameter安定化・Projection／metadata・Annotationを接続し、さらにcreateViewForWorkspaceで解析・highlight・Block／寸法／ReferenceImage／Hatch／Splineの操作を接続する。三段階の生成位置と実PropertySelection→PropertyEditingFeature／AppearanceUI→Controller／Viewの順を保ち、Workspace.currentとAppearanceUIのeditingScope.current、選択用と表示用のoperation readerを統合しない。型・Geometry ID・Hatch外観等の静的依存と、既存ownerの通知／guard／codec・queryは内部で解決する。生成時にmodel・scope・mode・Selection・DOMを読まず、原query／編集／Viewと同じ実体・Geometry参照・live読取り順、lock拒否・preview／commit・actionの引数／receiver／返値・例外を維持する。既存factoryと段階APIは引き続き利用でき、新state・palette・cache・listenerや汎用app contextを作らない。通常UIと保存形式は変更しない。

app.jsは1,550→1,545行（5行減）、非空白1,101→1,096行。三段階の入力は8／17／25→6／11／17項目（合計50→34）。Properties専用alias七つをrootから除いた。TEMP cad-properties-workspace-owners-proof.cjsで他root・既存Properties AST不変、未使用binding・新しい未束縛参照なしと直接依存の初期化順を確認した。全体目標は未完了。

関連単体17件、構文629file・全単体2,268件・関連E2E427件が成功（27file、6.7m、exit 0）。実PropertySelection／PropertyEditingFeature／Controller／Viewとread servicesを使う三件を追加し、三段階のcold生成、選択／表示readerの異なる順序、scope置換、実外観編集とlock拒否、Geometry参照、guard／member receiver／返値、Block・寸法操作、action／表示reader例外後の途中状態を旧接続と比較した。698製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-properties-workspace-owners-{focused,check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutを変更せず、全E2Eの代替結果とは扱わない。


### 最新：Parameter適用とBlock伝播のWorkspace組立て（2026-11-10）

ParameterApplication.createForWorkspaceは、同じDocumentWorkspace・編集scope・BlockEditingFeature・History・EditingCheckpoint・現在／保存済みParameter安定化・Presentationを使い、従来のcreateEditingSupport→Block伝播→createApplicationをこの順に組み立てる。DocumentのJSON snapshotとBlock局所の値snapshot、復元時のDocument名fallback、Workspace.currentとeditingScope.currentの違い、Block editorのcapture時二回／restore時のlive読取りを維持する。生成時にmodel・scope・Block session・名前を読まず、Block伝播に同じstabilizeDocumentを共有し、注記Parameter適用にも同じ関数を公開する。後段のload・選択消去と受理閾値だけは明示portに残す。裸関数／member receiver、capture例外がtry外・確定通知の例外が復元対象という境界、親BlockからDocumentへの伝播・revision・cache無効化と途中状態を変えない。既存の三factoryと実support／propagation／applicationを維持し、追加state・履歴・可変context・listenerや保存形式変更は行わない。

app.jsは1,558→1,550行（8行減）、非空白1,109→1,101行。supportの入力は15→11項目、三つの連続した生成を既存Parameter ownerへ集約した。TEMP cad-parameter-application-owners-proof.cjsで受理／load port、他root・既存Parameter AST不変、未使用binding・新しい未束縛参照なし、直接依存の初期化順を確認した。全体目標は未完了。

関連単体27件、構文629file・全単体2,265件・関連E2E391件が成功（22file、6.1m、exit 0）。実ParameterApplication／BlockParameterPropagationを使う三件を追加し、cold生成と伝播生成例外、親Block→Documentのrevision／cache無効化と確定順、別Workspace／編集scopeの判定、現在Sketchのlive読取り、Document／Block局所の回復、十六段階の例外と途中state、確定中のeditor変更後の復元分岐を旧接続と比較した。698製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-parameter-application-owners-{focused,check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutを変更せず、全E2Eの代替結果とは扱わない。


### 最新：履歴のWorkspace／Block復元接続（2026-11-10）

HistoryController.createForWorkspaceは、実DocumentWorkspaceのDocument名adapterと、BlockEditingFeatureの同じsession／live／clone、GeometryReadServicesのprojection無効化、Presentationのhint／log／profilerを既存createFeatureへ接続する。保存／読込とconstraint codec、補助線設定command、操作reset、求解更新、履歴ボタン通知と上限は明示入力に残す。生成時にDocument名・Block current・履歴snapshot・profiler状態を読まず、元の位置で同じEditHistory→Controller→BlockHistorySnapshot→HistoryRestorationを生成する。履歴の内容とscope選択、復元抑制・finally通知、Document名／補助線設定の復元、Block draftのclone／差替え、callback receiver・返値・例外と途中stateは既存ownerのまま維持する。新しいmodel・履歴・可変context・listenerを追加せず、raw create／createFeatureと実feature APIを維持する。通常UIと保存形式は変更しない。

app.jsは1,560→1,558行（2行減）、非空白1,111→1,109行。履歴生成の入力は16→13項目。Document名adapterと履歴専用Block alias二つをrootから除き、責務の所在を履歴ownerへまとめた。TEMP cad-history-workspace-owners-proof.cjsで八port・他root AST・既存History AST不変、未使用bindingと新しい未束縛参照なし、直接依存の初期化順を確認した。全体目標は未完了。

構文629file・全単体2,262件・関連E2E391件が成功（22file、6.1m、exit 0）。実EditHistory／HistoryRestoration／BlockHistorySnapshotを使う三件を追加し、cold生成、Document名と補助線設定の保持、独立したBlock stack、cloneしたdraftの差替え、profile返値、十八段階の例外と途中state／finally通知・callback receiverを旧接続と比較した。698製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-history-workspace-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutは変更せず、全E2Eの代替結果とは扱わない。


### 最新：Canvas選択Browser APIのworkspace接続（2026-11-10）

CanvasSelectionTestDriver.createForWorkspaceは、同じDocumentWorkspace・GeometryCreation・GeometryReadServices・CanvasInteraction・Presentationから選択観測supportを準備し、後段createApiForEditingで元の七APIを生成する。SketchContextのactive読取り、Workspace.current、Selection／hover、Block選択query／定義生成、fit／座標、Document採番を実ownerから接続する。root Documentへの定義追加と現在編集scopeへのGeometry／instance追加は区別する。Block editorは呼出時のcurrentをBoolean化し、採番は同じallocatorのreceiverを保つ。生成時にscope・Selection・DOM・Block sessionを読まず、公開名・順序・返値・Geometry参照・callback receiver・例外時の途中状態を維持する。新state・cache・listenerは追加せず、raw createSupport／createApiと個別factoryを維持する。test query guardと二段階生成の位置、通常起動・UI・保存形式は変更しない。

app.jsは1,563→1,560行（3行減）、非空白1,114→1,111行。後段APIの入力は30→16項目。専用の型・定数・採番・選択／scope接続を検証ownerへ集める。TEMP cad-selection-browser-owners-proof.cjsで他root AST・既存driver AST不変、未使用bindingと新しい未束縛参照なし、hook install前の依存初期化を確認した。全体目標は未完了。

構文629file・全単体2,259件・関連E2E319件が成功（公開七APIを使う19file、15.2m、exit 0）。実Selection／GeometryCreation／SketchContextを使う三件を追加し、二段階のcold生成、公開順と選択reader同一性、scope置換とBlock／hoverのlive観測、重なり・Arc endpoint fixture、root Documentへの定義追加と採番、座標挿入、二十段階の例外と途中state／callback順を旧接続と比較した。700製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-selection-browser-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。通常二経路／test一経路の起動もbrowser errorなし。既存の期待値・性能閾値・timeoutは変更しておらず、全E2Eの代替結果とは扱わない。



### 最新：実線／補助線切替と描画Lifecycleのowner接続（2026-11-10）

CanvasInteractionFeatureのoperation sessionが公開するcreateConstructionは、同じCanvasSelection・DrawOperationLifecycle・通知／描画を使い、実ConstructionCommandを従来の位置で生成する。Projection featureの編集guardと、target取消・metadata同期・UI更新・履歴・snap解除・Toolbar更新は明示した限定依存として接続する。setLineModeは同じLifecycle.setModeへlineを渡して返値undefinedを保ち、resetLineInputsは同じresetInputsへ委譲する。構築時にSelection・mode・guard・後段metadata／snap callbackを読まず、描画commandのLifecycle bindは元の後段に残す。construction設定stateは既存ConstructionCommand、modeと入力reset順は既存Lifecycleが所有する。選択Geometryの切替と今後の作図設定、投影guard拒否、metadata→選択解除→UI→draw→historyの順、例外時の途中状態を維持する。state・session・listenerを追加せず、raw ConstructionCommand／Lifecycle APIと通常UI・保存形式を変更しない。

app.jsは1,566→1,563行（3行減）、非空白1,117→1,114行。切替生成の入力は14→7項目となり、mode変更／入力resetの接続と選択primitive照会を同じinteraction ownerへ集め、rootの専用aliasを除いた。TEMP cad-construction-interaction-owner-proof.cjsで六callback、他root／既存Interaction AST、raw ConstructionCommand／Lifecycle／Selection不変、未使用binding・新しい未束縛参照なしと後段依存の初期化順を確認した。数百行への全体目標は未完了。

関連単体24件、構文628file・全単体2,256件・関連E2E372件が成功（19file、5.8m、exit 0）。実ConstructionCommand／Selection／DrawOperationLifecycleとoperation sessionを旧接続と比較する三件を追加し、cold生成・実APIと選択／guard同一性、後段Lifecycle bind、選択中の属性切替／guard拒否と今後の作図設定の分離、line modeと元のreset順、constructorと十三callback／reset段階の例外・途中状態を検証した。697製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-construction-interaction-owner-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。通常起動二経路とtest起動一経路もブラウザerrorなしを確認した（TEMP cad-construction-interaction-owner-smoke.log）。全E2Eの代替結果とは扱わない。

### 最新：Sketch Tree Browser検証APIのworkspace接続（2026-11-10）

SketchTreeTestDriver.createForWorkspaceは、DocumentWorkspaceのSketchContext／scope・Geometry生成・可視性／Block投影・Canvas hover・表示更新・Sketch style／Overlay・viewport／fit・Block定義・寸法配置の既存ownerを使い、元のcreateBrowserApiを生成する。型・Sketch定数・寸法判定／target照会は既存namespaceから取得する。Root Documentへの定義追加とWorkspace.currentのGeometry生成を区別し、同じDocument allocatorでBlock instance IDを取得する。DOM／computed style・serialize／reset・距離寸法開始・layout・Block中心の八portは明示入力に残す。生成時にscope・Sketch・DOM・座標・hoverを読まず、既存八hookの名前・順序・返値、live読取・Geometry参照・fixtureの操作順・例外と途中状態を維持する。通常のTree表示／編集やモデルの所有を移さず、新しいview state・cache・listener・global contextは作らない。raw createBrowserApiと個別factoryを維持し、appのtest query guardとBrowserTestApi公開位置はそのままにする。

app.jsは1,573→1,566行（7行減）、非空白1,124→1,117行。Tree検証生成の入力は41→21項目となり、専用のSketch照会・Overlay表示・Sketch styleのroot aliasを除いた。新しい専用単体testを構文／単体の実行一覧へ登録した。TEMP cad-sketch-tree-browser-support-proof.cjsで八port、他root／既存TestDriver AST・製品Sketch owner・BrowserTestApi不変、未使用binding／新しい未束縛参照なし、hook使用前の依存初期化、二つのregistryが新testの追加だけであることを確認した。数百行への全体目標は未完了。

専用単体3件、構文628file・全単体2,253件・関連E2E357件が成功（17file、5.1m、exit 0）。実SketchContext／Geometry生成／GeometryIds／viewportと既存TestDriverを旧接続と比較し、cold生成・八API順、置換scope／可視性／hover・参照同一性、全fixtureの座標／所属／Style・Root Document定義とID、十六callbackの例外同一性・既存の途中状態を検証した。可視性fixtureは現行のappearance.visibleを設定し、legacy visibleだけを変えて正規化に戻される状態と区別した。699製品／test／registry入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-sketch-tree-browser-support-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。通常起動二経路とtest起動一経路もブラウザerrorなしを確認した（TEMP cad-sketch-tree-browser-support-smoke.log）。全E2Eの代替結果とは扱わない。

### 最新：Sketch投影Browser検証APIのworkspace接続（2026-11-10）

SketchProjectionTestDriver.createForWorkspaceはtest query guard内でだけ呼ばれ、既存createSupportへ必要な型・scope・操作・readerを接続する。Geometry生成、DocumentWorkspace／GeometryReadServices、CanvasInteraction、実Projection feature、描画／拘束表示、履歴／求解、Block編集・command・選択queryを明示したownerとして共有する。型・Sketch定数・Geometry ID照会は既存namespaceから取得し、Projectionのquery／sourceとCanvas Selectionをそのまま使う。Block定義の追記はroot Document、Geometryの照会はWorkspace.currentを使い分け、Block instance IDも同じDocument allocatorから取得する。後段の特殊なhistory観測、保存／読込、metadata、削除／外観、clipboard callbackは明示入力に残す。生成時にscope・Selection・mode・staged count・DOM・履歴を読まず、従来の21公開APIの名前・順序・引数・返値・例外とfixtureの途中状態を維持する。製品owner・query・sessionを作らず、通常起動やBrowserTestApiの公開順・guardは変更しない。個別factoryとraw createSupportも維持する。

app.jsは1,585→1,573行（12行減）、非空白1,136→1,124行。投影検証の入力は61→34項目となり、専用のsource／constraint照会、型・外観・Geometry生成aliasをrootから除いた。TEMP cad-projection-browser-support-proof.cjsで十六callbackとversion入力、他root／既存TestDriver AST、BrowserTestApi／製品Projection owner不変、未使用root bindingなしを確認した。通常Instance編集が使うsketchProjectionSourcesの共有aliasは保持する。初回E2Eでこのaliasの参照不足を検出したため実行を停止し、復元後に通常起動・test起動を確認して全検証をやり直した。AST監査は未使用bindingに加え、開始時に比べて新しい未束縛参照がないことも検証する。巨大なtest contextや個別file群を増やさず、診断だけに必要な接続を既存TestDriverへ置く。数百行への全体目標は未完了。

関連単体14件、構文627file・全単体2,250件・関連E2E354件が成功（16file、5.1m、exit 0）。実Geometry生成／GeometryIds／Selectionと既存TestDriverを旧接続と比較する三件を追加し、cold生成と公開API順、live mode／staged／scope／history・同じGeometry参照、copy／paste・reloadとversion、Geometry／Block編集fixtureとroot Document定義・IDの使い分け、十一callbackの例外同一性と途中stateを検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-projection-browser-support-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。初回E2Eは通常Instance編集へのsketchProjectionSources参照不足で起動失敗し停止した。共有aliasを復元し、新しい未束縛参照がないことを監査してから構文・単体・同じ全関連E2Eを再実行した結果である。初回ログとsnapshotはTEMP cad-projection-browser-support-failed-initial-e2e.log／failed-initial-source-hashes.jsonに保持する。復元後の通常起動二経路とtest起動一経路もブラウザerrorなしを確認した（smoke.log）。全E2Eの代替結果とは扱わない。

### 最新：Projection metadata編集の共有owner接続（2026-11-10）

SketchProjectionFeature.createForWorkspaceの後段createModelEditingは、既に生成した同じquery・Workspace.current・SketchContext・GeometryReadServicesの参照解決・ReferenceConstraintStateを使い、実SketchProjectionEditingを生成する。Geometry生成とConstraintReferencesだけを後段で受け、既存addPointToSketch／constraintReferencesPointを裸関数として接続する。GeometryObjectsのkind／ref、GeometryIds.nextSeq、Appearance.normalizeAppearanceは既存namespaceから取得する。編集中scopeとの切替やqueryの複製を行わず、rootは従来のGeometry生成直後にこのfactoryを呼ぶ。共有target端点の分離は明示namespaceに作用し、metadata同期はその時点のWorkspaceを使う。point ID・座標・固定／Sketch／外観・Spline cache、参照先の再接続、既存fit pointの再利用・追加・不要点の除去、操作拒否と例外時の途中状態は既存Editing／Geometry／Reference ownerのまま維持する。モデル・ID allocator・query cache・listenerを追加せず、raw factory、保存形式、UIや求解方針を変更しない。

app.jsは1,588→1,585行（3行減）、非空白1,139→1,136行。metadata編集生成の十一入力を二つの既存ownerへまとめ、rootからnextSeq／normalizeAppearance／geometryKindForItemの専用aliasを除いた。TEMP cad-projection-model-editing-proof.cjsで他root／既存ProjectionFeature AST、raw Editing／Query／GeometryCreation／References／GeometryIds／Appearance不変、未使用root bindingなし、後段依存の初期化順を確認した。数百行への全体目標は未完了。

関連単体17件、構文627file・全単体2,247件・関連E2E354件が成功（16file、5.1m、exit 0）。実Editing／Queries／GeometryCreation／GeometryIds／ReferenceState／References／Appearanceを旧接続と比較する三件を追加し、cold生成と実体／capability共有、Workspaceと独立した明示namespaceの共有端点分離・ID／固定／外観、live Workspace置換とSpline source再接続・既存点再利用／追加／除去・construction／closed／cache・操作拒否、constructorと五つの読取／確保／参照／外観変換例外および既存の途中状態を検証した。新fixtureはmetadata処理に必要なnamespace配列を備え、scope取得例外と処理callback例外を別のmarkerとして比較した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-projection-model-editing-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

### 最新：Sketch Projection照会とworkspace編集のowner接続（2026-11-10）

SketchProjectionFeature.createForWorkspaceは、実SketchProjectionQueries→既存source選択→既存SketchProjectionCommandをこの順に生成し、実queryを編集APIとともに公開する。queriesはWorkspace.current、source／commitは最後にbindしたeditingScope.currentを従来どおり使い分ける。DocumentWorkspaceのSketchContextとID、CanvasInteractionのaccess／Selection／Lifecycle／Hover、GeometryReadServices、Presentationの翻訳／hint／UI／drawを同じ実体で共有する。ReferenceConstraintStateは既存の外部ownerを使い、生成も有効性stateもここへ移さない。operand・矩形照会などの後段callbackはrootの遅延接続を保持する。queryのtarget index・legacy／operational判定、commandのsource／mode／instance確定・取消・history・例外時の途中状態は各既存ownerに残す。scope・Selection・言語・参照を生成時に読まず、追加cache・session・listener・global contextを作らない。raw create／createForEditingと既存Queries／ReferenceState／Command API、保存形式を維持する。

app.jsは1,591→1,588行（3行減）、非空白1,142→1,139行。編集生成の入力は24→16項目となり、Projection固有の照会生成と共有ownerからの接続を既存featureへ集めた。行数だけを目的に汎用contextへ包まず、照会と編集で異なるscopeを明示する。TEMP cad-sketch-projection-workspace-proof.cjsで十個の明示callback AST、他root／既存ProjectionFeature AST、raw Query／ReferenceState／Command不変、未使用root bindingなし、直接依存とquery consumerの初期化順を確認した。数百行への全体目標は未完了。

関連単体14件、構文627file・全単体2,244件・関連E2E348件が成功（15file、5.0m、exit 0）。実Queries／ReferenceState／Selectionと編集commandを旧接続と比較する三件を追加し、query→sources→command順・実体／capability共有・cold生成、異なるlive Workspace／bound scopeと置換、legacy／operational指定と同じGeometry参照、instance確定先・言語更新、三か所のconstructorと九つのquery／入力／guard／通知／確定時の例外・途中状態を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-sketch-projection-workspace-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

### 最新：Canvas表示workspaceの段階的組立てと共有依存（2026-11-10）

CanvasDisplay.prepareForWorkspaceは、同じCanvas／DOM／context、DocumentWorkspace、GeometryReadServices、CanvasInteraction／operation session、Presentationを受け、従来の早期位置で実CanvasViewControlsだけを生成する。後段createForEditingでviewport／navigation／zoom、さらにcreateEditingWorkspaceでsurface／export／layout／寸法表示・入力を元の順に生成する。子のscene／placement／input binding／PNGには同じscope reader・Sketch・外観・Selection／Hover・pending／targets／pointer・表示設定を共有し、実APIへの参照を返す。初期倍率に対する0.001〜10000000倍の既存zoom範囲と、CanvasThemeColorsへ現在themeを渡す読取りも表示ownerへ集約する。scope・言語／theme・DPR・pending・Panel選択は従来の操作時に読む。bind／start／dispose位置と各raw APIを維持し、モデル・session・view値・cacheを複製しない。巨大なapp context・setter中継・追加listenerや新しい仕様は作らない。

app.jsは1,600→1,591行（9行減）、非空白1,151→1,142行。三段階の表示生成と四つの子factoryで共有する依存を既存ownerへ集め、rootのzoom定数二つとtheme色の実装を除いた。独立した機能の生成位置を一括で移さず、early controlsと後段viewport／workspaceの順を保つ。TEMP cad-canvas-workspace-assembly-proof.cjsで他root／既存CanvasDisplay ASTとraw表示owner不変、未使用root bindingなし、直接依存とtheme readerが使用前に初期化済みであることを確認した。数百行への全体目標は未完了。

関連単体42件、構文627file・全単体2,241件・関連E2E273件が成功（15file、4.3m、exit 0）。実controls／viewport／surface／寸法表示・入力／scene／placement／input binding／PNGを旧接続と比較する三件を追加し、段階的な生成順・実体とcapability同一性、cold生成、live scope／言語／theme／DPR／pending・元のzoom上下限、二十か所の生成失敗の同一例外と既存の途中状態を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-canvas-workspace-assembly-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。診断hookなしの通常起動二経路でも、日本語／lightと保存済み英語／dark、空DocumentのUndo無効、Canvasサイズ、commit表示、ブラウザerrorなしを確認した（TEMP cad-canvas-workspace-assembly-smoke.log）。全E2Eの代替結果とは扱わない。

### 最新：Pointerフレーム処理とpending寸法同期（2026-11-10）

CanvasInteractionFeatureのoperation sessionが公開するcreateMoveSchedulerは、同じPendingCommandSessionを共有して実PointerMoveSchedulerを生成する。preview計測の内側でGeometry read cache→後段input bindingのprocessMove→最新pendingのdistance-value／offset-value判定→寸法入力同期を従来どおり実行する。request／cancel frame、計測、cache、後段input reader、同期だけを明示portとして受け、裸callbackとinput実体のmember receiver、返値と例外を維持する。構築中にinput／pending／DOMを読まず、inputの後段生成をgetterで接続する。PointerMoveSchedulerが引き続きqueue・frame ID・coalescing・flush／discard・統計を所有し、sessionは重複queueやcacheを作らない。旧scheduler API、pointer bind、描画、履歴、保存形式、性能閾値を変更しない。

app.jsは1,602→1,600行（2行減）、非空白1,153→1,151行。行数よりも、pointerフレームの処理順とpending判定をsession側へ集約し、rootから操作状態に依存するフレーム処理本体を除くことを優先した。TEMP cad-pointer-frame-processing-proof.cjsで他root／既存CanvasInteraction AST、raw scheduler／pending不変、未使用root bindingなし、直接入力が初期化済みであることを確認した。全体の数百行目標は未完了。

関連単体21件、構文627file・全単体2,238件・全E2E589件が成功（50file、21.5m、exit 0）。実sessionと実PointerMoveSchedulerを使う旧接続との比較三件を追加し、cold生成・後段input binding・callback receiver、最新入力の一frame統合、input後のpending再読取り、同期flush／discard・再入queue・統計、七段階の例外同一性と消費済みmoveを再実行しないことを検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-pointer-frame-processing-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。共通pointer処理変更後の現物で全体検証を実施した。数百行への全体目標の完了とは区別する。

### 最新：Offset source選択とCanvas選択同期のowner接続（2026-11-10）

OffsetFeature.createSelectionForEditingは、実OffsetSelectionを従来の早期生成位置で一つ生成し、その実APIを返す。editingScope.currentとSketchContextのactive／element／constraint所属照会、既存GeometrySolverのLine／Arcと四つの拘束型を接続する。source更新後の通知は同じCanvasSelection.applyOffsetSelectionへ同じsource実体を渡し、member receiver・返値・例外を維持する。Workspace.currentと最後にbindしたeditingScope.currentを統合せず、モデル・Sketch・Selectionは操作時に読み、生成時に読まない。source／Chain配列・確定flag、端点接続・向き・閉鎖判定・拒否・resetは既存OffsetSelection、Canvas選択は既存CanvasSelectionが所有する。後段Offset command／preview／lifecycle／診断も同じsource実体を使い、追加のstate・cache・listenerやsetter中継を作らない。既存OffsetFeature.createとraw OffsetSelection.createは維持する。

app.jsは1,609→1,602行（7行減）、非空白1,160→1,153行。Offset source生成の十一入力を三つの実ownerへまとめ、同期用のroot中継関数と三つの拘束型aliasを除いた。CoincidentConstraintは既存診断hookで使うため保持する。TEMP cad-offset-selection-owner-proof.cjsで他root／既存OffsetFeature AST不変、未使用root bindingなし、raw OffsetSelection／CanvasSelection／OffsetCommand／BasicDrawingTools不変を確認した。数百行への全体目標は未完了。

関連単体10件、構文627file・全単体2,235件・関連E2E205件が成功（7file、3.3m、exit 0）。実OffsetSelection／CanvasSelectionと実Geometry型を使う旧接続との比較三件を追加し、cold生成・実体／型／Sketch関数同一性、sourceとCanvasのGeometry参照、接続Chain・向き・重複拒否・確定・reset、live editing scope／Sketch切替、通知receiverと二段階の例外・途中stateを検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-offset-selection-owner-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

### 最新：Presentationの表示初期化と実行コミット表示（2026-11-10）

PresentationFeature.createStartupが実RuntimeVersionViewの生成と表示系の起動順を所有する。同じsettings・UI／Canvas更新・通知を使い、UI更新→描画→ログ→言語→theme→runtime metadata読取／表示→resize→Canvas開始の順で実行する。生成時にDOMや設定・metadataを読まず、UI／Canvasの後段bindを許す。言語／theme setterは元の裸関数参照、version loadとsurface startは元の実体をreceiverとして呼ぶ。設定値とmetadataは元の段階でliveに取得し、既定option・返値undefined・例外と途中状態を維持する。Document reset、履歴開始、保存checkpoint、File開始はappに残す。モデル・操作session・履歴・保存形式や新しい表示stateを追加せず、既存RuntimeVersionView／ApplicationSettings／Canvas APIを変更しない。

app.jsは1,615→1,609行（6行減）、非空白1,166→1,160行。八つの表示初期化操作とRuntimeVersionView生成を既存Presentationへ集めた。別の巨大bootstrapやsetter中継は作らない。TEMP cad-presentation-startup-proof.cjsで変更対象以外のroot AST、既存Presentation ASTとraw owner不変を確認した。数百行への全体目標は未完了。

関連単体25件、構文627file・全単体2,232件・関連E2E169件が成功（8file、2.4m、exit 0）。実RuntimeVersionViewとUI／Canvas更新を用いた旧接続との比較三件で、cold生成・後段bind・実体同一性、live設定／metadata・裸setterと実receiver、既定option・順序・返値、十一段階の例外と途中状態を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-presentation-startup-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。通常起動の追加smoke二経路でも診断hookなし、日本語／lightと保存済み英語／dark、空DocumentのUndo無効、Canvasサイズ、実行commit表示、ブラウザerrorなしを確認した（TEMP cad-presentation-startup-smoke.log）。全E2Eの代替結果とは扱わない。

### 最新：Block作成候補照会のfeature owner接続（2026-11-10、検証完了）

BlockEditingFeature.createForWorkspaceの後段createSelectionQueryが実BlockSelectionQueryを生成する。同じWorkspace.current、CanvasInteractionのSelection、Block projection、Sketchの所属／active照会、GeometryReadServicesの参照解決、Presentationの翻訳・拘束名表示を共有する。ConstraintReferences、constraint codecへのserialize callback、Annotation boundsは明示入力とし、四つの境界計算は既存GeometryBoundsから取得する。拘束名表示は元の裸関数参照を呼び、生成時にWorkspace／Selection／言語／projection／参照／codecを読まない。実queryのread／center、Geometry参照、内部／外部・参照拘束分類、共有端点／別Sketch／注記・Hatchの参照閉包と既定中心、無関係な選択点を中心に含めない規則、例外と生成順を維持する。最後のbound editing scopeをWorkspaceの代わりに使わず、既存BlockFeature／QueryとGeometryBoundsを変更しない。model／Selection／query cache／listenerを追加しない。

app.jsは1,618→1,615行（3行減）、非空白1,169→1,166行。構築入力15→3項目へ減らし、rootだけに存在した四つのGeometryBounds aliasを除いた。候補のread／center aliasは既存test hook専用として維持する。TEMP cad-block-selection-owners-proof.cjsで他app／既存BlockFeature／raw SelectionQuery・Bounds AST不変、未使用root bindingなし、後段入力の初期化済みを確認した。行数の削減は小さいが、Block作成の照会依存を同じfeatureへ集めた。数百行への全体目標は未完了。

関連単体31件、構文627file・全単体2,229件・関連E2E350件が成功（14file、5.0m、exit 0）。実BlockFeature／Selection／ConstraintReferences／ConstraintPersistence codec／GeometryBounds／BlockSelectionQueryを旧接続と比較する三件を追加し、cold生成と同一性、live Workspaceと別bound scope、内部／外部・参照拘束とGeometry参照、共有端点／Sketch／Annotation／Hatch拒否、live拘束名とprojected point／Annotation boundsによる中心、constructor／codec／参照／label／projection／bounds例外と非変更を確認した。追加fixtureのHatch spanには既存形式が要求するstart／end endpointを補い、製品計算や既存テストは変更していない。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-block-selection-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developはf232411。作業branchはcodex/block-selection-owners。開始時週枠残量54%。mainは停止条件到達時まで17d4cb0に保持する。直近の全E2E589件成功は9d3f3cbの証跡で、今回変更後の関連検証と区別する。次は残る構築groupの実owner／初期化・bind境界を再監査し、setter-only adapter／巨大contextを増やさず所有と依存を整理する。

### 直前：Block構成変更のfeature owner接続（2026-11-10、検証完了）

BlockEditingFeature.createForWorkspaceの後段createConfigurationが既存BlockConfigurationCommandを生成する。同じWorkspace、catalogの定義／drawable・geometry Sketch照会、projection生成・無効化、CanvasInteractionの実Selection／Hover、Presentationのhint／log／UI／drawを共有する。ConstraintReferencesとParameter削除guard、Block UI更新、historyだけを明示入力に残す。GeometryRefのkey／parseとAnnotation参照判定は既存namespaceから取得する。currentScopeはWorkspace.currentで、最後にbindしたeditingScope.currentとは統合しない。Hoverは現在の寸法が除去対象に含まれる場合だけ、従来どおり同じownerへupdate({dimension:null})する。rawの有効Sketch検証・重複排除、注記／Parameter参照による拒否、関連拘束除去、Selection／Hover処理、projection無効化・通知・history順と例外時の途中状態を維持する。既存BlockFeature／BlockConfigurationCommand APIと実commandを保ち、model／Selection／editor／cache／listenerを追加しない。

app.jsは1,626→1,618行（8行減）、非空白1,177→1,169行。構築入力20→4項目へ減らし、rootのGeometryRef key／parseとgeometry Sketch照会aliasを除いた。drawable Sketch照会のroot aliasは既存test hook専用として維持する。TEMP cad-block-configuration-owners-proof.cjsで他app／既存BlockFeature／raw Configuration・Annotation参照・GeometryRef AST不変、未使用root bindingなし、後段入力の初期化済みを確認した。数百行への全体目標は未完了。

関連単体26件、構文627file・全単体2,226件・関連E2E350件が成功（14file、5.0m、exit 0）。実BlockFeature／BlockCatalog／ConstraintReferences／GeometryRef／Annotation参照／Selection／Hover／BlockConfigurationCommandを旧接続と比較する三件を追加し、cold生成とcapability同一性、別のlive Workspace・bound scope、重複／未知Sketch除外、実Annotation／Parameter拒否、削除Selection／Hoverと無関係Hover、constructor・query・guard・更新通知の例外同一性と既存の途中状態を確認した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-block-configuration-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developは77ed47c。作業branchはcodex/block-configuration-owners。開始時週枠残量54%。mainは停止条件到達時まで17d4cb0に保持する。直近の全E2E589件成功は9d3f3cbの証跡で、今回変更後の関連検証と区別する。次は残る構築groupの実owner／初期化・bind境界を再監査し、setter-only adapter／巨大contextを増やさず所有と依存を整理する。

### 直前：ファイル機能のSession準備とWorkspace接続（2026-11-10、検証完了）

DocumentFileFeature.prepareが従来の位置で実DocumentFiles Sessionを一つ生成し、同じsessionと後段createForWorkspaceを凍結APIとして返す。後段でDocumentWorkspaceの表示名、Historyのsnapshot／reset、Block editor、Presentationの翻訳・hint・log・draw、DrawingFitを接続し、従来どおりStatus→Bookmarks→FileCommand→Controlsを生成する。後段choice dialogとDocumentApplicationのrepair messageはappの遅延callbackに残す。FileSessionの値・checkpoint・保存／読込排他は従来のDocumentFilesが所有し、PNG／DXF／テストも同じ実sessionを共有する。表示名の正規化は既存create内のeffectiveDocumentNameに集約し、Statusと公開reader、appのPNG／testへ同じlive読取りを渡す。name／snapshot／Blockを生成時に読まず、裸のreset／fit／通知、読込・求解・history・checkpoint・status・fit・repairの順と例外・listenerのbind／start／dispose時機を維持する。既存create／DXF／FileCommand／Status／Controls APIと保存形式を維持し、新しいmodel・session・handle・排他state・listenerを追加しない。

app.jsは1,634→1,626行（8行減）、非空白1,185→1,177行。FileSessionの生成とファイル機能の接続を既存ownerへ閉じ、後段の明示入力17→12項目へ減らした。表示名のroot実装と正規化aliasを除き、rootの読取りは実featureの公開APIへ接続する。TEMP cad-document-file-owners-proof.cjsで他app／名称reader抽出以外の既存FileFeature／raw Session・Command・Status・Controls AST不変、未使用root bindingなし、名称readerの全参照が後段初期化後、遅延callbackを除く入力の初期化済みを確認した。数百行への全体目標は未完了。

関連単体12件、構文627file・全単体2,223件・関連E2E242件が成功（15file、3.2m、exit 0）。実FileSession／Status／Bookmarks／FileCommand／Controlsを旧接続と比較する三件を追加し、early Session→後段生成のcold順、共有sessionと実command、live表示名／history状態・unload保護、保存中のopen拒否、読込後のcheckpointと完了順、constructor／live reader／load失敗の境界とdisposeを検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-document-file-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回の関連検証を、9d3f3cbの全E2E589件成功の代替とは扱わない。

基準developはd09cdc0。作業branchはcodex/document-file-owners。開始時週枠残量55%。mainは停止条件到達時まで17d4cb0に保持する。直近の全E2E589件成功は9d3f3cbの証跡で、今回の関連検証と区別する。SketchSolvingFeatureは既にquery／analysisと後段solving／stabilization／refreshを実ownerで組み立てているため、今回調べた追加の中継は見送った。次は残る構築group・初期化／bindの境界を再監査し、setter-only adapter／巨大contextを増やさず所有と依存を整理する。

### 直前：拘束確定と意図解決の生成境界（2026-11-10、検証完了）

ConstraintEditing.createForEditingがcreateCommitWithIntentForWorkspaceを提供する。既存createCommitForWorkspaceで実ConstraintCommitCommand／寸法factory／read-only queryを生成した直後、同じeditingが保持するcandidates・operand values・Sketch照会・参照循環検証・feedbackとGeometrySolverの三Spline拘束型で実ConstraintIntentResolverを生成する。返す凍結APIは従来の実command／readOnly／個別createIntentResolverに実intentResolverを加える。裸のcreateIntentResolverを呼び、receiver・引数・戻り値を維持する。appの二生成の間はhoisted関数宣言だけだったため、constructorの実行順と既存生成引数を変えず一構築へまとめる。通常／参照／Splineの意図解決、拒否順、Geometry参照、求解・復元・履歴・performanceの所有は元モジュールに残す。既存createCommitForWorkspace／createIntentResolverとraw Commit／Intent APIを維持し、model／session／lastPerformance／候補state・listenerを追加しない。

app.jsは1,640→1,634行（6行減）、非空白1,191→1,185行。rootのcreate系構築123→122文。意図解決器の追加四入力（operand・types・active／editable照会）を共有owner内へ閉じ、rootの三aliasを除いた。PointOnSpline／SplineLine型のroot aliasは既存test hook専用として残る。TEMP cad-constraint-commit-intent-proof.cjsで他app／既存ConstraintEditing／raw Commit・Intent AST不変、元の二生成間は関数宣言のみ、既存commit生成引数不変、未使用root bindingなしを確認した。数百行への全体目標は未完了。

関連単体34件、構文627file・全単体2,220件・関連E2E357件が成功（21file、5.8m、exit 0）。実Commit／寸法factory／read-only query／Intentを旧接続と比較する三件を追加し、cold constructor順、同じ候補・operand・guard・API、三Spline拘束の実型と参照、live先祖参照／編集権限／循環、Selectionからの確定と求解失敗の復元・履歴・計測、constructor／guard例外の同一性と後続処理停止を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-constraint-commit-intent-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回の関連検証を、直前9d3f3cbの全E2E589件成功の代替とは扱わない。

基準developは9d3f3cb。作業branchはcodex/constraint-commit-intent。開始時週枠残量55%。mainは停止条件到達時まで17d4cb0に保持する。直前の全E2E589件成功（21.1m）は9d3f3cbの証跡であり、今回変更後の関連検証と区別する。DimensionDisplayは既に配置／layout／painter／Traversal／Previewを共有し、今回調べた追加窓口は薄い中継になるため見送った。次は残る構築groupと初期化・bindの境界を再監査し、setter-only adapter／巨大contextを増やさず実ownerをまとめる。

### 直前：Canvas hit sceneと矩形選択のowner接続（2026-11-10、検証完了）

CanvasHitInteraction.createSceneForWorkspaceが、DocumentWorkspaceのWorkspace／Sketch／Parameter、GeometryReadServicesのGeometry／外観／Block／Hatch、CanvasInteractionのpoint usage／Selection／scope／Lifecycle、OperationSessionsと同じviewportをsceneへ接続する。寸法の表示scopeは明示入力とし、通常Geometry／region／instanceのWorkspaceと区別する。型に依存する寸法target query、Hatch外観、描画順owner、画像座標変換とbox判定は既存namespaceを使う。返すsceneは従来のpolicy／createQueriesを保持し、後段createRectangleSelectionで同じ読取り・可視性・Selectionへ実RectangleSelectionFeatureを接続する。矩形のcurrentScopeは寸法表示scope、Instance矩形のGeometry readsはWorkspace由来のまま。dimension boundsは従来のTraversal生成後に渡し、policy→query群→後段矩形の生成位置と順を変えない。広いSelection消去は明示callbackに残し、pointer capture解除のmember receiverと例外を握りつぶす既存処理、裸のhint／UI／draw参照を維持する。判定・矩形session・Selection更新のアルゴリズムと所有者は既存モジュールに残し、model／query cache／session／listenerを複製しない。

app.jsは1,649→1,640行（9行減）、非空白1,200→1,191行。二段階の明示入力は25＋22＝47→11＋7＝18項目へ減り、画像座標変換・box判定・寸法外観のroot専用aliasを除いた。TEMP cad-canvas-hit-scene-owners-proof.cjsで変更対象以外のapp／既存CanvasHitInteraction／raw矩形Feature・Query・Selection・sessionのAST不変、未使用root bindingなし、両段の入力初期化済みを確認した。数百行への全体目標は未完了。

再監査ではroot378文、構築123文589非空白行、call一文の関数70個90行、test hooks222行、後段接続let三つ。今回の二段階を整理しても構築数は減っていない。数百行へは機能単位の生成・接続・bind境界をさらに整理する必要があり、alias除去やtest hookだけの移管で到達したとはしない。

関連単体22件、構文627file・全単体2,217件・全E2E589件が成功（50file、21.1m、exit 0）。実GeometryHit／OperandHit／RectangleSelectionFeature・Query・Selection・sessionを旧接続と比較する三件を追加し、cold二段階生成、異なるlive scope、Geometry／寸法選択の参照同一性、倍率・可視性・pending／constraint mode、通常／Instance／pattern／投影の矩形経路、constructor・scope・hint／UI／draw例外とsession終了、pointer capture解除例外の既存処理を検証した。追加fixtureのpendingテストは既存どおりactive寸法を許可するため、非active寸法の除外を対象とした。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-canvas-hit-scene-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。共通判定／矩形の構築変更後の現物で全体検証を実施した。数百行への全体目標の完了とは区別する。

基準developは822ecbb。作業branchはcodex/canvas-hit-scene-owners。開始時週枠残量56%。mainは停止条件到達時まで17d4cb0に保持する。前回全E2E589件成功は0c76132の証跡で、今回変更後の全体検証を別に記録する。次は残る構築groupの実owner／後段接続とbind順を再監査する。小関数の分割だけで数百行へ届くとはせず、setter-only adapterや巨大contextへ置換しない。

### 直前：Command panelのPresentation owner接続（2026-11-10、検証完了）

PresentationFeature.createCommandPanelsForEditingが共有command panelの組立てを担当する。親が持つdocument／settings.applicationText／画面更新・Properties更新・hint・drawへ、DocumentWorkspace.sketches、GeometryReadServicesの参照解決／注記外観、LifecycleとProjection／Instance source／Geometry／Hatch／Annotation／PNG commandを接続する。数値formatとGeometry参照変換は既存namespaceを使う。Projection.commit、source.finish、Lifecycle.exitとqueryは元の裸関数参照を保ち、command自身を渡す箇所のmember receiverも維持する。derived→hatch→annotation→共通DOM生成とlistener登録を従来の後段位置で行い、成功時だけ同じpanel ownerを公開する。mode／source／active Sketch／言語／注記style／PNG activeと選択を操作時に読み、完了・取消／refresh順と例外時の途中状態を変えない。既存createCommandPanelsとraw各panel APIを維持し、draft／session／model／listener ownerを重複させない。

app.jsは1,655→1,649行（6行減）、非空白1,206→1,200行。明示構築入力22→11項目、test hooksは222行のまま。Presentationが所有する翻訳・通知と編集機能の接続を同じ境界へ集め、不要になったrootの注記外観・終了／確定aliasを除いた。TEMP cad-command-panel-owners-proof.cjsで変更対象以外のapp／既存Presentation／raw四panelのAST不変、未使用root bindingなし、後段入力の初期化済みを確認した。数百行への全体目標は未完了。

関連単体19件、構文627file・全単体2,214件・関連E2E338件が成功（14file、5.4m、exit 0）。実Derived／Hatch／Annotation／共通Command panelを旧接続と比較する三件を追加し、cold生成順と参照同一性、live mode／選択／言語／Sketch／注記外観、完了・取消とPNG優先、実Canvas refreshへのpanel接続、DOM／constructor・exit・UI／Canvas refreshの例外同一性と後続処理停止を確認した。新規比較fixtureの数値表示期待値は既存NumberDisplayの丸めと一致させ、UI例外注入は元のPresentation stateを対象とした。製品挙動や既存テスト期待値は変更していない。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-command-panel-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。性能閾値・timeoutは変更しておらず、全E2Eの代替結果とは扱わない。

基準developは92d5b04。作業branchはcodex/command-panel-owners。開始時週枠残量56%。mainは停止条件到達時まで17d4cb0に保持する。直近の全E2E589件成功は0c76132の証跡であり、今回の関連検証とは区別する。次は残る構築groupの実owner／後段接続とbind順を再監査する。小関数だけで目標へ届くとはせず、setter-only adapterや巨大contextへ置換しない。

### 直前：Offset testのWorkspace owner接続（2026-11-10、検証完了）

OffsetTestDriver.createForWorkspaceが、DocumentWorkspaceのWorkspace.current／active Sketch、GeometryCreation、ConstraintInsertion、OffsetFeature、OffsetSelection、ConstraintSolvePreparation、SketchSolving、EditingCheckpoint、OperationSessions、Presentation、viewportから既存の九つのブラウザテスト操作を構築する。型と寸法測定queryは既存namespaceから取得する。Workspaceの観測scopeとOffsetFeatureが持つ編集scopeを区別し、求解前処理・checkpoint・求解・描画・座標変換は元の裸関数を渡す。reset／serialize／load／Selection消去／fit／history／solve-refreshとDOMは明示入力に残し、初期化時にmodelを読まない。既存createSupportとfixture・公開九操作、test gate／公開順、Geometry同一性、live session／倍率とcallback引数・receiver・戻り値・例外時の途中状態を維持する。新しいmodel／state／cache／listener・moduleは作らない。

app.jsは1,666→1,655行（11行減）、非空白1,217→1,206行。Offset専用の型四つ・機能alias五つをrootから除き、構築入力35項目を20項目へ整理した。型・計算の静的依存をtest ownerへ移し、通常機能の所有をtest moduleへ移さない。TEMP cad-offset-test-owners-proof.cjsで変更対象以外のappと既存OffsetTestDriverのAST不変、未使用root bindingなし、入力ownerの初期化済みを確認した。全体目標は未完了で、数百行には未到達。拘束の早期callbackは、後段ownerへのsetterだけを増やす分離を見送った。

関連単体5件、構文627file・全単体2,211件・関連E2E205件が成功（7file、3.2m、exit 0）。実Geometry／OffsetFeature／OffsetSelectionを使う旧接続との比較三件を追加し、cold生成、primitive構築・前処理・checkpoint・求解・reload順、別Workspace／編集view、live選択・pointer・pending・倍率、prepare／capture／solve／loadの同一例外と途中状態を確認した。追加テストの座標期待値130は既存fixtureの35×2＋20＝90に訂正し、製品計算や既存テストは変更していない。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-offset-test-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsへ証跡を保持する。既存の性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developはdea40af。作業branchはcodex/offset-test-owners。開始時週枠残量57%。mainは停止条件到達時まで17d4cb0に保持する。直近の全E2E589件成功は0c76132の証跡であり、今回の関連検証とは区別する。次は残る構築groupの実owner／後段接続とbind順を再監査し、setter-only adapterや巨大contextへ置換せずに分離する。

### 直前：Canvas sceneのHatch・描画stack接続（2026-11-10、検証完了）

CanvasDisplayのsceneがcreateHatchRenderingを提供する。実Geometry painterと型別boundary map、GeometryReadServicesの外観可視性／Hatch boundary／Geometry collection、commandTargetsとSketch style、Selection／Hover／Lifecycle、同じctx／viewport／export frameをHatch content・layerへ共有する。raw実layerと可変長member委譲drawHatches、後段のcreateStackを凍結公開APIとして返す。content→layerと、Annotation／Reference Imageの生成後のDrawingStack生成を元の位置に保つ。stackは実Geometry painterと同じHatch layerへ接続し、previewを除外する。mode／後段Hatch command／hover／可視性／export boundsは実行時に読み、query・paint順、selected／hover／alpha、fast path／sort／batchと既存drawingOrder正規化、引数・receiver・return・例外／途中Canvas状態を変えない。新しいmodel／state／cache／listener・moduleを作らず、raw HatchRenderer／DrawingStack APIは維持する。

app.jsは1,677→1,666行（11行減）、非空白1,228→1,217行。三constructorの明示入力合計29→Hatch command reader一個と後段零入力へ減らした。既存sceneのcapabilityを共有するため、以前見送ったcontent／layerを包むだけの分割とは区別する。TEMP cad-canvas-hatch-stack-proof.cjsで他app／既存CanvasDisplay／raw Hatch・Stack AST不変、未使用root bindingなし、後段Hatch commandの遅延捕捉を確認した。全体目標は未完了で、数百行へは未到達である。

2026-11-10に関連単体35件、構文627file・全単体2,208件・関連E2E358件が成功（21file、5.5m、exit 0）。実HatchRenderer／DrawingStack／Geometry painter／Selection／Hover／viewportを旧接続と比較する三件を追加し、cold生成と離れたconstructor順・同一性、collection順fast pathと複数Sketchのsort／batch、preview除外、live可視性／選択／hoverとexport bounds／色、constructor／query／paint例外と既存の途中状態を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-canvas-hatch-stack-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developは0c76132。作業branchはcodex/canvas-hatch-stack。開始時週枠残量58%。mainは停止条件到達時まで17d4cb0に保持する。直前の全E2E589件成功（21.1m）は0c76132の証跡であり、今回の関連検証と区別する。次は残る構築groupと既存ownerの後段接続を再監査し、巨大context／setter facadeへの置換ではなく実際の所有と依存を整理する。

### 直前：Canvas sceneの後段frame構築（2026-11-09、検証完了）

CanvasDisplay.createSceneForEditingがcreateFrameを返し、scene自身の実Geometry／OverlayとCanvasInteractionのSelection／Hoverを後段frame構築へ共有する。従来の位置でOverlay layer→interactive renderer→frame rendererを生成し、実frameと実overlaysを凍結した組として返す。Reference Imageは描画layerだけを受け、recordDrawは元のcallbackを保つ。矩形・Snap・pointerとnullable PNG commandは描画時に読む。PNGのdrawOverlayは同じctx／現在倍率をmember receiverで呼び、通常描画とexportの順・短絡・戻り値・例外と既存の途中Canvas／export状態を変えない。新しいmodel／state／cache／listener・moduleを作らず、raw createScene／createRendering／CanvasSurface／Overlay APIと初期化・bind順を維持する。

app.jsは1,681→1,677行（4行減）、非空白1,232→1,228行。二つのroot構築を一つの後段生成へまとめ、構築文125→124、構築の非空白608→605行、root391→389文となった。明示入力は二constructor合計23→15項目、元のtest hooks225行と一文委譲71個91行・三つの後段接続letは据置。TEMP cad-canvas-scene-frame-proof.cjsで他app／既存CanvasDisplay／raw Frame・Overlay・Export API不変、未使用root bindingなし、後段入力の初期化済みを確認した。数百行への全体目標は未達である。

関連単体32件、構文627file・全単体2,205件・全E2E589件が成功（50file、21.1m、exit 0）。実scene／surface／viewportと既存Frame・Overlay rendererを旧接続と比較する三件を追加し、cold生成・constructor順／参照同一性、通常／PNG描画順、live矩形・Snap・pointer・倍率／nullable command、Image callbackの捕捉時機、constructor・record・painter例外同一性と既存の途中Canvas／export状態を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-canvas-scene-frame-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。今回の全E2Eは共通frame構築変更後の現物で実施した。数百行への全体目標の完了とは区別する。

基準developは397344e。作業branchはcodex/canvas-scene-frame。開始時週枠残量59%。mainは停止条件到達時まで17d4cb0に保持する。全体目標はactive・未完了。ConstraintとBlockの早期callbackは後段commandの生成前に別featureへ渡されるため、単なるconst／bind置換や可変setter facadeへ置き換えない。次は既存ownerのprepare／create／bind段階の接続と残るread-only構築groupを比較し、責務と順序を維持できるまとまりを選ぶ。

### 直前：再監査と寸法表示test依存の分離（2026-11-09、検証完了）

DimensionTestDriver.createForEditingが後段createDisplayForEditingを返す。既存の実DimensionDisplayからplacement／layouts／metricsを共有し、型・幾何計算・表示定数・正規化・数値formatは既存namespaceからテスト生成時に取得する。後段入力はCanvas hover／Document reader／dimensionAppearanceの三つだけとし、geometryAppearanceのSketch可視性とは別ownerとして扱う。返すものは従来の実createDisplayのappearance六操作・cases二操作である。既存createSupport／createDisplay／createDisplaySupportと八fixtureの生成順、前段編集fixture→他test support→後段表示support→BrowserTestApi公開の順、test gateを維持する。Document／scope／外観／倍率／Selection／hoverは実行時に読み、値やstyleをsnapshot化せず、Canvas method・viewportのfinally復元と例外同一性を変えない。通常起動へ新しい操作・state・listener・moduleを追加しない。

app.jsは1,690→1,681行（9行減）、非空白1,241→1,232行。寸法表示testの明示入力20→3項目とし、不要root alias十三個を除去した。TEMP cad-dimension-display-test-owners-proof.cjsで他app／test gate AST・既存DimensionTestDriver不変、未使用root bindingなし、後段三入力の初期化済みを確認した。200〜500行の全体目標は未達である。

関連単体9件、構文627file・全単体2,202件・関連E2E299件が成功（14file、4.3m、exit 0）。実Geometry／DimensionDisplay／DimensionAppearance／Selection／Hoverで旧接続と比較する三件を追加し、cold生成と同じ八操作、精度・角度・半径・terminator計測、live Document／scope／外観／倍率、Canvas strokeのreceiver／引数／returnとSelection・hover・viewport復元、reader／painter例外同一性を検証した。表示test APIを使用する全3fileも関連E2Eへ含めた。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-dimension-display-test-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developはa3bf81b。作業branchはcodex/dimension-display-test-owners。開始時週枠残量59%。mainは停止条件到達時まで17d4cb0に保持する。全体目標はactive・未完了。再監査の集計・今後の候補はbootstrap-boundary-audit.mdの最新節を参照する。少数port整理だけでは数百行へ到達しないため、次は既存featureの生成準備／後段接続／bindとpublic APIを比較する。

### 直前：配置プレビューのCanvas owner接続（2026-11-09、検証完了）

CanvasDisplayのWorkspaceがcreatePlacementPreviewを提供し、同じctx／viewport／surface.withCanvasStateで既存PlacementPreviewRendererのrenderer→layerを連続生成する。実GeometryDisplayのSpline painter、Annotation rendererの二painter、Hatch layerの可変長member委譲とGeometryReadServices.hatchesのboundary query、既存HatchDataの外観・pattern originを共有する。LifecycleのreadModeとOperationSessions.preview.pointerは従来どおり操作時に読み、Block／Instance commandとprojection bundle生成の参照を維持する。実layerを返し、可視条件とpointer再読取り回数、描画順・style copy・Canvas save／finally restore・例外同一性を変えない。新しいmodel／state／cache／listener・moduleを追加せず、低水準PlacementPreviewRenderer.create／createLayerを維持する。

app.jsは1,692→1,690行（2行減）、非空白1,243→1,241行。二constructorへの明示入力16→一窓口9項目とし、不要なAnnotation text aliasとHatchの一文委譲を除去した。TEMP cad-placement-preview-owners-proof.cjsで他app AST・既存CanvasDisplay／raw PlacementPreviewRenderer不変、未使用root bindingなし、九入力の初期化済みを確認した。数百行への全体目標は未達である。

関連単体29件、構文627file・全単体2,199件・関連E2E338件が成功（15file、5.3m、exit 0）。実Canvas surface／viewportと実PlacementPreviewRendererを旧接続と比較する三件を追加し、cold生成・callback同一性、Block guardとlive pointer、Instanceのmode非依存・null plan／倍率、paint順と元style不変、constructor／painter例外の短絡・Canvas状態復元を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-placement-preview-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developは64e1688。作業branchはcodex/placement-preview-owners。開始時週枠残量60%。mainは停止条件到達時まで17d4cb0に保持する。全体目標はactive・未完了である。次はapp.jsの構築段階・一文委譲・test hooksと残るmodule依存を再集計する。少数portの整理だけでは200〜500行へ到達しないため、既存ownerの公開APIと初期化・bind段階を単位に、よりまとまった責務分離の候補を比較する。描画stackも候補とするが、小さいwrapperだけを追加しない。作図後段Featureは既に少数の明確なportであり、単なる追加wrapperは見送った。大きなbootstrapや可変contextへ移すだけの整理は行わない。

### 直前：作図基盤の共有owner接続（2026-11-09、検証完了）

BasicDrawingTools.createGeometryがcreateAuthoringForEditingを提供する。親のWorkspace.current／Geometry／ids／endpoint resolver／最小長を保持したまま、DocumentWorkspaceのSketch、GeometryReadServicesのreadsとgeometryAppearanceの可視性、CanvasInteractionのPointUsage／Selection／access／Lifecycle、OperationSessionsのpreview／pending、Presentationの翻訳／通知、viewportのlive倍率を既存createAuthoringへ接続する。Pending cancelは操作時に元sessionのmember receiverへ同じ一引数messageで渡す。samePositionは既存GeometryKernelを使う。checkpointの可変長capture／restore wrapper、後段Spline editing／blank gestureのreset callback、Constraint command取消と広いSelection消去は従来の明示的・遅延入力のまま保持する。新しいmodel／Selection／ID／state／cache／listener・moduleを作らず、返すものは従来の実Authoring APIである。createAuthoringと各primitive constructorの順・生関数参照・例外境界は変更しない。

app.jsは1,694→1,692行（2行減）、非空白1,245→1,243行。作図基盤の明示入力30→19項目とし、不要root alias三個を除去した。TEMP cad-authoring-workspace-owners-proof.cjsで他app AST・既存Geometry／Authoring構築AST不変、未使用root bindingなし、直接入力の初期化済みを確認した。数百行への全体目標は未達である。

初回E2EはisVisibleSketchElementの誤った接続先によるTypeErrorを検出して中止した（session80557、exit 1、専用portのlistener消滅を確認）。可視性の実ownerはSketch contextではなくGeometryReadServices.geometryAppearanceであった。接続を修正し、単体fixtureも実際のowner構造へ合わせ、Sketch contextに同名関数がないことを検証する。初回の途中失敗ログと入力snapshotはTEMP cad-authoring-workspace-owners-attempt1-*へ保存した。未完了の初回実行を合格として扱わない。

関連単体38件、構文627file・全単体2,196件・関連E2E326件が成功（18file、5.0m、exit 0）。実Geometry／ID／Selection／Lifecycle／Pendingで旧接続と比較する三件を追加し、cold生成・callback同一性、live倍率／scope、Spline取消・権限拒否・後段resetの例外、constructor順・後段checkpoint失敗前のSlot model／ID不変を検証した。未使用alias除去後のapp.jsはnode --checkでも再確認した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-authoring-workspace-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developは4a07344。作業branchはcodex/authoring-workspace-owners。開始時週枠残量60%。mainは停止条件到達時まで17d4cb0に保持する。全体目標はactive・未完了である。次は作図の後段FeatureとToolbar操作の構築を比較する。小さいportの包み直しや巨大contextは追加せず、所有とlive-read timingを維持できる単位を選ぶ。

### 直前：Keyboardの編集owner接続（2026-11-09、検証完了）

CanvasInteractionFeatureのOperationSessionsがcreateKeyboardForEditingを提供する。実Pending sessionのcancelとConstraint commandのcancel／completeLineLengthを同じmember receiverで操作時に呼び、Spline commandのfinalize／removeLast、Projectionのcommit、Hatchのfinishは従来の実関数参照で接続する。取消の一引数messageとundefined時の既定message、completeLineLengthの零引数、Keyboard controllerが操作callbackへ渡すreceiver・引数・例外を維持する。既存createKeyboard／CanvasCommandInputs／KeyboardInput／KeyboardInteractionControllerと、生成→明示start／disposeのlistener管理、live mode・pending・targets・pointer、Escapeの一操作取消順を変えない。新しいsession・状態・listener・moduleは追加せず、返すものは実Keyboard APIである。

app.jsは1,698→1,694行（4行減）、非空白1,249→1,245行。Keyboardの明示入力20→16項目、未使用root alias二個と一文委譲一個を除去した。TEMP cad-keyboard-editing-owners-proof.cjsで他app AST・既存OperationSessions／raw Keyboard各層の不変、未使用root bindingなし、直接入力の初期化済みを確認した。数百行への全体目標は未達である。

関連単体14件、構文627file・全単体2,193件・関連E2E315件が成功（15file、4.9m、exit 0）。実sessionと実入力Feature／Keyboard controllerを旧接続と比較する三件を追加し、cold生成・関数同一性・receiver／引数、live mode／pointer、Pending→Constraint取消、コールバック捕捉時機、constructorと各commandの例外・後続effect停止を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-keyboard-editing-owners-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。既存テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developはbb38c6c。作業branchはcodex/keyboard-editing-owners。開始時週枠残量61%。mainは停止条件到達時まで17d4cb0に保持する。全体目標はactive・未完了である。次はツール操作と入力接続を再比較する。少数portを包み直すだけの層、巨大なbootstrap／可変contextは作らず、実ownerとの依存削減を判断する。

### 直前：Canvas contextの共有owner接続（2026-11-09、検証完了）

CanvasContextInteraction.createMenuのcreateSceneForEditingがPresentationも共有し、後段の操作生成時にSelectionのconstruction対象、Spline editingのaddPoint／deletePoint、PresentationのUI更新・Selection更新・hintを実関数参照で接続する。arc endpoint計算とread-only寸法判定は既存GeometryKernel／DimensionQueriesを利用する。raw create／createEditingInteractionは維持する。固定拘束のscope照会、広いclearSelection、Clipboard copy、DrawingOrder、Block操作は別ownerのため引き続き明示入力とする。query／formatter→取消／DrawingOrder→操作生成→controller.startの順、裸関数のreceiver、live spline対象とguard・例外後の未実行effectを変えない。新しいstate・cache・listener・moduleは追加しない。

app.jsは1,700→1,698行（2行減）、非空白1,251→1,249行。後段入力は37→29項目、前段に既存Presentation一項目を追加し、未使用のroot alias三個を削除した。TEMP cad-canvas-context-owner-ports-proof.cjsで変更対象以外のapp／context AST不変、未使用root bindingなし、直接入力の初期化済みを確認した。数百行への全体目標は未達である。

関連単体13件、構文627file・全単体2,190件・関連E2E275件が成功（11file、4.4m、exit 0）。旧接続と比較し、live spline対象・guardと元関数の保持、寸法alignの更新順・例外同一性／後続effect停止を検証した。696製品／test入力と開始HEAD不変、三つのCAD filter未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を照合した。TEMP cad-canvas-context-owner-ports-{check,unit,e2e}.log、source-hashes.json、selection.json、filter-environment.json、e2e-receipt.json、last-run.json、proof.cjsに証跡を保持する。テスト期待値・性能閾値・timeoutは変更していない。全E2Eの代替結果とは扱わない。

基準developは4c79eba。作業branchはcodex/canvas-context-owner-ports。開始時週枠残量61%。mainは停止条件到達時の最終反映まで17d4cb0に保持する。直前の電源接続後の性能12件成功（43.3秒）は変更前の4c79ebaでの結果であり、今回の検証とは区別する。過去の航空機timeout記録を現在の未解決不具合と混同しない。直前の全体検証は17d4cb0の588件成功で、今回は最新Block反転配置を含む関連検証を行う。

### 直前：Canvas取消のsession接続（2026-11-09、検証完了）

基準developは7f6c1e0。CanvasInteractionFeatureのOperationSessionsがcreateCommandCancellationを提供する。自身のlifecycle／pending／constraint targets／previewと既存の言語・通知を接続し、後段のInstance command／Constraint command／Block placement／Properties panel復元／UI更新だけを受ける。raw CanvasCommandCancellationのInstance→Block→pending→constraint→作図取消→tool終了の順、途中のlive状態再読取りと拒否・例外の境界を変えない。pending／constraintの取消は同じownerをmember receiverとして空文字messageで呼び、作図のactive／cancel／isToolMode／exitは従来の実関数参照を保つ。新しいsession・state・cache・listenerを作らず、返すものは従来の実Command APIである。

app.jsは1,704→1,700行（4行減）、非空白1,255→1,251行。明示入力15→5項目、未使用root alias三個を除去した。生成位置と後段参照は従来どおりで、TEMP cad-canvas-cancellation-owners-proof.cjsで他app AST・既存OperationSessions／raw取消Command不変、未使用root bindingなし、五入力の初期化済みを確認した。数百行の目標は未達である。

実Lifecycle／PendingCommandSession／ConstraintTargetSession／Selectionで旧接続と比較する三件を追加した。cold生成・参照同一性、途中のInstance取消が後続状態を変えるケース、作図取消とtool終了、constructorと各effectの例外同一性・途中状態を検証した。関連単体11件が成功。初回E2Eは261件成功・1件失敗で、原因はGit管理外のtest-data/テスト図形.jsonがworktreeに無いことであった。既存fixtureを複製し、hash対象へ加えた。初回ログはTEMP cad-canvas-cancellation-owners-attempt1-*へ保存した。構文627file・全単体2,188件・関連E2E263件が成功（10file、3.7m、exit 0、session73499）。実行process内の三つのCAD filter未設定、695製品／test入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-canvas-cancellation-owners-{check,unit,e2e}.log、run.ps1、selection.json、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。E2E期待値・性能上限・timeout・workerは変更していない。

全体目標はactive・未完了。2026-11-09の再開指示で停止条件を週枠残量5%未満へ変更した。開始時残量63%。開始時のC:/dev/cadにはBlock反転配置の37fileのステージ済み変更があり、独立したmanaged worktreeで分離した。作業中に別タスクが7f6c1e0としてdevelopへ反映したため、自分の差分だけを一時退避し、最新developへff追従して差分を戻した。Blockの変更を保持した同じ基準で全検証を再実行する。開始時mainは17d4cb0で、本タスクからのmain反映は残量5%未満の停止時まで行わない。次はCanvas context入力と取消／keyboardが共有する実ownerを再監査し、単なる引数の包み直しや巨大なapp contextは採用しない。現単位の検証・Commit・developへの統合後に着手する。

### 直前：Spline構造編集の共有owner接続・停止checkpoint（2026-10-30、検証完了）

基準developはa9bad06。BasicDrawingTools.createAuthoringの後段窓口createSplineEditingがSpline構造編集の接続を担当する。既存のGeometry／ids／pointUsage／Sketch context／Selection／通知を共有し、editing scope・値checkpoint・Parameter安定化・analysis・access・Projection guard・constraint reference・dimension symbol guardを明示入力にする。親のWorkspace.currentと構造編集のeditingScope.current、親のgeometry mutation checkpointと構造編集のcaptureValues／restoreValuesを区別する。guardのstructure引数、値checkpoint／安定化の裸関数、分析無効化のmember呼出し、既存参照・Annotation照会を維持する。raw SplineEditCommand、生成位置、後段Canvas context操作・作図取消との接続を変えず、session／Geometry／Selection／採番を複製しない。

app.jsは1,709→1,704行（5行減）、非空白1,260→1,255行。root399→398文、構築123文は据置で620→616非空白行、その他202→201文／312→311非空白行。関数77個・hooks230行・一文call委譲73個93行は据置、通常core937→932行。明示入力24→8項目、不要root alias三個を除去した。TEMP cad-spline-editing-owners-{proof,hierarchy}.cjsで他app AST・既存Authoring／raw Spline command不変、未使用root bindingなし、八入力の初期化済みを確認した。200〜500行の全体目標は未達である。

BasicDrawingTools単体へ旧raw Commandと新窓口を比較する三件を追加した。実Spline／Geometry creation／ID／DocumentState／Selectionでcoldな後段生成・同じCommand／port参照、値checkpointとGeometry checkpointの区別、Workspaceとediting scopeの差替え、構造編集guard、通過点追加／削除と求解失敗の復元・Object同一性・採番・履歴traceを検証した。constructor例外・権限／Projection／symbol拒否、Solver例外の同一性と従来の途中状態も維持する。既存期待値は変更していない。構文626file・全単体2,182件・関連単体35件が成功。構文626file・全E2E588件が成功（21.8m、exit 0、実行session46450）。全file／testをfilterなしで実行し、三つのCAD filter環境変数が未設定、405製品／E2E入力fileと開始HEADが不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-spline-editing-owners-{check,unit,e2e}.log／run.ps1／source-hashes.json／filter-environment.json／e2e-receipt.json／last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標は未完了。開始時週枠残量50%、全単体完了後の確認49%で停止条件に到達した。全E2E完了時の確認49%。新たな分離は停止し、このSpline単位の全E2E・Commit／Push・develop統合の後、mainへ最後に反映してmain／developを同期し、一時停止する。mainの停止前基準は5800850、今回の基準developはa9bad06、作業branchはcodex/spline-editing-ownersである。最終commit／local・origin refはGit現物で照合する。再開時はusageとAGENTS.md・この文書・最新Git状態を確認し、最新developから新しい作業branchを作る。残る中心は機能単位の構築・接続、初期化／bindの段階とtest API接続であり、200〜500行目標を現在の途中成果へ縮小しない。次はCanvasCommandCancellationの15項目を、OperationSessionsと作図lifecycleが所有する開始／取消の責務から再監査する。既存ownerとの接続を減らせるか比較し、単なる入力の包み直し・巨大なbootstrap／app contextへの移動は採用しない。

### 直前：派生形状test APIの共有owner接続（2026-10-30、検証完了）

基準developはfea2642。DerivedInstanceTestDriver.createForWorkspaceが派生形状のbrowser test APIの接続を担当する。DocumentWorkspace／Geometry creation／geometry read／CanvasInteraction／Presentationと実Canvas test driver／Sketch presentation／Hatch queryを共有し、三つの既存fixture／interactionを同じ順で生成する。動的Workspace.current、実Selection・Geometryの同一性、裸のfocus／clientPosition・描画通知、操作時のdocumentIds.allocateのmember呼出しを維持する。型・既定Sketch／Hatch外観・参照とarc sweep計算は既存namespaceを再利用し、model／scope／採番／Hatch cacheを複製しない。既存createBrowserApiと公開する六操作を維持し、通常モードのtest gate・BrowserTestApi公開順・公開衝突処理を変更しない。

app.jsは1,713→1,709行（4行減）、非空白1,264→1,260行。root399文・構築123文620非空白行・関数77個・一文call委譲73個93行は据置。hooks233→230行、その他202文313→312行、通常core938→937行。明示入力31→16項目とし、不要root alias一個を除去した。TEMP cad-derived-test-owners-{proof,hierarchy}.cjsで他app／test gate AST・raw DerivedInstanceTestDriver不変、未使用root bindingなし、前段九入力の初期化済みを確認した。test専用の接続整理を通常機能の全体完了と混同せず、200〜500行目標は未達である。

browser-test-api単体へ旧createBrowserApiと新窓口を比較する三件を追加した。実Geometry creation／ID／DocumentState／Selectionを用い、cold生成、同じ六つの公開操作、裸Canvas callback、command用Geometry生成、派生fixtureの採番順、live Workspaceのloadと複製、選択・削除とstate trace、構築／観測例外の同一性・未公開・無変更を確認した。既存三件の期待値は変更していない。構文626file・全単体2,179件・関連単体6件が成功。構文626file・全E2E588件が成功（23.4m、exit 0、実行session69627）。全file／testをfilterなしで実行し、三つのCAD filter環境変数が未設定、405製品／E2E入力fileと開始HEADが不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-derived-test-owners-{check,unit,e2e}.log／run.ps1／source-hashes.json／filter-environment.json／e2e-receipt.json／last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量51%／最終確認50%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/derived-test-owners。固定拘束はoperand／Selectionがそれぞれ九項目の明確な別段階で、DocumentEditingResetも既に順序を所有するため、少数portを包み直す追加層は見送った。test installer全体の移動も巨大な依存の束になるため採用せず、派生形状の既存ownerへ限定した。次は通常機能のSplineEditCommand生成24項目を、Geometry／checkpoint／現在scopeと構造編集の責務から再監査する。test helperだけの整理に偏らず、raw CommandにDOMや巨大contextを持ち込まない接続先を比較する。現単位の全E2E・Commit／develop統合後に着手する。 現物ではBasicDrawingTools.createAuthoringが既にSpline作成・pointUsage・実Geometry／ids・Sketch context・Selection／通知を所有しているため、同Featureへ後段createSplineEditingを置く案を優先する。既存SplineEditCommandの生成位置を維持し、editingScope／値checkpoint／安定化／analysis／accessとProjection guard・constraint reference・dimension symbol guardだけを後段入力にできるか比較する。特に親のcurrentScopeはWorkspace.current、構造編集はeditingScope.current、親checkpointはgeometry mutation用wrapper、構造編集checkpointはcaptureValues／restoreValuesであり、同じものと扱わない。

### 直前：参照画像の共有owner接続（2026-10-30、検証完了）

基準developはc249623。ReferenceImageFeature.createForWorkspaceがDocumentWorkspace／editing scope／CanvasInteraction／Presentation／geometry appearanceとの接続を担当する。描画画像はeditingScope.current.referenceImages、取込・挿入先はworkspace.currentであり、両者を統合しない。実Selection・live hover・Sketch／作成権限・通知を共有し、viewport.screenToWorldと既存の数値表示／hypot2を使う。画像IDは操作時に同じdocumentIds.allocateをmember呼出しする。renderer→layer→interaction→inputの生成順と、後段のhit／snap／clipboard callback、Image生成、text編集判定、bind／dispose時機を維持する。既存createと実renderer／layer／interaction／input／prepareImages APIを維持し、画像cache・model／Selection／scope・採番・listenerを重複させない。

app.jsは1,715→1,713行（2行減）、非空白1,266→1,264行。root399文・構築123文・関数77個・hooks233行・一文call委譲73個93行は据置。構築の非空白621→620行、その他202文314→313行、通常core940→938行。明示入力32→20項目とし、不要root alias二個を除去した。TEMP cad-reference-image-owners-{proof,hierarchy}.cjsで他app AST・raw ReferenceImageFeature不変、未使用root bindingなし、前段九入力の初期化済みを確認した。行数より既存機能での所有者共有を優先し、200〜500行目標は未達である。

旧createと新窓口を実ReferenceImage renderer／layer／interaction／input・Selectionで比較する単体三件を追加した。cold生成・同じAPI／browser／Selection、明示bind／dispose、取込中Workspace差替えと別の表示scope、live hover／可視性、ドラッグ・較正と表示／cache readinessのtrace、四段階のconstructor例外同一性・後段短絡、非同期取込の権限拒否を確認した。既存三件の期待値は変更していない。構文626file・最終appのnode --check・全単体2,176件・関連単体6件が成功。関連E2E225件が成功（9file、3.4m、exit 0、実行session54238）。選択したfile内の全testをfilterなしで実行し、三つのCAD filter環境変数が未設定、405製品／E2E入力fileと開始HEADが不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-reference-image-owners-{check,unit,e2e}.log／run.ps1／selection.json／source-hashes.json／filter-environment.json／e2e-receipt.json／last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量51%／最終確認51%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/reference-image-owners。最新全E2Eは28ac1f1の588件成功（22.4m）、その後のc249623は関連294件成功（16.5m）である。次は固定拘束operand／Selection commandの二段階接続とDocument resetを比較する。固定状態の照会はbound editing scope、操作用currentScopeはWorkspace.current、Projection guardとSelectionHighlightの比較を別の依存として維持する。rootの行数だけを減らす入力の束や巨大なcontextに置換しない。現単位の検証・Commit／develop統合後に、実益のある境界を選ぶ。

### 直前：拘束確定の共有owner接続（2026-10-30、検証完了）

基準developは28ac1f1。ConstraintEditing.createForEditingの後段窓口createCommitForWorkspaceが拘束確定の接続を担当する。先行したSelection／Sketch／Presentation／Operand候補を共有し、後段Workspace／checkpoint／挿入／redundancy／solving／安定化／reference stateと求解準備・line collapse・分析更新・履歴・clockだけを受ける。Workspace.currentの動的照会とbound editing scopeの挿入・snapshot／restoreは元の別参照を維持する。従来createCommit→DimensionConstraintFactory／Command→readOnly query→intent resolverの順と後段Commandへの遅延callback、裸関数参照・clockの呼出し時機を変えない。既存createCommitとraw ConstraintCommitCommandを維持し、実APIを再利用する。可変app context・新model／Selection／session・cache・listenerは増やさない。

app.jsは1,722→1,715行（7行減）、非空白1,273→1,266行。root399文・構築123文・関数77個・hooks233行・一文call委譲73個93行は据置。構築の非空白627→621行、その他202文315→314行、通常core947→940行。明示入力27→13項目、不要root alias七個を除去した。TEMP cad-constraint-commit-owners-{proof,hierarchy}.cjsで他app AST・既存構築経路／raw Command不変、未使用root bindingなし、前段十入力の初期化済みを確認した。200〜500行の全体目標は未達である。

旧createCommitと新窓口を実Command／dimension factory／readOnly／intent resolver／Selection／sessionで比較する単体三件を追加した。cold生成と同じport参照、Workspace差替え時にbound挿入／checkpointを混同しないこと、重複拒否、実Selectionの解決と求解失敗復元、既存の履歴・性能traceと参照拒否、四段階のconstructor例外同一性・後段短絡を確認した。新テストの呼出し名を実APIのifMissingへ修正し、resolutionからordinaryを通る既存の履歴通知二回を旧経路と同じに検証する。製品側の履歴仕様や既存期待値は変更していない。構文626file・最終app／assemblyのnode --check・全単体2,173件・関連単体24件が成功。関連E2E294件が成功（13file、16.5m、exit 0、実行session68500）。選択したfile内の全testをfilterなしで実行し、三つのCAD filter環境変数が未設定、405製品／E2E入力fileと開始HEADが不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-constraint-commit-owners-{check,unit,e2e}.log／run.ps1／selection.json／source-hashes.json／filter-environment.json／e2e-receipt.json／last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量52%／最終確認51%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/constraint-commit-owners。直前の全E2Eは28ac1f1の588件成功（22.4m）で、今回の関連E2Eとは区別する。次は残る固定拘束操作の構築とDocument resetの接続を比較する。既存ownerへの集約で依存やroot aliasを減らせるかを実コードで判断し、引数の包み直しや巨大なbootstrapへの移動で行数目標を装わない。現単位の検証・Commit／develop統合前に次の製品変更を始めない。 現物では固定拘束operand生成はSketch Treeより前、Selection用command生成はcontrols.bind直前という別段階である。Projectionのshape guard、SelectionHighlightの表示要素比較、Workspace.currentと後段commitのcallbackを区別する。DocumentEditingResetは既に単一のreset順序を所有し、ReferenceImage Feature等の実ownerから接続を減らせる余地はあるが、30項目をまとめた巨大なcontextを受けるだけの置換は採用しない。現在のresetには前後二回のReferenceImage interaction resetがあるため、重複と決めつけて削除しない。

### 直前：寸法値編集の接続（2026-10-30、検証完了）

基準developは9c87ef9。ConstraintEditing.createDimensionValuesが寸法値編集の接続を担当する。実Parameter namespace／Sketch／CanvasInteraction／pending session／value input／checkpoint／Presentation、Annotation Feature／model query／安定化とViewport／Bounds／placementを受け、従来のDimensionValueCommand.createWithEditingSupportへ同じ参照を渡す。raw Commandの特殊寸法support→通常Commandの構築順、求解・失敗復元・first-dimension scaling・履歴は変更しない。入力UIとcheckpoint・Parameterの裸関数参照、guardの二引数、footprintの呼出し時の既定SketchとViewportのmember receiverを維持する。後段DimensionDrag.resetと拘束追加は従来の遅延callbackで接続し、未生成owner・可変context・session複製・追加listenerは導入しない。

app.jsは1,730→1,722行（8行減）、非空白1,281→1,273行。root399文・構築123文・関数77個・hooks233行・一文call委譲73個93行は据置。構築の非空白635→627行、その他202文315行、通常core955→947行。明示入力37→20項目とし、不要root alias五個を除去した。TEMP cad-dimension-value-assembly-{proof,hierarchy}.cjsで他app ASTと既存ConstraintEditing／raw Command不変、未使用root bindingなし、前段17入力の初期化済みを確認した。200〜500行の全体目標は未達である。

旧接続と新窓口を実DimensionValueCommand／Selection／pending sessionで比較する単体三件を追加した。cold生成、入力UI／checkpointの裸関数、live Sketchとfootprint／Viewport receiver、編集対象の同一性、権限拒否、求解失敗復元、first-dimension scaling順、間隔／注記／anchor寸法と例外時のpending保持を検証する。テスト補助のstrict関数receiverと旧経路のBounds裸関数呼出しを修正し、製品の挙動は変更していない。関連単体21件・全単体2,170件成功。構文626file・全E2E588件が成功（22.4m、exit 0、実行session3401）。全file／testをfilterなしで実行し、三つのCAD filter環境変数が未設定、405製品／E2E入力fileと開始HEADが不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-dimension-value-assembly-{check,unit,e2e}.log／run.ps1／source-hashes.json／filter-environment.json／e2e-receipt.json／last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量52%／最終確認52%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/dimension-value-assembly。次候補はCanvas context操作の接続を再監査する。現在の操作開始／取消・selection／hover・hit queryの所有と後段commandへの遅延callbackを整理し、既存ownerの再利用で依存を減らせるか検討する。入力数や行数だけで分離を選ばず、現単位の検証・Commit／develop統合後に着手する。 再監査ではCanvas contextの37項目は既存createMenu→createSceneForEditing→createInteractionの段階で、Selection／権限／session等が既に共有されている。単にownerを受け直す層を増やす案は保留する。代替候補は拘束commitの27項目で、既存ConstraintEditing.createCommitのclosureが保持するSelection／Sketch／Presentationと、checkpoint／挿入／redundancy／reference stateの所有を照合する。Workspace.currentとbound editing scope、clock callback、commit→readOnly→intent resolverの生成順を変えずに依存を減らせるか、実コードで比較してから選ぶ。

### 直前：拘束編集の共有owner接続（2026-10-30、検証完了）

基準developはed4f85e。ConstraintEditing.createForEditingがCanvasInteraction／OperationSessions／Sketch／Presentationと実Operand Feature／prepared toolbar controls、Annotation Feature／Instance commandを受け、既存createWithControlsへ接続する。Selection照会・guard／lifecycle／session、Operand変換、feedback／live language・翻訳、準備済みbutton Array／menu Array／Fix node、Annotation anchor APIを同じownerから取得する。Circle／ArcとDimensionQueriesの既存静的計算を再利用し、createWithFeedback→createCommandInput→createControlsと後段createCommit／Fixed操作・controls.bindの順を変えない。後段commandへのcommit／add／toggle callback、bound editing scopeの固定拘束照会、isGeometryMode、blur callbackは同じ意味と参照時機を維持する。Operand Featureとtoolbar controlsの生成結果を保持して同じ実APIから分解し、DOM再照会・locale snapshot・model／Selection／session複製・可変app contextやsetterを作らない。元のcreate／createWithFeedback／createWithControlsを維持し、返すFeatureも従来の実APIである。

app.jsは1,739→1,730行（9行減）、非空白1,290→1,281行。root397→399文、構築123文は据置で645→635非空白行、その他200→202文／314→315非空白行。保持した二つの実ownerからの分解を明示したため文数は二つ増えたが、明示入力は52→28項目、不要root alias十三個を除去した。関数77個、条件付きhooks233行、一文call委譲73個93行を維持し、通常coreは964→955行。200〜500行目標は未達。TEMP cad-constraint-editing-owners-{proof,hierarchy}.cjsで他app AST／既存raw ConstraintEditing AST不変・未使用root bindingなし・前段入力の初期化済みを確認した。

旧createWithControlsと新窓口で実Feedback／query／target／dimension／retarget／Controls・Selection・sessionを比較する単体三件を追加した。cold生成順、同じprepared Array／node、DOM再照会なし、実sessionとOperand／guard／Annotation／型の接続、後段Command未呼出し、bindingの明示lifetime、live言語・Operand、メニュー開始取消、hover／query失敗時のObject同一性と途中状態、constructor例外の同一性・後段短絡を確認した。既存期待値は変更していない。構文626file・全単体2,167件・関連単体59件が成功。全E2E588件が全成功（22.4m、exit 0、実行session17401）。全file／testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-constraint-editing-owners-{check,unit,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量53%／最終確認52%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/constraint-editing-owners。次候補はDimensionValueCommand.createWithEditingSupportの37項目である。Command本体へUI／Viewport依存を増やさず、既にDimension placement／input／dragを組み立てるapplication側ConstraintEditingへ、寸法値編集の接続窓口を追加する案を比較する。Parameter namespace／Sketch／CanvasInteraction／pending／value input／checkpoint／Presentation、Annotation Feature／Model query／安定化と、Viewport・Boundsの実ownerを共有する。hide／sync／focusとcheckpoint captureValues／restoreValuesは現在bare method参照なので、不要にmember wrapperへ変えない。capture footprintの既定Sketchは呼出し時にactiveSketchId()を読み、Boundsの裸関数とViewportのmember receiver、restoreの二引数を保つ。resetDimensionDragとaddDistanceConstraintFromTargetは後段ownerへの遅延callbackとして残し、未生成drag／commitを渡さない。canEditの二引数、checkpoint・復元・first-dimension scaling・履歴の段階は既存raw Commandに維持する。次点はCanvas context操作37項目だが、入力数や行数だけで境界を選ばない。現単位の全E2E・Commit／develop統合後に着手する。

### 直前：操作overlayの描画状態参照layer（2026-10-30、検証完了）

基準developは18ca049。InteractionOverlayRenderer.createLayerが実rendererとRectangleSelection／DrawingSnap／CanvasHover／Selection／Pointerを受け、矩形・Snap・Sketch識別ラベルを描く三つの凍結callbackを返す。preview()、active、current.sketchIdentity、lastWorldは描画時に従来順で読み、元rendererをmember receiverとして呼ぶ。Selection矩形は元描画の戻り値を返し、Snap／識別ラベルは従来どおりvoidを保つ。layer生成はRectangleSelection生成後かつCanvas Frame生成前とし、各callbackの最初の利用より前に置く。既存renderer.createと描画計算・Canvas操作は変更しない。状態・Geometry／Selection／preview／snapを複製せず、cache・listener・可変app contextを作らない。BrowserTestApiのdrawSelectionRect接続、Blockのstroke reset、後段Dimension preview／PNG exportへの遅延参照も維持する。

app.jsは1,741→1,739行（2行減）、非空白1,292→1,290行。root399→397文、関数80→77個、一文call委譲76→73個／98→93非空白行。構築122→123文／642→645非空白行、その他200文314行と条件付きhooks233行は据置。hooksと単文call委譲を除くcore指標は961→964行となる。旧三関数を委譲側へ分類し、新しい生成三行をcoreへ数えるためであり、状態照会の所有はrenderer layerへ移った。指標だけで全体完了とは扱わず、200〜500行目標は未達。TEMP cad-interaction-overlay-layer-{proof,hierarchy}.cjsで他app AST／raw renderer AST不変、未使用root bindingなし、六入力の初期化済みと三callbackの全参照が生成後であることを確認した。

旧root経路と新layerを比較する単体三件を追加した。cold生成、member receiver・戻り値／void、live owner差替えとObject同一性、実rendererでの矩形／Snap／識別ラベルのCanvas操作、倍率／crossing／無表示の変化、getterとpaint例外の評価順・同じError・途中効果を確認した。既存期待値は変更していない。構文626file・全単体2,164件・関連単体55件が成功。関連E2E321件が全成功（5.8m、exit 0、実行session91844）。選択した14file内の全testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-interaction-overlay-layer-{check,unit,e2e}.log、run.ps1、selection.json、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量54%／最終確認54%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/interaction-overlay-layer。次候補はroot入力52項目のConstraintEditing.createWithControlsである（次点はDimensionValueCommand.createWithEditingSupportの37項目）。CanvasInteraction／OperationSessions／Sketch／Presentation設定・feedbackと、既に生成したOperand Feature／toolbar controlsを共有ownerとして受け取る境界を比較する。prepared buttons／menu buttons／Fix nodeは実Array・nodeを再利用し、後段DOM再照会やlocale snapshotを作らない。既存createWithFeedback→createCommandInput→createControlsの順と、後段createCommit／Fixed操作・controls.bindの段階を維持する。commitConstraintResolution／addConstraint／toggleFixed等は後段ownerへの遅延callbackなので、未生成commandを直接渡してTDZを作らない。findLineFixedConstraintのbound editing scopeと通常Workspace scope、isGeometryMode、blur callbackは既存の意味を保つ。現単位の検証・Commit／develop統合後にraw factoryと比較して着手し、入力数や行数だけで境界を決めず、巨大なbootstrap／可変app contextへ移すだけの変更にしない。

### 直前：Canvas入力の機能owner接続と生成段階（2026-10-30、検証完了）

基準developは9eba861。CanvasInteractionFeatureのOperationSessionsがcreateInputForEditingを提供し、Annotation Feature／drag、作図ownerと限定したcommand群、GeometryDrag Feature／既存Block entry／ReferenceImage interactionから、既存createInputFeatureへの接続を組み立てる。createInputFeature／CanvasCommandInputs.createFeatureと既存のmode／pending／targets／Selection／hover／Pointer所有は維持する。作図入力は同じauthoring.createCanvasInputを、Annotation入力→Constraint入力→Instance入力の後、Selection入力の前のcallback位置で一度生成する。readModeと五つの作図command、入力用snap.clearとsnapForDrawingのreceiver／一引数、Geometry参照解決、DimensionDragのSelection入力、transientAuthoringの後段Pointer接続を維持する。Block entryは従来位置で一度生成した実APIを渡す。bindPointer／Keyboardのbind・start順やPattern snapの10／viewport.scaleを変えず、model／Selection／session／previewの複製や可変app context・新listenerを作らない。返す入力Featureは従来の実APIである。

app.jsは1,744→1,741行（3行減）、非空白1,295→1,292行。root401→399文、構築122文は据置で643→642非空白行、その他202→200文／316→314非空白行。関数80個、条件付きhooks233行、一文call委譲76個98行を維持する。通常coreは964→961非空白行で、200〜500行目標は未達。rootの明示入力は32→24項目。beginReferenceImageDrag／beginDimensionDrag／beginDerivedGeometryDragの不要aliasを除去し、Block入口は同じcreateBlockEntry位置の実APIとして保持する。TEMP cad-canvas-input-owners-{proof,hierarchy}.cjsで他app AST／既存session生成・接続AST／raw CanvasCommandInputs不変、未使用root bindingなし・入力の初期化済みを確認した。

旧createInputFeatureと新窓口で実入力部品・Session／Selection／Pointerを比較する境界単体三件を追加した。cold model、Annotation→Constraint→Instance→作図factory→Point／Drawing→Selectionの順、実drawing API／共有owner、同じmode・五command、snapのreceiverと一引数、line入力、pending AnnotationのPointer配置、Dimension／Block／派生形状のSelection入力、生成例外の同一性・後段短絡を確認した。記録fixtureはcallbackとmember methodのreceiverを区別し、drag開始後の描画も含む既存操作順に合わせた。既存期待値は変更していない。構文626file・全単体2,161件・関連単体57件が成功。全E2E588件が全成功（22.5m、exit 0、実行session98783）。全file／testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-canvas-input-owners-{check,unit,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量55%／最終確認54%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/canvas-input-owners。次候補は既存InteractionOverlayRendererでSelection矩形・Snap・Sketch識別ラベルの描画状態を読むlayerを構成する境界である。rendererとrectangle／snap／hover／Selection／Pointerの実ownerを受ける静的createLayer案を比較し、RectangleSelection生成後かつFrame生成前に接続する。preview()、active、current.sketchIdentity、lastWorldは描画時に同じ順で読む。元rendererへのmember receiver、矩形描画のreturnとSnap／識別ラベルのvoid、getter／描画例外の同一性・途中状態を維持する。三つのroot委譲を置換しても、早期callbackやBrowserTestApiの接続を壊さないことを確認する。drawBlockInstanceHandlesは現状stroke resetだけを行うため、名前から新しいハンドル描画を推測して加えない。Dimension previewとPNG exportは後段生成なので遅延参照を維持する。現単位の全E2E・Commit／develop統合後に実装し、巨大なbootstrapや可変app contextへの移動で目標達成とは扱わない。

### 直前：AnnotationのWorkspace準備と段階的な生成・接続（2026-10-30、検証完了）

基準developは9e3a516。AnnotationFeature.prepareForWorkspaceが実DocumentWorkspace／read services／CanvasInteraction／Presentationを共有し、従来位置で実アンカーtargetsを生成して、拘束dragと後段Featureのfactoryを凍結APIとして返す。createConstrainedDragは同じWorkspace.current、Geometry参照解決、targets.annotationLeaderAnchorと表示更新を既存AnnotationDrag.createConstrainedへ接続する。createFeatureは同じowner／targetsで既存createForEditingを呼ぶ。createAnchorQuery／create／createForEditingと後段feature.createDragを維持し、targets／constrained drag／Featureは既存の実APIを返す。early viewportScaleは()=>viewport.scaleのままとし、placementAnchor／buildPlan／beginGeometryDrag／leaderDisplay／invalidateAnalysis、readAppearance／resizeEnabledの遅延参照を早めない。Workspaceとbound editing scope、仮Geometryの追加・終了時解除、Geometry同一性とcallback receiverを保ち、生成段階や通常dragの明示接続を変えない。model／Selection／cacheや可変app context・保持用setterを作らない。

app.jsは1,746→1,744行（2行減）、非空白1,297→1,295行。root401文／構築122文は据置で、構築645→643非空白行。関数80個、条件付きhooks233行、一文call委譲76個98行、その他202文316非空白行を維持する。通常coreは966→964非空白行で、200〜500行目標は未達。前段アンカー照会の明示入力は5→5、拘束dragは12→5、後段Featureは22→17項目。TEMP cad-annotation-workspace-stages-{proof,hierarchy}.cjsで他app AST／既存raw factory不変・未使用root bindingなし・前段／後段入力の初期化済みを確認した。prepareForWorkspaceはprepareControlsと同様、部品生成として構築に数える。

実AnnotationAnchorQuery／AnnotationDrag.createConstrainedと既存Feature境界fixtureを旧経路・新経路で比較する単体三件を追加した。query→constrained drag→Featureのcold生成と実API共有、live viewport hitと倍率、仮Geometry／追加変数の同一性と終了時解除、Workspaceとbound scopeの区別、後段appearance／normal drag callback、各生成段階での例外短絡を確認した。既存期待値は変更していない。構文626file・全単体2,158件・関連単体40件が成功。関連E2E340件が全成功（18.0m、exit 0、実行session99237）。選択した17file内の全testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-annotation-workspace-stages-{check,unit,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量56%／最終確認55%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/annotation-workspace-stages。次候補はCanvasCommandInputsとOperationSessions.createInputFeatureの接続境界である。前者はAnnotation入力→Constraint入力→Instance入力→createDrawingInput callback→Selection入力を生成し、後者がmode／pending／targets／Selection／hover等を同じownerから接続する。Annotation Feature／drag、作図ownerと限定した作図command群、GeometryDrag Feature／既存Block entry／ReferenceImage interactionから取得できる参照を比較する。createDrawingInputは現在の内部段階で呼ぶcallbackのまま保ち、作図入力を先に生成しない。beginDimensionDragはSelection入力でも使用し、transientAuthoringは後段bindPointerでも使用するため、代替経路専用と見なして削除しない。Block entryは既存生成位置の実APIを再利用して再生成しない。clearSelection、snapの10／viewport.scaleとGeometry参照解決、Pointer・Keyboardの後段bind／start順を維持する。現単位の検証・Commit／develop統合後に、既存raw APIと比較して責務を選び、巨大なbootstrapや可変app contextへ移すだけの変更にしない。

### 直前：GeometryDragのWorkspace・操作・表示owner接続（2026-10-30、検証完了）

基準developは3b0fc86。GeometryDragFeature.createForWorkspaceは、実DocumentWorkspace／CanvasInteraction／Presentationと派生元・Sketch投影の照会APIから、既存createForEditingへの接続を組み立てる。Workspace.current／Sketch、access.guardSketchEdit／Selection、profiler／翻訳／表示更新、sourceObjects／resolve、影響拘束の照会を同じownerから取得する。元のcreate／createForEditingと実drag plan／editing／solver／commandを維持し、返すfeatureも従来の実APIである。clearSelectionはselectionClearing.clearへ委譲する既存callbackを明示入力として保持する。Block layout／固定拘束照会・投影拒否message・安定化と解析callbackは限定した依存として受ける。通常Workspace scopeと固定拘束照会のbound editing scopeを混同せず、操作時の倍率・profile・現在scopeの読取り、Geometry同一性、数値閾値、pointer捕捉・失敗復元・履歴確定を維持する。GeometryDrag生成→Constraint入力・DimensionDrag生成→後段createBlockEntryの順を変えず、model／Selection／session／cacheや可変app contextを複製しない。

app.jsは1,749→1,746行（3行減）、非空白1,300→1,297行。root402→401文、構築122文のまま647→645非空白行、その他203→202文／317→316非空白行。関数80個、条件付きhooks233行、一文call委譲76個98行を維持する。通常coreは969→966非空白行で、200〜500行目標は未達。rootの明示入力は34→26項目。未使用となったresolveDerivedDragSource／geometryInstanceSourceObjects／sketchProjectionConstraintsAffectingItemsのroot aliasを除去した。TEMP cad-geometry-drag-workspace-{proof,hierarchy}.cjsで他app AST／既存raw factory不変・未使用root bindingなし・入力の初期化済みを確認した。

旧createForEditingと新窓口を実GeometryDrag plan／editing／数値solver／command、実Pointer／Profilerで比較する単体二件を追加した。cold owner、live scope／倍率、同じGeometryとSelection、pointer捕捉・解放と履歴一回、派生元へのpointer変換、ハイライトも消す既存clear callbackの維持、遅延Block入口の固定拒否、失敗復元とsolve例外時の後処理を確認した。既存テストの期待値は変更していない。構文626file・全単体2,155件・関連単体49件が成功。関連E2E312件が全成功（17.5m、exit 0、実行session29019）。選択した15file内の全testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-geometry-drag-workspace-{check,unit,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量56%／最終確認56%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/geometry-drag-workspace。次候補は既存AnnotationFeatureで共通ownerを準備する境界である。現在はcreateAnchorQuery→AnnotationDrag.createConstrained→createForEditing→feature.createDragが別段階にある。DocumentWorkspace／read services／CanvasInteraction／Presentationを同じownerで保持し、実targetsと前段拘束drag・後段Featureのfactoryを返す案を比較する。早期viewportScaleは()=>viewport.scaleのままにし、未生成viewportを直接渡さない。拘束dragに渡すplacementAnchor／buildPlan／beginGeometryDrag／leaderDisplay／invalidateAnalysisと、後段のreadAppearance／resizeEnabledも遅延参照のまま保つ。targets／constrained drag／Featureは既存の実APIを返し、後段createDragは既存Feature APIとbeginConstrainedDragの明示接続を維持する。Workspace.currentとbound editing scopeを区別し、新しい可変contextやconstrained drag保持用setterを作らない。現単位の関連E2E・Commit／develop統合後に着手し、巨大なbootstrapへの移動で目標達成とは扱わない。

### 直前：求解照会・拘束解析と後段求解の組立て（2026-10-30、検証完了）

基準developは0520da7。SketchSolvingFeature.createContextForWorkspaceが、従来のSolveScopeQuery→ConstraintAnalysis.createWithRedundancyを前段で生成し、実scopeQuery／analysis／redundancyと後段createSolvingを凍結APIとして返す。DocumentWorkspace／read services／ConstraintReferences／ReferenceConstraintState／PointUsage／Presentation／solve stateを実体で共有する。AnnotationDragの仮scope／追加変数は照会へ、Workspace.currentと前段solverは解析へ渡す。後段は従来位置でcreateForWorkspaceへ接続し、editingScope.solverをその時点で取得する。Workspace.currentとeditingScope.current、profileの遅延active読取り・bare work callback、数値閾値と失敗時の境界を維持する。元のraw create／createForWorkspaceを残し、モデル・解析cache・Selectionや可変app contextを複製しない。

app.jsは1,757→1,749行（8行減）、非空白1,308→1,300行。root403→402文、構築123→122文／655→647非空白行。関数80個、条件付きhooks233行、一文call委譲76個98行、その他203文317行を維持する。通常coreは977→969非空白行で、200〜500行目標は未達。未使用となったgeometryInstanceDependencyRefs／isExplicitPoint／sketchHasSolveErrorのroot aliasを除去した。TEMP cad-sketch-solving-context-{proof,hierarchy}.cjsで他app AST／既存raw factory不変・未使用root bindingなし・前段入力の初期化済みを確認した。

実SolveScopeQuery／ConstraintAnalysis／ConstraintRedundancyと既存の求解・安定化を旧経路と新経路で比較する境界単体二件を追加した。cold生成、前段query→analysisと後段solver取得、仮scopeのGeometry／追加変数同一性とannotation graph優先、別のWorkspace scope／前段solver、実API同一性、live profile、共有solve state／履歴と失敗・例外短絡を確認した。新fixtureのSketch一覧不足を補正し、既存の期待値は変更していない。構文626file・全単体2,153件・関連単体25件が成功。全E2E588件が全成功（22.4m、exit 0、実行session24987）。全file／testを対象に、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-sketch-solving-context-{check,unit,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量57%／最終確認57%。mainは最終反映まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/sketch-solving-context。次候補は既存GeometryDragFeature.createForEditingに接続するownerの整理である。DocumentWorkspaceからWorkspace.current／Sketch、Presentationからprofiler／翻訳／表示更新、CanvasInteractionからaccess.guardSketchEdit／Selection、derivedDragQueriesからsourceObjects／resolve、sketchProjectionQueriesから影響拘束の照会を取得できるか比較する。通常scopeと固定拘束照会のbound editing scope、MIN_ORIENTATION_LENGTHとdrag previewの数値閾値を維持する。clearSelectionはselectionClearing.clearへ委譲する現行callbackを明示入力として残し、Selectionだけの消去に置換しない。GeometryDrag生成→Constraint入力・DimensionDrag生成→createBlockEntryの既存段階も維持する。Block layout／固定拘束の照会と投影拒否messageは限定した依存として残す。現単位の全E2E・Commit／develop統合後に実装を検討し、巨大なbootstrapやapp contextへ単に移さない。

### 直前：Canvasの表示支援と描画観測テストの組立て（2026-10-30、検証完了）

基準developはf49cb6f。既存CanvasTestDriverへcreateForSceneを追加し、従来のcreateDisplaySupport→CanvasRenderTestDriver.createRenderingSupportを同じtest hooks内の隣接位置で一度ずつ生成する。実DocumentWorkspace／GeometryReadServices／GeometryCreation／CanvasInteraction／OperationSessions／Presentationと、限定した作図・描画owner群を共有する。返すdisplay／renderingは従来の実支援APIで、BrowserTestApiの公開method・順序を変更しない。共通viewport／Canvas／Geometry／Selection／Preview／hover／描画関数を再利用し、単位とDocument全体のBlock registryは操作時まで評価しない。DOM elementFromPointのreceiver、registry pushのreceiver、Workspace.currentとDocumentの区別を保つ。raw driver APIを維持し、URLのtest guard内だけで構築する。新しいmodel／viewport／fixture状態や可変app contextは作らない。

app.jsは1,759→1,757行（2行減）、非空白1,310→1,308行。installTestHooksは235→233行、同支援の構築二箇所を一窓口へまとめた。通常root403文／構築123文655非空白行／関数80個、一文call委譲76個98行、その他203文317行、可変参照三つ・文外5行は据置である。共有ownerから取得できるsnapCandidates／allGeometryLines／rectangleCommand／slotCommandの未使用root aliasを除去した。TEMP cad-canvas-test-scene-{proof,hierarchy,stage-audit}.cjsで旧display十九入力・rendering三十五入力、遅延units／registry・DOM receiver・共有viewport・固定snap関数、test guardと他app／raw driver ASTの不変、root／hookの未使用bindingなしを確認した。prepareControlsは引き続き部品生成として数える。通常coreは977非空白行のままで、200〜500行目標は未達。test側の短縮だけで全体完了とは扱わない。

境界単体三件を追加し、実CanvasViewport／display support／rendering supportを旧直接生成と新窓口で比較した。生成順とcold model／units／viewport／描画無照会、実API／ctx／scope／Selection／Preview／Geometry同一性、world-to-client／focusとlive単位読取り、同じviewport・現在Document registryによる十二描画case、Block投影のLine同一性、live倍率・外観とCanvas method復元、constructor失敗の短絡と描画例外時の部分反映を確認した。比較fixtureのappendはappと同じDocument registry pushへ揃え、既存テストの期待値は維持した。構文626file、全単体2,151件、関連単体19件が成功。全E2E588件が全成功（24.8m、exit 0、実行session60278）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-canvas-test-scene-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量58%／最終確認57%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/canvas-test-scene。再開時はGit現物・入力hash・検証receiptとusageを確認する。今回のtest組立ては専用ownerへ集約する単位であり、通常機能の責務分離完了を示さない。 次候補は、既存SketchSolvingFeatureでSolveScopeQuery→ConstraintAnalysis.createWithRedundancyの前段生成と、後段createForWorkspaceへの接続をまとめる境界である。現物では二生成の間はplain APIの分解だけで、AnnotationDrag.createConstrainedは先行した位置に残せる。Annotationの仮scope／additionalVariablesとWorkspace.current、前段のsolverと後段editingScope.solver、profileの遅延読取り・数値閾値を区別し、共通ownerを保持する後段factoryで重複した入力を減らせるか比較する。現在の全E2E終了・Commit／develop統合前には実装しない。次も通常機能の構築・接続・bindと状態更新の所有者を再監査し、巨大な別bootstrap／app contextへ移さず数百行の目標へ進む。

### 直前：Canvasコンテキストメニューの候補準備と後段接続（2026-10-30、検証完了）

基準developは9a3bfdc。CanvasContextInteraction.createMenuが返すcreateSceneForEditingは、既存scene queryのcontext queryとCanvasContextPresentationの候補formatterを従来順に生成する。実DocumentWorkspace／read services／CanvasInteraction／OperationSessionsと限定した候補表示の七関数を受け、実formatterと後段のcreateInteraction窓口を凍結公開APIとして返す。後段窓口は同じSelection／selection scope／Sketch／access／Pointer／Lifecycle／pending／targets、Spline editingと生成済み候補queryを既存createEditingInteractionへ接続する。編集fit pointとDocument定義・操作状態は実行時に読む。既存createMenu／createInteraction／createEditingInteractionを維持し、前段DOM生成、候補query・formatter生成、途中の取消／描画順command生成、後段の操作生成、controller.startの順を変えない。model／Selection／Menu stateやcache・可変contextを複製しない。

app.jsは1,762→1,759行（3行減）、非空白1,312→1,310行。root404→403文、構築124→123文／657→655非空白行。後段操作のroot明示入力は47→37項目となった。関数80個、条件付きhooks235行、一文call委譲76個98行、その他203文317行、可変参照三つ・文外5行を維持する。prepareControlsは既存部品の生成として引き続き構築に数える。TEMP cad-context-menu-scene-{proof,hierarchy,stage-audit}.cjsでquery／formatterの入力とquery factoryのreceiver、Spline遅延参照、旧後段四十七入力、途中のcommand生成を含む他app／raw Menu ASTの不変、未使用root bindingなしと早期直接捕捉なしを確認した。hooksと短い委譲を除いても977非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、実CanvasContextQuery／候補formatter／Menu entry／actionを旧直接生成と新窓口で比較した。前段query→formatterと後段entry→action、構築時のscope／表示無照会、同じquery・Sketch・annotation hit、live Block名、編集中Spline fit pointの順位、Geometry／pointer同一性、hover復元・Selection保持、後から始まった拘束commandへの候補転送、constructor短絡とruntime query例外時の無選択変更を確認した。構文626file、全単体2,148件、関連単体39件が成功。関連E2E223件が全成功（4.0m、exit 0、実行session34864）。drawing-order／hatching／multiple-dimensions／sketch-move／sketch-edit／reference-images／sketch-permissions／spline／unified-ui／blocks／phase0-characterizationの11suiteを実施した。実際のcontext／contextmenu操作を持つ既存specを検索して対象に含めた。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-context-menu-scene-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。今回の全E2Eは未実施で、develop 7e473dfの588件全成功と区別する。

全体目標はactive・未完了。開始時週枠残量59%／最終確認58%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/context-menu-scene。再開時はGit現物・入力hash・検証receiptとusageを確認する。最後の全E2Eはdevelop 7e473dfで588件成功（24.3m）、以後の関連検証は今回の範囲と区別する。残存実装の再監査では、通常rootの非委譲関数はisGeometryModeのtrue、hitBlockRotationHandleのnull、ensureBlockState後にViewをrenderするupdateBlockUIで、もう一つは235行のinstallTestHooksだった。残る中心は生成・接続・bindとtest支援の組立てである。小さなstub移動やtest hooks削減だけで全体完了とはせず、機能ownerと初期化段階を整理して数百行の目標へ進む。

### 直前：Toolbarの拘束要素とカーソルの段階的な準備（2026-10-30、検証完了）

基準developはa63ce0c。PresentationFeature.createToolbarが返すprepareControlsは、従来と同じ順で拘束ボタン群・メニュー拘束ボタン群・Fixボタンを取得し、同じDocument／Canvasと取得済み要素で既存CommandCursorを生成する。要素ArrayとFix node・実Cursor、後段のcreateControls窓口を凍結公開APIとして返し、後段窓口は既存Toolbar View／CommandStatusへ同じcursor.updateをbare callbackとして接続する。元の単独createControls／各binding APIも維持する。要素の取得・Cursor生成、tooltip等の初期化、View／Status生成、イベントbindの既存段階を変えない。取得済みArray／nodeとCursorのcacheは実体を共有し、DOM再照会・SVG先読み・mode／pendingの複製、追加listenerや可変contextを作らない。

app.jsは1,766→1,762行（4行減）、非空白1,316→1,312行。root407→404文、その他206→203文／320→317非空白行。実部品を生成するprepareControlsも構築に算入し、構築124文は据置、非空白658→657行。関数80個、条件付きhooks235行、一文call委譲76個98行、可変参照三つ・文外5行を維持する。TEMP cad-toolbar-control-preparation-{proof,hierarchy,stage-audit}.cjsで二selector／Fix lookup／Cursorの順、後段の同じ入力とcursor.update、途中のtooltip初期化を含む他app／raw Presentation ASTの不変、未使用root bindingなしと早期直接捕捉なしを確認した。hooksと短い委譲を除いても979非空白行あり、200〜500行目標は未達。次の監査でもprepareControlsを単なる照会でなく部品生成として数える。

境界単体三件を追加し、実CommandCursor／Toolbar View／CommandStatusを旧直接生成と新準備窓口で比較した。三DOM照会とCursor→後段View→Statusの順、DOM差替え後も元の要素実体を保持、SVG無先読み、同じcursor.update、flyout同期後の最新pending／mode、Cursorの優先順位・CSS cache、言語／status、selector／Fix lookup／各constructor失敗時の短絡を確認した。構文626file、全単体2,145件、関連単体36件が成功。関連E2E224件が全成功（6.2m、exit 0、実行session26834）。toolbar-layout／command-panel／unified-ui／unified-annotations／phase0-characterization／sketch-permissions／blocks／derived-patterns／drag-smoothness／geometry-drag-smoothnessの10suiteを実施した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-toolbar-control-preparation-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。今回の全E2Eは未実施で、develop 7e473dfの588件全成功と区別する。

全体目標はactive・未完了。開始時週枠残量59%／最終確認59%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/toolbar-control-preparation。再開時はGit現物・入力hash・検証receiptとusageを確認する。最後の全E2Eはdevelop 7e473dfで588件成功（24.3m）、以後のBlock単位は281件の関連検証であり、今回の検証範囲と区別する。今回移管したのは三つのDOM読取りとCursor／View接続の所有で、root構築数の削減は装わない。次はUI／Canvas入力の構築・接続・bind段階を既存ownerごとに再監査し、必要な責務境界を保ちながら数百行の目標へ進む。

### 直前：BlockのWorkspace接続と配置組立て（2026-10-30、検証完了）

基準developは7e473df。既存BlockEditingFeatureへcreateForWorkspaceを追加し、実DocumentWorkspace／GeometryReadServices／ConstraintRebinding／編集scopeと、CanvasInteraction／OperationSessions／Presentationを共有する。既存createによる定義編集→session→queryの生成位置・順序を保持し、返すcreatePlacementから後段の既存BlockPlacementCommandを生成する。raw createとcommand／View／propagation等の実APIを維持する。Workspace.currentと同期済みeditingScope.currentを区別し、viewportは元のreadViewportのまま操作時まで評価しない。採番は同じDocumentIdsのreceiverを保ち、配置は同じSelection／Lifecycle／Preview／Pointer、catalog／projection、外観正規化・Parameter関数を使う。layoutとpane・求解・履歴のcallbackだけを後段へ明示し、二つ目のsession／model／viewport／IDや可変contextを作らない。

app.jsは1,774→1,766行（8行減）、非空白1,324→1,316行。二つのroot構築入力は21＋25項目から12＋7項目へ減り、不要なnormalizedSketchCopyのroot aliasを除いた。root407文／構築124文／関数80個は据置で、構築の非空白666→658行。条件付きhooks235行、一文call委譲76個98行、その他206文320行、可変参照三つ・文外5行を維持する。TEMP cad-block-workspace-placement-{proof,hierarchy,stage-audit}.cjsで元の四十六入力・遅延viewport／同期済みscope／ID receiver／Preview callbackの同値、他app／raw Block feature ASTの不変、未使用root bindingなしと早期直接捕捉なしを確認した。hooksと短い委譲を除いても983非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、実BlockDefinitionEditing／BlockEditorSession／BlockEditingQueries／BlockPlacementCommandを旧直接生成と新窓口で比較した。同じ実体と四段の生成順、構築時のregistry／viewport／採番／history無照会、操作時に後段viewportを読むsession復元、Workspaceとbound scopeの違い、実BlockLayoutとSelection／Preview／Pointerによる中心・直交回転・配置、Geometry同一性、pane復元・取消、権限／階層拒否、求解例外時の部分反映とhistoryなし、各constructor失敗時の短絡を確認した。全単体2,142件、関連単体25件が成功。構文626fileが成功。関連E2E281件が全成功（7.2m、exit 0、実行session89082）。free-instance／derived-patterns／derived-selection-copy／blocks／block-geometry-fixed／sketch-projection／sketch-permissions／phase0-characterization／drag-smoothness／geometry-drag-smoothness／sketch-move／hatching／unified-ui／reference-imagesの14suiteを実施した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-block-workspace-placement-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。今回の全E2Eは未実施で、直前develop 7e473dfの588件全成功と区別する。

全体目標はactive・未完了。開始時週枠残量60%／最終確認60%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/block-workspace-placement。再開時はGit現物・入力hash・検証receiptとusageを確認する。直前develop 7e473dfの全E2E588件成功（24.3m）は今回差分の関連検証と区別する。今回はroot構築数を減らした単位ではなく、Blockの生成・接続の所有者を揃えて入力重複を減らした単位である。次も数百行の目標を保持し、広いcallback一覧の短縮だけでなく構築・bind・起動の段階を整理できる境界を探す。

### 直前：DXF読込の操作状態判定と後段接続（2026-10-30、検証完了）

基準developは9233ee9。DocumentFileFeatureへcreateDxfForEditingを追加し、実DocumentWorkspaceのWorkspace.current／GeometryIds／active Sketch、CanvasInteractionのaccess／Lifecycle、OperationSessionsのpending／targetsを既存createDxfへ接続する。読込可否は権限、作図中、pending、拘束対象、block-placeの順に短絡し、既存のbare function呼出しと操作時のgetter評価を保つ。構築時にmodel／mode／sessionを照会せず、非同期読込の開始時と完了前の再判定には同じpredicateを渡す。返すcommand／createControlsは実APIのまま、追加のbindControlsは元の後段位置でcontrolsを生成してbindし、dispose可能な実controlsを返す。旧createDxfと個別createControlsの直接利用、共通fileSession／選択dialog／parser／挿入・復元・ID採番・履歴・saved checkpointを維持し、model／状態／listenerの別コピーや可変contextを追加しない。

app.jsは1,777→1,774行（3行減）、非空白1,327→1,324行。root409→407文、構築125→124文／667→666非空白行、その他207→206文／322→320行。関数80個、条件付きhooks235行、一文call委譲76個98行、可変参照三つ・文外5行は維持する。rootのcanImportDxfとdxfFileControlsを除き、判断と接続をfile ownerへ集約した。TEMP cad-dxf-editing-import-{proof,hierarchy,stage-audit}.cjsでguardの短絡・receiver／getter、元の九入力と遅延controls生成・bindの同値、他app／raw file featureのAST不変、未使用root bindingなしと早期直接捕捉なしを確認した。hooksと短い委譲を除いても991非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、実DXF command／parser／GeometryCreation／ID／controlsを旧直接生成と新窓口で比較した。五段の読込可否短絡と例外、構築時のguard無照会、async読込中の作図／pending／拘束対象／mode／scope変更による拒否と無採番、後段DOM取得／bind・flush・共有fileSessionによる拒否・実取込・一履歴・disposeを確認した。全単体2,139件、関連単体37件が成功。構文626fileが成功。全E2E588件が全成功（24.3m、exit 0、実行session24201）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを実行process内で記録した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-dxf-editing-import-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。

全体目標はactive・未完了。開始時週枠残量61%／最終確認60%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/dxf-editing-import。 次候補の具体監査では、BlockEditingFeature.createの定義／session／query生成と、後段BlockPlacementCommandが同じDocumentWorkspace・read services・CanvasInteraction／OperationSessions・Presentationを共有できることを確認した。既存raw createを保持するcreateForWorkspaceと後段placement窓口を検討する。viewportは後段生成のためreadViewportを遅延のまま維持し、現在の構築順・pane復元・採番・取消の境界を比較してから着手する。再開時はGit現物・入力hash・検証receiptとusageを確認する。保存読込・UI側に残る判断と操作の所有者を引き続き確認し、構築数・接続責務の削減も進める。Hatchのcontent／layerを包むだけの分割や、生成位置が離れた作図ツールを一括生成する変更は採用していない。行数を目的に巨大な組立てmoduleや状態contextを作らず、200〜500行の目標は保持する。

### 直前：確定済みInstance編集と変換の組立て（2026-10-30、検証完了）

基準developはc73ccae。DerivedInstanceFeature.createForEditingの後段command APIへcreateEditingWithTransformsを追加し、従来のcreateEditingとInstanceTransformCommand.createを同じ後段位置で順に生成する。共通のWorkspace.current、元のcheckpoint.captureValues／restoreValues、dragSources.sourceObjects、Parameter stabilization、GeometryReadServicesのInstance／Block参照、翻訳・通知・履歴を同じ実体から接続する。後段は十三入力で、明示したserialize／snap／rebind、Solver／scope query／solve state、Block layout／求解と更新通知を受け、返すediting／changeProperty／transformも実APIのまま凍結して公開する。Block回転を含む既存InstanceTransformCommandの責務・仕様は変更しない。raw createEditingと旧factoryを維持し、第二モデル／checkpoint／Solver／sessionやsetterは作らない。Instance編集生成の失敗時は変換commandを生成せず、操作時の拒否・復元・例外とpending draftの識別は各既存commandに残す。

app.jsは1,786→1,777行（9行減）、非空白1,336→1,327行。root410→409文、構築126→125文／676→667非空白行。関数80個、条件付きhooks235行、一文call委譲76個98行、その他207文322行、可変参照三つ・文外5行は維持する。不要になったblockInstanceEnabledSketchSet／sketchSolveVariables／sketchSolveLinesのroot aliasを除去した。TEMP cad-instance-editing-transform-{proof,hierarchy,stage-audit}.cjsで旧編集十一入力と変換二十七入力の同値、他app／既存feature ASTの不変、未使用root bindingなしと後段変数の早期直接捕捉なしを確認した。hooksと短い委譲を除いても994非空白行あり、200〜500行目標は未達。

実Instance編集・変換commandを旧直接生成と新窓口で比較する境界単体三件を追加した。生成順と同じcheckpoint／scope／source query／stabilization、生成時のmodel／ID／mode無照会、pending変更のhistoryなし、Block表示中心を保つ直交回転、固定時拒否と解除、live Workspace外の対象拒否、求解失敗時の復元・再求解、runtime例外の部分反映、編集／変換生成失敗の短絡を確認した。全単体2,136件と関連単体38件が成功。構文626file、関連E2E277件も全成功（6.9m、exit 0、実行session85464）。free-instance／derived-patterns／derived-selection-copy／blocks／block-geometry-fixed／sketch-projection／sketch-permissions／phase0-characterization／drag-smoothness／geometry-drag-smoothness／sketch-move／hatching／unified-uiの13suiteを実施した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-instance-editing-transform-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。今回の全E2Eは未実施で、develop 2e7d9caの588件全成功と区別する。

全体目標はactive・未完了。開始時週枠残量61%／最終確認61%で停止条件未到達。mainは最終反映時まで5800850に保持する。この単位の統合先はdevelop、作業branchはcodex/instance-editing-transform。再開時はGit現物・入力hash・検証receiptとusageを確認する。次の候補は作図ツール／描画／UIの構築とbind段階をownerごとに再監査して選ぶ。作図ツール群は生成位置が分散し間にcheckpoint／求解等の初期化があるため、単純に一括生成しない。rootの引数短縮だけで数百行に達するとは見積もらず、初期化順を守りながら構築数と接続責務も削減する。

### 直前：派生Instanceの照会と編集コマンドの段階的な組立て（2026-10-30、検証完了）

基準developは2e7d9ca。既存DerivedInstanceFeatureへcreateForEditingを追加し、実DocumentWorkspace／GeometryReadServices／ConstraintReferences／CanvasInteraction／EditingScopeBinding／Presentationを共有する。前段でDragSourceQueryとSourceSelectionを従来順に一度ずつ生成し、後段のcreateCommandsで配置commandと参照元編集commandを従来位置・順序で生成する。前段六ownerと後段十入力に限定し、dragSources／sourceSelection／command／sources／createEditingは実APIを保持する。単独createと各raw APIも維持する。Selection読取りは同期済みeditingScope.current、配置・参照元commandはworkspace.currentを使い分け、IDのpeek／allocateのreceiver、零引数sourceSelection.read、後段commitDraftの遅延参照を保つ。確定済みInstance編集の生成・接続は従来のさらに後段に残し、構築中のmodel／mode／ID照会、第二Selection／session／モデル、可変contextやsetterを追加しない。

app.jsは1,801→1,786行（15行減）、非空白1,351→1,336行。root412→410文、構築128→126文／689→676非空白行、関数81→80個。一文call委譲77→76個／99→98行、その他206→207文／323→322行、条件付きhooks235行・可変参照三つ・文外5行は維持した。hooksと短い委譲を除いても1,003非空白行あり、200〜500行目標は未達。TEMP cad-derived-instance-stages-{proof,hierarchy}.cjsで四段の旧入力、scopeの使い分け・ID receiverと遅延commit、他app／raw featureのAST不変、未使用root bindingなしを確認した。

境界単体三件を追加し、実Query／Selection／配置・参照元commandを旧直接生成と新二段生成で比較した。四部品の生成順と同一実体、生成時のmodel／mode／ID無照会、mirror／patternのpreviewと採番なし、同期済みscopeだけのHatch選択とactive Sketch絞込み、Geometryの同一性と逆変換drag・例外、既存Instanceの求解失敗復元、pending draftの変更・取消、参照元command生成失敗の短絡を確認した。構文626file、全単体2,133件、関連単体33件が成功。関連E2E277件が全成功（6.9m、exit 0、実行session36075）。free-instance／derived-patterns／derived-selection-copy／blocks／block-geometry-fixed／sketch-projection／sketch-permissions／phase0-characterization／drag-smoothness／geometry-drag-smoothness／sketch-move／hatching／unified-uiの13suiteを実施した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を照合した。TEMP cad-derived-instance-stages-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonに証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更していない。今回の全E2Eは未実施で、直前develop 2e7d9caの588件全成功と区別する。

全体目標はactive・未完了。開始時週枠残量61%／最終確認61%を確認し、停止条件には未到達。mainは最後の検証・反映時まで5800850に保持する。この検証済み差分の統合先はdevelop（作業branch codex/derived-instance-stages）で、Commit／Pushと通常merge／Push、検証済みblobとの一致確認を一単位として扱う。再開時はGit現物・入力hash・検証receiptと最新usageを確認する。次はrootの構築／接続／bind段階を既存ownerごとに再監査し、callback引数を短縮するだけでなく構築数と起動責務を減らせる境界を選ぶ。遅延参照を早期評価せず、数百行の達成を装わない。

### 直前：Canvasと寸法表示・入力Workspaceの組立て（2026-10-30、検証完了）

基準developは123313b。CanvasDisplayの既存viewport ownerへcreateEditingWorkspaceを追加し、従来のWorkspace（Surface／Export／Layout／drag pointer）、DimensionDisplay.createForScene、DimensionInput.createForDocumentを一度ずつ同じ順で生成する。描画context・viewport・Document・座標変換・外観／Sketch query・翻訳／表示更新を同じownerから共有する。dimensionSceneは線の読取り・最小長・色／描画観測・外観／Sketch、dimensionInputはhighlight／frame scheduling・Pending・式評価／取消／確定callbackに限定した二群で渡す。返すdimensionsのdisplay／labels／input feature／elementは実体であり、Workspaceの既存scene／render／PNG／input factoryも同じ関数を保持する。単独createWorkspaceとDimensionDisplay／DimensionInputのAPIは維持し、入力bindとSurface.startは従来の後段のまま、操作state／model／viewport・描画cacheの複製やsetterは作らない。

app.jsは1,805→1,801行（4行減）、非空白1,355→1,351行。root414→412文、構築130→128文／693→689非空白行へ減った。関数81個／hooks235行／可変参照三つ、一文call関数77個99行、その他206文323行（文外5行）。TEMP cad-canvas-dimension-workspace-{proof,hierarchy}.cjsで各子の旧接続、同じviewport／context・遅延command callback、旧生成間で越えるのはplain API／定数のdestructureだけであること、他app／raw CanvasDisplayのAST不変、未使用root bindingなしを確認した。hooksと短い委譲を除いても1,017非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、元の三段の直接生成と新窓口で実Surface／Export／Layout／DimensionDisplay／InputControllerを比較した。六部品の生成順・同じcontext／viewportと実体、同じDocumentの入力nodeを一度だけ取得、構築時のmodel／倍率無照会とobserver／input無起動、後段bindとSurface.start、遅延focusが現在Pending／倍率／外観を読み、viewport移動がinput位置へ反映されること、現在bufferの編集・距離／Offset確定／取消、入力なしの無動作とDisplay／DOM lookup失敗の順序を確認した。関連単体49件／全単体2,130件が成功。構文626fileが成功。全E2E588件が全成功（21.9m、exit 0、実行session91808）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを保存した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-canvas-dimension-workspace-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。

全体目標active。開始時週枠残量63%／最終確認62%で停止条件未到達。mainは停止／releaseの最後に反映する。今回の全E2Eで直近のDocument編集scope・拘束操作と現在のCanvas Workspaceをまとめて検証した。次も同じ機能の部品生成と接続、残るcallbackとinit phaseを実ownerから整理し、巨大contextや単純なfile移動で行数を達成したことにしない。



### 最新：拘束操作の表示と入力準備の組立て（2026-10-30、検証完了）

基準developはddf292b。ConstraintEditingへcreateWithControlsを追加し、従来のcreateWithFeedback→createCommandInput→createControlsを一度ずつ呼ぶ。実際の生成順はfeedback→selection query→target command→dimension placement→retarget hover→control Viewである。retargetingのHover／canvas座標／reference targetとcontrol用DOM・翻訳を限定した二群で受け、constraintButtonsとhasSelectionは同じ既存入力／Selectionから共有する。返すinput／controlsと既存query／targets／dimensions／factoryは元の実体で、操作stateを複製しない。raw create／createWithFeedbackと各段のAPIは保持する。前後で越えるのはhoistされる関数宣言だけで、後段のcontrol binding・dimension input／drag生成とCanvas入力bindの時機は変更しない。

app.jsは1,808→1,805行（3行減）、非空白1,358→1,355行。root416→414文、構築132→130文／695→693非空白行へ減った。関数81個／hooks235行／可変参照三つ、一文call関数77個99行、その他206文323行（文外5行）。createConstraintControls／createConstraintCommandInput／hasSelectionの不要root aliasを除いた。TEMP cad-constraint-controls-assembly-{proof,hierarchy}.cjsで各段の旧接続、同じButtons／Selection.hasSelection、生成順・関数宣言だけを越える段階と後段変数の早期参照なし、raw module内this依存なし、他app／raw ConstraintEditingのAST不変、未使用root bindingなしを確認した。hooksと短い委譲を除いても1,021非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、元の三段の直接生成と新窓口で同じ実command／Input／Viewを比較した。六部品の一回生成順と実体、構築中のstate無照会・未bindボタンの無動作、後段bind／dispose／再bind、同じTarget／Pending／Selection／Hover、live operandsとlanguage、retarget previewでpendingと元operandを変えないこと、hit例外でHoverを保持・View query例外でDOMとpendingを保持する範囲、annotation anchorで距離取消しを省略する条件、Input／View生成例外で後続／bindを行わないことを確認した。関連単体44件／全単体2,127件が成功。構文626fileが成功。関連11suite（unified-ui／unified-annotations／blocks／sketch-projection／sketch-permissions／phase0-characterization／dimension-prefix／multiple-dimensions／slot-dimension／drag-smoothness／geometry-drag-smoothness）のE2E232件が全成功（5.4m、exit 0、実行session97487）。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-constraint-controls-assembly-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行であり、直近ca5ffd3での全588件成功とは区別する。

全体目標active。開始時週枠残量64%／最終確認63%で停止条件未到達。mainは停止／releaseの最後に反映する。次も同じ機能に属する複数部品の構築・接続・bind／startの段階境界を実ownerから確認する。今回も多数の個別callbackは残っており、この単位で数百行目標を達成したことにしない。



### 最新：Documentの編集scopeとモデル操作の組立て（2026-10-30、検証完了）

基準developはca5ffd3。既存DocumentWorkspace.createReadContextへcreateEditingScopeを追加し、同じWorkspace／read servicesに対するEditingScopeBinding・寸法のmodel queries・ConstraintCommitCommand.createInsertionの三部品を一度ずつ生成する。生成順はbinding→同じSolverの読取り→model queries→insertionで、先行するread context生成と後段UI／commandのinit phaseは維持する。公開するbinding／solver／dimensionQueries／insertionは実体そのもので、追加のmodel・scope／Solver・採番stateやsetterは作らない。モデル照会と拘束pushはbinding.currentを読み、active Sketch・fallback先と寸法Parameterの採番namespaceは元のworkspace.currentを使う。Workspaceだけが先に切り替わった場面でも両者を同一化しない。close／move reset callbackはappで遅延参照を保持し、raw createScopeBinding／DimensionQueries／InsertionのAPI・実装、cache失効と活性化失敗・push後のParameter失敗境界は変更しない。

app.jsは1,814→1,808行（6行減）、非空白1,364→1,358行。root417→416文、構築134→132文／702→695非空白行へ減り、単一factoryへの引数整理に加えて同じ編集モデルに属する複数部品の生成を移管した。関数81個／hooks235行／可変参照三つ、一文call関数77個99行、その他206文324行（文外5行）。ensureDimensionParameter／isDrawableSketch／firstDrawableSketchIdの不要root aliasを除いた。TEMP cad-document-editing-scope-{proof,hierarchy}.cjsで各子の旧接続・生成順、異なるscope／Parameter namespace、他app／raw WorkspaceのAST不変、未使用root bindingなしを確認した。hooksと短い委譲を除いても1,024非空白行あり、200〜500行目標は未達。

境界単体三件を追加し、元の三部品の直接生成と新窓口で比較した。生成順と一回生成、実binding／Solver・Sketch／Parameter関数identity、model queries生成例外で後続を生成しないこと、同じSolverのscope切替、Workspaceとbindingの不一致時の拘束挿入先・Sketch所属とd1／d7採番先、失敗した活性化による旧scope保持、Parameter採番例外で挿入・所属だけが残る範囲を確認した。関連単体48件／全単体2,124件が成功。構文626fileが成功。関連13suite（unified-annotations／unified-ui／blocks／block-geometry-fixed／sketch-projection／sketch-permissions／sketch-edit／sketch-move／sketch-tree-delete／sketch-tree-visibility／phase0-characterization／derived-selection-copy／parameter-dialog-controller）のE2E272件が全成功（3.9m、exit 0、実行session33927）。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-document-editing-scope-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行。基準ca5ffd3での全588件成功と、今回の分離後の関連検証は区別する。

全体目標active。開始時週枠残量64%／最終確認64%で停止条件未到達。mainは停止／releaseの最後に反映する。次も同じ機能に属する複数部品の構築・接続・bind／startの段階を実ownerへまとめる候補を確認する。拘束編集50項目・Canvasメニュー47項目等の監査結果も保持するが、単なる引数短縮だけで数百行を達成したことにしない。



### 最新：Sketch Treeの共有ownerからの生成（2026-10-30、検証完了）

基準developは08062cd。SketchEditingFeature.createForInteractionが既に保持するread services／CanvasInteraction／Presentationから、後段Treeを生成するcreateTreeForEditingを提供する。既存editingのcommand／move／deletion／raw Tree factoryの関数実体はそのまま新しい凍結公開APIへ載せ、追加の操作state・scope／Selectionの別コピーは作らない。appの26項目を16項目に整理し、objectOptionsもconstraintFeedback／PointUsageを同じownerから共有するため12→10項目へ減らした。Treeの表示viewScopeは同期済みbinding、一覧・選択のcurrentScopeはdimension scope、commandは元のWorkspace scopeを維持する。getScopeKeyは現在BlockEditorを元の回数で読んでdocument／block:idを返す。Selection／Hover・scope query・固定操作、参照／重複／求解状態、GeometrySelection／Sketch UI更新は同じownerへ接続し、raw createTree・TreeController／Objects／Viewの実装とメニューstartの元の段階を維持する。

app.jsは1,821→1,814行（7行減）、非空白1,371→1,364行。root417文／関数81個／hooks235行／可変参照三つを維持する。構築134文702非空白行、一文call関数77個99行、その他205文323行（文外5行）。updateSketchUI／toggleBlockInstanceSelection／referenceConstraintErrorCountForSketch／constraintDuplicateCountForSketchの不要root aliasを除いた。TEMP cad-sketch-tree-composition-{proof,hierarchy}.cjsで旧26子port・objectOptionsの一致、同じTree生成段階と直接依存の初期化順、他app／raw FeatureのAST不変、未使用root bindingなしを確認した。hooksと短い委譲を除いても1,030非空白行あり、200〜500行目標は未達。

待機中にrootの全create呼出しを再走査し、groupの先頭だけでなく全callを入力項目数で並べ直した。ConstraintEditing.createWithFeedbackは50項目、createCanvasContextInteractionは47項目、DimensionValueCommand.createWithEditingSupportは37項目、GeometryDragFeature.createForEditingは34項目が残る。TEMP cad-sketch-tree-composition-root-audit.cjs／root-constructors.jsonへ保存した。次は拘束編集／Canvasメニュー等を共有owner・init phase・操作callbackの意味から検討し、単なる項目数順や別の巨大contextへの移動で境界を決めない。

構築文134個とroot417文は今回も減っていない。入力項目の短縮だけで200〜500行へ到達するとは見積もらない。次の再監査では、同じ機能に属する複数部品の生成・接続・bind／startを実ownerへまとめる段階境界を優先して探し、初期化循環・遅延参照・reset／取消の責務を明示してrootの構築自体を減らす。

境界単体三件を追加し、旧raw Treeと新窓口から同じ実TreeController／View／Objectsを生成して比較した。構築時のscope／表示キー／menu無起動、共有Selection／Hover・親command／move／deletion・表示関数のidentity、異なる三scopeと置換後の一覧／label、Block表示キーの現在値・読取回数・例外、hover置換とBlock選択、visibility／lock・削除拒否・移動確定のGeometry identityと一件historyを確認した。関連単体50件／全単体2,121件が成功。構文626fileが成功。全E2E588件が全成功（22.2m、exit 0、実行session70462）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを保存した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-sketch-tree-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。

全体目標active。開始時週枠残量65%／最終確認64%で停止条件未到達。mainは停止／releaseの最後に反映する。今回の全E2Eで、前回の注記・Blockコマンド分離を含む現在の構成をまとめて検証した。次も通常機能の構築・接続とinit phaseを現物から再監査する。小さい行数差を過大評価せず、巨大contextや単純な大量ファイル分割で数百行を達成したことにしない。



### 最新：Blockコマンドの編集環境からの生成（2026-10-30、検証完了）

基準developは336e4f1。BlockEditingFeatureの既存実体へcreateCommandsForEditingを追加し、CanvasInteractionのSelection／access／Lifecycle、DrawingFit、Presentation、参照状態、SketchSolving／SketchContext、ChoiceDialog、ConstraintReferencesとSolveResultStateから作成／完了commandの32項目を接続する。app側は20項目のowner・操作依存を渡す。同じBlockEditorSession／draft編集／catalog／queriesを使い、別model・Selection・求解stateや巨大contextは作らない。後段BlockViewはreadViewで操作時に読む。作成guardはisGeometryMode→canCreateInActiveSketch→guardSelectionEdit(structure)の短絡順を維持し、View・ChoiceDialog・window.promptのreceiver、現在のreferenceState.errorCount、元のWorkspace.currentと採番・history・viewport復元を維持する。旧createCommandsとcreateViewのAPI・生成時機、raw Definition／Completion commandは変更しない。

app.jsは1,828→1,821行（7行減）、非空白1,378→1,371行。root417文／関数81個／hooks235行／可変参照三つを維持し、構築134文708非空白行、一文call関数77個99行、その他205文324行（文外5行）。setSketchSolveOk／setSketchSolveError／resetEmptyViewport／solveReferenceDependentSketchesの不要root aliasを除いた。TEMP cad-block-command-composition-{proof,hierarchy}.cjsで旧32子portの一致、BlockViewの遅延参照と直接依存の初期化順、他app／raw FeatureのAST不変、未使用root bindingなしを確認する。hooksと短い委譲を除いても1,037非空白行あり、200〜500行目標は未達。

境界単体四件を追加し、旧構成と実commandを比較する。生成時のView／reference無照会、三つの作成guardの短絡、同じSelection／Lifecycleと後段Viewのreceiver、open／cancelのhost／viewport復元とrename prompt、現在参照エラーでの拒否、solver例外でsession／scope／registry／historyを維持する範囲、確認dialogの一件pending・古いsessionの無効化・再開後のrotationLockedと作成Selectionを確認した。関連単体45件が成功。全単体2,118件／構文626fileが成功。関連12suite（unified-ui／blocks／block-geometry-fixed／sketch-projection／sketch-permissions／sketch-edit／sketch-move／sketch-tree-delete／sketch-tree-visibility／phase0-characterization／derived-selection-copy／parameter-dialog-controller）のE2E253件が全成功（3.6m、exit 0、実行session82765）。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-block-command-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行。直近の全体検証cbc5c2cでの588件成功と、今回／前回の分離後の関連検証は区別する。

全体目標active。開始時週枠残量65%／最終確認65%で停止条件未到達。mainは停止／releaseの最後に反映する。次はSketch Tree等の通常機能の広い接続とinit phaseを実ownerから再確認し、直近二単位以後の全体E2Eも次の区切りで実施する。少ない行数差を過大評価せず、操作stateや同じ機能の巨大な別コピーを増やさない。



### 最新：注記機能の編集環境からの生成（2026-10-30、検証完了）

基準developはcbc5c2c。既存AnnotationFeatureにcreateForEditingを追加し、実DocumentWorkspace／editing scope・read services・CanvasInteraction・OperationSessions・Anchor query・DimensionPlacement・Presentation／Appearance編集からraw createへ限定APIを接続する。appの48項目を22項目のowner・操作依存へ整理した。Anchor queryは従来の位置で一度だけ生成した実体をannotationTargetsとして保持し、既存hit／anchor参照と共有する。modelのWorkspace.currentとreadEditingScopeの同期済みbinding.currentを区別し、同じSelection・Hover・Target／Pending・Pointerを使う。後段のAppearance編集はreadAppearanceで適用時まで取得を遅らせる。style適用は呼出時のviewport.scaleとeffectiveを元のoptionsでAppearance編集へ渡し、注記IDは同じDocumentIds.allocateへ依頼する。後段AnnotationDragのresizeEnabledとConstraintTargetCommand取消callbackはappの遅延参照のまま残す。raw create／createAnchorQuery、描画・Anchor／Command／editor／dragの順序、Parameterコピー・取消・guardの差は変更せず、新file・state／setter・modelの別コピーを増やさない。

app.jsは1,831→1,828行（3行減）、非空白1,381→1,378行、root416→417文／関数81個／hooks235行／可変参照三つ。root一文増は同じAnchor query返却objectの保持とaliasの分離で、新しい操作stateではない。構築134文715非空白行、一文call関数77個99行、その他205文324行（文外5行）。移管で不要になったannotationLeaderTargetFromHit aliasをrootから除いた。TEMP cad-annotation-editing-composition-{proof,hierarchy}.cjsで全48子portの旧接続一致、Anchor queryの一回生成・元の段階と共有、その他app／raw FeatureのAST不変、未使用root bindingとfactory未定義globalなしを確認した。hooksと短い委譲を除いても1,044非空白行が残り、数百行目標は未達。

境界単体四件を追加した。同じdisplay／anchor／dimension／command実体、生成時のscope／倍率・ID／late drag無照会と既存生成順、Workspace editor lookupとbound anchor／drag／dimension viewの参照差を旧構成と比較した。styleの現在倍率・fresh options・effectiveの有無・method receiver、ID allocator receiverと元の例外、後段dragの遅延参照、Parameterの浅いコピーとensure後のscope再取得、異なる取消／prepare順を維持した。初回E2Eで後段Appearance編集の早期参照による起動ReferenceErrorを検出したため、その実行を終了し、遅延readerへ修正した。単体もAppearance生成前のFeature構築を再現するよう補強し、ASTの接続一致だけでは初期化時点の変更を検出できなかった点を踏まえ、直接依存の宣言順も検査する。初回失敗のlog・receipt／source hashはTEMP cad-annotation-editing-composition-initial-*へ保存した。修正後、関連単体48件／全単体2,114件／構文626fileが成功。関連13suite（unified-ui／unified-annotations／annotation-anchors／annotation-display-size／leader-appearance／free-text-input-drag／blocks／sketch-projection／sketch-permissions／phase0-characterization／derived-selection-copy／parameter-dialog-controller／reference-images）のE2E309件が全成功（4.9m、exit 0、実行session89513）。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-annotation-editing-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行であり、基準cbc5c2cの全588件成功とは区別する。

全体目標active、開始時週枠残量66%／最終確認65%で停止条件未到達。mainは停止／releaseの最後に反映する。次も通常機能の広い接続を実ownerとinit phaseから整理する。少ない行数差を過大評価せず、別scope・遅延参照・共有queryの意味を維持し、巨大なapp contextへ移すだけの分割は採用しない。



### 最新：拘束テスト支援の段階的な生成接続（2026-10-30、検証完了）

基準developはc9ae976。既存ConstraintTestDriverにcreateBrowserFactoriesを追加し、実Workspace／Sketch・Geometry・read services・solve scope／solving・analysis／solver・参照状態・operand値・Selection／Target session・寸法配置／checkpoint・Presentation等から子portを接続する。共通29項目から7creatorの85個の子portを組み立て、各生成呼出しは元のapp内の位置に残す。解析更新は元のoptions={}の既定値と一引数のanalysis.refresh(options)呼出しを窓口内で接続し、毎回の新しい既定objectとactor receiverを保つ。readSummaryとsolver分析も元のreceiver・引数数を保つ。modelはWorkspace.currentを操作時に読み、同期済みediting scopeや生成時modelへ置き換えない。全creatorと生のcreateModelSupport等の旧APIを維持し、観測・fixture実行・強制Solver結果注入の実装は既存raw helperに残す。新file・状態・scope／Selection／Solverの別コピーを増やさない。

app.jsは1,842→1,831行（11行減）、非空白1,392→1,381行、root416文／関数81個／可変参照三つ。test hooksは244→235行、外側bindingは262→256個（局所関数34、ObjectPattern alias 189、CallExpression初期化binding 28、その他5）。構築134文719非空白行、一文call関数77個99行、その他204文323行（文外5行）。移管で不要になったDistanceConstraint／PointOnLineConstraint／readSketchMembership／blockInstanceByIdの四aliasをrootから除去した。TEMP cad-constraint-test-factories-{proof,hierarchy,hook-audit}.cjsで全子port、refresh callbackの既定値・引数／receiver、元の呼出位置・順序、他appとraw helperのAST不変、未使用root bindingとfactory未定義globalなしを確認した。hooksと短い委譲を除いても1,047非空白行が残り、数百行目標は未達。

通常起動の構築は依然134文719非空白行ある。TEMP cad-constraint-test-factories-root-audit.cjs／root-constructors.jsonで再確認し、AnnotationFeature.createの48項目、blockEditingFeature.createCommandsの32項目、sketchEditing.createTreeの26項目など、通常機能側にも広い接続が残ると分かった。test生成だけを縮め続けず、次はこれらの実owner・循環参照・late callbackを調べ、まとまった通常機能の組立てへ重点を戻す。単に巨大な初期化fileや汎用contextへ移す構成は採用しない。

境界単体五件を追加した。実CanvasSelection／ConstraintTargetSessionと既存raw helperで、窓口・全creator生成時の無照会と独立した段階、同じmodel support内のreadStatuses／公開fn同一性、切替後scope・projection Objectとmembership、解析のfreshな既定object・solver method receiverを確認した。入力／intentのlive Geometry参照と実Target operands、欠損参照と解析／intent例外、参照依存fixtureの同じGeometry graph、reset後のscope・capture／solve／表示順も旧接続と比較した。強制commitは窓口生成後に置き換えた最新solveSubsetを、正常時もcommit例外時もDOM観測前に復元し、例外を変更しない。関連単体24件／全単体2,110件／構文626fileが成功。全E2E588件が全成功（21.8m、exit 0、実行session56975）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを保存した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-constraint-test-factories-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。

全体目標active、開始時週枠残量67%／最終確認66%で停止条件未到達。mainは停止／releaseの最後に反映する。次も役割別TestDriverと実機能ownerから生成接続を整理し、通常の構築・test支援の生成・fixture実行・公開schemaとinit phaseを区別する。



### 最新：Propertiesテスト支援の段階的な生成接続（2026-10-30、検証完了）

基準developはc35fa1c。既存PropertiesTestDriverにcreateBrowserFactoriesを追加し、実Workspace／Sketch、GeometryCreation、read services、CanvasInteraction、selection highlight、Presentation、GeometryDisplay、DimensionPlacementとviewportから子へ必要なAPIを接続する。共通26項目から11creatorの95個の子portを組み立てる。返すのは生成用関数だけで、各支援の生成は元のapp内の位置で呼び、他TestDriverとの順序を変えない。生のcreateAppearanceObservation等11入口も保持し、同じ実Selection／Hover・Workspace scopeと関数／actorを使う。生成窓口の構築やcreator呼出時にmodel・DOM・theme・履歴を照会せず、観測・fixture・編集操作は既存raw helperに残す。Default Appearanceの色照会とTheme、modelTypesによるFixed型の既定値は元の照会時点を維持する。新file・状態・model／sessionの別コピーやsetterを増やさない。

app.jsは1,852→1,842行（10行減）、非空白1,402→1,392行、root416文／関数81個／可変参照三つ。test hooksは253→244行、外側bindingは275→262個（局所関数34、ObjectPattern alias 198、CallExpression初期化binding 25、その他5）。構築134文719非空白行、一文call関数77個99行、その他204文325行（文外5行）。移管で不要になったroot alias十一個を除去した。TEMP cad-properties-test-factories-{proof,hierarchy,hook-audit}.cjsで11creatorの全子portと元の呼出位置・順序、その他appとraw PropertiesTestDriverのAST不変、未使用root bindingとfactoryの未定義globalなしを確認した。hooksと短い委譲を除いても1,049非空白行が残り、数百行目標は未達。

境界単体四件を追加した。実CanvasSelection／CanvasHoverと既存raw helperを用い、窓口生成・全creator呼出時の無照会、独立した生成段階と同じowner、切替後のWorkspace／Selection／hover／appearance／theme／DOM／履歴のlive観測、fixtureによるreset後のmodelと実選択Objectを旧接続と比較した。複数Properties／Fixed／Sidebar inspection／strokeのGeometry生成・選択・履歴・画面更新順と、Block appearanceの正規化・cache無効化→Properties→draw→履歴、各失敗時の途中反映範囲・外部actor receiverも維持する。関連単体30件／全単体2,105件／構文626fileが成功。関連7suite（unified-ui／blocks／sketch-projection／sketch-tree-visibility／sketch-tree-delete／view-visibility／phase0-characterization）のE2E216件が全成功（3.1m、exit 0、実行session7428）。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-properties-test-factories-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存E2Eの期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行であり、基準c35fa1cの全588件成功とは区別する。

全体目標active、開始時週枠残量68%／最終確認67%で停止条件未到達。mainは停止／releaseの最後に反映する。次も役割別TestDriverと通常機能の実ownerから生成接続を整理する。単にhook全体を別fileへ渡さず、生成・観測・fixture実行・公開schemaとinit phaseの違いを保持する。



### 最新：ブラウザテスト公開契約の分離（2026-10-30、検証完了）

基準developはb02cda6。src/testing/browser_test_api.jsのBrowserTestApi.createへ、window.__jot2dTestの公開名割当てとspreadの結合順を移した。既に準備されたTestDriver支援・診断API・履歴関数54個だけを14の用途別入力で受け、Document／モデル／Solver／session・DOMを渡さない。公開contractの追加・改名・上書き規則を通常appの組立てから独立して検証できる。返却値は従来どおり書換え可能な通常objectで、公開関数は元の参照・呼出時receiverを保ち、bindやwrapperで置き換えない。getter／spreadの評価順とlast-write優先、propertyの挿入順・通常data descriptorも維持する。構築途中の読取り例外では以前のwindow.__jot2dTestを保持する。module定義読込だけではAPI・fixtureを生成せず、test指定のguardとDocumentEditingReset生成後のinstall phaseはappのまま。indexの既存classic-script／cache回避queryと他script順は維持し、構文・単体の明示listへ新module／testを登録した。

app.jsは1,918→1,852行（66行減）、非空白1,468→1,402行、root416文／関数81個／可変参照三つ。test hooksは319→253行。構築134文719非空白行、一文call関数77個99行、その他204文326行（文外5行）は不変。TEMP cad-browser-test-api-boundary-{proof,hierarchy,hook-audit}.cjsで85個のproperty定義／spreadの旧公開objectとのAST一致、他app・test guard／install phaseの不変、src追加以外のscript順・HTMLと明示test登録以外のtool不変、root未使用bindingなしを確認した。

今回の54個は新しい可変app contextでなく、構築済みテスト支援の能力参照である。appはどの支援を接続するか、BrowserTestApiは何の名前・順序で公開するかを所有する。ただしtest支援の生成依存は減らしておらず、root外側275 binding（局所関数34、ObjectPattern alias 213、CallExpression初期化binding 23、その他5）は不変。hooksと短い委譲を除いても1,050非空白行が残る。行数差66を275依存の解消や数百行目標の達成と扱わない。

公開境界の単体三件を追加した。DOM／locationへ触れないmodule初期化、fixture操作を呼ばない構築、代表する公開名の関数同一性・live結果／receiver、通常objectの書換え可能性、spread getterと衝突時の上書き・挿入順、先頭／途中／末尾の読取り例外時の未公開と同じ例外を確認した。関連単体25件／全単体2,101件／構文626fileが成功。初回全E2E（session49667）は587件成功／1件失敗。新moduleのpathをfile URL読込一覧のexpectedPathsへ登録し忘れており、読込数335期待／336実測で失敗した。tests/e2e/unified-ui.spec.jsの期待一覧へpathを一つ追加し、件数・全path・起動queryの厳密確認は維持した。製品入力は初回と不変で、差は同E2Eの登録一行のみと照合した。該当ケースの単独再検証1件が成功（2.7秒、TEMP cad-browser-test-api-boundary-targeted-*）。初回のlog／receipt／last-run／入力hashをTEMP cad-browser-test-api-boundary-initial-*へ保存した。

全E2E588件が全成功（21.9m、exit 0、再実行session62136）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを保存した。405製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。新moduleと登録変更を含む最終12fileはcanonical blobで検証対象とmerge後の一致を照合する。TEMP cad-browser-test-api-boundary-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。読込module一覧の登録以外は既存E2Eの期待値・性能上限／timeout・workerを変更しない。

全体目標active、開始時週枠残量69%／最終確認68%で停止条件未到達。mainは停止／releaseの最後に反映する。次はTestDriverの生成依存を既存の役割別ownerと実APIから整理する。54支援や275bindingを一つの汎用contextで包まず、通常機能の構築・test能力の生成・公開schemaの責務とphaseを区別する。

新scriptを追加するときはindexのsources、tools/check-syntax.js、必要なunit実行list、unified-uiのfile URL expectedPathsを確認する。expectedPathsの厳密な件数・全path・起動query確認は維持し、indexから自動生成して独立した確認を省略しない。



### 最新：削除の編集環境からの組立て（2026-10-30、検証完了）

基準developはcce412f。既存DeletionFeatureにcreateForEditingを追加し、DocumentWorkspaceのWorkspace／Sketch、Geometry read services、CanvasInteractionの実Selection／access／scope／hover／PointUsage、OperationSessions、GeometryCreation、SketchSolvingとPresentationから既存三ownerへ限定APIを接続する。appの個別47項目を22項目のowner・操作依存へ整理し、既存createと同じremove／removeSelection／rejectReferencesを元の生成位置で返す。削除はWorkspace.currentを読む設計を維持し、Clipboardのediting scopeへ置き換えない。Geometry／Dimension／Annotation dragは後段生成なので、三reset callbackをappで遅延のまま渡す。analysis.stableも操作時に読み、生成時にscope・状態・drag・DOMを照会しない。Geometry／Selection削除のraw command・計画／適用・拒否通知・求解・履歴は変更せず、新file・可変context・状態の複製を増やさない。

app.jsは1,922→1,918行（4行減）、非空白1,472→1,468行、root416文／関数81個／hooks319行／可変参照三つ。構築134文719非空白行、一文call関数77個99行、その他204文326行（文外5行）。移管で不要になった三aliasをrootから除き、TEMP cad-deletion-editing-composition-{proof,hierarchy}.cjsで47の子接続の旧構成一致、その他appとraw DeletionFeatureのAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,050非空白行が残り、数百行目標は未達。

条件付きtest hooksは319行に対してroot外側の275 bindingを参照する（局所関数34、ObjectPattern alias 213、CallExpression初期化binding 23、その他5）。TEMP cad-deletion-editing-composition-hook-audit.cjsとhook-{dependencies,alias-sources}.jsonに現物監査を保存した。275依存をまとめて新fileへ渡す抽出は採用せず、既存の役割別TestDriverへ共有ownerからの接続を集めてから公開境界を縮める。通常起動ではtest支援を生成せず、installTestHooksの実行はDocumentEditingReset生成後というphaseを維持する。

境界単体四件を追加した。実GeometryDeletion／GeometryDeletionCommand／SelectionDeletionCommand、CanvasSelection／Hover、Pending／Target／Preview／Lifecycleを用い、共有API、live Workspace scopeとanalysis、未生成dragの遅延reset・receiver、削除に限ったsession／hoverの部分解除を旧構成と比較した。求解不成立でも削除と履歴を確定する既存挙動、権限・symbol拒否、reset例外前の無変更、solve例外時の削除済み状態と未更新UI／履歴、画像除去のforget→UI→draw→履歴、先行注記を除去した後にBlock依存で拒否される途中状態も維持した。関連単体44件／全単体2,098件／構文624fileが成功。全E2E588件が全成功（22.2m、exit 0、実行session29485）。対象file／test名を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHが全て未設定であることを保存した。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。長時間の拘束回帰も全成功（fillets 3744preview／最大32.4ms、offsets 10296preview／最大47.4ms、aircraft 1872preview／最大178.3ms、coupled-lines 5304preview／最大34.9ms、horizontal-line 936preview／最大20.0ms、vertical-line 936preview／最大93.4ms、全てfailures空）。TEMP cad-deletion-editing-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更しない。

全体目標active、開始時週枠残量70%／最終確認69%で停止条件未到達。mainは停止／releaseの最後に反映する。次は残る機能組立てと初期化phase／test hooksの公開境界を実ownerから確認する。異なるscope・取消・reset・失敗復元を一律化せず、薄いwrapperや巨大なapp contextへの移動だけで行数目標を満たしたことにしない。



### 最新：Clipboardの編集環境からの組立て（2026-10-30、検証完了）

基準developは020f7db。既存ClipboardFeatureにcreateForEditingを追加し、DocumentWorkspaceの採番・Sketch・Parameter、Geometry read services、CanvasInteractionの実Selection／access／Lifecycle、GeometryCreation、Annotation rendererとPresentationから各子へ必要なAPIを接続する。appの個別45項目を23項目のowner・操作依存へ整理し、既存createと同じ七owner・同じsession／commandを元の生成位置で返す。同期済みediting scopeは呼出時のeditingScope.current、Parameter namespaceはWorkspace.currentとして区別し、viewport倍率・Block namespaceの反復照会・guard短絡とreceiverも維持する。拘束codec／装飾とGeometry Instance正規化は既存callbackの引数・既定値を保つ。新fileや全app context、状態の複製、早期model／DOM照会は増やさない。削除ownerとの統合は行わず、拒否されたCutのpayload保持と、append失敗／solve失敗で異なるmode・pasteCountの復元範囲も変更しない。

app.jsは1,926→1,922行（4行減）、非空白1,476→1,472行、root416文／関数81個／hooks319行／可変参照三つ。構築134文723非空白行、一文call関数77個99行、その他204文326行（文外5行）。Clipboard移管で不要になった六aliasをrootから除き、TEMP cad-clipboard-editing-composition-{proof,hierarchy}.cjsで45の子接続の旧構成一致、その他appとraw ClipboardFeatureのAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,054非空白行が残り、数百行目標は未達。

境界単体三件を追加した。実ClipboardSession／PasteCheckpoint／Commandを使い、構築時のmodel・namespace・permission・viewport無照会、共有API同一性とID owner receiver、現在modelとParameter namespaceの違い、拒否Cut、Block namespaceの反復取得、貼付け選択→求解、active Sketch照会例外とappend／solve失敗の限定rollbackを旧構成と比較した。関連単体69件／全単体2,094件／構文624fileが成功。関連12suite（unified-ui／blocks／derived-selection-copy／sketch-tree-visibility／reference-images／sketch-permissions／sketch-tree-delete／annotation-anchors／derived-patterns／unified-annotations／phase0-characterization／adversarial-authoring-performance）のE2E318件が全成功（5.4分、exit 0、実行session20524）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-clipboard-editing-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更しない。今回は全E2E未実行であり、fec6c9aの全588件成功とは区別する。

全体目標active、開始時週枠残量70%で停止条件未到達。mainは停止／releaseの最後に反映する。次は削除などの残る機能組立てと初期化phaseを実ownerに沿って確認する。個別portを単に別fileへ並べ替える薄いwrapperは増やさず、Workspaceとediting scope、取消・reset・復元範囲の違いを維持する。



### 最新：作図開始許可とTrim hover解除の所有（2026-10-30、検証完了）

基準developはfec6c9a。既存BasicDrawingTools.createAuthoringのcreateLifecycleが任意interactionを受け、未指定のlifecycle／canStart／clearTrimHoverを同じ実CanvasInteractionから接続する。開始許可はSelectの無条件通過、現在Sketchのcreate guard、Trim時だけのselection structure guardという元の短絡順を所有する。Trim hover解除は元の七fieldだけをnullにし、Annotation／Sketch identity等は保持する。明示されたcanStart／clearTrimHover／lifecycleは優先し、interaction未指定の旧createLifecycleも維持する。modeは同じ早期Lifecycle sessionで持ち、別stateを作らない。後段Hatchのreset callbackはappで遅延のまま渡し、bind時に操作状態・model／scope／DOMやHatchを読まない。raw DrawOperationLifecycle本体・取消／履歴／通知は変更しない。

app.jsは1,928→1,926行（2行減）、非空白1,478→1,476行、root417文／関数81個／hooks319行／可変参照三つ。root接続は9→7項目。構築134文726非空白行、一文call関数77個99行、その他205文327行（文外5行）。TEMP cad-authoring-lifecycle-policy-{proof,hierarchy}.cjsで既定値に用いる実Lifecycle・guard短絡順／receiverとTrim hover subsetの旧接続一致、明示入力優先、その他appと既存BasicDrawingToolsのAST不変、root未使用bindingなしを確認した。今回の行数減は小さいが、開始／部分解除という操作ルールをownerへ移した。hooksと短い委譲を除いても1,058非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実DrawOperationLifecycle sessionとCanvasHoverを使って旧接続と比較し、構築時の無照会、未知modeとSelectの短絡、create拒否／Trim selection拒否時の無変更、live Sketch、Trim hoverの部分解除、最新Hatch ownerの遅延resetと明示policy上書きを確認した。active Sketch取得／create guard／selection guardの各例外はmode・draft・hover・UIを更新せず同じまま伝播する。関連単体50件／全単体2,091件／構文624fileが成功。作図・権限・取消・preview等の関連14suite（unified-ui／sketch-permissions／sketch-edit／circular-authoring／hatching／centerline／spline／command-panel／derived-patterns／phase0-characterization／fixed-command／multiple-dimensions／slot-dimension／adversarial-authoring-performance）のE2E214件が全成功（3.7分、exit 0、実行session36918）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-authoring-lifecycle-policy-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更しない。今回の全E2Eは未実行であり、基準fec6c9aの全588件成功とは区別する。

全体目標active、開始時週枠残量71%／最終確認70%で停止条件未到達。mainは停止／releaseの最後に反映する。行数だけを圧縮せず、共有ownerのAPIと初期化phaseを整理し、異なる取消・hover解除の範囲を統一しない。


### 最新：Sketch切替resetと編集開始の組立て（2026-10-30、検証完了）

基準developは6bd13ab。既存SketchEditingFeature.createForInteractionが、実DocumentWorkspace／read services、CanvasInteractionと同じOperationSessions、実拘束command／値入力／通知を共有し、SketchCommand.createInteractionReset→従来createを元の順と位置で生成する。返却reset／editingは各実API。ロック変更はpending取消→拘束取消→描画終了、移動開始は拘束取消→pending取消→描画終了→hover全解除という別順序を所有し、Sketch切替resetの部分解除と統一しない。既存createのprepareMoveはcreateMoveのprepare未指定時だけ使う既定値で、明示prepareと旧createは維持する。Move commandを公開してから入力bindするroot順は不変。前段利用のためのhoisted clearInteractionForSketchChangeと後段drag／Tree／nullable move参照のcallbackは維持する。

appはcreateOperationSessionsの実frozen返却値を同じ位置で一度保持し、従来の同じAPIを直後に分解して共有する。mode／pending／Selection／pointerを複製せず、汎用contextやsetter・listenerを追加しない。構築時にmodel／scope／DOMや取消・resetを呼ばず、初期化順と例外時の途中状態を維持する。raw SketchCommand／Move／reset本体は変更しない。

app.jsは1,936→1,928行（8行減）、非空白1,486→1,478行、root417文／関数81個／hooks319行／可変参照三つ。二生成へのroot接続は合計38→23項目。構築135→134文／737→726非空白行、一文call関数77個99行、その他205文329行（文外5行）。TEMP cad-sketch-interaction-composition-{proof,hierarchy}.cjsでreset／編集と両prepareの接続・実行順の一致、実sessionsと元の生成位置／raw API返却、その他appと既存SketchEditingFeatureのAST不変（prepareMoveの任意既定値追加を除く）、root未使用bindingなしを確認。hooksと短い委譲を除いても1,060非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実SketchCommand／SketchMoveCommand／移動入力binding・Selection／Hover／Pointerで旧接続と比較し、resetの18操作と部分hover／pointer解除、ロック／移動の別取消順、moveのGeometry参照維持と履歴一件、生成時listenerなし・後段bindを確認。pending取消／拘束取消／描画終了それぞれの例外でlock／move状態変更と後続UI／履歴へ進まないこと、途中状態と例外同一性も確認した。関連単体24件／全単体2,088件／構文624fileが成功。Sketch切替を含む一連の変更を最新の全E2E588件で検証し、全成功（22.9分、exit 0、実行session83350）。constraint-drag-regressions全file9.9分を含み、Fillet3,744preview最大30.2ms、Offset10,296最大56.3ms、aircraft1,872最大273ms、coupled-lines5,304最大23.3msが失敗なし。CLIのtest対象を絞らず、CAD_REGRESSION_TARGET／CAD_GEOMETRY_VARIANT／CAD_GEOMETRY_PATHの未設定も確認した。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-sketch-interaction-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、filter-environment.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更せず、以前の全588件成功を今回の結果として流用していない。

全体目標active、開始時週枠残量72%／最終確認71%で停止条件未到達。mainは停止／releaseの最後に反映する。状態と初期化phaseを確認し、異なる操作終了順を汎用resetへ統合しない。


### 最新：Document読込適用と正規化・採番復元の所有（2026-10-30、検証完了）

基準developはd841cc5。既存DocumentWorkspace.createPersistenceがensureDimensionDefaultsとcreateApplicationを返し、実loading／Document／preparation／placement／ID ownerをDocumentApplicationへ接続する。寸法既定値の正規化はliveな編集scopeと同じplacementを使い、採番復元はreservation.geometry(sequences.geometry)→documentIds.restore(sequences)の順を所有する。appはreset・late Tree capture／restore・参照妥当性更新・最小線長補正・logの五つを渡す。適用先modelはcreateApplicationを呼ぶ元の後段位置で一度取得し、Treeはload時だけ参照する。通常のDocument読込／decode／install／codec／回復本体と返却実APIは変更せず、別model・ID／scope／sessionや汎用contextを追加しない。rootの寸法正規化をconst APIへ替える初期化時機は全利用より前で、準備構築時にmodel／scope／DOMを読まない。旧loading／DocumentApplication.createも維持する。

app.jsは1,946→1,936行（10行減）、非空白1,496→1,486行、root420→417文／関数84→81個／hooks319行／可変参照三つ。Application生成へのroot接続は12→5項目。構築135文737非空白行、一文call関数77個99行、その他204文326行（文外5行）。TEMP cad-document-application-composition-{proof,hierarchy}.cjsで全子接続・正規化本体と採番復元順の一致、適用先modelの取得時機／live scope／late Tree、元の生成位置とraw API返却、その他appと既存DocumentWorkspaceのAST不変、root未使用bindingなしを確認。hooksと短い委譲を除いても1,068非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実DocumentLoading／codec／DocumentApplication・DocumentState・Geometry／Document ID ownerを使って旧接続と比較し、late Treeとcapture先modelの維持、reset後の参照同一性と採番復元、Workspaceと異なるbound scopeだけの寸法正規化を確認した。不正units／形状のdecode拒否でDocument・counterとreset境界を保持すること、Document counter復元の失敗より前にGeometry／Hatch／Image予約が完了する既存の途中状態と例外の同一性も確認した。関連単体23件／全単体2,085件／構文624fileが成功。保存読込／Block／投影互換性／DXF等の関連14suite（file-safety／document-bookmarks／blocks／sketch-projection-compatibility-driver／sketch-projection／unified-ui／unified-annotations／annotation-anchors／fixed-command／dimension-prefix／view-visibility／phase0-characterization／dxf-import／derived-patterns）のE2E302件が全成功（4.7分、exit 0、実行session29066）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-document-application-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerを変更しない。今回の全E2Eは未実行であり、以前の全588件成功と区別する。

全体目標active、開始時週枠残量73%／最終確認72%で停止条件未到達。mainは停止／releaseの最後に反映する。late参照の理由とmodelの取得時点を保持し、読込と新規Document reset・Sketch切替の異なる回復範囲を一律化しない。


### 最新：Workspace求解機能の実owner接続（2026-10-30、検証完了）

基準developは72da23a。既存SketchSolvingFeature.createForWorkspaceが実DocumentWorkspace・編集scope・SolveScopeQuery・参照／参照状態・GeometryReadServices・投影編集・GeometryCreation・checkpoint・解析／表示・履歴ownerを共有し、従来のcreateへ接続する。返すのは元の実feature APIで、求解→Parameter安定化→保存定義安定化→求解後更新の生成順と位置は変えない。Workspace.currentと編集scope.currentを区別し、前者を求解／現在Parameter namespaceに、後者を保存定義の元scope読取りに使う。activateの全引数／receiver、解析refreshの既定Object・一引数とreceiver、Hatch採番peekの時機を維持する。受理predicate・結果state・閾値・求解algorithm・checkpointと回復のownerを作り直さず、生成時にscope／model／DOMを読まない。旧createも維持する。

app.jsは1,950→1,946行（4行減）、非空白1,500→1,496行、root420文／関数84個／hooks319行／可変参照三つ。root接続は34→18項目、不要なorderedSketches／setSolveResultHint aliasを除去。構築135文742非空白行、一文call関数80個104行、その他204文326行（文外5行）。TEMP cad-workspace-solving-composition-{proof,hierarchy}.cjsで全34子接続とwrapperの一致、元の生成位置とraw feature返却、その他appと既存SketchSolvingFeatureのAST不変、root未使用bindingなしを確認。hooksと短い委譲を除いても1,073非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。既存の実SketchSolving／ParameterStabilization／保存定義安定化／SolveRefreshCommandを用い、旧接続との結果・イベント比較、構築時の無照会／無編集、live Workspaceと共有結果state、profiling／通知の順序、Workspaceと異なる編集scopeへのsuccess／failure両方の復元、Hatch採番のreceiverと成功時のみ更新、失敗求解／描画例外と復元中の履歴抑制を確認した。関連単体19件／全単体2,082件／構文624fileが成功。Block／Parameter／Sketch・保存読込を含む関連13suite（unified-ui／blocks／sketch-projection／sketch-projection-compatibility-driver／parameter-dialog-controller／sketch-edit／sketch-permissions／sketch-move／unified-annotations／phase0-characterization／file-safety／fixed-command／multiple-dimensions）のE2E253件が全成功（3.7分、exit 0、実行session64473）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-workspace-solving-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerを変更しない。今回の全E2Eは未実行であり、以前の全588件成功と区別する。

全体目標active、開始時週枠残量73%で停止条件未到達。mainは停止／releaseの最後に反映する。次もstateの実ownerと初期化phaseを確認し、Workspace.currentと編集scopeの違いやrollback境界を巨大な共通contextで隠さない。


### 最新：寸法テスト支援の実owner接続（2026-10-30、検証完了）

基準developは4b2925a。既存DimensionTestDriver.createForEditingが実GeometryCreation／DimensionDisplay／SketchContext／外観・Selection・viewport・寸法配置command／layerと既存sessionを共有し、createSupport→createFixturesを元のtest bootstrap位置と順で生成する。supportとfixturesは元の実APIで、後段createInteraction／createDisplayも元のsupportに接続する。配置・角度layout・Geometryの関数値は同じownerから取り、layout／draw／値入力継続のwrapperは元のreceiverと引数を保つ。共通の静的query・hypot2・ROOT定数は既存namespaceを使う。旧API・fixture本体・window.__jot2dTestの公開順と内容は維持し、test指定時のみ生成する。通常起動のmodel／scope／DOM照会やlistener、独自の採番・model／session・汎用contextは追加しない。

app.jsは1,954→1,950行（4行減）、非空白1,504→1,500行、root420文／関数84個／hooks323→319行／可変参照三つ。二生成へのroot接続は合計34→18項目、不要な六aliasを除去した。構築135文746非空白行、一文call関数80個104行、その他204文326行（文外5行）。TEMP cad-dimension-test-composition-{proof,hierarchy}.cjsで全子接続とwrapperの一致、test guard／生成位置／support→fixture順とraw API返却、その他appと既存DimensionTestDriverのAST不変、root未使用bindingなしを確認。今回の削減はtest hooks内であり、hooksと短い委譲を除いた1,077非空白行は変わらず、数百行目標は未達。

単体へ三つの境界試験を追加した。実DimensionDisplay／配置・layoutとGeometrySolver型を使い、旧接続とのfixture結果／操作順の比較、構築時の無照会／無編集、live scopeとSelection共有、寸法値入力継続のmethod receiverと失敗時pending／target／model、layer描画のreceiverと例外・Canvas fillText復元の既存境界を確認。関連単体6件／全単体2,079件／構文624fileと最終appのnode --checkが成功。対象fixtureを参照する関連8suite（annotation-anchors／annotation-display-size／view-visibility／unified-ui／unified-annotations／multiple-dimensions／sketch-tree-visibility／leader-appearance）のE2E233件が全成功（4.0分、exit 0、実行session34282）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-dimension-test-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更しない。今回の全E2Eは未実行であり、基準4b2925aの全588件成功と区別する。

全体目標active、開始時週枠残量73%で停止条件未到達。mainは停止／releaseの最後に反映する。通常機能とテスト支援の境界を維持し、既存のrole別支援を一つの巨大な可変contextへまとめない。


### 最新：Propertiesの操作状態とcommand接続（2026-10-30、検証完了）

基準developはd277dd8。既存PropertiesDisplay.createFeatureがoperationsとして実Lifecycle／InstanceSource／GeometryInstance／BlockPlacementを共有し、選択判定用の状態readerを所有する。後段createViewForEditingが表示用readerと実InstanceTransform／BlockConfiguration／DimensionValue／DimensionPlacement／ReferenceImage／Hatch／SplineEditingへの操作接続を所有する。選択用のmode→source→pending→definitionと、表示用のmode→pending→source→enabledSketchIds→rotationLockedという別の形と読取順を保ち、毎回最新状態を読む。モデル・draft・Selection・command状態は元ownerに残し、値snapshotの保持や第二状態、setter／listener、巨大contextを追加しない。従来のcreateFeatureの明示selectionOperation、createView／createWithControllerの直接接続は維持する。生成段階・通知・例外の境界とController／View本体は変更しない。

app.jsは1,959→1,954行（5行減）、非空白1,509→1,504行、root421→420文／関数85→84個／hooks323行／可変参照三つ。viewへのroot接続は30→25項目。使わなくなった三aliasとInstance角度寸法の委譲関数を除いた。構築135文746非空白行、一文call関数80個104行、その他204文326行（文外5行）。TEMP cad-properties-operation-bindings-{proof,hierarchy}.cjsで両状態readerの形と全view接続（guard・角度寸法／Spline wrapperの引数とreceiverを含む）の一致、その他appと既存PropertiesDisplayのAST不変、root未使用bindingなしを確認。hooksと短い委譲を除いても1,077非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実PropertiesのSelection／Controller／Viewを使い、構築時の無照会、選択／表示の別readerと読取順、live Block配置と参照元編集の優先順、選択・操作Objectの同一性、構造編集guard、角度寸法のmethod receiver／戻り値、参照画像較正とHatch修復、Block変更と寸法propertyの引数・UI通知、状態readerと操作例外の同一性を確認。関連単体26件／全単体2,076件／構文624fileが成功。直近のPointer／寸法drag接続も含む最新コードの全E2E588件が成功（22.4分、exit 0、実行session77670）。constraint-drag-regressions全file10.0分を含み、Fillet3,744preview最大29.5ms、Offset10,296最大45.5ms、aircraft1,872最大272.3ms、coupled-lines5,304最大45.7msが失敗なし。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-properties-operation-bindings-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerは変更しない。以前の全588件成功を今回の結果として流用していない。

全体目標active、開始時週枠残量74%／最終確認73%で停止条件未到達。mainは停止／releaseの最後に反映する。次も実ownerの共有依存と初期化phaseを整理し、すでにあるmoduleを薄いfileで包むだけの分割は避ける。


### 最新：寸法入力とドラッグの生成接続（2026-10-30、検証完了）

基準developはdaa1345。既存ConstraintEditing.createCommandInputのcreateWithDraggingが、同じplacement／Selection／guard／入力欄sync／通知へ実ConstraintCommandInputとDimensionDragFeatureを接続する。入力featureを生成してから寸法dragを生成する元の後段順序を維持し、返却input／draggingは実API。SketchContext・GeometryReadServices・DragPointerは実ownerを共有し、型とhypot2は既存namespaceを使う。新しいdrag状態・Selection・pendingやmutable contextを持たず、mode／scope／model／DOMを生成時に読まない。旧createFeature／DimensionDragFeature.createと各command本体・優先順位・threshold・履歴方針は維持する。親と子の共通契約の整理であり、入力の確定やdrag状態を組立て層へ移さない。

app.jsは1,964→1,959行（5行減）、非空白1,514→1,509行、root422→421文／関数85個／hooks323行／可変参照三つ。drag接続へのroot引数は21→8項目。未使用になったisEditableSketchId aliasを削除。構築135文750非空白行、一文call関数81個105行、その他204文326行（文外5行）。TEMP cad-dimension-input-drag-composition-{proof,hierarchy}.cjsで全子接続21項目と生成順／raw API返却の一致、その他appと既存ConstraintEditingのAST不変、root未使用bindingなしを確認。hooksと短い委譲を除いても1,081非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実DimensionDragFeature／DimensionDrag／ConstraintCommandInput／DimensionPlacementCommandによる旧接続との比較で、live scope／編集許可／可視性・寸法群選択の同一参照、群移動と履歴一件、distance command中の微小移動から値入力への継続と履歴なし、同じpending・Selection・resetを確認。入力→dragの生成順と双方の生成例外の同一性・短絡も確認した。関連単体28件／全単体2,073件／構文624fileと最終appのnode --checkが成功。関連9suite（multiple-dimensions／unified-ui／unified-annotations／dimension-prefix／blocks／phase0-characterization／drag-smoothness／geometry-drag-smoothness／slot-dimension）の206件が全成功（5.2分、exit 0、実行session81128）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-dimension-input-drag-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。期待値・性能上限／timeout・workerを変更しない。今回は接続整理でraw drag／input／command本体を変更せず、全E2Eは未実行とし、以前の全588件成功とは区別する。

全体目標active、開始時週枠残量75%／最終確認74%で停止条件未到達。mainは停止／releaseの最後に反映する。引き続き実ownerの共有依存と初期化phaseを確認し、薄い接続fileの増加や巨大contextへの単なる移動は避ける。


### 最新：Pointer commandの接続所有（2026-10-30、検証完了）

基準developは3e5db6f。既存CanvasCommandInputs.createFeatureのbindPointerForEditingが、Hatch／Fillet／Offset／Spline、寸法値／配置、Annotation、Block、式参照入力とidentity選択の実ownerをPointerのpress／activationへ接続する。CanvasInteractionFeatureのbindEditingPointerが同じPointer session・Preview・SelectionFeature.identityを共有し、appは操作ownerと外部のquery／menu／gesture等を渡す。bindは従来の後段位置のまま行い、生成時にmode／scope／model／DOMを読まない。優先順位とイベント処理は既存PointerInteractionController、確定・取消・履歴は各commandに残し、別のpointer座標・Selection・sessionやmutable contextを追加しない。寸法編集・配置・target double-clickの三wrapperは元のmethod receiverと引数を保ち、ほかは従来の関数値を渡す。旧bindPointerとraw APIを維持する。

app.jsは1,974→1,964行（10行減）、非空白1,524→1,514行、root424→422文／関数86→85個／hooks323行／可変参照三つ。未使用となった九つのaliasと一つの委譲関数を削除した。構築136文755非空白行、一文call関数81個105行、その他204文326行（文外5行）。TEMP cad-pointer-command-bindings-{proof,hierarchy}.cjsで旧接続packetとのAST一致（owner展開・wrapper引数／receiverを含む）、Pointer／Preview／identityの同一性、既存二moduleとその他appのAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,086非空白行が残り、数百行目標は未達。

境界テストを三つ追加し、実PointerInteractionControllerでダブルクリックのSpline／Offset／寸法編集・配置／拘束／Block／Spline編集の優先順、Parameter参照入力の先行、Hatchと画像較正、Fillet／Block配置、live previewとquery例外時の記憶座標、破棄要求を確認した。parent接続では無照会／無編集、同じPointer／identity／Preview、例外の同一性と無回復を確認した。関連単体42件／全単体2,070件／構文624fileが成功。電源接続後の関連10suite（unified-ui／unified-annotations／spline／hatching／reference-images／blocks／multiple-dimensions／command-panel／phase0-characterization／adversarial-authoring-performance）の233件が全成功（4.0分、exit 0、実行session4767）。Fillet半径確定129ms（上限350ms）、Offset開始129ms（上限250ms）を含み、以前の失敗原因が電源状態だったとは断定しない。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-pointer-command-bindings-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。今回は接続整理でraw pointer／command本体は変更せず、全E2Eは未実行とし、以前の全588件成功と区別する。

全体目標active、週枠残量75%で停止条件未到達。mainは停止／releaseの最後に反映する。次も実ownerの共有依存と初期化phaseを整理し、既存の接続moduleをさらに薄いfileで包むだけの分割は行わない。


### 最新：固定操作の共有依存と二段階生成（2026-10-30、検証完了）

基準developはbc59973。既存ConstraintEditingのcreateFixedEditingが実query／Selection、編集guard／Sketch所属／Line固定照会と通知を共有してoperand固定commandを生成し、後段createSelectionが実選択固定commandを生成する。初期と後段それぞれのraw constructorは元の位置に保ち、snapshot／復元／求解／履歴の後段依存は明示portのまま渡す。対象batch／全固定判定は同じselectionQueryのmethodへ直接接続し、rootの二つの委譲を除いた。返却は各実APIで、新しい固定状態・session・model／scopeや可変contextは持たない。FixedToggleCommand本体・旧API、型constructor、受理閾値、拒否／例外／復元／履歴の境界を変更しない。

app.jsは1,981→1,974行（7行減）、非空白1,531→1,524行、root426→424文／関数88→86個／hooks323行／可変参照三つ。固定二生成へのroot接続は合計40→18項目。構築136文755非空白行、一文call関数82個106行、その他205文335行（文外5行）。TEMP cad-fixed-constraint-composition-{proof,hierarchy}.cjsで全子接続とquery method receiver、二つの生成位置とraw API返却、その他appと既存ConstraintEditingのAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,095非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加した。実GeometrySolver型・Selection・FixedToggleCommandを使い、二段階生成中の無照会／無編集、raw API共有、単一対象から選択集合までの固定／解除、失敗求解のsnapshot復元と履歴なし、編集／投影guard拒否、live scopeとquery receiver、query例外の同一性を確認した。関連単体21件／全単体2,067件／構文624fileが成功。関連7suite（fixed-command／block-geometry-fixed／unified-ui／blocks／sketch-tree-visibility／command-panel／phase0-characterization）の200件が全成功（2.8分、exit 0、runner13463）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-fixed-constraint-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。今回は旧commandの本体と求解を変更せず、全E2Eは未実行とし、以前の全588件成功と区別する。

次も実ownerが持つ共通依存と初期化phaseを確認して機能単位にまとめる。前段で後段のcommandを生成したり、model／Selectionの値を先に読んで保持したりせず、scope readerと操作callbackの違いを維持する。全体目標active、開始時週枠残量76%／最終確認75%で停止条件未到達。mainは停止／releaseの最後に反映する。

### 最新：操作対象・Sketch状態・Canvas sceneの共有生成（2026-10-30、検証完了）

基準developはb3cd0ca。既存CanvasDisplayのworkspace.createSceneForEditingが、操作対象強調→Sketch表示方針→Geometry／Overlay／Bounds／Fitを元の順に生成する。CanvasInteractionの実Lifecycle・Selection・Hover・PointUsageとtarget／pending、SketchContext／read service、求解結果owner／analysisを共有し、子には必要なread portだけを渡す。型・参照比較・Hatch表示は同じ既存静的APIを使う。Panel／mode／operands／constraint／pending・solve状態は描画・照会時に読み、後段drag・Splineのcallbackも維持する。返す六APIは実owner参照で、モデル・状態・cacheをコピーせず、旧createSceneを残す。生成時のmodel／UI照会、listenerやglobalは追加しない。

app.jsは1,988→1,981行（7行減）、非空白1,538→1,531行、root428→426文／関数88個／hooks323行／可変参照三つ。三生成・合計45接続は一生成・26接続となり、未使用になったsketchRelationOfElementのroot別名も除いた。構築136文760非空白行、一文call関数84個108行、その他205文335行（文外5行）。TEMP cad-editing-canvas-scene-{proof,hierarchy}.cjsで全子接続を実ownerのaliasまで展開して比較し、型・関数・callback、生成順とその他app／既存CanvasDisplayのAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,100非空白行が残り、数百行目標は未達。

単体へ三つの統合境界試験を追加した。実描画・Bounds／Fit／PNGと求解状態ownerを使い、状態色とoperand強調の動的反映、出力時の強調抑止、Panel優先とsource／projection／placement mode、例外時のmodel／viewport／結果参照不変を確認した。status照会例外でrendererのCanvas saveが残る既存途中状態も旧経路と比較して維持した（本単位でrendererの復元処理を変更しない）。関連単体23件／全単体2,064件が成功。構文624fileが成功。関連11suite（unified-ui／blocks／sketch-projection／sketch-tree-visibility／view-visibility／hatching／png-export／derived-patterns／command-panel／phase0-characterization／sketch-move）の255件が全成功（3.2分、exit 0、runner62144）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-editing-canvas-scene-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。今回は旧子の本体と求解アルゴリズムを変更せず、全E2Eは未実行とし、以前の全588件成功と区別する。

次は機能単位の生成階層と公開境界を引き続き整理する。表示がmodelや操作状態を更新するownerにならず、workspace.currentと同期済みediting scope、read portと操作callbackの違いを維持する。全体目標active、開始時週枠残量77%／最終確認76%で停止条件未到達。mainは停止／releaseの最後に反映する。

### 最新：Hatch生成を共有作図ownerへ集約（2026-10-30、検証完了）

基準developはa23e325。既存BasicDrawingTools.createAuthoringの後段createHatchが、作図基盤の同じscope／SketchContext・preview・snap・Selection・取消・通知・履歴を共有し、元の生成位置で実HatchCommandを作る。外部はHatchGeometryQuery／mode照会／最後のpointer／DocumentIds／status更新／領域error表示の六port。Hatch採番はGeometryIdsへ混ぜず、同じDocumentIdsのallocate／peekを使う。scope・active Sketch・previewの操作時照会、setterのundefined返却、作成・修復・拒否・例外の境界を保つ。raw HatchCommandの本体と旧APIは変更しない。未使用のsetActiveSketch入力とroot別名を除き、境界再指定が別Sketchを自動で作図先へ変えない既存動作も維持する。新規file・global・状態・cacheやUI／保存形式の変更はない。

app.jsは1,992→1,988行（4行減）、非空白1,542→1,538行、root428文／関数88個／hooks323行／可変参照三つ。Hatchのroot接続は26→6項目（25個は同じchild接続、一つは元から未使用の入力）。構築138文766非空白行、一文call関数84個108行、その他205文336行（文外5行）。TEMP cad-hatch-authoring-composition-{proof,hierarchy}.cjsで全child接続の同値性、workspace.currentとSketchContext／Snapの由来、unused activation入力の未参照、その他appと既存authoring本体のAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,107非空白行が残り、数百行目標は未達。

単体へ三つの境界試験を追加し、実HatchCommandとDocumentIdsを使って生成時の無操作、live scope／Sketch／preview、共通採番とSelection・履歴、取消後の生成拒否、ID・preview例外、active／local対象だけの境界再指定と同一Hatch保持を確認した。関連単体37件／全単体2,061件が成功。構文624fileが成功。関連5suite（hatching／unified-ui／blocks／command-panel／sketch-move）の169件が全成功（2.4分、exit 0、runner70302）。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-hatch-authoring-composition-{check,unit,focused,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。HatchCommand本体と求解・描画は変更せず、今回は全E2E未実行とし、直前の全588件成功と区別する。

次は作図や編集の既存ownerが持つ依存をrootで重複して渡す接続を確認する。DocumentIdsとGeometryIds、workspace.currentと同期済みediting scope、取消／resetの違いは維持し、巨大contextへまとめない。全体目標active、開始時週枠残量77%で停止条件未到達。mainは停止／releaseの最後に反映する。

### 最新：Sketch求解結果の状態ownerと受理判定（2026-10-30、全E2E検証完了）

基準developは6242858。SketchSolving.createStateへ既存のprivate結果Mapと四つの状態操作をまとめ、hasErrorの照会も同じownerへ集約した。appは最初の削除接続より前に純粋なMap ownerを生成し、SketchSolvingFeatureのsolveStateを経て実SketchSolvingへ渡す。モデルやscopeを読まず、実求解／Parameter／refreshの生成順は維持する。state未指定の旧createは従来どおり独立ownerを生成する。既存Mapのkey、source、result参照、errorNorm／reasonの記録とclearの戻り値を変えない。rootの結果判定は同じSketchSolvingのcreateResultAcceptanceへ移し、有限errorNormと許容値以下を判定する旧述語を束縛した。success flagを条件へ加えず、getter読取り順と例外も保持する。新規file・global・重複Map／cache、UI・保存形式の変更はない。

app.jsは1,996→1,992行（4行減）、非空白1,546→1,542行、root428文／関数91→88個／hooks323行／可変参照三つ。構築136→138文・770非空白行は、明示した状態ownerと受理判定の生成が増えたため。一文call関数84個108行、その他205文336行（文外5行）。rootの三関数と不要なsketchSolveState別名を除いた。TEMP cad-sketch-solve-result-owners-{proof,hierarchy}.cjsで旧Mapと状態操作・受理述語の同値性、求解アルゴリズムとその他app／featureのAST不変、aliasの初期化後利用とroot未使用bindingなしを確認した。hooksと短い委譲を除いても1,111非空白行が残り、数百行目標は未達。

単体へ四つの境界試験を追加した。有限・境界値・success無視とgetter回数／例外、結果参照と記録値の違い、key同一性とowner分離、同じownerを介した求解成功・失敗・checkpoint復元・reset、実featureのParameter／refreshとの状態共有を確認した。既存default APIの試験も維持し、関連単体14件／全単体2,058件／構文624fileが成功。フィルタなしの全E2E588件が全成功（21.8分、exit 0、runner80135）。拘束drag fileは10.1分で、R面取り3,744／Offset連鎖10,296／航空機1,872／連動線分5,304プレビューも失敗なし。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-sketch-solve-result-owners-{check,unit,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.json、verify.cjsへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。

次は構築138文の機能依存の共有と、残る操作・表示callbackのownerを確認する。Mapをgetter／setterだけの可変contextとして公開せず、旧queryと取消／削除／resetの境界を保つ。全体目標active、開始時週枠残量78%／最終確認77%で停止条件未到達。mainは停止／releaseの最後に反映する。

### 最新：描画診断の遅延接続と実描画APIの共有（2026-10-30、全E2E検証完了）

基準developはeca6341。CanvasRenderProbe.createForSceneが実GeometryReadServicesと後段GeometryDisplay／dimension layerのreaderを接続する。生成時は描画ownerを照会せず、各診断描画時に同じownerのmethodを呼ぶ。通常描画では同じfrozen GeometryDisplayの公開Line／Circle／Arc／Spline関数を直接使い、前方参照のためだけに残っていたroot委譲七つを除いた。DimensionTestDriverの診断描画はその生成位置で明示callbackを渡す。描画順、引数・options、ID照会、既存計測とfinally復元・式マーク解除規則を維持する。新規file・状態・cacheやUI／保存形式の変更はない。

app.jsは2,004→1,996行（8行減）、非空白1,554→1,546行、root435→428文／関数98→91個／hooks323行／可変参照三つ。構築136文768非空白行、一文call関数85個109行、その他206文341行（文外5行）。Probe接続は11→4項目。TEMP cad-canvas-probe-scene-owners-{proof,hierarchy}.cjsで遅延接続の同値性、各raw描画関数にreceiver依存がないこと、その他appと旧Probe本体のAST不変、root未使用bindingなしを確認した。hooksと短い委譲を除いても1,114非空白行が残り、数百行目標は未達。

単体へ二つの境界試験を追加した。生成時の照会なし、live Geometry IDと描画owner、呼出し順・receiver、寸法ラベル／式マーク、owner照会・描画の各例外で同じ例外とCanvas関数の復元・式マーク解除を確認する。関連単体20件／全単体2,054件／構文624fileが成功。通常描画に関係するため、フィルタなしの全E2E588件が全成功（21.7分、exit 0、runner45141）。拘束drag fileは9.9分で、R面取り3,744／Offset連鎖10,296／航空機1,872／連動線分5,304プレビューも失敗なし。404製品／E2E入力fileと開始HEADの不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。TEMP cad-canvas-probe-scene-owners-{check,unit,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.json、verify.cjsへ証跡を保持する。既存期待値・性能上限／timeout・workerは変更しない。

次は機能ownerの生成階層と条件付きtest支援の公開境界を確認する。残るhoisted関数は前方参照の用途を調べて扱い、巨大contextや単なるcallbackの一括移動で隠さない。全体目標active、開始時の週枠残量79%／最終確認78%で停止条件未到達。mainは停止／releaseの最後に反映する。

### 最新：Pointerの式参照候補照会をControllerへ集約（2026-10-30、検証完了）

基準developは0cdffa2。appに残っていた式入力のフォーカス判定付き候補照会を、既存ExpressionInputControllerのpointerReferencesへ集約した。四つのPointer接続と三つのroot別名を整理し、既存controller・namespace・hit serviceをそのまま共有する。ExpressionInputController.pointerReferencesはPointer pressへ接続する四つのread／insert portをfrozen groupで公開する。追加の寸法／注記hit照会は毎回のフォーカス入力が式入力として有効な場合に限り、activeOnly:falseを渡す。Parameter draftのnamespaceがCanvasと異なる場合も候補照会を抑制せず、挿入時の既存error処理へ渡す。生成時には入力・namespace・hitを読まない。Pointer側の通常dimension hit優先と、寸法挿入拒否後の注記fallbackはPointerInteractionControllerに残す。Parameter dialog用pickCanvasの、先にhitを読む順序と寸法hit時は注記へfallbackしない規則は維持する。 新しい状態・cache・file、UI／保存形式の変更はない。

app.jsは2,008→2,004行（4行減）、非空白1,558→1,554行、root436→435文。構築136文769非空白行、hooks323行、一文call関数92個116行、その他206文341行（文外5行）。関数98個／可変参照三つは不変。hooksと短い委譲を除いても1,115非空白行が残る。TEMP cad-expression-pointer-references-{proof,hierarchy}.cjsで四接続の同値性、その他app／旧Controller本体のAST不変とroot未使用bindingなしを確認した。

単体へ二つの境界試験を追加し、不適格・readonly／disabled入力で追加照会なし、live入力とParameter draft、非active対象、例外同一性、実PointerInteractionControllerの通常hit優先と寸法挿入拒否後の注記fallbackを確認する。関連単体37件／全単体2,052件／構文624fileが成功。関連6suite（parameter-dialog-controller／unified-ui／unified-annotations／blocks／free-text-input-drag／command-panel）の176件が全成功（2.6分、exit 0、runner87954）。404製品／E2E入力fileと開始HEADの不変、自己起動server停止・listeners 0、last-run passed／failedTests空を確認した。TEMP cad-expression-pointer-references-{check,unit,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持する。週枠残量79%で停止条件未到達。全E2Eは本単位では未実行で、以前の588件成功と区別する。

次は既存機能ownerの生成階層とtest支援の実依存を引き続き確認する。短い委譲やtest hookを一括移動する巨大contextは作らない。全体目標active・数百行目標未達、mainは停止／releaseの最後に反映する。

### 最新：通常Parameter編集UIのモデル接続を既存ownerへ集約（2026-10-30、検証完了）

基準developは02f473c。ParameterEditor.createForWorkspaceへ通常UIのモデル・設定・書式・browser型の接続をまとめた。実DocumentWorkspaceを共有し、編集scopeはeditingScopeBinding.currentの明示readerを保持する。生成順序、後段apply／pick callback、旧create本体、UI・保存形式を変えない。新規file・状態・cacheは追加していない。rootの対象接続は18→12項目となる。

app.jsは2,015→2,008行（7行減）、非空白1,565→1,558行、root437→436文／関数98個／test hooks323行／可変参照三つ。構築136文769非空白行、一文call関数92個116行、その他207文345行（文外5行）。hooksと短い委譲を除く仮定でも1,119非空白行が残り、数百行目標は未達。TEMP cad-parameter-editor-workspace-{proof,hierarchy}.cjsで接続式の同値性、対象外appと旧editorのAST不変、root未使用bindingなしを確認した。

既存ParameterEditor試験へ二つの境界試験を追加した。生成時のモデル照会なし、定義・言語・編集scopeのlive読取り、Block編集時のscope固定、実ExpressionInputController／挿入処理によるbrowser型・参照書式とevent通知を確認する。構文624file・全単体2,050件・関連単体7件が成功。関連8suite（parameter-dialog-controller／unified-ui／unified-annotations／blocks／free-text-input-drag／command-panel／file-safety／bolt-diameter）の215件が全成功（3.5分、exit 0、runner46120）。404製品／E2E入力fileと開始HEADの不変、自己起動server停止・listeners 0、last-run passed／failedTests空を確認した。証跡はTEMP cad-parameter-editor-workspace-{check,unit,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.json。週枠残量80%で停止条件未到達。全E2Eは本単位では未実行で、以前の588件成功を今回の全体検証として流用しない。

次も既存ownerによる通常機能の生成・接続とtest支援の依存を確認し、巨大contextによる一括移動を避ける。全体目標active、mainは停止／releaseの最後に反映する。

### 最新：参照画像のブラウザ支援を実featureから組立て（2026-10-30、検証完了）

基準develop／origin/developはc94f514。本単位はcodex/reference-image-browser-supportで実施した。既存ReferenceImageTestDriver.createBrowserSupportはReferenceImageFeatureの実interaction／input.importFileとBlockEditingFeatureの実session／editing.empty、Selection・scope・History・Viewportを使い、observation→data import→Block fixtureを生成する。serializer／Point／Line／既定Sketch IDは既存の静的namespaceを使い、open／complete操作は明示callbackのまま維持する。返却値は三つの旧factoryの実APIで、新しい画像・状態・採番／cache・可変contextは作らない。現在scopeと編集中Blockのlive画像を区別し、fetch／Blob／File／importの順序と例外、preserveDocumentによるreset抑止、完了後のserialize／cloneの順序を維持する。公開四API名、test query条件と生成位置、旧個別port APIの本体を変えない。

app.jsは2,019→2,015行（4行減）、非空白1,569→1,565行、root438→437文／関数98個／test hooks326→323行／可変参照三つ。三生成・19項目を一生成・12項目へ整理し、test専用のserializer／importFile bindingをrootから除いた。TEMP cad-reference-image-browser-support-proof.cjsで全接続式、変更対象以外のappと旧三factoryのAST不変を確認。root未使用binding 0。hierarchy.cjsでは構築136文773非空白行、hooks323行、一文call関数92個116行、その他208文348行（文外5行）。hooksと短い委譲を全て除く仮定でも1,126非空白行が残るため、数百行目標未達・全体目標activeのまま。

新規reference-image-test-driver.test.jsは実Selection／serializer・Point／Lineと限定したfeature portを使い、生成時のscope・画像・editor・DOM処理なし、呼出しごとのSelection／scope／live Block／drag・calibration・History・Viewport読取りを確認する。非同期fetch→Blob→File→receiverなしのimport、既定／指定した名前・mime typeと四段階の同じ例外を確認する。Block fixtureのreset抑止、実Geometry参照とS1所属、完了後のclone、完了例外後にserializeを呼ばないことも確認。関連単体6件・全単体2,048件・構文624fileが成功。新規単体をsyntax／unit runnerへ登録し、script順やE2E期待は変更しない。関連E2E129件が全成功（2.0分、exit 0、runner69566）。公開四APIの参照元を検索してreference-images／dxf-import／png-export／sketch-moveを確認し、unified-uiも含めて実行した。TEMP cad-reference-image-browser-support-{check,unit,e2e}.log、run.ps1、proof.cjs、hierarchy.cjs、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持。404製品／E2E入力fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。今回は全E2E未実行で、以前の全588件成功を今回の全体検証として流用しない。UI・保存形式・既存期待値・性能上限／timeout・workerは変更しない。

開始時の週枠使用20%／残量80%で停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。検証・差分確認・Commit／Pushとdevelop統合後、実fixture ownerの共有とnormal機能の生成階層を継続して確認する。test hookを一括移動して巨大contextで隠さず、既存の用途別scope providerと各操作の責任を保つ。

### 最新：Parameterのブラウザテスト支援を実モデルownerから組立て（2026-10-30、検証完了）

基準develop／origin/developは8d7dc17。本単位はcodex/parameter-browser-test-supportで実施した。既存ParameterTestDriver.createBrowserSupportは、DocumentWorkspace.createが返す実ownerからDocument／workspace.current／ParameterNamespace／DocumentIdsを受け、同じGeometryと限定操作を使ってfixture→observation→interactionを生成する。appは返却された実documentWorkspaceを保持して従来の各APIも分解する。返却値やモデルを複製したapp contextは作らない。Point／Line／Horizontal／Distanceの型、DEFAULT_SKETCH_ID、参照書式、read-only判定は既存の静的namespaceを使う。旧三生成APIと本体、公開五API名、test query条件と生成位置を維持し、三つの実APIをfrozen groupで返す。現在scopeとDocument rootのBlock定義は各呼出し時に読む。後段callbackの変更やnormal／testの起動条件変更はない。

app.jsは2,026→2,019行（7行減）、非空白1,576→1,569行、root437→438文／関数98個／test hooks333→326行／可変参照三つ。root文が一つ増えたのは実DocumentWorkspace返却値の保持と従来の分解を分けたためで、生成回数・位置は同じ。Parameterの三生成・39項目は一生成・21項目となり、不要な三namespace関数のroot bindingを除いた。TEMP cad-parameter-browser-test-support-proof.cjsで全接続式、DocWorkspace生成と旧各APIの分解の同値性、変更対象以外のappと旧ParameterTestDriver本体のAST不変を確認。root未使用binding 0。test hook全体は54→52生成・847→829引数項目・外側288→284 binding参照となった。hierarchy.cjsでは構築136文773非空白行、hooks326行、一文call関数92個116行、その他209文349行（文外5行）。hooksと短い委譲を全て除く仮定でも1,127非空白行が残り、200〜500行目標は未達で全体目標activeのまま。

新規parameter-test-driver.test.jsは実GeometryCreation／GeometryIds／ParameterNamespace／ConstraintCommitCommand insertion／Constraint型を使い、生成時のモデル照会・準備なし、直接Geometryとの採番共有、二つのBlock定義と動的配列参照、現在scope切替後もDocument rootの定義を読むことを確認する。式付き寸法のfreeze時のSelection・返却参照、名前での寸法削除とhint、reset／namespace検証／削除の例外同一性と未変更の状態を確認。関連単体25件・全単体2,045件・構文623fileが成功。新規単体をsyntax／unit runnerに登録し、既存script順とE2E期待は変更しない。関連E2E154件が全成功（2.4分、exit 0、runner84243）。五APIの参照元を検索してunified-ui／free-text-input-dragを確認し、parameter-dialog-controller／blocksも含めて実行した。TEMP cad-parameter-browser-test-support-{check,unit,e2e}.log、run.ps1、proof.cjs、hierarchy.cjs、hook-audit.json、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持。404製品／E2E入力fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server4364停止を確認した。今回は全E2E未実行で、直前8d7dc17の全588件成功を今回の全体検証として流用しない。UI・保存形式・既存期待値・性能上限／timeout・workerは変更しない。

開始時の週枠使用19%／残量81%で停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。検証・差分確認・Commit／Pushとdevelop統合後、fixtureが共有する実ownerと限定操作の境界を続けて整理する。test hookを一括移動し巨大contextを受ける案は採らず、normal機能の構築階層も引き続き対象とする。

### 最新：外観正規化の固定ルール再利用と性能再検証（2026-10-30、全E2E検証完了）

基準develop／origin/developは22b3f4b。本単位はcodex/appearance-normalization-tablesで実施した。前単位から残るselection／deletion／undo／redo性能失敗を調査し、TEMP cad-render-latency-cpuの実fixture矩形選択CPU profileでnormalizeDimensionAppearance、SketchHierarchy.ensureと繰返しの外観正規化がhot pathにあることを確認した。profile取得自体で時間は増えるため、その診断値を正式性能試験の代用にはしない。Appearanceの凍結済み数値ルールとTerminator keysから二つの数値entry群を初期化時に一度準備し、Terminatorの重複したmin／maxの宣言と、呼出しごとのObject.entries／除外判定を共通の固定表へ集約する。数値検査・正規化回数・返値の新規生成とgetterの読取り順は維持し、可変Document／Sketchの結果をcacheしない。計算式・外観・保存形式・時間上限は変更しない。

app.jsは2,026→2,026行（0行差）、非空白1,576行、root437文／関数98個／test hooks333行／可変参照三つで不変。製品変更はsrc/document/appearance.jsだけ。TEMP cad-appearance-normalization-ast-proof.cjsで数値表の準備と同値なloop以外のAST不変を確認し、proof.cjs／proof.jsonで2,009入力×3API×partial/fullの12,054比較と変化するgetterの読取り順が一致した。参考の同じNode VM内で空寸法外観10万回は変更前236.4ms／変更後183.9msだが、この単独測定を実操作の保証とは扱わない。既存の関連単体23件・全単体2,042件・構文622fileが成功。既存の外観・Sketch階層・描画参照テストを使い、新規期待や上限変更は加えていない。

同じ作業ツリー／Git情報／ファイルI/Oを使い、Appearanceだけを22b3f4bへ戻して配信するTEMP serverとの正式既存性能試験の三回比較で、変更前は2失敗（矩形253ms・265ms）／1成功（239ms）、変更後は3成功（矩形168ms・232ms・164ms）となった。250ms未満の上限、他の操作上限、worker／入力条件／期待値は同じ。cad-appearance-normalization-{baseline,current}のlog／receipt／wrapperとbaseline-server.cjsへ保持。全E2E588件をfilterなしで実行し、全成功（22.8分、exit 0、runner63376）。問題の正式性能項目も矩形199ms／250ms・pan151ms／175msで通過した。拘束dragの全file（10.0分）と航空機1,872preview（最大170ms、failures空）を含み、UI・外観・保存互換性・Block／Sketch／Instance・各作図と画像比較を検証した。前単位に残った性能失敗は今回のコードで再検証して通過しており、古い成功結果を流用していない。cad-appearance-normalization-full-{run.ps1,source-hashes.json,source-snapshot.json,e2e.log,e2e-receipt.json,last-run.json}へ証跡を保持。開始HEAD 22b3f4bと404製品／E2E入力fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server35048停止を確認した。実行中に製品・E2E sourceを変更していない。この結果と差分を確認し、Commit／Push・develop統合する。

次の責務分離の読取り監査としてinstallTestHooksを解析し、333行・54生成・847引数項目・外側の288 binding参照を確認した（TEMP cad-test-hook-dependency-audit.json）。workspaceは34箇所、resetModelStateは26箇所、addPointは20箇所、addLineは18箇所で使われる。333行を一括移動して288項目のcontextを渡す案は採らない。共通fixtureのreset・Geometry・scopeを既存の所有者から接続する境界を先に検討し、用途別のscope provider、公開test API名、生成順とnormal／testの起動条件は維持する。hooksと短い委譲を全て除く仮定でも1,127非空白行が残るため、それだけで数百行目標へ到達するとは扱わない。

開始時の週枠使用18%／残量82%、検証後は使用19%／残量81%で停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了で200〜500行目標は変えない。今回の性能対処を独立した区切りとしてCommit／Push・develop統合し、次は上記test fixtureの共有ownerと生成階層を検討する。

### 最新：Geometry生成と作図基盤の共有接続（2026-10-30、既存性能失敗を切り分け）

基準develop／origin/developは6b77cf0。本単位はcodex/authoring-geometry-foundationで実施した。既存BasicDrawingTools.createGeometryはGeometryCreation→同じaddPointを使うEndpoint resolverを生成し、実Geometry APIと後段createAuthoring入口を返す。後段は同じscope／ID／Geometry／endpointAt／最小Line・Arc長を既存createAuthoringへ渡す。端点解決の唯一の利用先である作図基盤へ直接接続し、rootのendpointAt bindingを除いた。通常Geometry APIは他の編集・投影・保存へ引き続き同じ実参照で公開し、model・ID・draftを複製しない。Geometryと作図基盤の二つの生成位置、Endpoint hit／snapshot／BlankGesture等の遅延callback、旧createAuthoringの個別port APIと子生成順を維持する。新file・可変context・setterは追加しない。

app.jsは2,028→2,026行（2行減）、非空白1,578→1,576行、root438→437文／関数98個／test hooks333行／可変参照三つ。三生成・45項目をroot二生成・38項目へ整理した。TEMP cad-authoring-geometry-foundation-proof.cjsで全接続式、既存BasicDrawingTools部分とその他appのAST不変、raw GeometryCreationの差分なしを確認。rootの既存APIのdestructureは保ち、端点だけをroot外にした。hierarchy.cjsでは構築136文774非空白行、hooks333行、一文call関数92個116行、その他208文348行（文外5行）。hooksと短い委譲を全て除く仮定でも1,127非空白行であり、全体目標active・数百行目標未達である。

既存basic-drawing-tools.test.jsへ実GeometryCreation／GeometryIds／DrawingSnap／SnapConstraints／Line等を使う二件を追加した。生成時のscope／hit／checkpoint照会なし、同じ既存端点の再利用、明示Pointと異なるendpointの生成、直接追加と作図での採番・参照共有、scope／Sketch・constructionの切替、最小長4の一致を確認する。hit例外は同一errorのまま伝播し、transient開始後、明示Point hit・採番・モデル挿入前に停止する。関連単体36件・全単体2,042件・構文622ファイルが成功。関連E2Eは220成功・性能1失敗（4.0分、exit 1、runner83822）。unified-ui／spline／blocks／free-instance／sketch-permissions／sketch-projection／slot-dimension／file-safety／adversarial-authoring-performanceを実行した。失敗はselection／deletion／undo／redo性能試験の矩形選択282ms（上限は250ms未満）で、機能assertや残る性能項目には失敗がない。上限・worker・timeout・期待値は変えず、同じ作業ツリー・Git情報取得・metadata・ファイルI/Oを使いapp.jsとBasicDrawingToolsだけを6b77cf0へ差替え配信するTEMP serverで比較した。変更前・変更後とも矩形265ms／250msで失敗した。HTTP配信した二fileを基準Git blobと照合する再確認でも一致し、変更前は250ms／250msで失敗した。今回のGeometry接続に固有の回帰の証拠はなく、変更前からの性能失敗として記録するが、具体原因と性能試験の安定化は未解決で、全テスト成功とは報告しない。TEMP cad-authoring-geometry-foundation-{check,unit,e2e}.log、run.ps1、proof.cjs、hierarchy.cjs、source-hashes.json、e2e-receipt.json、last-run.jsonとcad-authoring-geometry-{baseline,performance,baseline-verified}*へ証跡を保持。HTTPのbaseline-http-proof.jsonも保存した。404製品／E2E入力fileのhash不変、各receipt exitCode 1／listeners 0と自己起動server停止を確認した。今回の全体E2Eは未実行で、以前の全588件成功を今回の全体検証として流用しない。今回は既存module／test内の変更なのでscript／syntax／unit登録を増やさない。UI・保存形式・既存期待値・性能上限／timeout・workerは変更しない。

開始時の週枠使用17%／残量83%で停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。AGENTS.mdの既存問題による検証失敗を明記する条件に従い、今回の接続と切り分け記録をCommit／Push・develop統合する。mainは変更しない。次は新しい分離より性能失敗の原因調査を優先し、既存上限を守る。今回の2行減や短い委譲の移動だけで200〜500行へ届くとは見積もらない。

### 最新：Sketch求解とParameter安定化の組立て（2026-10-30、検証完了）

基準develop／origin/developは5662046。本単位はcodex/sketch-solving-featureで実施した。src/application/sketch_solving_feature.jsのSketchSolvingFeature.createがSketchSolving→ParameterStabilization→stored-definition stabilization→SolveRefreshCommandを元の順で生成する。四APIを実参照のまま返し、同じ求解APIとstabilizeを接続する。通常currentScope／Parameter namespaceとreadEditingScope／activateEditingScopeの役割を区別し、前の編集scope復元とHatch ID保持、snapshot復元・受理誤差・反復上限／収束許容差、解析・表示・履歴の順序を維持する。Profilerは実activeを呼出し時に読み、同じwork関数をreceiverなしでdependencies／parametersへ使う。計算・モデル・履歴本体は既存ownerに残し、新state・scope stack・可変contextは持たない。初期化順と早期callbackのhoisted入口は保持する。

app.jsは2,039→2,028行（11行減）、非空白1,589→1,578行、root441→438文／関数98個／test hooks333行／可変参照三つ。四生成・40項目を一生成・33項目にまとめた。TEMP cad-sketch-solving-feature-proof.cjsで四factoryの全接続式・生成順、その他appのAST、三raw ownerの差分なし、既存scriptの相対順不変を確認。hierarchy.cjsでは構築137文776非空白行、hooks333行、一文call関数92個116行、その他208文348行（文外5行）。hooksと短い委譲を全て除く仮定でも1,129非空白行であり、数百行目標は未達で全体目標activeのまま。

新規単体は実SketchSolving／ParameterStabilization／SolveRefreshCommandを使い、生成時の状態照会・評価なし、現在Sketch／namespaceの切替、実resultと変数の参照、二つのProfiler phase、求解失敗時の表示と履歴抑止、描画例外の同一性・部分反映、描画中にrestoringが変わる場合の履歴抑止を確認する。stored-definitionは通常scopeと異なる前のediting scopeをfinallyで復元し、成功・求解例外の双方でHatch IDを維持し、通常UI更新／履歴を呼ばない。関連単体22件・全単体2,040件・構文622ファイルが成功。source／構文／単体runner／unified-uiの読込期待を更新済み。関連E2E203件は診断後の最終再実行で全成功（3.2分、exit 0、runner80236）。blocks／block-geometry-fixed／sketch-projection／parameter-dialog-controller／multiple-dimensions／dimension-prefix／slot-dimension／file-safety／unified-ui／adversarial-authoring-performanceを実行した。初回と二回目の性能超過・前後比較は下に保持し、変動が恒久解消したとは扱わない。今回の全体E2Eは未実行。UI・保存形式・既存期待値・性能上限／timeout・workerは変更しない。

初回の関連E2Eは202成功・1失敗。selection／deletion／undo／redoの性能試験で中ボタンpanが178ms（上限175ms）となった。5662046をTEMPへGit archiveし、app・viewport・navigation・Profiler・serverの基準blob一致を確認して同じ試験を比較した。変更前は単独初回に選択160ms／150msで失敗、追加一回目は成功（pan137ms・矩形216ms）、二回目は矩形264ms／250msで失敗。変更後は単独初回の矩形252ms／250ms、追加二回も矩形282ms・266ms／250msで失敗した。両版で異なる操作の超過があり、測定変動の具体原因は未確定で、今回の接続だけを原因とは判断しない。コード・上限・入力条件を変えず関連203件を再実行した。TEMP cad-sketch-solving-{compare,repeat}-{current,baseline}*へ比較log／receiptを保持し、製品／E2E入力404fileのhash不変を再確認した。

関連203件の二回目も202成功・1失敗で、pan181ms／175msだった。製品／E2E入力404fileは不変。TEMPの診断用specだけに操作全体・action・二frame待ち・既存InteractionProfilerの計測を追加し、既存上限は維持した。この診断結果は正式な既存試験の代わりにしない。作業ツリーの診断初回はpan158ms・矩形280msで、pan／矩形にdependencies／parametersのworkはなかった。変更前の診断二回は矩形212msで成功し、変更後も一時配信コピーでは196ms／212msで成功した。配信コード・CSS・画像354fileを作業ツリーとバイト一致にしても成功し、実行commit情報を同じ値にしたコピー、同じ作業ツリーへ定数metadataを返す一時serverでも成功した。最後に通常serverへ戻した変更後診断もpan140ms・矩形200msで成功した。配信場所・Git情報取得だけを原因とは断定できない。比較条件の差と時間変動を調査したうえで、製品・テスト・上限を変えず既存関連203件を最終再確認し、全203件が成功した。正式試験のpan141ms／175ms、矩形217ms／250msを確認した。TEMP cad-sketch-solving-feature-final-{e2e.log,e2e-receipt.json,last-run.json,run.ps1}へ最終証跡を保持し、404fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認。以前の全588件の結果を今回の全体検証として流用しない。TEMP cad-sketch-solving-diagnostic*へ診断spec／config／server／logを保持する。

開始時の週枠使用17%／残量83%で停止条件未到達。main／origin/mainは5800850のまま、停止／releaseの最後に反映する。検証・差分確認・Commit／Push・develop統合後、残る生成階層を再確認する。次候補はGeometryCreation／Endpoint resolverとAuthoring基盤の共有境界。ただしhoisted snapshot callback、後段のhit query／BlankGesture、primitive入力と全Geometry編集・保存で使う実API参照を維持し、単に全作図commandを袋へ移す方法は取らない。

### 最新：Canvas入力へ操作基盤の実sessionを共有（2026-10-30、検証完了）

基準develop／origin/developはd562501。本単位はcodex/canvas-input-session-compositionで実施した。既存CanvasInteractionFeatureのoperation sessionsにcreateInputFeature／bindPointer／createKeyboardを加え、入力生成・後段Pointer bind・Keyboard生成に同じSelection／Hover／Pending／拘束対象／Lifecycle／Pointer／Previewを接続する。入力featureとKeyboardは既存factoryの実APIを返し、既存raw APIと生成・bind・start位置は変えない。入力用clearSnapは元の明示portを維持し、初期生成で使う遅延snap callbackとは区別する。Keyboardの二つの取消command callbackは操作固有の方針として残し、context menuの累積取消とは統合しない。stateや新しい可変接続、汎用app context、ファイル追加はない。

app.jsは2,040→2,039行（1行減）、非空白1,590→1,589行、root441文／関数98個／test hooks333行／可変参照三つ。入力生成の明示項目42→32、Pointer bind 11→10、Keyboard生成25→20で、合計78→62。行数減は小さいが、同じownerの状態参照16項目をrootが再指定する必要を除いた。TEMP cad-canvas-input-session-proof.cjsで残る全引数式とその他appのAST不変、共有接続式、四raw ownerの差分なしを確認した。hierarchy.cjsでは構築140文787非空白行、hooks333行、一文call関数92個116行、その他208文348行。200〜500行目標は未達で、全体目標はactiveのまま。

実ownerを使う追加単体では、同じPointerからの注記配置、現在Pendingへのpointer反映、Hatch previewとHover、明示入力snapの呼出し、生成時の照会なし、listenerの一度だけのstart／disposeを確認する。KeyboardはPending優先の一段取消、取消例外の同一性と未解除の状態、次の拘束対象取消、最新mode／PointerによるOffset確定を確認する。関連単体22件・全単体2,037件・構文620ファイルが成功。関連E2E250件が全成功（4.2分、exit 0、runner22610）。sketch-permissions／selection-zoom-shadow／free-instance／sketch-projection／command-panel／file-safety／unified-ui／unified-annotations／annotation-anchors／annotation-display-size／splineを実行した。TEMP cad-canvas-input-session-{check,unit,e2e}.log、proof.cjs、hierarchy.cjs、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保持。403製品／E2E入力fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空と自己起動server停止を確認した。この単位では全E2E未実行で、直前単位の全588件成功を今回の全体検証として流用しない。性能上限・timeout・worker・既存期待値・UI・保存形式は変更しない。

開始時の週枠使用16%／残量84%、検証後は使用17%／残量83%で停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。この単位の検証・差分確認・Commit／Pushとdevelop統合を先に完了する。次は残る初期化と機能所有者の境界を再確認する。小さな接続削減だけで数百行へ届くとは見積もらず、既存ownerを共有するまとまった機能の生成階層を優先する。

### 最新：Canvas操作基盤を三段階で組立て（2026-10-30、検証完了）

基準develop／origin/developは45a1ea5。本単位はcodex/canvas-interaction-foundationで実施した。src/application/canvas_interaction_feature.jsのCanvasInteractionFeature.createはLifecycle session→Selection feature／access→既存PointUsage→Hoverを生成する。createOperationSessionsはPreview→Pending→拘束対象→Pointer sessionを生成し、返されたcreateSelectionPresentationが同じSelection／Hover／拘束対象／Pointer／snapをHighlight・通常clearing・Document resetへ接続する。元の三箇所の生成時機と内部の生成順、後段command／hit／snap等への限定callbackを維持する。新しい操作state・汎用setter／可変app contextは持たず、既存ownerの実APIを返す。入力ルーティング・描画・保存読込は既存featureに残す。

app.jsは2,051→2,040行（11行減）、非空白1,600→1,590行、root直下447→441文・関数98個、test hooks333行、可変参照三つ。対象9生成・41portをrootの三生成入口・29portへ集約した。TEMP cad-canvas-interaction-foundation-proof.cjsで全接続式・元の生成順・その他appのAST不変・九raw ownerのGit blob不変を確認した。root未使用binding 0。hierarchy.{cjs,json}では構築140文788非空白行、hooks1文333行、一文call関数92個116行、その他208文348行（文外5行）。bootstrap-boundary-auditに三段階の図と再集計を追加した。hooksと短い委譲を全て除く仮定でも1,141非空白行が残り、200〜500行目標は未達である。

新しいcanvas-interaction-feature.test.jsは実Selection／Hover・PointUsage・Preview／Pending／拘束対象／Pointer・Presentationと、各段階の生成時のモデル／遅延callback照会なし、現在point役割／選択／権限／mode、同じtarget／pointer、offset取消時のpreview pointerだけの解除・独立した拘束対象の維持、通常clearingとDocument resetの異なる解除対象、snap例外時の同じerrorと途中状態を確認する。初回の新規試験ではDocument resetがPoint選択も解除すると仮定したが、元の実装はPoint選択を維持し、snap前後で解除対象も異なるため、新規期待だけを既存APIへ合わせた。既存期待値と操作本体は変更しない。関連単体21件・全単体2,035件・構文620ファイルと最終app構文再確認が成功（exit 0）。index／syntax／unit runner／unified-uiのsource期待一覧へ新module／testを登録し、正式モジュール構成とimplementation-mapも更新した。

全E2E588件がfilterなしで全成功（22.6分、exit 0、runner39966）。拘束dragの長時間回帰file（10.4分）を含め、作図／drag性能・通常／PNG描画・Annotation／Hatch／Spline・Sketch／Block／Instance・保存互換性・画像比較とUI等のtests/e2e全体を実行した。TEMP cad-canvas-interaction-foundation-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、source-snapshot.json、e2e-receipt.json、last-run.jsonへ証跡を保存。未追跡の新moduleを含む403製品／E2E入力file（app.js・index.html・src・tests/e2e・tests/fixtures・serve／Playwright設定）のhashと開始HEAD 45a1ea54c117が実行中不変であること、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server35240停止を確認した。コードは新moduleを含むworking treeで検証し、以前の全E2E結果を流用していない。初期化基盤の変更後の最新の全体結果であり、UI・保存形式・既存性能上限／timeout・worker・期待値は変更しない。既存333読込対象の順序不変、新module位置、334件のsource期待集合と実fileの存在、syntax／unitの三登録も確認した。

開始時は週枠使用15%／残量85%、検証後は使用16%／残量84%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この検証結果を記録してCommit／Pushし、developへ統合する。新moduleの位置は既存src/application配下とし、個々のediting ownerとUI／保存の責務を移さない。次も既存ownerを同じ生成階層へまとめ、別の巨大rootへ移して行数目標を達成したことにしない。 次候補は同じ操作sessionを使うCanvasCommandInputsの生成とpointer bindへの重複portで、今回のfull検証と統合を済ませてから実依存を確認する。

### 最新：SelectionとSketch編集権限の生成依存を同じfeatureへ集約（2026-10-30、検証完了）

基準develop／origin/developは273b172。本単位はcodex/selection-edit-accessで実施した。CanvasSelectionFeature.createEditingはSelection→scope query→SketchCommand.createEditAccess→identity selectionを生成する。権限は今生成した同じscope.selectionItemsを使い、appの未生成Selectionへのhoisted照会を不要にした。appは返されたaccessの四APIと生成済みscope.selectionSketchIdを接続し、selectionItems／selectionSketchIdの二つの委譲関数を除いた。旧createの五port注入APIと五field返却、createConstraintOperands／createPresentationは維持する。新しい可変接続参照やSelection／操作stateを追加しない。

app.jsは2,055→2,051行（4行減）、非空白1,604→1,600行、root直下449→447文・関数100→98個、test hooks333行、可変参照三つ。対象の権限生成はappから既存Selection featureへ集約した。TEMP cad-selection-edit-access-proof.cjsで旧権限11portとSelection生成5port、元のSelection／scope constructorとidentity以降の全feature処理のAST一致、その他appのAST不変、raw SketchCommandのGit blob不変と生成時に操作callbackを呼ばない構造を確認した。生成順はaccess→SelectionからSelection→scope→accessへ変わるが、access factoryは関数定義と凍結API返却だけで、初期scope・Selection・通知を変えない。root未使用binding 0。hierarchy.{cjs,json}では構築146文799非空白行、hooks1文333行、一文call関数92個116行、その他208文347行（文外5行）。数百行目標は未達のままとする。

canvas-selection-feature.test.jsへ実Selection／scope・SketchCommand access・identityを使う二つの境界試験を追加した。生成時のSketch照会／遅延snap・preview操作なし、同じ選択とscopeからの現在権限・active Sketch変更、locked identityを選択してから拒否する順序、default Sketch／operationとGeometry modeの短絡、作図拒否時の元のcleanup順、snap例外時の同じerrorとSelection・未実行preview／drawを確認した。既存テストの期待値は変更しない。関連単体21件・全単体2,033件・構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapでは、scopeの先行hoisted参照が必要という旧説明も現構成へ更新した。

関連E2E207件が全成功（3.0分、exit 0、runner22090）。sketch-permissions／selection-zoom-shadow／blocks／free-instance／sketch-projection／command-panel／file-safety／unified-uiを実行し、Sketch権限／拒否、通常／identity／矩形の選択・表示・zoom、投影／Block／Instance、保存再読込と通常UIを確認した。TEMP cad-selection-edit-access-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

週枠使用15%／残量85%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。次も単に別fileへ大きなrootを移すのでなく、共有ownerを同じ生成階層で組み立て、実際の初期化依存を減らす。後段clearSelection／表示更新・snap／previewのcallbackは元の実行時機を保ち、製品の保存形式／操作規則は変更しない。

### 最新：準備済みのSketch権限・作図Lifecycle APIを直接接続（2026-10-30、検証完了）

基準develop／origin/developはeff66c8。本単位はcodex/edit-operation-bindingsで実施した。SketchCommand.createEditAccess直後に四つの権限／作図拒否API、DrawOperationLifecycle.createSession直後にexit／active／cancel／isToolModeを同じ凍結APIから取得し、従来のapp名へ接続する。八つの純粋な委譲関数を除いた。Sketchの現在状態、Lifecycleの現在modeと後段bindへの委譲は既存ownerに残す。bind位置・開始／取消／reset・例外順は変更しない。早期登録に必要なselectionItems・履歴／command等のhoisted入口と独自判定は維持する。

app.jsは2,061→2,055行（6行減）、非空白1,610→1,604行、root直下455→449文・関数108→100個、test hooks333行、可変参照三つ。TEMP cad-edit-operation-bindings-proof.cjsで八経路の元callee・引数転送、生成ownerの直後での接続、全root直接参照が定義後であること、他のappのAST不変、両owner moduleのGit blob不変、accessのthis／arguments非依存、Lifecycleの無引数実操作とthis／arguments非依存を確認した。guard群の定義137行に対する最初の直接参照は180行以降、Lifecycle群は定義178行に対して321行以降。root未使用binding 0。hierarchy.{cjs,json}では構築147文802非空白行、hooks1文333行、一文call関数94個118行、その他207文346行（文外5行）。新module・global・操作stateを増やさない。小さな委譲の整理だけで数百行目標を達成したとは扱わない。

既存SketchCommandとDrawOperationLifecycleの関連単体31件・全単体2,031件・構文618ファイルが成功（exit 0）。単純な実API接続なので実装をなぞる追加試験は増やさず、既存の権限／拒否・mode／bind・取消／reset・部分状態／例外試験を維持した。編集時の改行混在はdiff検査で検出し、元の改行へ揃えて最終差分をappの八削除／二接続だけに限定した。正式モジュール構成とimplementation-mapを更新した。

関連E2E199件が全成功（3.6分、exit 0、runner31288）。adversarial-authoring-performance／sketch-permissions／command-panel／circular-authoring／centerline／blocks／free-instance／unified-uiを実行し、既存作図性能上限・権限／拒否、各作図の開始／確定／取消と履歴、Block／Instance・保存再読込と通常UIを確認した。TEMP cad-edit-operation-bindings-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

開始時は週枠使用14%／残量86%、検証後は使用15%／残量85%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。次は既存ownerの生成階層と通常／test公開境界を引き続き整理する。残るhoisted関数を一律にconstへ変えず、最初の利用と実APIのreceiver／default引数・状態読取りを個別に確認する。

### 最新：Sketch投影を同じ編集ownerから組立て（2026-10-30、検証完了）

基準develop／origin/developはd1c7e8a。本単位はcodex/sketch-projection-compositionで実施した。SketchProjectionFeature.createForEditingへ同じSketchContext・Geometry read／外観・ReferenceConstraintState・編集権限・Selection・DrawOperationLifecycle・ID・Hoverと限定操作を接続する。appの接続は36→24項目。投影先は同期済みeditingScopeBinding.currentへの明示reader、共有queryは従来のWorkspace scopeのままとし、混同しない。後段operand・RectangleSelectionQuery・snapの三callbackはappで生成して操作時にだけ初期化先を読む。ID採番とhover更新は同じownerのreceiver、hover解除は元の六fieldだけを維持する。旧createと既存query／command本体は変更しない。

app.jsは2,067→2,061行（6行減）、非空白1,616→1,610行、root直下455文・関数108個、test hooks333行、可変参照三つを維持する。TEMP cad-sketch-projection-composition-proof.cjsで全36portと各owner・型／ref計算・Geometry読取り・遅延callbackの由来、上記以外のappと既存SketchProjectionFeature全体のAST不変を確認した。root未使用binding 0。hierarchy.{cjs,json}では構築147文802非空白行、hooks1文333行、一文call関数102個126行、その他205文344行（文外5行）。新file・global・モデル／cache／sessionは追加しない。数百行目標は未達のままとする。

sketch-projection-feature.test.jsへ実Command／Queries・Geometry型／canonical ref・Selectionを使う二つの境界試験を追加した。生成時にscope・後段三callbackを読まないこと、同じ選択とsource参照／可視性・矩形readerのreceiver、Workspaceと異なる編集scopeへのInstance確定と同一Instanceの選択、現在active Sketchとcoverage、ID ownerのreceiverと一履歴、正規化例外時の既存の部分状態・同じerror、取消時のsource解除と六hover fieldだけの解除、作図拒否順を確認した。既存四テストの期待値は変更しない。関連単体6件・全単体2,031件・構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapを更新した。

関連E2E209件が全成功（3.0分、exit 0、runner64671）。sketch-projection／sketch-projection-compatibility-driver／sketch-permissions／free-instance／blocks／file-safety／unified-uiを実行し、通常投影・旧形式の読込／互換性・Shape edit guard、Sketch権限、Block／Instance・保存再読込と通常UIを確認した。TEMP cad-sketch-projection-composition-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

週枠使用14%／残量86%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。次も実依存を監査し、通常機能の組立てとtest APIの公開境界を適切なownerで整理する。後段constの参照を隠す汎用setter、Workspaceと同期済み編集scopeの一律化、取消／復元方針の一律化は行わない。

### 最新：注記テスト支援を同じ機能・表示ownerから組立て（2026-10-30、検証完了）

基準develop／origin/developは7030324。本単位はcodex/annotation-test-compositionで実施した。AnnotationTestDriver.createForFeatureは同じAnnotationFeatureのrenderer／dimensions／command、Geometry・外観／Annotation read・dimension display・Viewport・Selection／dragと限定照会を共有し、従来のcreateSupportへ接続する。appの接続は35→17項目。現在scopeと選択に応じたhitAnnotationElementを明示し、activeOnlyの判断を生spatial queryへ置換しない。寸法layoutはdimensionDisplay、drag観測はinspectのreceiverを維持する。既存の固定namespaceから定数・codec／formatを参照し、動的scopeやモデル値を複製しない。通常AnnotationFeatureは変更しない。

app.jsは2,073→2,067行（6行減）、非空白1,622→1,616行、root直下458→455文・関数108個、test hooks336→333行、可変参照三つ。rootで不要になったserializeAnnotation・ANNOTATION_SCREEN_PX_PER_MM・clampZoom・annotationTextWorldHeight・pushAnnotationの取込／定義を除いた。TEMP cad-annotation-test-composition-proof.cjsで全35portと型／renderer／外観・Viewport・readerの由来、操作時callbackとreceiverを照合し、他のapp／全test API公開箇所と既存AnnotationTestDriver全体のAST不変を確認した。root未使用binding 0。hierarchy.{cjs,json}では構築147文808非空白行、hooks1文333行、一文call関数102個126行、その他205文344行（文外5行）。数百行目標は未達でtest guardも維持する。

annotation-test-support.test.jsへ実Renderer・Viewport・Selection・Geometry型・codec／外観を使う二つの境界試験を追加した。生成時のscope／描画／hit照会なし、既存七公開名とgroup、同じ作成Geometryと選択・style templateの維持、現在注記／scope・表示倍率と画面座標、現在dragの同一参照、明示hit callback、寸法layoutのreceiverと実DistanceConstraint、同じhit／layout例外の伝播と無変更を確認した。既存二テストの期待値は変更しない。新規fixtureのViewport namespaceとownership観測keyを現行APIに合わせて修正した。関連単体12件・全単体2,029件・最終構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapを更新した。

関連E2E190件が全成功（3.1分、exit 0、runner47434）。unified-annotations／annotation-display-size／annotation-anchors／unified-ui／file-safetyを実行し、注記の表示倍率・引出線・拘束／移動／ドラッグ・式表示とBlock名前空間、保存再読込と通常UIを確認した。TEMP cad-annotation-test-composition-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

週枠使用14%／残量86%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。今後も既存ownerを用いる組立て階層を進め、通常機能の状態をtestingへ移さない。通常Annotationと拘束・参照注記の異なるscope、操作時readerとhit方針、取消・復元順を維持する。

### 最新：Blockのブラウザテスト支援を既存driverへ集約（2026-10-30、検証完了）

基準develop／origin/developはfe395f0。本単位はcodex/block-browser-supportで実施した。BlockTestDriver.createBrowserSupportは同じGeometry／modelTypes・Document／現在scope・Sketch／投影／読取り／Block照会・Selection／editor／配置／Solverと限定操作を共有し、作成fixture→editor support→観測support→拒否fixtureの順に生成する。後段createDimensionCasesは元の生成位置で読取り専用寸法→外部拘束fixtureを生成する。resets二件・observations五件・後段actions十三件を凍結したgroupで返し、appは既存の公開位置にspreadする。旧六生成入口は維持し、新file・global・製品model／操作stateを追加しない。通常機能の所有は各製品ownerに残す。

app.jsは2,082→2,073行（9行減）、非空白1,631→1,622行、root直下458文・関数108個、test hooks345→336行、可変参照三つ。対象六生成の延べ80接続を、共有39＋後段4の43項目に整理した。TEMP cad-block-browser-support-proof.cjsで全80portを元の型・Geometry／現在scope・投影・Block照会・readerへ解決して照合し、全公開APIの名前・順序、移管箇所以外のappと既存BlockTestDriver全体のAST不変を確認した。root未使用binding 0。hierarchy.{cjs,json}では構築147文808非空白行、hooks1文336行、一文call関数102個126行、その他208文347行（文外5行）。数百行目標は未達で、test guardも維持する。

block-editor-test-support.test.jsへ実Geometry型・Selectionと既存Block driver群を使う二つの境界試験を追加した。生成時の現在scope／Document／Solver照会なし、groupの全二十公開名と順序、作成Geometry／拘束と選択の同一参照・reset→fit→UI→draw、現在scope／hover／拘束commandと配置ownerのreceiver、現在投影を使う寸法生成とInstanceのSketch、取消例外の同じerror伝播・部分状態を確認した。既存テストの期待値は変更しない。関連単体8件・全単体2,027件・構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapを更新した。

関連E2E183件が全成功（2.7分、exit 0、runner73116）。blocks／block-geometry-fixed／free-instance／file-safety／unified-uiを実行し、Block作成／入れ子編集／取消／確定と投影・固有寸法／外部拘束、固定拘束・Instance、旧形式を含む保存読込と通常UIを確認した。TEMP cad-block-browser-support-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。通常機能の処理・保存形式・既存期待値・性能上限／timeoutは変更しない。

開始時は週枠使用13%／残量87%、検証後は使用14%／残量86%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。次も既存ownerを共有する生成の階層と公開境界を確認し、通常機能とtest fixtureの所有を混同しない。readerを操作時に評価する時機、Block編集scopeとDocument全体、異なる取消／復元方針を維持する。

### 最新：Canvasメニューを既存の編集ownerから組立て（2026-10-30、検証完了）

基準develop／origin/developはfcc6c37。本単位はcodex/context-editing-ownersで実施した。CanvasContextInteraction.createMenuの後段createEditingInteractionは、同じSelection／Selection scope・SketchContext／編集access・拘束選択照会・Block照会・寸法ドラッグ・メニュー取消・Clipboard・履歴・pointer・Viewport・投影の13所有者を明示して受け取る。24入口を生成時に各公開APIから捕捉し、既存createへ限定したcapabilityとして渡す。appの接続は58→47項目。所有者を操作時のservice locatorにせず、新しいSelection／menu／command stateを持たない。旧createInteraction／個別createも維持する。

app.jsは2,084→2,082行（2行減）、非空白1,633→1,631行、root直下461→458文・関数111→108個、test hooks345行、可変参照三つ。メニュー専用のhasCancellableCanvasCommand／cancelCanvasCommandFromContextMenu／hasCopyableCanvasSelectionという三つの単純委譲を削除し、不要になったBlockエラー照会と寸法groupのroot参照三つも除いた。TEMP cad-context-editing-owners-proof.cjsで全58portを元の所有者・純粋な委譲・aliasへ解決して照合し、上記以外のapp／既存CanvasContextInteractionのAST不変を確認した。root未使用binding 0。hierarchy.{cjs,json}で構築147文808非空白行、hooks1文345行、一文call関数102個126行、その他208文347行（文外5行）を再集計した。行数より既存ownerの共有と生成順を優先し、数百行目標は未達のままとする。

canvas-context-interaction.test.jsへ既存Menu／Target／Presentation／Entry／Actionsと実Selection／Hoverを使う二つの境界試験を追加した。早いMenu生成と後段生成では照会・操作をせず、明示的start後だけlistenerが動くこと、同じ選択・hover snapshotの復元、現在拘束への候補振分けと同じtarget／pointer、取消可能時の候補query省略、元の取消・編集guard・現在寸法groupの整列／通知／履歴順、生成後のowner method置換を読み直さないこと、dispose時listener解除を確認した。既存六テストの期待値は変更しない。関連単体8件・全単体2,025件が成功（exit 0）。正式モジュール構成とimplementation-mapを更新した。

関連E2E159件が最終コードで全成功（2.3分、exit 0、runner93861）。blocks／command-panel／sketch-permissions／selection-zoom-shadow／unified-uiを実行し、Canvas context menuの共通／対象別操作、重複候補preview／選択、Arc端点の拘束operand、取消とProperties・Drawing Order、Block／Sketch権限、Selection表示／ズームと通常UIを確認した。初回159件成功後に不要参照三つを整理し、最終構文618ファイル・同じ関連159件を確認し直した。実行中の製品／E2E入力は変更しない。TEMP cad-context-editing-owners-{focused,check,unit,e2e}.log、proof.cjs、hierarchy.{cjs,json}とcad-context-editing-owners-final-{check,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.jsonへ証跡を保存。最終製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server停止を確認した。この単位で全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

週枠使用13%／残量87%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。Menuの取消方針はCanvasCommandCancellation、KeyboardのEscapeはKeyboardInputに維持し、統合しない。次は既存owner間の段階的な生成／接続を引き続き監査し、通常機能の組立てとtest API公開境界を別々に整理する。単に短い委譲や空白を消して目標達成とは扱わない。

### 最新：数式参照入力の組立てをParameterEditorへ集約（2026-10-30、検証完了）

基準develop／origin/developはe3bd504。本単位はcodex/parameter-reference-inputで実施した。ParameterEditorの後段createReferenceInputは同じdocument／InputElement、draft、名前補完、識別子挿入、error／hintと言語設定を共有し、既存ExpressionInputControllerを元の位置で生成する。appからはTextAreaElement、Canvasの現在namespace、dimension input／pending、Canvas／座標変換／寸法hit／注記hitの8依存を明示する。Canvas namespaceは元の同期済みeditingScopeBinding.currentへのreaderを保持し、Parameterダイアログのdraftやworkspaceの値へ置換しない。ParameterNamespaceはfrozen APIで、同じensureDimensionParameter実関数を使用する。新file・global・session／listenerを追加しない。

app.jsは2,087→2,084行（3行減）、非空白1,636→1,633行、root直下461文・関数111個、test hooks345行、可変参照三つを維持する。対象接続は16→8項目。不要になったrootのparameterDraft・setParameterDialogError・insertIdentifierIntoExpressionInputの取込も除いた。TEMP cad-parameter-reference-input-proof.cjsで子への全16port式、namespace／型／readerの由来、他のapp／ParameterEditorのAST不変を確認した。root未使用binding 0。hierarchy.{cjs,json}で構築147文807非空白行、hooks1文345行、一文call関数105個129行、その他208文347行（文外5行）を再集計した。

parameter-editor.test.jsへ実ExpressionInputControllerを使う二つの境界試験を追加した。生成時のscope照会なし、dialog draftとCanvas namespaceの同一参照／不一致、現在言語、寸法名補完→event抑止→挿入／error解除／hint、注記の存在・Parameter判定、TextArea／距離入力、寸法と注記で異なる不一致の通知順、命名例外を同じerrorで伝播しeventを消費しないことを確認した。既存fixtureは型と依存を公開し挿入を観測可能にしただけで、既存三テストの期待値は維持した。追加試験の初回にstubのhint引数へ存在しないnormalを期待したため失敗し、新規期待だけを実APIに合わせた。関連単体12件・全単体2,023件・最終コードで構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapも更新した。

関連E2E156件が全成功（2.4分、exit 0、runner83192）。parameter-dialog-controller／unified-annotations／unified-ui／file-safety／free-instanceを実行し、Parameter dialogとCanvas参照、注記表示・式入力と保存再読込、file URL起動、Block／Instance名前空間と通常UIを確認した。TEMP cad-parameter-reference-input-{focused,check,unit,e2e}.log、run.ps1、source-hashes.json、proof.cjs、hierarchy.{cjs,json}、e2e-receipt.json、last-run.jsonへ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server7412停止を確認した。この単位では全E2Eは未実行。直前Scene単位の全588件成功を今回の全体結果として流用しない。UI・保存形式・既存期待値・性能上限／timeoutは変更しない。

週枠使用13%／残量87%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。今回の再監査では通常処理のroot関数は最大4行で大半が委譲、主な残量は構築・接続とhooksであることを確認した。数百行へは未到達であり、既存ownerを共有する組立て階層を引き続き検討する。Context menuとKeyboardでは異なる取消方針、Block／GeometryとAnnotationでは異なる求解・復元scopeを保持し、一括の汎用contextへ置き換えない。次はこれらの初期化段階・owner共有とテストAPI公開境界から実依存を確認する。

### 最新：円中心十字線の作図組立てを既存authoringへ集約（2026-10-30、検証完了）

基準develop／origin/developは83aa8d8。本単位はcodex/circle-cross-authoringで実施した。BasicDrawingTools.createAuthoringの後段createCircleCenterCrossへ、既存Geometry生成・拘束挿入、SketchContext、Selection、preview／snap、開始guard・取消・mode・共通通知の接続を集約した。appは元の生成位置でEditingCheckpoint、Sketch連鎖求解・結果判定、最小方向長、選択数照会、解析無効化だけを明示する。primitive toolset用の遅延checkpointを流用せず、同じcaptureGeometry／restoreGeometryの実関数を渡す。commandの開始／作図／失敗復元／履歴・保存形式は変更しない。新file・global・操作stateを追加しない。

app.jsは2,093→2,087行（6行減）、非空白1,642→1,636行、root直下461文・関数111個、test hooks345行、可変参照三つを維持する。対象のapp接続は23→6項目。TEMP cad-circle-cross-authoring-proof.cjsで子への全23port式の一致、他のapp／BasicDrawingToolsのAST不変を確認し、root未使用bindingは0。hierarchy.{cjs,json}で構築147文809非空白行、hooks1文345行、一文call関数105個129行、その他208文348行（文外5行）を再集計した。単なる委譲削除だけでは数百行へ届かず、既存ownerを共有する組立て階層を引き続き検討する。

basic-drawing-tools.test.jsへ実CircleCenterCrossCommand／Geometry型を使う二つの境界試験を追加した。生成時の照会・操作なし、現在Sketchの変更、同じSelection／Geometry参照、十字線と八拘束の生成・一履歴、求解／依存求解／結果判定失敗時の同じ配列・Geometry参照と採番復元、作図拒否時の取消順を確認する。primitive checkpointは照会すると例外になるままで、混用していない。関連単体35件・全単体2,021件・構文618ファイルが成功（exit 0）。正式モジュール構成とimplementation-mapを更新した。

関連E2E167件が全成功（3.0分、exit 0、runner93200）。centerline／circular-authoring／unified-ui／phase0-characterization／sketch-permissions／file-safety／adversarial-authoring-performanceを実行し、十字補助線の通常／複数事前選択・Undo／Redo・保存再読込、円弧作図、file URL起動とUI・画像比較、Sketch権限、ファイル安全性、既存作図性能上限を確認した。TEMP cad-circle-cross-authoring-{focused,check,unit,e2e}.log、run.ps1、source-hashes.json、e2e-receipt.json、last-run.json、proof.cjs、hierarchy.{cjs,json}へ証跡を保存。製品／E2E入力402fileのhash不変、receipt exitCode 0／listeners 0、last-run passed／failedTests空と自己起動serverの停止を確認した。この単位では全E2Eは未実行で、直前Scene単位の全588件成功を今回の全体結果として流用しない。性能上限・timeout・既存期待値は変更しない。

開始時は週枠使用12%／残量88%、検証後は使用13%／残量87%で停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。この単位をCommit／Pushしてdevelopへ統合する。次は引き続き実依存を再監査し、作図以外も含めて同じ所有者を共有する生成・接続を機能単位でまとめる。三つの後段接続や異なる復元・取消方針を隠す汎用contextは導入しない。

### 最新：同じCanvas workspaceのGeometry Sceneを一括生成（2026-10-30、検証完了）

基準develop／origin/developはef069e9。本単位はcodex/canvas-geometry-sceneで実施した。Canvas workspaceが返すcreateSceneが、同じcontext／Viewport／Surface／export frameと同じSketch・外観・Geometryのread ownerから、GeometryDisplay→InteractionOverlayRenderer→DrawingBounds→DrawingFitを元の順で生成する。実geometry／overlay／bounds／fitをfrozen bundleで返し、個別factoryとappのconsumerは維持する。後段のGeometry drag・Spline編集・Annotation boundsは従来の遅延callback／hoisted入口のまま。新state・cache・listenerやmutable contextは作らない。

app.jsは2,104→2,093行（11行減）、非空白1,642行、root直下465→461文・関数111個、test hooks345行。対象構築4→1、引数46→24。TEMP cad-canvas-geometry-scene-proof.cjsで全46portとnested callback、同じWorkspaceのctx／Viewport／Surface／export rendererの由来、元の生成順、実四APIの返却、他のapp／既存CanvasDisplay全体およびraw七moduleの不変、root未使用binding 0を確認した。不要になったrootのcreateDrawingFit・resolvedLoopBounds・Selection照会の取込も整理した。

canvas-display.test.jsへ実Geometry／Overlay／Bounds／Viewport fit／export rendererを使う二つの境界試験を追加した。生成時のquery／描画なし、同じ可視性での描画と範囲、全図形と可視図形の区別、現在active Sketch、同じViewportへのfitと実PNG frameによる描画状態切替、Point／Line参照と座標の無変更、query例外時のViewport無変更とoverlay描画例外時の元のSurface cleanupを確認した。既存fixtureはライブラリの任意差替えだけを追加し、既存期待値は変更しない。関連単体44件・全単体2,019件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

全E2E588件がfilterなしで全成功（22.5分、exit 0、runner84802）。製品の通常／PNG描画、Block／Sketch／Annotation／Hatch／Spline、保存互換性と画像比較、drag／authoring性能とUI等のtests/e2e全体を実行した。TEMP cad-canvas-geometry-scene-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、source-snapshot.json、hierarchy.{cjs,json}、tested-blobs.jsonへ証跡を保存。402の製品／E2E入力file（app.js・index.html・src・tests/e2e・tests/fixtures・serve／Playwright設定）のhashとHEAD ef069e91d313が実行中不変であること、receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server10728停止を確認した。このScene変更後の最新の全体E2E結果であり、過去のreleaseや後続変更の結果とは区別する。UI・求解／描画アルゴリズム・モデル／保存形式・既存性能上限／timeout・期待値は変更しない。

週枠使用22%／残量78%で開始し、検証後のusage tool最新表示は使用12%／残量88%。停止条件未到達。全体目標はactive・未完了でmain／origin/mainは5800850を維持する。hierarchy再集計ではroot構築147文815非空白行、hooks345行、単一call関数105個129行、その他208文348行（文外5行）。hooksと短い委譲を全て除く仮定でも1,168非空白行が残り、200〜500行へは未到達。既存ownerを共有する組立て階層を進め、単なるfactory一覧や別の巨大rootへの移動を避ける。

### 最新：固定操作・表示の静的型を同じnamespaceから接続（2026-10-30、検証完了）

基準develop／origin/developは7ffca03。本単位はcodex/fixed-model-type-wiringで実施した。FixedToggleCommandのoperand／Selection生成とPropertiesTestDriverの固定観測は、明示したmodelTypesから必要なconstructorを生成時に捕捉する。個別constructorの明示を優先し、旧注入APIや部分生成を保持する。appは同じ既存GeometrySolver namespaceをこの三生成とToolbarView.createIconsのtypesへ渡す。暗黙のglobal照会や独自型registry・新型を追加しない。

app.jsは2,110→2,104行（6行減）、非空白1,653行、root直下465文・関数111個、test hooks345行。型の個別指定12→namespace引数4、rootの不要な型取込五つを除いた。TEMP cad-fixed-model-type-wiring-proof.cjsで六constructor defaultとicon六型が元と同じ参照先であること、他の依存・操作本体とapp全statement、ToolbarView全体の不変、root未使用binding 0を確認した。静的な型の配線と、guard・現在scope／Selection・checkpoint・求解・通知／履歴の実行時依存を区別した。

fixed-toggle-command.test.jsへ実Geometry型・固定拘束とToolbar icon／固定観測を組み合わせる二つの境界試験を追加した。生成時の操作なし、operand／batchの実constructor・対象参照の共有とicon／instanceofによる観測、生成後にnamespaceの型getterが例外になっても操作中に再照会しないこと、明示constructor優先、失敗したbatchの配列／Point状態の復元と履歴なしを確認した。既存fixtureは生成引数の任意差替えだけを追加し、既存期待値は変更しない。関連単体29件・全単体2,017件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapを更新した。

関連E2E223件が全成功（3.2分、exit 0、runner80736）。既存UI、Block、phase0保存互換性／描画比較、Sketch権限／投影／Tree可視性、固定command、Block内図形の固定を実行した。TEMP cad-fixed-model-type-wiring-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server37296停止、app／command／観測driver三つのhash不変を確認した。今回は関連223件であり、最新コード全体のE2Eとは扱わない。UI・モデル／保存形式・求解／復元規則・性能上限／timeout・既存期待値は変更しない。

週枠使用22%／残量78%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。静的なlibrary namespaceは明示した引数であり、可変なapp contextへの置換ではない。機能の組立て階層・起動と公開境界に残作業があり、型配線や小callbackの整理だけで200〜500行へ到達したとは扱わない。

### 最新：空編集画面へのViewport復帰をCanvas表示側へ集約（2026-10-30、検証完了）

基準develop／origin/developはf671a23。本単位はcodex/empty-viewport-resetで実施した。Block編集用にappで直接実装していた空画面のViewport復帰を、既存CanvasDisplay.createDrawingFit.resetEmptyViewportへ集約した。現在Canvasのrectを一度読み、同じViewportへinitialScale→X中央→Y中央を三回のupdateで適用する。appのinitialScaleは従来と同じCSS_PX_PER_MM。Block commandは同じ実methodを元の時機に呼び、scope・session・UI・履歴は従来のownerに残す。

app.jsは2,115→2,110行（5行減）、非空白1,659行、root直下465文・関数111個、test hooks345行。TEMP cad-empty-viewport-reset-proof.cjsで、同じ初期倍率を渡すこと、元のcallback本体と三更新順、新しい直接bindingが初期化後に一か所から使われること、他のappとCanvasDisplay全体およびraw Viewport／Block二command／CanvasNavigation四moduleの不変を確認した。getterやsetterを追加して循環を隠さず、新state・context・fileを追加しない。

canvas-display.test.jsへ実Viewportを使う二つの境界試験を追加した。生成時の読取りなし、最新のCanvasサイズ・倍率復帰と中心配置、0サイズ、返値undefinedとdraw／hintなしを確認した。rect例外で無変更、width例外で倍率のみ、height例外で倍率とXのみ更新済みという元の途中状態と同じ例外伝播も確認し、複数patchをまとめる変更は行わない。既存期待値は変更しない。関連単体45件・全単体2,015件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新し、既存の範囲fit説明へ空編集用APIと計算責務を追記した。

関連E2E189件が全成功（2.7分、exit 0、runner63397）。既存UI、Block、phase0保存互換性／描画比較、Sketch編集／移動、表示可視性、ファイル操作安全性を実行した。TEMP cad-empty-viewport-reset-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server23296停止、app／CanvasDisplayのhash不変を確認した。今回は関連189件であり、最新コード全体のE2Eとは扱わない。UI・モデル／保存形式・求解規則・性能上限／timeout・既存期待値は変更しない。

週枠使用21%／残量79%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。既存ownerに属する具体的な処理をappから除く段階であり、残る上位機能の組立て・起動と公開境界には引き続き作業がある。小callbackの整理だけで200〜500行へ届くとは見積もらず、全体目標を現在の中間成果で完了扱いにしない。

### 最新：Documentファイル検証の組立てと公開APIを既存driverへ集約（2026-10-30、検証完了）

基準develop／origin/developは8b3df20。本単位はcodex/document-file-test-apiで実施した。DocumentTestDriver.createFileApiが、同じDocument名・serializeModel・File sessionを使う名前／ファイル観測とimport／load fixtureを組み立て、観測三メソッドとfixture二メソッドをfrozenな二groupとして返す。appはtest flag内でのみ生成し、元の公開位置へ展開する。snapshot生成のstructuredClone(serializeModel())本体もdriverへ移した。History・Sketch fixtureや通常機能のstate／保存処理は取り込まない。

app.jsは2,121→2,115行（6行減）、非空白1,664行、root直下465文・関数111個、test hooks351→345行。対象構築4→1、引数18→14。TEMP cad-document-file-test-api-proof.cjsで四factoryの全18port、元の相対生成順、五つの公開名／順序と実method、snapshot本体、既存driver全体と他のapp全statementの不変を確認した。遅延query・File作成・import／loadは元の操作時に実行し、純粋な二factoryの生成だけを前の二factoryと同じ場所へ寄せる。test hooks内の未使用binding 0も確認した。

document-test-driver.test.jsへ実File・FileSessionとraw driverを使う二つの境界試験を追加した。生成時の読取りなし、liveな名前／title／handleと読込後scope、返却snapshotやload時cloneの独立性、実FileのJSONとimport await／計測、history→UI→draw→scope順、loadのfailure返値とimport／直列化例外の伝播・モデル無変更を確認した。既存期待値は変更しない。関連単体6件・全単体2,013件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapを更新した。

関連E2E186件が全成功（3.2分、exit 0、runner4367）。既存UI、ファイル操作安全性、Block、phase0保存互換性／描画比較、authoring性能／復元を実行した。TEMP cad-document-file-test-api-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server10556停止、app／driver二つのhash不変を確認した。今回は関連186件であり、最新コード全体のE2Eとは扱わない。通常機能のUI・モデル／保存形式・求解規則・性能上限／timeout・既存期待値は変更しない。

週枠使用20%／残量80%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。test APIは責務groupごとに限定依存と公開境界を整理し、全driverを受け取る巨大contextや通常stateのtestingへの移管を避ける。上位の機能組立て・起動段階にも残作業があり、200〜500行の全体目標を現在の中間成果で完了扱いにしない。

### 最新：Sketch TreeのDocument行表示用readerを表示側へ集約（2026-10-30、検証完了）

基準develop／origin/developは27fa985。本単位はcodex/sketch-tree-object-readersで実施した。SketchTreeObjects.createForDocumentが、同じPointUsage・ConstraintAnalysis・ConstraintRedundancy・ReferenceConstraintState・SketchProjectionQueries・readServices.hatchesと静的moduleから、従来の行表示へ実readerを接続する。ControllerのcreateWithDocumentObjectsはこの入口を使う。既存createと明示portの優先を維持し、index／HTML／summary／Selection／hoverやTree操作、view／menuの生成・bind／start、二つのscopeは変更しない。新state・解析cache・context・fileを追加しない。

app.jsは2,123→2,121行（2行減）、非空白1,670行、root直下465文・関数111個、test hooks351行。Object表示用port21→12。TEMP cad-sketch-tree-object-readers-proof.cjsで、十四defaultの元の参照先と五ownerの初期化順、残る明示port、不要になった取込二つ以外のapp全statementとraw Objects全体不変、Controllerの差分が生成入口だけ、root未使用binding 0を確認した。物理行の削減は小さいが、行表示の照会元をUI owner内で組み立てる境界を明確にした。

sketch-tree-presentation.test.jsへ二つの境界試験を追加した。実Geometry型・数値書式・寸法判定・Hatch表示値と行表示を使い、生成時の照会なし、点の分類とObject同一性、現在の投影／解析／重複／参照エラー・Hatch境界の反映、明示引数の優先、例外時の配列／要素の無変更を確認した。既存fixtureの生成だけを任意差替え可能にし、既存期待値は変更しない。関連単体35件・全単体2,011件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapを更新した。

関連E2E238件が全成功（3.4分、exit 0、runner80420）。既存UI、Treeの可視性／削除／移動／権限、Block、Hatch、Spline、phase0保存互換性／描画比較を実行した。TEMP cad-sketch-tree-object-readers-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server36412停止、app／Objects／Controllerのhash不変を確認した。今回は関連238件であり、最新コード全体のE2Eとは扱わない。UI・モデル／保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用19%／残量81%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。Treeの表示と編集の責務は分離したまま、上位の機能組立てには残作業がある。200〜500行の目標を小さな引数整理だけで達成できるとは見積もらず、実ownerの共有・操作と照会・起動段階を優先して次の境界を監査する。

### 最新：Geometry dragの編集環境への接続を機能内へ集約（2026-10-30、検証完了）

基準develop／origin/developは3411cfe。本単位はcodex/geometry-drag-editing-compositionで実施した。GeometryDragFeature.createForEditingへ、SketchContext・SolveScopeQuery・SketchSolving・Checkpoint・GeometryCreation・GeometryReadServicesとViewport／Pointer／Profilerの接続を集約した。静的なArc endpoint計算とhypot2は既存moduleから捕捉し、倍率とsolve計測は操作時に同じownerを読む。既存のcreateを保持し、同じ実featureを返す。新しいsession・model・mutable contextやsetterは作らない。

app.jsは2,130→2,123行（7行減）、非空白1,672行、root直下465文・関数111個、test hooks351行。root生成引数49→34。TEMP cad-geometry-drag-editing-composition-proof.cjsで、全49portの元の参照先とcallback／引数の一致、32個の直接bindingの初期化順、他のapp全statement／既存feature全体とraw module六つのAST／source不変、不要になった取込二つの削除、root未使用binding 0を確認した。既存のSolveScopeQuery実体とconstrained Annotationの追加変数を保持する。

geometry-drag-feature.test.jsへ実drag Plan／Editing／Solver／Command、実Pointer capture helper・Profilerを使う二つの境界試験を追加した。生成時のscope／倍率／通知なし、最新の倍率・Sketch・scopeとPoint参照、mark→capture／解除→release、activeな時だけsolve計測、一回の履歴、失敗時の同じsnapshot復元、例外時のPointer解放・onEndと計測／session終了を確認した。既存fixtureの生成だけを任意差替え可能にし、既存六件の期待値は変更しない。関連単体47件・全単体2,009件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapを更新した。

関連E2E214件が全成功（13.8分、exit 0、runner86508）。既存UI、Block、Sketch投影、Parameter dialog、拘束drag回帰群、phase0保存互換性／描画比較、派生pattern、Splineを実行した。Fillet・Offset chain・航空機形状等の反復dragと実Pointer／Undoを含む。TEMP cad-geometry-drag-editing-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server32936停止、appとfeature二つのhash不変を確認した。今回は関連214件であり、最新コード全体のE2Eとは扱わない。UI・求解／snapshot／復元規則・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用18%／残量82%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。現在の単位は既存の機能と編集ownerの境界を明示する段階であり、34portの接続も残る。200〜500行へは未到達で、次も機能間の共有ownerと生成段階を見て、巨大contextや単なるfactory一覧へ包む移動を避ける。

### 最新：求解とParameter安定化を実ownerへ直接接続（2026-10-30、検証完了）

基準develop／origin/developは4f9fbc0。本単位はcodex/solve-operation-bindingsで実施した。SketchSolvingの結果状態三入口と求解四入口、およびParameterStabilization.stabilizeを、実owner生成直後のreadonly bindingへ接続した。八つの転送関数を除き、求解・依存Sketchの順序・Parameter反復・値復元・結果Mapの実装は変更しない。初期化より前にcallbackとして必要なclearSketchSolveStateはhoisted入口を保つ。

app.jsは2,135→2,130行（5行減）、非空白1,679行、root直下471→465文・関数119→111個、test hooks351行。TEMP cad-solve-operation-bindings-proof.cjsで8 bindingのowner／method一致と全利用が初期化後であること、元のrest引数転送、frozen API／receiverとargumentsへの非依存、他のapp全statementおよびraw owner二module不変、root未使用binding 0を確認した。低影響の接続整理のため新しい模倣testは追加せず、既存の関連単体16件・全単体2,007件・構文618ファイルが成功（exit 0）。正式なモジュール構成とimplementation-mapを更新した。

関連E2E194件が全成功（13.0分、exit 0、runner13022）。既存UI、Block、Sketch投影、Parameter dialog、拘束drag回帰群、phase0保存互換性／描画比較を実行した。Fillet・Offset chain・航空機形状の複数位置／方向／速度の反復dragと実Pointer／Undoを含む。TEMP cad-solve-operation-bindings-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server33592停止、appとraw owner二つのhash不変を確認した。今回は関連194件であり、最新コード全体のE2Eとは扱わない。UI・求解規則・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用17%／残量83%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。bootstrap-boundary-auditへ同じsourceの構成再集計を追記した。構築150文840非空白行、hooks351行、単一call関数105個129行で、hooksと短い委譲を全て除く仮定でも1,199非空白行が残る。次は実機能の共有ownerと生成段階を優先して監査し、小さな転送関数整理の反復だけで200〜500行に届くとは見積もらない。巨大contextやsetterへの移動で達成扱いにしない。

### 最新：寸法ラベルと描画を同じScene依存から生成（2026-10-29、検証完了）

基準develop／origin/developはe3dd458。本単位はcodex/dimension-scene-compositionで実施した。既存DimensionDisplay.createForSceneが、同じ寸法外観owner／SketchContextを使って実DimensionPresentation label API→従来のDimensionDisplay APIを生成し、その実体をfrozen bundleとして返す。NumberDisplayとDimensionQueriesの静的な書式／測定APIも同じmoduleから接続する。元のDimensionDisplay.createと各描画／入力／Traversal／PreviewのAPIは維持し、新しい状態やsetterを持たない。

app.jsは2,139→2,135行（4行減）、非空白1,684行、root直下473→471文・関数120→119個、test hooks351行。対象の二factoryのroot引数15→8。状態を読まないラベル生成だけを早期から既存描画生成位置へ遅らせ、最初のconsumerより前に実labelを直接捕捉した。不要なmeasuredDimensionValue取込とrootのlabel転送関数を除き、root未使用binding 0。TEMP cad-dimension-scene-composition-proof.cjsで全十五portの対応、直接labelの初期化順、他のappと既存DimensionDisplay全体のAST不変、raw DimensionPresentation／NumberDisplay／DimensionQueries／AppearanceQuery四moduleの不変を確認した。label→描画本体の相対生成順は維持し、model・外観・Canvasの読取りは実行時に行う。

dimension-display.test.jsへ二つの境界試験を追加した。実外観query／Placement／Layout／Painterとlabelを使い、生成時の照会なし、現在Sketch・外観のprefix／precision／suffix・色とextension overshootが同じownerへ追従すること、同じPoint参照・Canvas状態の復元、外観例外の伝播と図形／寸法の無変更、解決済み外観を渡す経路を検証した。既存fixtureの生成だけを任意差替え可能にし、既存期待値は変更しない。関連単体21件・全単体2,007件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新し、mapの旧hoisted label説明を直接接続へ修正した。

関連E2E187件が全成功（2.7分、exit 0、runner13712）。既存UI、複数寸法、dimension prefix、Slot寸法、Block、非表示可視性、phase0保存互換性／描画比較、注記表示寸法を実行した。TEMP cad-dimension-scene-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server32980停止とsource二つのhash不変を確認した。今回は関連187件であり、最新コード全体のE2Eとは扱わない。UI・数値書式・寸法／描画計算・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用16%／残量84%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。Canvas表示controlsは既に自身の状態とbind段階を持つため、別のfactory一覧へ包み直さず、本単位は同じSketch／外観を共有する寸法生成を選んだ。次も実ownerの共有と純粋な生成／起動の順序を監査し、巨大contextやsetterで初期化循環を隠さない。200〜500行の全体目標は未達であり、現在の中間成果で完了扱いにしない。

### 最新：注記の参照先照会をAnnotation機能から生成（2026-10-29、検証完了）

基準develop／origin/developはeaca5c4。本単位はcodex/annotation-anchor-compositionで実施した。既存AnnotationFeature.createAnchorQueryへSketchContext・GeometryReadServices・PointUsage・Selection・遅延viewportScaleを渡し、実AnnotationAnchorQueryを生成する。Geometry解決・可視性・点利用とSketch関係は同じ実ownerから捕捉し、raw queryへ渡すgeometryは従来の五readerに限定する。生成は従来の早期位置を維持し、まだ存在しないViewport・現在scope・Selectionを照会しない。後段の描画／編集commandへ渡す実queryのmethodと、既存の個別factoryを維持する。

app.jsは2,142→2,139行（3行減）、非空白1,689行、root直下473文・関数120個、test hooks351行。rootの照会生成port12→5。不要になったPointUsageの取込二つも除き、root未使用binding 0を確認した。TEMP cad-annotation-anchor-composition-proof.cjsでroot／localのreadonly ownerとmethodの参照元を辿り、十二portとgeometry五readerの対応、他のapp全体／初期化順と既存AnnotationFeature全体のAST不変、raw AnnotationAnchorQuery・GeometryReadServices・AppearanceQuery三moduleの不変を確認した。新しいAnnotation・Selection・cache・mutable contextを追加しない。

annotation-anchor-query.test.jsへ実AnnotationAnchorQueryとGeometry型を使う二つの境界試験を追加した。生成時の照会なし、操作時の倍率／可視性／PointUsage・active Sketch／参照可能性とSelection、Geometry reader交換、geometryRefと参照同一性、anchorの再解決と元のstartへのfallback、照会例外時の配列と要素の無変更を確認した。既存の期待値は変更しない。関連単体20件・全単体2,005件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E268件が全成功（4.3分、exit 0、runner22594）。既存UI、注記、Annotation anchors、leader外観、自由テキスト式／drag、Spline、phase0保存互換性／描画比較、Blockを実行した。TEMP cad-annotation-anchor-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server11456停止とsource二つのhash不変を確認した。今回は関連268件であり、最新コード全体のE2Eとは扱わない。UI・照会順と計算・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用15%／残量85%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。引き続き、機能をまたぐ同じownerの重複接続と、appに残す起動順の接続を区別して監査する。通常機能のstateをtestingへ移したり、巨大contextやsetterで初期化循環を隠したりしない。200〜500行の全体目標は未達であり、現在の小さな分離だけで完了扱いにしない。

### 最新：拘束対象とSelectionの接続をSelection機能へ集約（2026-10-29、検証完了）

基準develop／origin/developは2fdfeac。本単位はcodex/constraint-selection-compositionで実施した。CanvasSelectionFeature.createConstraintOperandsが、同じSketchContextで実ConstraintCandidates→ConstraintOperandsを元の順序で生成し、実candidates／operandsとSelection→操作対象・対象session→Selectionの二入口を返す。現在Selectionはfeature内の同じ実体で、外部依存はtargets・pointer・solver・許容誤差の四つに限定した。候補判定と値表現は既存constraints module、対象session・Selection・Pointerの状態は既存ownerに残す。新state・UI／履歴通知・setterを追加しない。

app.jsは2,145→2,142行（3行減）、非空白1,692行、root直下476→473文・関数122→120個、test hooks351行。元の二factoryのroot引数9→4。TEMP cad-constraint-selection-composition-proof.cjsで全生成portの対応、二変換の本体、他のappと従来SelectionFeature全体のAST不変、二つの新しい直接bindingの初期化順、不要になったSketch照会取込二つの削除とroot未使用binding 0、raw candidates／operands／Selection／Pointer四moduleの不変を確認した。ConstraintTargetSessionの早期acceptTarget callbackは従来どおり後段のconstraintOperandValuesを遅延参照する。候補・値のconstは既存callbackで早期捕捉される契約と、新たな変換入口の初期化後の利用を区別して監査した。

canvas-selection-feature.test.jsへ、実Selection／ConstraintTargetSession／Pointer・候補・値を使う二つの境界試験を追加した。生成中のSketch照会やsolver hint読取りなし、選択Point／Arc endpointの参照と重複除外、対象sessionから同じSelectionへの反映、Sketch関係変更と最新PointerによるSpline parameter／endpoint、変換例外時のSelection／対象operand配列不変、UI通知なしを確認した。既存fixtureのSketch読取りだけを任意差替え可能にし、既存期待値は変更しない。関連単体25件・全単体2,003件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E248件が全成功（3.8分、exit 0、runner96229）。既存UI、Annotation anchors、対称拘束、Sketch投影、Block、Spline、phase0保存互換性／描画比較、Sketch権限を実行した。TEMP cad-constraint-selection-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server9236停止とsource二つのhash不変を確認した。今回は関連248件であり、最新コード全体のE2Eとは扱わない。UI・状態遷移・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用13%／残量87%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。次も拘束・Selection・入力・描画等の共有ownerと構築段階を監査し、domainの値・判定にUIや編集stateを持ち込まない。rootの構築・起動とtest API公開には残作業があり、200〜500行の全体目標を現在の中間成果で達成扱いにしない。

### 最新：Keyboard生成を共有Canvas入力機能へ統合（2026-10-29、検証完了）

基準develop／origin/developはc324732。本単位はcodex/canvas-keyboard-compositionで実施した。既存CanvasCommandInputs.createFeatureのcreateKeyboardから、Pointerと同じmode reader・Geometry Instance・Annotation command／drag・Selection・UI通知を実KeyboardInputへ接続する。Sketch移動・menu・shortcut・text入力判定・固有の確定操作とpending／constraint sessionは後段の明示portに残す。Selection.hasSelectionとInstance参照元command.finishも同じfrozen ownerから捕捉する。生成／startは元の後段のままで、createFeature時にKeyboard生成やstate照会・listener登録を行わない。

app.jsは2,147→2,145行（2行減）、非空白1,695行、root直下476文・関数122個、test hooks351行。Keyboardへのroot引数35→25、共通10portを再利用する。TEMP cad-canvas-keyboard-composition-proof.cjsで全35引数の対応と二method aliasの参照元、他のapp全statement／start順、既存Pointer組立てのAST不変を確認した。KeyboardInput・KeyboardInteractionController・CanvasCommandCancellation三moduleは不変。Escapeは一つずつ優先して取消し、Canvas menuは複数対象を順に取消す既存方針を維持し、両者のcancel実装を共通化しない。新mode・Selection・sessionやmutable contextは追加せず、既存の個別factoryも残す。

canvas-command-inputs.test.jsへ実Annotation／Instance入力・Selection・KeyboardInput／KeyboardInteractionControllerを組み合わせる二つの境界試験を追加した。Pointerで始めた注記handleを同じKeyboardから解除し、同じSelectionも解除できること、同じInstance参照元commandとAnnotationの完了、操作時のpending優先／constraint取消と例外、生成時の照会なし、明示startと重複登録なし、外部listenerを残すdisposeを確認した。取消callbackの引数なしという元の契約も維持する。既存期待値は変更していない。関連単体23件・全単体2,001件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E229件が全成功（3.6分、exit 0、runner53671）。既存UI、Sketch移動／編集、Annotation anchors、free Instance、派生pattern、参照画像、command panel、phase0保存互換性／描画比較を実行した。TEMP cad-canvas-keyboard-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server22984停止とsource二つのhash不変を確認した。今回は関連229件であり、最新コード全体のE2Eとは扱わない。UI・入力優先順位・保存形式・性能上限／timeout・既存期待値は変更しない。

週枠使用12%／残量88%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。今回の行数減少は小さいが、入力経路をまたぐ同じownerの重複接続を除いた単位である。次も機能の生成／起動とtest API公開を監査し、巨大contextや汎用setterで循環を隠す変更はしない。200〜500行の全体目標は未達であり、現在の中間成果で完了扱いにしない。

### 最新：入力計測のテストAPIをCanvasTestDriverへ集約（2026-10-29、検証完了）

基準develop／origin/developはd64be0b。本単位はcodex/interaction-profile-test-apiで実施した。既存CanvasTestDriver.createInteractionProfilingへ実ProfilerとPointerMoveSchedulerの二ownerを明示して渡し、計測開始／停止・frame統計reset／取得の四つのブラウザテストAPIをまとめた。appは既存test flag内の最後で生成し、元の公開位置へ展開する。生成はObjectを返すだけで状態を読まない。計測stateと入力queue／coalescingは従来の診断／UI ownerに残し、新session・globalや通常機能の移管を行わない。

app.jsは2,158→2,147行（11行減）、非空白1,697行、root直下476文・関数122個、installTestHooksは362→351行。TEMP cad-interaction-profile-test-api-proof.cjsでowner名とflush aliasを対応させた四method本体のAST不変、test flag・他のapp全体・公開property順、既存CanvasTestDriver全体と生Profiler／Scheduler二moduleの不変を確認した。startのflush→Profiler.start、停止と統計の戻り値、flush例外でstartしない手順を維持する。巨大な公開API Objectをcontext付きで丸ごと移す構成にはしない。

canvas-test-driver.test.jsへ実InteractionProfiler／PointerMoveSchedulerを使う二つの境界試験を追加した。計測開始前の保留入力を新profileへ混ぜないこと、frame id 0の取消、同じqueueのcoalescing／draw統計と最新pointer、停止結果と再停止時null、flush失敗では既存profileを失わず新しい計測を始めないことを確認した。既存の期待値は変更していない。関連単体20件・全単体1,999件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E136件が全成功（2.5分、exit 0、runner68648）。四APIの全E2E利用元であるadversarial-authoring-performanceと、既存UI、phase0保存互換性／描画比較を実行した。TEMP cad-interaction-profile-test-api-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server37564停止とsource二つのhash不変を確認した。今回は関連136件であり、最新コード全体のE2Eとは扱わない。UI・保存形式・診断集計・性能上限／timeout・既存期待値は変更しない。

週枠使用11%／残量89%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。今後もtest APIは同じowner／寿命を使う支援role単位で整理し、通常機能のstateやモデル編集の本体をtestingへ移さない。rootの構築・起動の依存も引き続き監査し、200〜500行の未達を転送や公開aliasの整理だけで完了扱いにしない。

### 最新：描画範囲を合わせる操作をCanvasDisplayへ統合（2026-10-29、検証完了）

基準develop／origin/developは7abf6d1。本単位はcodex/canvas-drawing-fitで実施した。既存CanvasDisplay.createが返すcreateDrawingFitへDrawingBoundsとactive Sketch readerを接続し、Sketch／全図形／可視図形の範囲を同じViewportへ合わせる三つの実処理を集約した。境界の計算はDrawingBounds、倍率制限・中心配置はCanvasViewportのままで、旧三関数の本体と引数既定値をそのまま移した。appはDrawingBounds生成後に機能を生成し、早期CanvasNavigationへ渡す可視図形用の入口だけをhoisted委譲として残す。追加のmutable slot・setter・描画／履歴通知を作らない。

app.jsは2,164→2,158行（6行減）、非空白1,708行、root直下476文、root関数124→122個。TEMP cad-canvas-drawing-fit-proof.cjsで三関数全体のAST不変、従来のCanvasDisplay処理と他のapp全statementの不変、Viewport／DrawingBounds／CanvasNavigation三moduleの不変、二つの直接bindingが初期化後にだけ使われることを確認した。新機能の生成では既存frozen APIのmethodを捕捉するだけで、境界・現在Sketch・Canvasサイズを照会しない。

canvas-display.test.jsへ二つの境界試験を追加した。実Viewportで生成時の照会／変更なし、active Sketchと境界の操作時読取り、既定余白96と明示余白、全図形／可視図形の区別、空境界のfalseと無変更、倍率制限と中心座標、fit自体が描画／hintを行わないことを確認した。実CanvasNavigationから同じfitへ遅延接続し、二回目の中ボタン入力でだけfit→hint→drawとなること、照会例外ではViewportを変えず描画しないことも検証した。既存fixtureのfit callbackだけを任意差替え可能にし、期待値は変更しない。関連単体22件・全単体1,997件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E194件が全成功（2.8分、exit 0、runner27486）。既存UI、phase0保存互換性／描画比較、Block、file safety、Canvas zoom入力、選択／zoom／shadow、非表示可視性、PNG出力を実行した。TEMP cad-canvas-drawing-fit-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server31876停止とsource二つのhash不変を確認した。今回は関連194件であり、最新コード全体のE2Eとは扱わない。UI・保存形式・可視性・性能上限／timeout・既存期待値は変更しない。

週枠使用10%／残量90%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。境界照会とヒット照会も監査したが、読取りserviceへ編集やViewport変更を持ち込まず、今回の表示範囲操作はCanvas機能の所有とした。次も共有する実ownerと生成段階を基準に構築・起動とtest API公開を整理する。三つのroot nullable参照と必要な遅延委譲を一括setterで隠さず、200〜500行の未達を小さな削減だけで完了扱いにしない。

### 最新：履歴操作を実コントローラーへ直接接続（2026-10-29、検証完了）

基準develop／origin/developは7b48e07。本単位はcodex/history-operation-bindingsで実施した。HistoryController.createFeatureのcaptureDocumentとcontrollerのactive／resetBlock／resetDocument／undo／redoを生成直後かつ全consumerの前に捕捉し、六つのroot転送関数を除いた。同じ実closureを共有し、現在Block履歴の動的な選択、Documentを明示的に初期化する対象、label既定値initial、Undo／Redoの引数非依存、戻り値と例外・通知順は維持する。早期Block構築から渡すcreateBlockEditHistoryとrecordHistory、History生成後のToolbarへ通知するupdateHistoryButtonsは必要なhoisted委譲として残した。

app.jsは2,178→2,164行（14行減）、非空白1,714行、root直下481→476文、root関数130→124個。TEMP cad-history-operation-bindings-proof.cjsで六bindingが不変で全参照が初期化後であること、引数と既定値の一致、実methodのreceiver／arguments非依存、他のapp全statementのASTとHistoryController moduleの不変を確認した。新たな履歴stack・復元flag・scope snapshotやglobalは追加しない。直接接続へ置換する単位であり、初期化順のために必要な委譲を一律に消さない。

関連単体28件・全単体1,995件・構文618ファイルが成功（exit 0）。EditHistory、HistoryRestoration、PresentationFeatureの既存検証を実行した。単なる接続位置を固定する新テストや既存期待値の変更は加えていない。モジュール構成とimplementation-mapへ直接接続と残す早期委譲を記録した。

関連E2E198件が全成功（3.4分、exit 0、runner2536）。既存UI、Block編集、phase0保存互換性／描画比較、file safety、Parameter dialog、Sketch編集／移動、adversarial-authoring-performanceを実行し、高密度図面のUndo／Redoも元の性能上限で成功した。TEMP cad-history-operation-bindings-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server7356停止とapp hash不変を確認した。今回の関連198件は最新コード全体のE2Eとは区別する。UI・保存形式・性能上限／timeout・テスト期待値は変更していない。

週枠使用10%／残量90%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。次も残る機能の構築・起動とtest API公開の境界を監査する。直接接続可能なquery／commandでも初期化順・receiver・引数加工を個別に検証し、stateful ownerを別のmutable contextで隠さない。数百行の全体目標は未達であり、転送整理だけで達成したとは扱わない。

### 最新：外観・描画照会を実ownerから直接接続（2026-10-29、検証完了）

基準develop／origin/developは7e13172。本単位はcodex/appearance-query-bindingsで実施した。GeometryReadServicesのGeometry／Dimension／Annotation外観とGeometryPresentationのcommand targets／Sketch styleが返す十二の実照会を、生成後かつ最初のconsumerより前に捕捉し、同名のroot転送関数を削除した。対象methodはfrozen ownerのclosureでreceiver／arguments objectに依存しない。生成時には照会を実行せず、現在scope・表示設定・cache・mode・Panel選択を操作時に読む構造は維持する。初期化順のために残る遅延委譲へ一律に適用しない。

app.jsは2,185→2,178行（7行減）、非空白1,728行、root直下488→481文、root関数142→130個。TEMP cad-appearance-query-bindings-proof.cjsで十二bindingの不変性と全参照が初期化後であること、他のapp全statementのAST不変、実照会methodにthis／arguments依存がなく元moduleが不変であることを確認した。新しい機能・state・global・context・adapterを追加しない。既存の所有者とconsumerを直結し、不要なhoisted転送の層を除く単位であり、機能そのものを新fileへ分割したとは扱わない。

関連単体59件・全単体1,995件・構文618ファイルが成功（exit 0）。既存の外観、GeometryReadServices、GeometryPresentation、GeometryDisplay、DocumentWorkspaceの検証を実行した。この低影響の接続整理だけを固定する新テストや、既存期待値の変更は加えていない。モジュール構成とimplementation-mapへ直接接続と遅延readerの区別を記録した。

関連E2E212件が全成功（3.2分、exit 0、runner84366）。既存UI、非表示可視性、注記、leader外観、注記表示寸法、phase0保存互換性／描画比較、PNG出力、Hatch、Sketch投影を実行した。非表示Block内部Sketchの中心線を外側で隠す既存回帰も含む。TEMP cad-appearance-query-bindings-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server28096停止とapp hash不変を確認した。今回は関連212件であり、最新コードの全体E2Eとは扱わない。UI・保存形式・性能上限／timeout・テスト期待値は変更していない。

週枠使用9%／残量91%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。残るquery・commandの一文委譲にも直接接続可能なものがあるが、owner生成時機、receiver、引数加工と部分的構築の契約を個別に確認する。200〜500行の全体目標は未達であり、小さな転送整理だけで届くとは扱わない。次も機能単位の構築・起動とtest API公開の境界を監査する。

### 最新：トリム生成を共有作図機能へ統合（2026-10-29、検証完了）

基準develop／origin/developは9fa6827。本単位はcodex/trim-authoring-compositionで実施した。既存BasicDrawingTools.createAuthoringへcreateTrimを追加し、同じ現在scope・Geometry・SketchContext・PointUsage・最小長さ・倍率・preview・UI／履歴通知を実TrimFeatureへ接続する。appに残すのは参照照会、専用checkpoint、hit照会／編集・投影権限、Parameter安定化／許容誤差と分析更新の九依存。primitive作図用のcheckpointとトリム用Geometry checkpointは別のまま、生成位置は従来の後段を保持する。Trimのquery／編集／commandや既存作図の実装は変更せず、新session・mutable context・listenerは追加しない。

app.jsは2,189→2,185行（4行減）、非空白1,735行。対象root引数27→9。TEMP cad-trim-authoring-composition-proof.cjsで全引数の対応、元のapp全体の他statementと構築位置、既存BasicDrawingTools全体のAST、raw Trim四moduleの不変を確認した。倍率は従来と同じviewport.scaleを操作時に読み、scopeも動的な同じWorkspace readerを使う。今回の小さな削減をもって数百行の目標達成とは扱わない。

trim-feature.test.jsのfixtureに任意生成入口を加え、実TrimQuery／TrimEditing／TrimCommandとGeometry・ID・checkpointを使う二つの境界試験を追加した。他の作図constructorだけを非稼働にし、生成時のscope照会なし、倍率／scope交換への追従、拘束参照の引継ぎ、成功時のSelection／preview解除と履歴、失敗時の同じPoint・配列内容・ID復元と履歴なし、primitive用checkpointを誤用しないことを確認した。既存期待値は変更していない。関連単体28件・全単体1,995件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E205件が全成功（2.9分、exit 0、runner69494）。既存UI、phase0保存互換性／描画比較、Sketch権限、Block、Hatch、円弧作図、中心線、Splineを実行した。加えてadversarial-authoring-performance全12件が成功（46.7秒、exit 0、runner94100）し、高密度図面のトリム／Fillet／Offsetを含む入力性能を確認した。合計217件は関連検証であり、最新コード全体のE2Eとは区別する。TEMP cad-trim-authoring-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、performance-run.ps1、通常／performanceのe2e-receipt.jsonとlast-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。両receipt exitCode 0／listeners 0、両last-run passed／failedTests空、自己起動server13404／29820停止とsource二つのhash不変を確認した。UI・保存形式・性能上限／timeout・テスト期待値は変えていない。

週枠使用9%／残量91%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。rootに残る実装の大半は一文委譲と構築・接続であり、最大の残る関数は362行のテストAPI組立てである。引き続き機能の起動段階と所有者の境界を監査し、API全体を巨大context付きで別fileへ移すだけの変更は行わない。残る三つのnullable参照の初期化順を維持する。

### 最新：Toolbar表示と入力の共有依存を同じ機能から接続（2026-10-29、検証完了）

基準develop／origin/developは8e415b6。本単位はcodex/toolbar-input-compositionで実施した。既存PresentationFeature.createToolbarからcreateEditingBinding／createDrawingBindingを返し、Toolbar表示と同じDocument・DrawOperationLifecycle・ConstructionCommand・Geometry mode判定・UI通知を既存ToolbarViewの実bindingへ接続する。appは専用操作だけを追加で渡し、編集入力／作図入力の生成とbindは元の別々の位置に残す。新しいsession・listener・可変contextは追加しない。低水準factoryと独立したdisposeも維持する。

app.jsは2,190→2,189行（1行減）、非空白1,739行。対象の延べroot引数21→14。TEMP cad-toolbar-input-composition-proof.cjsで全引数の対応、既存Presentation処理とraw ToolbarView moduleの不変、他のapp全体のASTとbind順の不変を確認した。元の共有ownerの捕捉を再利用し、earlyな生成段階でDOM／操作stateを読まない。行数の削減自体は小さく、数百行へ進めるには残る機能の初期化段階とテストAPIの組立てを引き続き監査する必要がある。

presentation-feature.test.jsへ実ToolbarView／Lifecycle sessionを使う二つの境界試験を追加した。入力生成時の登録なし、別々のbind時機と重複防止、クリックによる同じmodeの表示反映、native handler receiver、共有Construction command、独立したdispose、削除のGeometry mode短絡と成功時だけのUI→描画、失敗時の例外伝播を確認した。既存の期待値は変更していない。関連単体30件・全単体1,993件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapも更新した。

関連E2E232件が全成功（3.3分、exit 0、runner55946）。既存UI、Toolbar layout、phase0保存互換性／描画比較、注記、Sketch投影、Hatch、中心線、円弧作図、Block、Flyout、メニューを実行した。TEMP cad-toolbar-input-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server29324停止とsource二つのhash不変を確認した。今回の関連232件を最新コードの全体E2Eとは扱わない。UI・保存形式・性能上限／timeoutは変更していない。

週枠使用8%／残量92%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を維持する。残る三つのnullable参照は初期化順を保持しており、setterで循環を隠す変更はしない。次は機能単位の起動段階と実行時依存を監査し、既存ownerを包むだけの再分割や巨大contextへ集約する変更は避ける。

### 最新：Sketch移動commandと移動中のTree入力を同じ機能から生成（2026-10-29、検証完了）

基準develop／origin/developは1f99364。本単位はcodex/sketch-move-input-compositionで実施した。既存SketchEditingFeature.createMoveWithInputがcreateMoveで作った実際のcommandと、そのactive状態を読むSketchTreeController.createMoveInputBindingを組み合わせて返す。appは同じ位置でcommandを既存の後段参照へ公開してから入力をbindする。既存createMoveの単独利用と任意のrefresh差替えは残す。移動先選択のdraft／モデル編集／履歴は既存command、listenerは既存bindingが所有し、active値のコピーや新しいmutable stateを加えない。

app.jsは2,190→2,190行（0行変化）。対象生成2→1、延べroot引数8→7。TEMP cad-sketch-move-input-composition-proof.cjsで既存の三factory、raw command／入力module、元の六move portとdocumentの不変、command公開後にbindする順序、root未使用binding 0を確認した。入力factoryは生成中にlistenerやscopeを読まない既存の形を保つ。中間のreadonly command参照は、既存nullable参照への公開をbind前に保つための接続であり、別のcommandやoperation stateではない。line削減ではなく、移動と専用入力の組合せを一つの所有者へ揃える単位とした。

sketch-editing-feature.test.jsへ二つの境界試験を追加。実際の移動commandを使い、生成時の登録なし、六種eventの同じcapture登録、Tree内許容とTree外抑止、確定後の解除と同じPoint参照、scope交換での解除、同じhandlerのdispose、入力bind例外後もcommandが利用できることを確認した。既存fixtureのmove生成だけを任意差替え可能にし、既存期待値は変えていない。関連単体11件・全単体1,991件・構文618ファイルが成功（exit 0）。モジュール構成とimplementation-mapへ責務と初期化順を記録した。

関連E2E237件が全成功（3.3分、exit 0、runner43591）。Sketch移動／編集／権限／Tree可視性／Tree削除／投影、Block、既存UI、phase0保存互換性／描画比較、command panelを実行した。TEMP cad-sketch-move-input-composition-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server17636停止とsource二つのhash不変を確認した。今回は関連237件であり、前回の全体587件成功を現在の全体結果とは扱わない。UI操作・保存形式・性能上限／timeout・既存期待値は変更していない。

Sketchの早期scope接続は未生成menu／移動commandを許容する既存の順序を持つため、三つのroot nullable参照は維持した。これらをsetterで隠すのではなく、機能の生成・更新・終了と同じscopeの依存を引き続き監査する。週枠使用8%／残量92%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を保持する。数百行の達成を装う空白圧縮や単なるfactory一覧の移動は行わない。

### 最新：寸法操作とドラッグfixtureの静的モデル型を実行時portから分離（2026-10-29、検証完了）

基準develop／origin/developは53e727c。本単位はcodex/test-model-type-dependenciesで実施した。テスト支援だけで使うconstructorをappの先頭のbindingへ持ち上げている箇所を監査し、まずDimensionTestDriver.createSupport().createInteractionとGeometryDragTestDriver.createResponsiveFixtureへ明示的なmodelTypesを導入した。appは既存GeometrySolver namespaceを渡し、driverのglobal参照を増やさない。必要な型を入口で一度だけ捕捉し、scope／Selection／solver／draw等は従来の実行時portのままにする。既存の個別constructor引数は優先して利用し、型供給元を省略する既存の部分的構築も維持する。型の供給元へモデルや操作stateを詰めない。

app.jsは2,194→2,190行（4行減）。LineCircleDistanceConstraint／ConcentricRadiusDifferenceConstraint／ParallelConstraint／PerpendicularConstraintの四つのroot取込を除き、二つの呼出しで五つのconstructor引数を二つの型供給元へ置換した。TEMP cad-test-model-type-dependencies-proof.cjsで、二つのdriver module全体が二入口の引数定義以外はAST不変、実行時portと公開hookの対応が不変、必要な五型の対応・root未使用binding 0を確認した。新たな暗黙のGeometrySolver global参照はない。fixture本体・Geometry参照・求解・履歴・保存値は変更していない。

dimension-interaction-test-support.test.jsとgeometry-drag-test-driver.test.jsへ各一件の境界試験を追加。明示的な型供給元と個別注入の双方で同じconstructor実体を使うこと、型を一度だけ捕捉して供給元の後の変更を受けないこと、個別constructorが指定されたら型getterを読まないこと、現在scopeの交換を従来どおり読むことを確認した。既存responsive fixtureの型portだけを任意差替え可能にし、元の期待値を維持した。関連単体14件・全単体1,989件・構文618ファイルが成功（exit 0）。責務と依存はモジュール構成とimplementation-mapへ記録した。

関連E2E146件が全成功（2.6分、exit 0、runner14617）。利用hookを検索し、既存UI、adversarial-authoring-performance、寸法prefix、view visibility、toolbar layoutとphase0保存互換性／描画比較を実行した。TEMP cad-test-model-type-dependencies-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server34736停止とsource三つのhash不変を確認した。今回は関連146件であり、前回の全体587件成功を現在の全体結果とは扱わない。性能上限・timeout・操作期待値を変えていない。

最新appは2,190行、非空白1,740行、root直下488文・関数142個、条件付きtest hooks362行、可変参照三つ。週枠使用7%／残量93%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を保持する。静的な型／codecの依存と実行時scopeを区別しつつ、次も責務と生成段階を監査する。数百行へ寄せるために無関係な型や状態を巨大contextへ束ねず、既存ownerを包み直すだけの変更もしない。

### 最新：注記Parameter入力の評価対象と全Sketch安定化を既存Parameter ownerへ集約（2026-10-29、検証完了）

基準develop／origin/developは2024666。本単位はcodex/annotation-parameter-inputで実施した。appに残っていたannotationOwner付き表示用寸法の評価対象選別をParameterNamespace.evaluateEditingExpressionDraftへ移し、従来名の評価portへ接続する。実寸法は元のconstraint、注記ownerを持つ表示値はnullを既存evaluateDimensionExpressionDraftへ渡す。既存の直接評価API・式エンジン・数値範囲は変更しない。また注記Parameter editorの全Sketch安定化callbackを、既存ParameterApplication.createEditingSupport.stabilizeDocumentへ接続した。共有するのは同じactive Sketchと編集中scopeの非Root全Sketchの安定化だけであり、注記のcheckpoint／復元／履歴はAnnotationParameterCommandに残す。

app.jsは2,197→2,194行（3行減）。TEMP cad-annotation-parameter-input-proof.cjsで評価adapterの本体を識別子の対応付けだけで比較し、既存namespace内26関数、ParameterApplication module、安定化の式の不変を確認した。root未使用binding 0。新しいmutable state・module・global依存・script順変更は加えず、入力ごとの意味判断と重複した安定化式を既存ownerへ配置した。

parameter-namespace.test.jsへ二つの境界試験を追加。注記表示値と実寸法の評価の違い、既存直接API、循環検出、signedAngle optionと明示namespace、所有者判定→現在namespace取得の順、所有者getterの元の例外、未確定式／寸法値／注記本文の不変を確認した。関連単体43件・全単体1,987件・構文618ファイルが成功（exit 0）。仕様のモジュール構成とimplementation-mapへ責務を記録した。

関連E2E332件が全成功（4.8分、exit 0、runner52389）。Parameter dialog、既存UI、注記／anchor、Block、phase0保存互換性／描画比較、自由テキスト式／drag、Sketch権限、ボルト径、free Instance、複数寸法／Slot寸法、派生patternを実行した。TEMP cad-annotation-parameter-input-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server28880停止と製品source二つのhash不変を確認した。今回は関連332件であり、前回の全体587件成功を現在の全体結果とは扱わない。既存期待値・UI操作・保存形式・性能閾値／timeoutは変更していない。

PNGの後段参照も調査したが、現状はPending取消・ファイル／mode制御・Canvas frame／入力・panelが別段階で接続されている。参照だけを移すhostやproviderを加える案は採用せず、今回の製品コードは変更していない。将来はcommandの生成・実行・取消を既存PNG／Canvas ownerの責務と照合してから選ぶ。残るroot参照三つを単なるsetterで隠さない。

最新appは2,194行、非空白1,744行、root直下488文・関数142個、条件付きtest hooks362行、可変参照三つ。週枠使用5%／残量95%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を保持する。次も通常機能の生成／更新／終了と同じscopeの依存を監査し、既存ownerを包み直すだけの変更や空白圧縮では数百行の達成としない。

### 最新：command panelの生成・Canvas更新と入力readerをPresentationへ接続（2026-10-29、検証完了）

基準develop／origin/developは39d1398。本単位はcodex/command-panel-presentationで実施した。PresentationFeature.createCommandPanelsが既存CommandPanel.createFeatureを元の後段で生成し、完成したderivedPanel／commandPanelを保持する。CanvasRefreshへの既定readerと、入力bindingのreadCommandPanelを同じ所有者へ接続し、appにあった二つの可変参照とCanvas更新用の重複readerを除いた。モデルやcommandのdraftをPresentationへ移さず、汎用setterや状態を隠すだけのcontextは追加しない。CommandPanel／CanvasRefresh本体、panel内のroutingと各commandの確定・取消は変更していない。

app.jsは2,199→2,197行（2行減）、rootの可変参照は五つから三つ（pngExportCommand／sketchMoveCommand／sketchContextController）。TEMP cad-command-panel-presentation-proof.cjsで元の23portの受渡し、共有documentの同一性、二つのUI moduleの不変、rootの未使用binding／初期化前直接参照0を確認した。panel生成のroot引数は23→22となり、documentはすでにPresentationへ注入した同じものを使う。行数だけの移動ではなく、生成・描画更新・入力からの読取を同じ表示ownerへ揃える単位である。

presentation-feature.test.jsへ二つの境界試験を追加。生成前にDOM／panelを読まないこと、Canvas更新前後の実体と選択値、panel update→注記入力同期→derived選択→cache描画の順、入力readerが同じcommandPanelを返すこと、生成途中で不完全なpanelを公開しないことと例外伝播を確認した。既存の明示reader差替えも維持する。関連単体14件・全単体1,985件・構文618ファイルが成功（exit 0）。仕様のモジュール構成とimplementation-mapへ責務と後段接続を記録した。

関連E2E259件が全成功（3.9分、exit 0、runner30771）。command panel、既存UI、Hatch、派生pattern／free Instance、PNG、注記／anchor、phase0保存互換性／描画比較を実行した。TEMP cad-command-panel-presentation-{focused,check,unit,e2e}.log、proof.cjs、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server29624停止と製品source二つのhash不変を確認した。今回は関連259件であり、前回の全587件成功を現在の全体結果とは扱わない。既存期待値・UI操作・保存形式・性能上限／timeoutは変更していない。

最新appは2,197行、非空白1,747行、root直下489文・関数143個、条件付きtest hooks362行。週枠使用4%／残量96%、停止条件未到達で全体目標はactive・未完了。main／origin/mainは5800850を保持する。残る三つの後段参照と機能単位の生成・更新・終了、通常入力／描画／test APIの共通依存を監査し、同じscopeのportだけをまとめる。数百行の達成を装うための空白圧縮や既存ownerを包み直すだけの変更は行わない。

### 再開：Hatchの外観とパターン原点の純粋な照会を既存データownerへ移管（2026-10-29、検証完了）

週枠残量97%で再開。最新develop／origin/developはdd83203で、前回release 5800850の後に非表示Block Sketchの補助図形表示修正が加わっていることを確認した。mainはdevelopの祖先、tracked treeはclean、worktreeはC:/dev/cadだけだった。この既存修正を基準にcodex/hatch-display-valuesを作成した。前回のHatch候補から、hatchAppearanceForDisplayとhatchPatternOriginの関数本体を既存HatchDataへそのまま移した。HatchDataはすでにAppearance.normalizeHatchAppearanceへ依存しており、新しいmodule・namespace・runtime port・script順の変更を加えない。appは同じ静的関数を各既存ownerへ注入する。

app.jsは2,208→2,199行（9行減）。二つの純粋な関数とappで不要になったnormalizeHatchAppearance取込を除いた。TEMP cad-hatch-display-values-proof.cjsで移した二関数と既存HatchData四関数のAST不変、rootの未使用binding 0を確認した。保存値の正規化や移行、pattern原点の投影計算を変更していない。原点はtruthyなら同じObject／値を返し、falsy時だけ新しいfallbackを返す。投影のgetterをcacheせず呼出しごとに読み、例外をそのまま伝える。責務配置をモジュール構成とimplementation-mapへ記録した。

document-elements.test.jsへ二つの境界試験を追加。外観getter一度の読取、元の値を変えない正規化と戻り値の独立性、live外観交換、nullish時の既定値、原点の参照同一性と交換、独立したfallback、例外伝播、patternOriginを保存に追加しないことを確認した。関連単体30件・全単体1,983件・構文618ファイルが成功（exit 0）。既存の期待値やUI操作・保存形式を変えていない。

関連E2E219件が全成功（3.0分、exit 0、runner31495）。Hatch、既存UI、phase0保存互換性／描画比較、Block、派生pattern／free Instance、view visibilityを実行し、dd83203の非表示Block補助図形の回帰ケースも含めた。TEMP cad-hatch-display-values-{focused,check,unit,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server28644停止と製品source二つのhash不変を確認した。この単位は関連219件であり、前回10/24の全587件成功を最新コードの全体結果に流用しない。

最新appは2,199行、非空白1,749行、root直下491文・関数143個、条件付きtest hooks362行、可変参照五つ。数百行への全体目標はactive・未完了。週枠使用4%／残量96%、停止条件未到達。main／origin/mainは5800850を保持し、停止／releaseの最後に反映する。次も通常入力・描画・test APIの生成と同じscopeの依存を監査し、機能の開始・更新・終了を所有者へ揃える。既に分離したものを包み直すだけの変更や、循環を隠すsetter・巨大contextを増やす変更は避ける。

### 停止地点：最新全体検証とmainへの最終反映（2026-10-24）

週枠使用51%／残量49%を確認したため、ユーザー指定どおり新規分離を停止した。製品コードの最終commitは4dbdc87、検証対象developはe84648b3c5f914457760388b980c2e29ede7ff3b。前回main df5aef2のapp.js 2,738行から2,208行へ、今回の再開区切りで合計530行減った。停止記録では製品コードを変更せず、app.jsは2,208→2,208行（0行変化）。数百行のcomposition rootという全体目標は未完了であり、一時停止として扱う。

最終の全E2E587件が22.5分で全成功（exit 0、runner42711、2026-10-24 12:24:53 JST終了）。対象を絞らず、性能上限・600000ms timeout・既存期待値を変えずに実行した。同じ製品コードの直前検証では構文618ファイル・全単体1,980件も成功している（cad-tool-navigation-presentation-{check,unit}.log）。関連E2Eだけを全体成功に読み替えず、e84648bの現物で全ケースを確認した。最終E2E中は333個の製品sourceのSHA256とHEADが不変だった。

TEMP cad-refactor-oct24-final-{run.ps1,e2e.log,e2e-receipt.json,last-run.json,source-hashes.json,head.txt,metrics.json,root-audit.json}へ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server29336停止を確認済み。フィレット3,744・Offset10,296・航空機1,872・coupled-lines5,304・水平936・垂直936、合計23,088previewは失敗0。各最大時間は30.4／60.9／193.4／28.8／18.4／121.7ms。前のrun途中でユーザーが電源に接続しており、時間差をコードによる性能改善とは断定しない。既存のUI・計算・Geometry参照・.jot2d保存互換性を維持する。

この停止記録をCommit／Pushし、developへ統合・Pushした後にmainを最後に反映・Pushする。直ちにdevelopへ戻ってmainをff-onlyで取り込みPushし、local／originのmainとdevelop四つのcommitが一致すること、mainがdevelopの祖先であること、tracked working treeがcleanであること、runtime-version.jsが最終commitを示すことを確認して目標をpausedにする。最終release commit IDはGitの現物と完了報告を参照する。統合済みのこの記録branchもlocal／remoteから削除する。新しい製品変更は加えない。

再開時はusage、Git状態、worktree、remote main／developと祖先関係、runtimeを確認し、最新developから新しい作業branchを作成する。終了済みbranchを再使用しない。main反映後の同期を最初に確認し、200〜500行の目安や責務境界を縮小せず継続する。現在のappは2,208行、非空白1,756行、root493文、root関数145個（うち単一callのforwarder138個）、条件付きtest hooks362行。単なる空白圧縮やforwarderの移動で達成を装わない。

残るrootの可変参照はpngExportCommand／sketchMoveCommand／sketchContextController／commandPanel／derivedPanelの五つ。現在scopeと初期化段階が異なるため、getter／setterや巨大mutable contextで隠すのでなく、各機能の開始・更新・終了と組立ての所有を確認する。次の候補としてHatchの外観／pattern原点の純粋な照会を調査したが、停止条件到達で未実装。patternOriginはBlock／派生投影のgetterから計算され、保存項目を増やさず戻り値のObject同一性と照会順を守る必要がある。HatchData／Appearance／HatchGeometryQueryの既存責務を再確認してから決める。通常入力・描画とtest APIの共通依存も、機能単位の公開境界と同じscopeのportだけをまとめる。既に分離したownerを包み直すだけの変更は避ける。

### 最新：メニューとTool展開表示の起動・Toolbar同期をPresentationへ集約（2026-10-24、検証完了）

基準develop／origin/developはcf54e41。本単位はcodex/tool-navigation-presentationで実施した。PresentationFeature.createToolNavigationがApplicationMenusの生成、起動前のclose公開、menu start→ToolFlyouts生成→flyout startの接続順を所有する。ToolFlyoutsのnullable参照とToolbarの既定syncも同じPresentation ownerへ集め、appの可変bindingと同期callbackを除いた。通常のmenu／flyout実装、ツール実行ボタン、表示・操作仕様は変更しない。明示的なsyncFlyouts注入は引き続き利用できる。新しいsetterやscope contextを追加せず、同じUIの参照とその生成・起動・同期をまとめた。

app.jsは2,211→2,208行（3行減）。対象の生成3→2、延べ引数11→5、未使用binding／初期化前直接参照0（TEMP cad-tool-navigation-presentation-audit.cjs）。probeのproof.cjsでツールactivation callback、sync式、menu start→flyout生成→flyout startの順、二つのview moduleの不変を確認した。appのcloseAppMenusは従来と同じ生成段階でstart前に取り出し、Canvas contextへの遅延callbackは維持する。flyout startの例外でも生成済み参照を保持し、起動前のsyncは何もしない既存境界を保つ。navigationはappから元の起動位置で一度だけstartする。

presentation-feature.test.jsへ三つの境界試験を追加した。menu／flyoutへの同じdocumentとwindow、同じclose関数とsync先、activation時の現在DOM再取得とclick receiver・ボタン欠損許容、menu／flyout startの例外順と生成済み参照を確認した。関連単体9件・全単体1,980件・構文618ファイルが成功（exit 0）。仕様のモジュール構成とimplementation-mapへ責務を記録した。

関連E2E145件が全成功（2.0分、exit 0、runner73708）。application menus、toolbar layout、command panel、PNG export、Sketch編集、既存UIとphase0保存互換性／描画比較を実行。TEMP cad-tool-navigation-presentation-{focused,check,unit,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server36588停止と製品source二つのhash不変を確認した。これは関連145件であり、f2c791aの全587件成功と区別する。既存期待値や性能閾値・timeoutは変えていない。

週枠使用50%／残量50%、50%未満という停止条件には未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了で、2,208行を目安200〜500行の達成とは扱わない。次も機能単位の所有・初期化順と同じscopeの依存を監査し、残量50%未満を確認したら新規分離を停止し、最新全体検証・Commit・develop先行／main最後の統合・同期を完了して一時停止する。

### 最新：Parameter適用のcheckpoint・復元とnamespace振分けを既存ownerへ移管（2026-10-24、検証完了）

基準develop／origin/developは38c2b69。本単位はcodex/parameter-editing-applicationで実施した。appに残っていたParameter適用のDocument／Block局所checkpoint、失敗時復元と現在／保存済みnamespaceの安定化振分けをParameterApplication.createEditingSupportへ移した。DocumentではJSON履歴snapshot、Block編集中は値snapshotという既存境界を保ち、復元時のBlock状態とDocument名fallbackはその時点に照会する。Block伝播を作る前にsupportを生成し、伝播生成後のcreateApplicationでpropagateだけを接続する。現在Documentの非Root全Sketchを安定化する入口は伝播と適用で共有する。workspace.currentと編集中scopeの区別、保存済みDefinitionの一時scope切替は維持し、Solver数値計算・UI・保存形式は変更しない。

app.jsは2,215→2,211行（4行減）。対象の生成／接続2→3、rootの明示引数12→20、未使用binding／初期化前直接参照0（TEMP cad-parameter-editing-application-audit.cjs）。この単位は依存数削減ではなく、曖昧だったcallbackの中の退避・復元・namespace選択を所有者へ置き、必要なsnapshot／load／scope等を明示する変更である。新しい可変状態・cache・contextは追加しない。proof.cjsで既存create／createDeletionGuardの不変、四つのcallback本体を読取portと関数名の置換だけで比較した。二重に記述されていた全Sketch安定化も同じ式であることを確認した。

parameter-application.test.jsへ五つの境界試験を追加し、生成時の読取なし、各呼出し時のactive Sketch／scope再取得、Rootだけを除外しlocked Sketchを残すこと、Document／局所復元とcheckpoint同一性、確定通知後の例外・復元時の名前fallback、保存済みnamespaceの伝播順、退避例外がtry外で伝わりdraftを変更しないことを確認した。関連単体17件・全単体1,977件・構文618ファイルが成功（exit 0）。追加のDocument復元試験ではVMのJSON objectのprototype差をデータ不一致としないようJSON内容で比較し、既存期待値や製品処理を変更していない。正式なParameter操作仕様と不一致がないことを確認し、モジュール構成とimplementation-mapへ内部責務を記録した。

関連E2E336件が全成功（5.4分、exit 0、runner13452）。Parameter画面、既存UI、注記／anchor、Block、保存互換性／描画比較、Sketch編集／権限／投影、寸法prefix／複数寸法、ボルト径、自由注記の式／dragとfree Instanceを実行した。TEMP cad-parameter-editing-application-{focused,check,unit,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server33240停止と製品source二つのhash不変を確認した。今回は関連336件であり、f2c791aの全587件成功と区別する。数値上限・timeout・操作期待値を変えていない。

週枠使用50%／残量50%、50%未満という停止条件には未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も通常機能の生成／接続とstateの所有を確認し、残量50%未満を確認したら新規分離を停止して最新全体検証・Commit・develop先行／main最後の統合・同期を済ませ、一時停止する。Parameterの回復範囲を勝手に広げず、残る汎用delegateをmutable provider／connect setterへ移すだけの変更はしない。

### 最新：Sketch Treeのtest fixture・可視性／hover観測を一つの公開APIから生成（2026-10-24、検証完了）

基準develop／origin/developはf2c791a。本単位はcodex/sketch-tree-test-apiで実施した。既存SketchTreeTestDriver.createBrowserApiが階層参照／可視性fixture・状態観測、inactive要素、Root／Block hoverの八つの個別factoryを元と同じ順に生成し、既存名の八つの公開hookを返す。元の各生成の95引数を比較し、同名portの値に食い違いがない41依存を一度だけ受ける。scope・描画・モデル生成を共有し、fixtureや観測の本体と個別APIは保持する。通常のTree表示／編集をtest支援へ移さず、新しい操作state・cache・global依存は追加しない。

app.jsは2,227→2,215行（12行減）、対象生成8→1、test hook内の延べ引数95→41、未使用binding／初期化前直接参照0（TEMP cad-sketch-tree-test-api-audit.cjs）。proof.cjsで既存factory八つのAST、全95portの受渡し、八つのhook対応、公開object全体のproperty順を比較した。全個別factoryは関数定義とObject.freezeしたAPIの返却のみで、生成時に注入portを呼ばないことを静的・動的に確認した。構築をまとめてもモデル／DOM読取の時機は各hook実行時のままとし、通常scopeの代わりになる巨大contextを追加しない。

構文618ファイル・全単体1,972件・関連E2E237件が全成功（exit 0、E2E3.3分、runner62483）。既存hookを使うunified-ui、phase0保存互換性／描画比較、Treeの可視性／削除、Sketch権限／移動／編集／投影、view visibilityとBlockを実行した。処理本体を複写するテストは増やさず、既存の期待値／操作／性能基準を維持した。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録した。

TEMP cad-sketch-tree-test-api-{check,unit,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.json、tested-blobs.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server11592停止と製品source二つのhash不変を確認した。この単位は関連237件であり、直前f2c791aの全587件成功（22.4分）と区別する。全体目標はactive・未完了で、数百行へ収束したとは扱わない。

週枠使用49%／残量51%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。次も既存機能のowner、現在scopeと初期化段階を確認して通常入力・描画・test公開の接続を整理する。今回は公開hookの元の並びを保つためappの八つの対応行を残した。単なる圧縮や、順序・異なるscopeを隠すための一括contextへ置換しない。

### 最新：共通UIのHTML文字列変換を状態のない表示moduleへ分離（2026-10-24、全体検証完了）

基準develop／origin/developは37a493b。本単位はcodex/html-text-formattingで実施した。appに残っていたescapeHtmlをsrc/ui/html_text.jsのHtmlTextへ移した。String(value??"")と五つの特殊文字置換の関数本体はそのままにし、nullishと0／false、Unicode・改行、既存entityの二重エスケープ、文字列化の回数／例外を維持する。モデル・DOM・言語・操作状態に依存せず、appは静的APIから受け取った同じ関数をParameter Editor、context表示、Properties、Sketch Tree等へ明示して注入する。既存のclassic script／namespace方式を保ち、NumberDisplay直後の読込と構文・単体のmanifestへ一度ずつ登録した。設定やメッセージに混ぜず、共有UI文字列の責務を明示する。

app.jsは2,230→2,227行（3行減）。TEMP cad-html-text-formatting-proof.cjsで関数本体のAST一致と14値の差分比較、APIの不変性を確認。audit.cjsで未使用bindingは0。本単位は構築引数を減らす変更ではなく、UI変換の所有を分ける変更である。新規単体2件は五文字のエスケープ、nullish／scalar／既存entity／Unicode・実改行、および一度の文字列化と元の例外の伝播を確認する。構文618ファイル・全単体1,972件が成功（exit 0）。正式なモジュール構成とimplementation-mapも更新した。

最新の全E2E587件が22.4分で全成功（exit 0、runner84617、2026-10-24 11:36:53 JST終了）。TEMP cad-html-text-full-{run.ps1,e2e.log,e2e-receipt.json,last-run.json,source-hashes.json,tested-blobs.json,metrics.json}へ証跡を保存。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server42208停止と製品source三つのSHA256不変を確認した。フィレット3,744・Offset10,296・航空機1,872・coupled-lines5,304・水平936・垂直936、合計23,088previewが失敗0。最大時間は順に27.9／40.1／207.5／27.9／21.3／128.9ms。途中でユーザーが電源へ接続したため、過去runとの時間差をコードによる性能改善とは断定しない。数値上限・timeout・既存期待値を変更せず、以前の全体検証07081a6を今回の現物で更新した。

週枠使用49%／残量51%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。新しい分離を停止するのは残量50%未満を確認した時点である。全体目標はactive・未完了で、2,227行は200〜500行の目安に達していない。次も描画・入力・test APIの状態所有と生成段階を監査し、共通依存のある機能単位から進める。描画のhoisted関数をprovider変数とconnect setterへ置換する案や、異なるscopeの操作を巨大contextへ詰める案は、循環を隠すだけになるため採用しない。

### 最新：描画順fixtureと操作観測の公開APIを専用driverへ集約（2026-10-24、検証完了）

基準develop／origin/developは00f4c24。本単位はcodex/drawing-order-test-apiで実施した。既存DrawingOrderTestDriver.createBrowserApiが混在図形fixture→選択／状態／並べ替え観測を元と同じ順に生成し、既存名の四つの公開hookを返す。drawingOrder・現在scope・Hatch照会・serialize・UI通知と描画を一度だけ受け、resetHistoryとreadHistoryは異なる役割として明示したままにする。個別factoryと既存の状態照会時ensureDrawingOrderState、並べ替えcommand、履歴・戻り値／例外・Geometry参照を維持する。appは29個の依存を注入して公開APIへ合成し、hook名とdriverの対応を専用moduleが所有する。新しい状態・cache・ソート規則・global依存は追加しない。

app.jsは2,238→2,230行（8行減）、対象生成2→1、rootのtest hook内の延べ引数35→29、未使用binding／初期化前直接参照0（TEMP cad-drawing-order-test-api-audit.cjs）。共通portが元の各生成で同じ値であることを抽出時に確認した。TEMP cad-drawing-order-test-api-proof.cjsで既存関数本体6個と子constructor二つの全portの不変、公開hook名と並びの一致、モデル／DOM／履歴／描画portを生成時に呼ばないことも確認し、extraction.jsonへport数とhook名を保持した。別々のモデルscopeを一つに束ねるcontextは追加せず、同じ描画順支援の共通依存と公開対応を整理する単位とした。数百行の全体目標は未完了。

同じhelper処理を複写した期待値テストを増やさず、既存の描画順とcommandの関連単体12件、全単体1,970件、構文616ファイルが成功した。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録し、既存manifest／script順を維持した。

関連E2E217件（描画順専用ケース・Hatch・既存UI・phase0保存互換性／描画比較・Block・free Instance／派生pattern）が全成功（3.1分、exit 0、runner11295）。TEMP cad-drawing-order-test-api-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server29664停止と製品source二つのhash不変を確認した。今回は関連217件であり、07081a6の全587件成功と区別する。数値上限・timeout・既存期待値は変更していない。

週枠使用46%／残量54%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残る入力・描画・test公開の依存と生成段階を確認する。単に行を詰めたり、既に役割が分かれた入口を再抽出したりせず、同じ機能のownerと状態の結線を優先する。


### 最新：tooltip文言の準備とSketch追加ボタンの結線を既存UI ownerへ移管（2026-10-24、検証完了）

基準develop／origin/developは07081a6。本単位はcodex/ui-button-initializationで実施した。appに残っていたbutton[aria-label]のdata-tooltip準備をApplicationSettings.prepareButtonTooltipsへ移し、既存のdata-tooltip翻訳と同じ設定UIに配置した。元と同じCommandCursor生成後／言語反映前の位置で呼ぶ。Sketch追加／子Sketch追加のclick登録はSketchTreeView.bindCreationへ移し、同じcreateSketchへsibling／childを渡す。appは元と同じfile／画像control後、Sidebar結線前に呼ぶ。新しいtooltip表示やモデル作成方針・状態／cache・moduleを追加しない。

app.jsは2,241→2,238行（3行減）。TEMP cad-ui-button-initialization-proof.cjsで、tooltip準備loopと二つの登録statementのASTが変更前と同一であることを確認した。audit.cjsでは新しい明示呼出しも含めて未使用binding／初期化前直接参照0。createSketchのconstは1348行で初期化され、bindCreationは1800行で読むため、以前のcallbackから値を渡す入口へ変えても未初期化参照はない。コンストラクタ引数の削減ではなく、DOMの初期化副作用を既存ownerへ配置する単位である。数百行の全体目標は未完了。

application-settings.test.jsとsketch-tree-view.test.jsへ計2境界試験を追加した。現在の文言をそのままコピーすること、DOM順の読取／書込と途中例外、lookup／登録順、createSketchのrelation・receiver・戻り値／例外、任意ボタンの欠損許容を確認した。既存view fixtureのcreation ID照会だけを任意差替え可能にし、既存期待値・UI操作・tooltip文言を変えていない。関連単体10件、全単体1,970件、構文616ファイルが成功。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と段階を記録し、既存manifest／script順を維持した。

関連E2E198件（既存UI／言語切替・phase0保存互換性／描画比較・Sketch編集／移動／権限・Tree可視性／削除・Sketch投影・command panel）が全成功（2.8分、exit 0、runner89664）。TEMP cad-ui-button-initialization-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server38348停止と製品source三つのhash不変を確認した。今回は関連198件であり、直前の07081a6の全587件成功と区別する。数値上限・timeout・既存期待値は変更していない。

コンテキスト操作の固定batch等は複数UIが同じQueryを使っており、その役割別入口を今回は維持した。行数のために異なるownerを一つのcontextへ束ねたり、新たなadapterを重ねたりしない。次も通常入力・描画・test公開の所有と初期化段階を確認する。

週枠使用45%／残量55%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。今回の3行減で全体達成とはせず、責務と依存方向を基準に継続する。


### 最新：位置一致と距離を幾何Kernelへ集約し全体検証を更新（2026-10-24、検証完了）

基準develop／origin/developは17e42e0。本単位はcodex/geometry-position-queryで実施した。appのsamePositionとSolverのhypot2を既存GeometryKernelへ移し、Solverは既存のKernel依存から同じhypot2を取り込んでGeometrySolver.hypot2として再公開する。KernelからSolverへの逆依存や新しい状態・moduleは追加しない。Boolean短絡・既定許容差1e-9・座標評価順・Math.sqrt(x*x+y*y)の演算順とoverflow／underflow・例外を維持し、Math.hypotへの置換は行わない。appは通常作図へ位置判定を注入する側とし、数値方針の変更やUI／保存形式の変更と混ぜない。

app.jsは2,245→2,241行（4行減）、対象の通常作図生成1→1、root直下の延べ引数36→36、未使用binding／初期化前直接参照0（TEMP cad-geometry-position-query-audit.cjs）。TEMP cad-geometry-position-query-proof.cjsでは二つの関数のASTが変更前と同一であること、Solver全sourceの変更がhypot2の移管と取込だけであること、非有限値や小さい値を含む968回の計算結果一致を確認した。純粋な位置／距離の所有を揃える境界であり、引数削減や数百行の全体目標達成とはしない。

geometry-kernel.test.jsへ2試験を追加し、許容差・欠損点の短絡・座標getter／許容差変換の評価順と例外、SolverとKernelが同じ関数を公開すること、legacyなoverflow／underflow・数値変換の回数を確認した。関連単体45件、最終コードの全単体1,968件、構文616ファイルが成功。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存方向を記録し、既存manifest／script順を維持した。

最終コードの全E2E587件が全成功（22.8分、exit 0、runner84549、2026-10-24 10:49:29 JST終了）。今回は関連E2Eだけではなく全fileを実行し、CADの対象限定環境変数がないことも確認した。長時間の同じnative handleを終了まで追跡し、観測待ちを理由に再起動していない。TEMP cad-geometry-position-full-{run.ps1,e2e.log,e2e-receipt.json,last-run.json,source-hashes.json,tested-blobs.json,metrics.json}、cad-geometry-position-query-{focused,unit,check}.logへ証跡を保持する。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server8288停止と製品source三つのhash不変を確認した。以前の37cb5d2の全体成功より新しい検証基準は本単位の最終sourceであり、過去の関連238件等とは区別する。

主要拘束ドラッグのpreviewはfillets 3,744／offsets 10,296／aircraft 1,872／coupled-lines 5,304／horizontal 936／vertical 936、計23,088回で失敗0。各最大msは36.9／41.1／307.8／28.3／22.9／130.0。元の上限・timeout・テスト期待値は変更せず、aircraftを含む全ケースを完了した。性能の失敗を隠してmainを保留している状態ではない。全体検証後のfetchでもmainはdf5aef2、develop／origin/developは17e42e0のままで祖先関係が成立している。

検証済みsourceのcanonical Git blobはapp.js=ea38c7f92702f3ca336c9c9158a7b549d37ae1f9、geometry_kernel.js=45d3b112c1d9539aab1a79f3f8eecc3763aa2f67、constraint_solver.js=097ebef7ca3bf76edcd599259f42b603b9677702。Commit／develop統合後はtested-blobs.jsonとHEADの値を比較し、同じ検証済みsourceであることを確認する。

週枠使用44%／残量56%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も通常入力・描画・test公開の共有ownerと段階を確認し、rootの引数表を別fileへ隠すだけの分割はしない。新しい分離後の関連検証と、今回の全体587件の証拠は分けて扱う。


### 最新：派生Instanceのtest fixture・状態と公開hookの組立てを専用driverへ移管（2026-10-24、検証完了）

基準develop／origin/developはd83ad7d。本単位はcodex/derived-instance-test-apiで実施した。既存DerivedInstanceTestDriver.createBrowserApiが配置command用fixture→load／状態／削除観測→派生モデルfixtureを同じ順で生成し、既存名の六つの公開hookを返す。reset・Geometry追加・現在scope・serialize・履歴・UI通知と描画の共通依存を一度だけ受け、モデルfixtureのreadStateはそこで生成した実Interactionのstateへ結線する。個別factoryと処理・戻り値／例外・参照はそのまま維持し、新しいstate／cache・求解基準・グローバル依存は追加しない。appは31個の明示依存を注入して公開APIへ合成する。

app.jsは2,256→2,245行（11行減）、対象生成3→1、rootのtest hook内の延べ引数41→31、未使用binding／初期化前直接参照0（TEMP cad-derived-instance-test-api-audit.cjs）。共通portの元の値が一致することを抽出時に確認した。TEMP cad-derived-instance-test-api-proof.cjsで既存関数本体8個と子constructor三つの全portの不変、公開hook名と並びの一致、モデル／DOM／履歴／描画portを生成時に呼ばないことも確認した。extraction.jsonへhook名とport数を記録した。巨大contextを外へ移すだけにせず、fixture間の状態照会の結線と公開名の対応を機能のdriverへ所有させた。数百行の全体目標は未完了。

既存の役割別入口がある注記・寸法支援はその境界を維持し、同じportを包むだけの新wrapperは追加しなかった。今回は変更しないhelperの期待値複写テストを増やさず、既存の派生Instance関連単体18件、全単体1,966件、構文616ファイルが成功した。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務・依存を記録し、既存のscript／単体manifestを維持した。

関連E2E238件（既存UI・phase0保存互換性／描画比較・派生pattern／free Instance・Sketch投影とlegacy互換driver・Block・Hatch）が全成功（3.4分、exit 0、runner11590）。TEMP cad-derived-instance-test-api-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server33224停止と製品source二つのhash不変を確認した。今回は関連238件であり、全587件の最新基準37cb5d2とは区別する。文言・数値上限・timeout・既存期待値は変更していない。

週枠使用41%／残量59%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残る通常入力・描画・各機能のtest公開について、同じownerのcapabilityと状態の結線を確認する。既存の役割別入口を再抽出せず、行数のために異なる責務をまとめない。


### 最新：Block回転補正と編集scopeのInstance照会を既存ownerへ配置（2026-10-24、検証完了）

基準develop／origin/developは6027c5b。本単位はcodex/block-layout-and-lookupで実施した。90度刻みのsnappedBlockRotationとprivate定数を既存BlockLayoutへ移し、静的APIと生成済みlayoutから同じ関数を公開する。Number変換、Math.round、moduloの順序を変えず、配置・Boundsを扱う座標計算と同じ場所へ配置した。blockInstanceByIdはBlockEditingQueriesへ移し、BlockEditingFeatureへ明示したreadEditingScopeから現在のblockInstancesを呼出しごとに読む。最初の一致をObjectのまま返し、id厳密比較とnull fallbackを維持する。workspace.currentを使う既存の移動可否等の照会とは別readerを使い、両scopeを混同しない。

同FeatureのcreatePropagationもこのbound readerを既定として共有し、appの従来の読取callbackを一か所へ集めた。個別createPropagationの明示readEditingScope上書きAPIと、個別query生成でのcurrentScope既定も維持する。scope置換、document再結線→Selection解除の順序、旧Instance／Geometry参照、例外と求解は既存の範囲を保つ。生成時にscopeを読まず、新file・操作state／cache・グローバル変数は追加していない。

app.jsは2,265→2,256行（9行減）、対象生成3→3、root直下の延べ引数30→30、未使用binding／初期化前直接参照0（TEMP cad-block-layout-and-lookup-audit.cjs）。回転の計算とモデル検索を一つの便利moduleへ混ぜず、それぞれ既存ownerへ配置した。scope readerは必要な場所へ明示しており、引数総数の削減とはしない。数百行の全体目標は未完了。

block-editing-queries.test.jsとblock-editing-feature.test.jsへ計2境界試験を追加した。生成時の無照会、workspaceとboundに同じIDの別Instanceを置く検索、最初の一致と厳密ID、scope置換、例外とcurrentScope既定を確認した。実codec／rebindingを使うFeature試験では、queryとParameter再構築が現在のboundを共有すること、旧bound／workspaceを変更しないこと、明示したPropagation scopeの上書きがqueryのscopeと独立することを確認した。TEMP cad-block-layout-and-lookup-proof.cjsで回転関数のAST不変、5,012入力の変更前後の結果一致、Number変換例外の伝播を確認した。関連単体26件、全単体1,966件、構文616ファイルが成功。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録し、既存manifest／script順を維持した。

関連E2E247件（既存UI・phase0保存互換性／描画比較・Block／固定・Hatch・派生pattern／free Instance・Sketch投影・Parameter dialog・Sketch移動）が全成功（3.6分、exit 0、runner5692）。TEMP cad-block-layout-and-lookup-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server41564停止と製品source四つのhash不変を確認した。今回は関連247件であり、全587件の最新基準37cb5d2とは区別する。既存の文言・数値上限・timeout・期待値は変更していない。

週枠使用40%／残量60%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残る通常入力・描画と各機能のtest支援の共有ownerを調べ、同じcapabilityを繰り返す接続とappに残す接続を区別する。既存の役割別入口を包むだけの新wrapperや、巨大なapp contextへ移す分割は行わない。


### 最新：作図要素の種類ラベルを既存の表示moduleへ集約（2026-10-24、検証完了）

基準develop／origin/developは7e3fb7e。本単位はcodex/authoring-type-labelsで実施した。Hatchのcross／solid／既定の平行線と、派生Instanceのmirror／pattern／circularPattern／既定のSketch投影の表示ラベル生成を、既存AuthoringFeedbackへ集約した。既存のHatch／Offset診断と同じapplicationTextだけを注入し、Properties・Sketch Tree・context候補が同じ関数を使う。生成時に翻訳を実行せず、各呼出しの現在言語、厳密な型名比較、未知値／null／undefinedのfallbackと翻訳例外を維持する。新file・状態／cache・Document／DOM依存は追加していない。Block回転の計算やmodel検索は表示文言と責務が異なるため、同じmoduleへ混ぜない。

app.jsは2,278→2,265行（13行減）、AuthoringFeedbackの生成1→1、root直下の延べ引数1→1、未使用binding／初期化前直接参照0（TEMP cad-authoring-type-labels-audit.cjs）。二つの処理をDOMやappを起動せず直接検証できる既存表示APIへ配置する単位であり、引数削減とはしない。数百行の全体目標は未完了。

TEMP cad-authoring-type-labels-proof.cjsで二つの関数のASTが変更前と同一であることを確認した。変更前の関数と実module APIを同じtranslatorで実行し、日本語／英語・各種類・未知値・null／undefined・数値・文字列化を拒否するObjectを含む40呼出しで結果と翻訳引数のtraceが一致した。生成時の無照会と翻訳例外の同一性も確認した。低影響の同一処理移管のため恒久的な期待値複写テストは増やさず、関連の既存単体6件、全単体1,964件、構文616ファイルが成功した。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務・依存を記録し、既存script／単体manifestは維持した。

関連E2E230件（既存UI／Properties・phase0保存互換性／描画比較・Hatch・派生pattern／free Instance・Sketch投影・Block）が全成功（3.2分、exit 0、runner28888）。TEMP cad-authoring-type-labels-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server38736停止と製品source二つのhash不変を確認した。今回は関連230件であり、全587件の最新基準37cb5d2とは区別する。文言・数値上限・timeout・既存期待値は変更していない。

週枠使用39%／残量61%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残る通常入力・描画・model query・test公開の共有依存を調べ、機能のownerと生成段階を基準に整理する。appの行数だけを目的に無関係な責務をまとめたり、巨大contextへ移したりしない。


### 最新：CanvasドラッグのDOM副作用とBlock入口を既存ownerへ接続（2026-10-24、検証完了）

基準develop／origin/developは3d1fd72。本単位はcodex/canvas-drag-compositionで実施した。CanvasInputBinding.createDragPointerへ、表示class追加→capture、capture→表示class追加、表示class解除→releaseの三つの副作用を集約した。CanvasDisplayのworkspaceが同じcanvasで生成して返し、Geometry／寸法と注記が元の開始順序に合う入口を使う。終了時のcatchはreleaseだけに限定し、開始失敗時の途中の表示状態やclass操作例外を無断で変えない。appから六つのDOM callback本体を除去し、同じ本体であることをAST抽出比較した。GeometryDragFeature.createBlockEntryは同じplan.build・実command・Selection・解除／通知を共有し、元の後段位置で実Block入口を生成する。開始可否・session・確定／取消・履歴と求解は各既存commandに残す。新しい操作state・遅延reader／context・fileは追加していない。

app.jsは2,280→2,278行（2行減）、対象生成4→4、root直下の延べ引数81→74、未使用binding／初期化前直接参照0（TEMP cad-canvas-drag-composition-audit.cjs）。行数のために既存の空行や引数行を詰めず、DOM副作用の入力側への移管と、同じdrag ownerからのBlock入口生成を改善点とする。TEMP cad-canvas-drag-composition-proof.cjsで六つのDOM body不変、block-proof.cjsで七つのBlock依存が元のownerと一致することも確認した。数百行の全体目標は未完了。

canvas-input-binding.test.jsへ2境界試験を追加し、生成時にcanvas／classListを読まないこと、実引数とmethod receiver、二つの開始順序、capture失敗時の途中状態、releaseだけの例外抑制とclass解除例外の伝播を確認した。geometry-drag-feature.test.jsへ1境界試験を追加し、後段生成時の無照会、同じInstanceの選択、固定／回転lockによる実plan拒否と既存案内・描画を確認した。既存期待値は変更していない。関連単体30件、最終コードの全単体1,964件、構文616ファイルが成功。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録した。

関連E2E310件（既存UI・phase0保存互換性／描画比較・Block／free Instance・複数寸法・Geometry drag／drag smoothness・統合注記／anchor／display size／leader外観・自由text入力drag）が全成功（6.9分、exit 0、runner84508）。TEMP cad-canvas-drag-composition-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server13424停止と製品source四つのhash不変を確認した。今回は関連310件であり、全587件の最新基準37cb5d2とは区別する。数値上限・timeout・既存期待値は変更していない。

寸法／注記のtest支援には既に役割別の生成入口があるため、同じportを包むだけの新wrapperは加えなかった。早期のconstrained Annotation dragはSolveScopeQueryにもscopeを提供するため、その所有を崩して通常drag群へまとめない。次も残るCanvas入力・描画・test公開の共有依存を調べ、機能のownerと生成段階に沿って整理する。

週枠使用38%／残量62%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。今回の2行減を全体達成とはせず、状態ownerと依存方向の改善を継続する。


### 最新：拘束テスト支援の状態照会と編集ケースを公開API単位で集約（2026-10-24、検証完了）

基準develop／origin/developは4841f8b。本単位はcodex/constraint-test-apiで実施した。既存src/testing/constraint_test_driver.jsへcreateModelSupportとcreateEditingCasesを追加した。前者は同じscope・現在Sketch・解析・Block投影と拘束追加から四つのdriverを生成し、状態readerと既存名の四つの公開hookを返す。拘束追加後の解析／状態はその同じ観測を共有する。後者は同じSelection／対象session・model編集・参照／通知から、寸法選択・観測、支持拘束状態、親／兄弟の点線参照・移動・状態の七つのdriverを生成し、既存名の七hookを返す。既存の二つの連続生成位置と順序を維持し、Drag試験へ渡す状態readerも同じ関数である。個別factoryは残し、新しい状態・cache・求解基準・app contextは追加しない。

app.jsは2,296→2,280行（16行減）、対象生成11→2、rootのtest hook内の延べ引数85→50、未使用binding／初期化前直接参照0（TEMP cad-constraint-test-api-audit.cjs）。同じkeyの共有依存が元の各constructorで同じ値であることを抽出時に確認した。TEMP cad-constraint-test-api-proof.cjsでは既存関数本体24個の不変、子constructor11個の全portと元の値の一致、公開hook名と並びの一致をAST比較で確認し、extraction.jsonに入口別の数とhook名を保持した。公開名の対応と生成の所有を既存driverへ移し、巨大contextを外へ隠すだけの分割にしない。通常起動時は従来どおりtest hookを生成しない。数百行の全体目標は未完了。

既存constraint-test-driver.test.jsへ1境界試験を追加し、実driverを組み合わせた拘束追加成功／拒否後の解析・Block状態・serializeの順序と同じmodel、scope／projectionの置換、状態readerの同一関数参照、commit例外時に後続照会へ進まないことを確認した。関連単体9件、最終コードの全単体1,961件、構文616ファイルが成功。製品file／単体fileの新規追加はなく、既存manifestとscript順は維持した。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務・依存を記録した。

関連E2E290件（既存UI・phase0保存互換性／描画比較・寸法・Sketch投影とlegacy互換・派生pattern／free Instance・Block／固定・bolt／thread／symmetry・adversarial authoring性能／drag fixture）が全成功（5.5分、exit 0、runner93884）。TEMP cad-constraint-test-api-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server33528停止と製品source二つのhash不変を確認した。今回の関連290件に長時間のconstraint-drag-regressions全fileは含めず、全587件の最新基準37cb5d2とは区別する。性能上限・timeout・既存期待値は変更していない。

週枠使用37%／残量63%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る寸法／注記等のtest公開と通常のCanvas／Geometry dragの依存を監査し、機能の共有ownerと初期化段階を基準に整理する。既に分離した拘束driverのraw helperを再抽出せず、APIの組立てと状態所有を優先する。


### 最新：拘束の案内・hover・Canvas入力を同じ編集Featureへ接続（2026-10-24、検証完了）

基準develop／origin/developはa1bbd95。本単位はcodex/constraint-input-compositionで実施した。既存ConstraintEditingへcreateWithFeedbackを追加し、実ConstraintControlsViewのfeedbackを先に生成して同じsession／翻訳／現在のoperands・言語から対象commandと寸法配置を接続する。label／targetHint／invalidTargetHintをappで個別に注入し直さず、生成したtargetHintを通常Canvas入力にも返す。createCommandInputは同じpending／operand解決／型から既存RetargetHoverを生成し、hover更新と後段のConstraintCommandInput.createFeature生成入口を返す。後段は同じ対象session・寸法配置・対象commandを共有し、元と同じGeometryDrag後／DimensionDrag前の位置で生成する。通常クリック入力は引き続きDimensionDrag後に生成する。個別createの直接注入APIとfeedback→選択照会→対象command→寸法配置→hover→後段入力の順序を維持する。新しい操作state・遅延reader・app contextは追加していない。

app.jsは2,304→2,296行（8行減）、対象生成4→3、root直下の延べ引数69→53、未使用binding／初期化前直接参照0（TEMP cad-constraint-input-composition-audit.cjs）。各commandの状態／取消／確定／履歴は既存ownerに残り、appに分散していた同一sessionからの入力組立てを編集Featureへ集める単位である。数百行の全体目標は未完了。

既存constraint-editing.test.jsへ2境界試験を追加し、実ConstraintFeedback／ControlsView・TargetSession・CanvasSelection・CanvasHover・対象command・寸法配置・入力adapterで、分離前の直接結線と新しいFeatureを比較した。現在の言語・operand・ボタンlabelと開始／取消案内、生成時の無照会、hoverの仮寸法非変更、hit例外時のhover／draft保持、拒否時の非変更、正常な仮寸法対象の差替えと同一Geometry／operand参照、distance-value時の非継続を確認し、通知traceも一致した。実寸法配置を通すfixtureにはp1／p2と現在の選択targetを設定し、既存のcontrols更新が仮寸法を取り消す条件も保った。既存の期待値・基準は変更していない。関連単体39件、最終コードの全単体1,960件、構文616ファイルが成功。

関連E2E214件（既存UI・phase0保存互換性／描画比較・複数／prefix／Slot寸法・Sketch投影とlegacy互換driver・派生pattern・Block）が全成功（3.0分、exit 0、runner3277）。TEMP cad-constraint-input-composition-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server22880停止と製品source二つのhash不変を確認した。今回は関連214件であり、全587件の最新基準37cb5d2とは区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務・生成段階を記録した。

週枠使用36%／残量64%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残るCanvas context操作・通常入力・Geometry drag等の共有依存と段階を監査し、状態ownerに沿った組立てを選ぶ。大量のportを別fileへ移すだけの抽出や行数だけの達成はしない。


### 最新：寸法モデル照会と拘束向け測定を既存queryへ集約（2026-10-24、検証完了）

基準develop／origin/developは7334808。本単位はcodex/dimension-model-queriesで実施した。既存src/constraints/dimension_queries.jsへcreateModelQueriesを追加し、現在の結線済みscope・既定active Sketch・拘束所属readerを明示してSketch内の寸法有無と直接半径寸法を照会する。初期化時にはreaderを呼ばず、scopeの置換、配列順／短絡、既定Sketchとscope.activeSketchIdの区別、dimensionのtruthy判定、Radius／Diameterの有効性とprimitiveのObject同一性を保つ。measuredConstraintTargetValueも同moduleへ移し、既定引数の評価時機と通常角の絶対値／間隔角の符号、既存のradian変換式を保持した。元の測定関数本体が同一であることをAST抽出比較で確認した。新しい製品file・状態／cache・求解／UI更新は追加していない。

app.jsは2,315→2,304行（11行減）、新factoryは0→1、rootの明示引数は0→3、未使用binding／初期化前直接参照0（TEMP cad-dimension-model-queries-audit.cjs）。今回は依存の隠蔽を減らして照会の所有を揃える単位であり、引数総数の削減とはしない。単なる移動だけにならないよう、既存の静的寸法照会を内部で再利用し、scope依存のない測定APIとは分けた。数百行の全体目標は未完了。

新規dimension-queries.test.jsの2境界試験では実Geometry型を使い、scope置換／既定Sketchの独立、無効寸法の扱い、短絡とgetter例外、同じIDで別Objectの半径寸法、通常角と間隔角の値、明示target／dimensionと既定引数getterの時機を確認した。最初の追加テストの符号想定は既存angleDegreesの絶対値処理と不一致だったため、製品処理は変えず60度→120度の既存測定を確認するfixtureへ修正した。関連単体11件、全単体1,958件、構文616ファイルが成功。読込済みmodule内の変更のため新製品script登録はなく、追加単体fileを構文／単体の一覧へ登録した。

関連E2E202件（既存UI・phase0保存互換性／描画比較・複数／prefix／Slot寸法・Geometry drag・free Instance・Block）が全成功（4.3分、exit 0、runner52561）。TEMP cad-dimension-model-queries-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server26764停止と製品source二つのhash不変を確認した。今回は関連202件であり全587件ではなく、最新全体基準37cb5d2の成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録した。

週枠使用36%／残量64%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残るCanvas振分け・拘束編集・Geometry drag等の共有依存と初期化段階を監査し、機能の所有を改善する単位を選ぶ。大量のportを別fileへ移すだけの抽出や行数だけの達成はしない。


### 最新：派生Instanceの配置・source・確定後編集を機能単位で接続（2026-10-24、検証完了）

基準develop／origin/developは6606d35。本単位はcodex/derived-instance-featureで実施した。src/application/derived_instance_feature.jsへDerivedInstanceFeatureを追加し、GeometryInstanceCommand→InstanceSourceCommand→DerivedInstanceEditingを同じ現在scope・参照解決・通知／描画／履歴とSelection・modeへ接続する。先行create、直後createSourceCommand、後段createEditingの段階と実command生成順は元の位置を保つ。配置中のProperty変更か確定後の編集かをisPlacingの厳密なObject同一性で振り分けるchangePropertyを同Featureへ移し、appの分岐関数を除去した。個別command factory・状態owner・戻り値／receiver、source固有のguard／投影／削除参照判定・Properties更新、確定後のsnapshot／求解／再結線は維持する。配置commandから後段commitへの既存callbackは同じ形でrootに残し、新しい遅延reader・初期化参照や可変app context／操作stateは追加しない。

app.jsは2,323→2,315行（8行減）、対象生成3→3、root直下の延べ引数78→53、未使用binding／初期化前直接参照0（TEMP cad-derived-instance-feature-audit.cjs）。元の配置入力と、source／確定後編集から共有した依存の値が元の配置入力と一致することもAST比較で確認した。行数だけでなく、同じ配置sessionを使うsource操作と確定後編集の入口を機能として揃える単位とし、数百行の目標達成とはしない。

既存derived-patterns.test.jsへ実PatternInstanceModel／GeometrySolver型／InstanceProjection／配置・source・確定後編集とSelectionを使う2境界試験を追加した。source操作が同じ配置sessionへ委譲されること、生成時のscope無照会、配置draftの同一参照とmodel／履歴の無変更、取消、確定後のmodel参照とsource Geometry維持、求解失敗時の復元と無履歴、同じIDの別Objectを配置中と扱わないこと、配置中の確定失敗後もdraftを保持し取消できることを確認した。既存fixtureは組立て差替え口を追加しただけで、既存期待値・数値上限は変えていない。関連単体25件、最終コードの全単体1,956件、構文615ファイルが成功。

関連E2E257件（既存UI・phase0保存互換性／描画比較・派生pattern／free Instance・Sketch投影・Block／固定・複数寸法・Hatch・Sketch移動・Parameter dialog）が全成功（4.0分、exit 0、runner33607）。TEMP cad-derived-instance-feature-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持する。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server35812の停止、製品source三つのhash不変を確認した。今回は全587件の再実行ではなく、最新全体基準37cb5d2の成功と区別する。新moduleをindex.html／tools/check-syntax.js／unified-uiのscript順期待へ登録し、spec/architecture/モジュール構成.mdとimplementation-map.mdへ配置と責務を記録した。

週枠使用35%／残量65%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残る機能内の共有owner・初期化段階・test公開契約を確認し、巨大なapp contextや細分file・中継追加で目標を達成したとは扱わない。


### 最新：拘束確定と意図resolverを同じ操作Featureから段階生成（2026-10-24、検証完了）

基準develop／origin/developは2409fbd。ConstraintEditing.createCommitが元の後段位置で実ConstraintCommitCommand.createWithDimensionsを生成し、同じSelection・Sketch guard／active Sketch・target照会・Selection解除・通知を共有する。選択解決は同じSelectionQuery.resolutionへ、寸法配置は同じDimensionPlacementCommand.startDistanceResolutionへreceiverと引数／戻り値を保って接続する。返すcreateIntentResolverは元の次の位置で、同じ候補registry・active Sketch・参照元／子孫／循環判定と翻訳／invalid hintから実ConstraintIntentResolverを生成する。確定のcurrentScope、snapshot／復元、求解／挿入、履歴と計測は従来の独立したportで受ける。新しい操作state・遅延reader／初期化参照や可変app contextは追加しない。個別command／resolver factoryと既存の構築・bind順は維持する。

app.jsは2,326→2,323行（3行減）、対象生成3→3、root直下の延べ引数99→81、未使用binding／初期化前直接参照0（TEMP cad-constraint-commit-composition-audit.cjs）。単純な引数objectの束ねではなく、既存Featureが持つSelectionQuery／DimensionPlacementと共通依存を二つの後段componentへ直接接続する。rootだけにあったconstraintResolutionFromCurrentSelectionを除去した。ほかのhoisted入口は既存の早期callback登録を保つため残す。行数効果は小さいが依存の重複18項目を除いた単位とし、数百行の目標達成とはしない。

既存constraint-editing.test.jsへ2つの境界試験を追加した。実Selection／TargetSession・SelectionQuery／DimensionPlacement・ConstraintCommit／DimensionReadOnlyQuery・IntentResolverとGeometryを、従来の直接生成と新経路で組み立て、通常operand解決と選択確定成功、Solver失敗時のGeometry／拘束配列復元とSelection保持、寸法配置の同じpending／target、子孫参照拒否・編集guardを確認した。従来経路と通知／履歴／pending／計測traceも比較して一致し、構築時無通知を確認した。fixtureは新しい寸法配置経路用に実DimensionPlacementを接続し、既存の期待値・性能上限は変えていない。関連単体41件、最終コードの全単体1,954件と構文614ファイルが成功。

関連E2E300件（既存UI・phase0保存互換性／描画比較・Annotation anchor／注記・複数寸法・Spline・Sketch投影・Block・派生pattern／free Instance）が全成功（4.6分、exit 0、runner29987）。TEMP cad-constraint-commit-composition-{focused,unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonへ証跡を保持する。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server38444の停止と製品source二つのhash不変を確認した。今回は全587件の再実行ではなく、最新全体基準37cb5d2の成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。

注記の権限・可視性も再確認したが、SketchContext・SketchEditAccess・GeometryAppearanceと異なるscope／役割に分かれており、それらを単一contextへ束ねる案は採用しない。引き続き共通の実ownerを共有できる境界と機能内の組立て・test公開契約を確認する。週枠使用33%／残量67%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。


### 最新：HatchのブラウザテストAPIを既存driverへ集約（2026-10-24、検証完了）

基準develop／origin/developは37cb5d2（構文614・全単体1,952・全587 E2E成功）。HatchTestDriver.createBrowserApiが通常Hatch→Block投影→転送の既存三factoryを同じscope・Hatch query・Selection・表示／保存／通知へ接続し、既存九つのブラウザ公開名との対応を所有する。appはtest query内の同じ位置で一度だけ生成し、返された公開objectを展開する。個別factoryは独立利用を維持し、projectionの型・定義生成／追加とtransferのClipboard／コピー・Block化依存を各入口で明示する。現在scopeは操作ごとに読み、Geometry／境界参照・採番／cache・履歴／UI／draw順や既存の返り値は変えない。新しいmodel／Selection／Clipboard／cache・可変app context・fileは追加しない。

app.jsは2,341→2,326行（15行減）、対象生成3→1、test組立ての延べ引数55→41、root／test組立ての未使用binding／初期化前直接参照0（TEMP cad-hatch-test-api-audit.cjs）。共通依存の重複指定と九つの公開名の対応付けをappからなくした。三つの既存factoryの本体はGit基準とのAST範囲比較で変更なしを確認した。行数効果だけでなく、機能ごとのテスト公開契約をそのdriverへ閉じる単位とし、数百行の目標達成とは扱わない。

テスト実装・期待値は変更していない。最終コードの全単体1,952件、構文614ファイルが成功。公開APIを利用する全九E2E file（drawing-order・Hatch・Sketch移動／編集・Reference Image・Sketch Tree可視性／削除・View visibility・既存UI）とphase0保存互換性／描画比較の計194件が成功（2.9分、exit 0、runner24909）。TEMP cad-hatch-test-api-{unit,check,e2e}.log、run.ps1、e2e-receipt.json、last-run.json、source-hashes.jsonに証跡を保持する。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server36212の停止と製品source二つのhash不変を確認した。今回は全587件の再実行ではなく、最新全体基準37cb5d2の成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。

先行してAnnotationFeatureも再監査した。表示・空間照会・Anchor／Dimension・Command・Editor・Dragは既に同Featureが組み立て、早期のConstrained Annotation Dragは一般SolveScopeQueryへのscope／追加変数を提供する。これを単に後段Featureへ包み直すと遅延reader／初期化参照が増え、一般求解queryの所有も曖昧になるため、今回はその案を採用していない。今後は既存ownerの共有と初期化段階を確認して境界を選び、生成APIを追加するだけの中継や巨大objectへの引数束ねを増やさない。

週枠使用32%／残量68%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。残る大きな機能組立てとtest公開境界を続けて確認する。


### 最新：Blockの拘束再構築・Parameter伝播の接続を共有ownerへ統合（2026-10-24、全体検証完了）

基準develop／origin/developはc8aae38。本単位はcodex/block-rebinding-compositionで実施した。BlockEditingFeatureが既に保持するDocument・ConstraintRebindingからDefinition再構築と保存済み全Definitionの再構築を生成し、同じ入口をSession rollback／Completionへ接続する。Documentの現在blockDefinitionsを順に再構築して削除拘束数を合計する既存の処理と戻り値を保ち、appから二つの重複callback依存を除いた。createPropagationは同じcatalog・投影無効化・Definition再構築を実BlockParameterPropagationへ接続する。Document側は明示したreadEditingScope→Block投影bundle→再構築→成功時だけSelection解除という元の順序を維持する。workspace.currentと結線済みscope、通常Instanceを含む他処理のbundleを混同せず、安定化の入口・revision／cache順・失敗時の既存復元範囲は元のownerへ残す。新しいmodel／Selection／Solver／履歴や可変app context・fileは追加しない。

app.jsは2,353→2,341行（12行減）、対象生成2→2、root直下の延べ引数27→25、未使用binding／初期化前直接参照0（TEMP cad-block-rebinding-audit.cjs）。三つの再構築関数をrootから除去し、Block機能からroot callbackへ戻って同じrebindingを呼ぶ接続をなくした。行数効果だけでなく、責務の循環と共通依存の重複を減らす単位とし、数百行の目標達成とは扱わない。

既存block-editing-feature.test.jsの再構築spyは削除した個別callbackでなく共有rebinding portへ付け替え、取消時に実Definitionが再構築される期待を維持した。追加2単体は実ConstraintPersistence／Rebinding／BlockParameterPropagation／EditorSessionとGeometry・Selectionを使い、構築時無照会、親階層の再構築／安定化順、workspaceと異なる結線済みscopeの使用、Block投影Pointと元Geometryの同一参照・reference metadata、保存済み全定義の再構築を確認した。参照先欠損／codec例外／親安定化失敗で、Documentの拘束配列やSelectionを保持し、後続のSelection解除・Document安定化へ進まないことも確認した。数値・UI・保存互換性の既存期待は変えていない。関連単体26件、最終コードの全単体1,952件、構文614ファイルが成功した。

製品sourceを固定した全587 E2Eが成功（28.1分、exit 0、runner80037）。ドラッグ回帰fileは14.5分。性能上限・timeout・既存期待値は変更していない。fillets 3,744 preview／最大32.2ms、offsets 10,296／72.4ms、aircraft 1,872／296.7ms、coupled-lines 5,304／49.5ms、horizontal-line 936／33.6ms、vertical-line 936／169.8msで各failures 0。TEMP cad-block-rebinding-{focused,unit,check}.log、cad-block-rebinding-full-{run.ps1,e2e.log,e2e-receipt.json,last-run.json,source-hashes.json}に証跡を保持する。receipt exitCode 0／listeners 0、last-run passed／failedTests空、自己起動server40408の停止、製品source二つのhash不変を確認した。テスト対象のGit blobはapp.js=4a4e33c22b00169aaa888cd325e3e960f49c0143、block_editing_feature.js=82f4ed0b240e0c477d3f548161cb4a16ebab8382。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。全体検証後にremoteを再取得し、main／developが検証中に更新されていないことを確認した。

週枠使用31%／残量69%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。最新全体検証は本単位の587件成功であり、古いa8e96f4の全体結果や後続の関連E2Eのみの結果と区別する。全体目標はactive・未完了。読み取り専用AST再監査（TEMP cad-block-rebinding-next-audit.json）ではrootの大きな生成引数はCanvasContextInteraction 58、ConstraintEditing 50、GeometryDragFeature 49、AnnotationFeature 48。次はこれらの既存機能内で共有ownerを再利用できる境界とtest公開APIを検討する。引数を巨大objectへ束ねるだけ・小関数の移動だけで200〜500行へ届くとは見積もらない。


### 最新：履歴buttonとToolbar／Statusの表示接続を既存表示機能へ統合（2026-10-24、検証完了）

基準develop／origin/developは2fbd09c。ToolbarView.createHistoryへapp内の履歴DOM反映を移し、undoBtn→redoBtn照会→現在active履歴→各disabled反映→Document保存状態通知の順と短絡／例外位置を維持する。DOMや履歴はcacheしない。PresentationFeature.createToolbarが同じDOM・ApplicationSettings・Lifecycle／Pending／Constraint session・Constructionをこの表示と共有し、後段のcreateControlsで既存ToolbarView→CommandStatusを生成する。Spline編集とactive履歴・後段Document通知は操作時readerを用いる。Toolbar snapshotの内容／照会順とFlyout後の再読取り、Statusの注記→拘束→mode優先順とbare readMode、Constructionのmethod receiverは維持する。履歴Controller直後の先行生成は無照会・無listenerで、既存UI／Status生成・更新とbindの時機は保つ。モデル／session／履歴のownerは変更せず、個別UI factoryも維持する。新fileや可変app contextは追加しない。

app.jsは2,365→2,353行（12行減）、対象生成2→2、root直下の延べ引数15→13、未使用binding／初期化前直接参照0（TEMP cad-toolbar-presentation-audit.cjs）。履歴buttonのDOM操作と操作snapshot構成・Construction表示adapterがappからなくなった。行数効果だけでなく、表示実装はUI、既存状態の各表示への接続はApplicationに置く境界として扱う。数百行の目標達成とはしない。

既存presentation-feature.test.jsへ追加した2単体は実ToolbarView／CommandStatus／History表示・EditHistory／HistoryController／Lifecycle／Pending／Constraint sessionを使い、構築時のDOM／状態無照会、Document／Block active履歴とUndo／Redo件数の反映、DOM差替え／要素不在、lookup→history→通知順、履歴照会失敗時の無変更・通知失敗後の後続UI停止と例外同一性を確認した。同じmode／pending／拘束によるbuttonとStatus表示、最新言語、Flyout中の操作変更後の最新Cursor入力も確認し、既存期待値は変えていない。関連単体23件、全単体1,950件、構文614ファイルが成功。関連E2E241件（既存UI・phase0保存互換性／描画比較・Toolbar配置・visibility・Block・Sketch移動／権限・派生pattern／free Instance・Hatch）も全成功（3.7分、exit 0、runner10525）。TEMP cad-toolbar-presentation-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server29744の停止と製品source三つのhash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準a8e96f4の成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。

週枠使用29%／残量71%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る機能内の接続・状態照会・test公開境界を再確認し、同じownerで閉じられる単位を選ぶ。


### 最新：Canvas選択のブラウザテストAPIを既存driverへ集約（2026-10-24、検証完了）

基準develop／origin/developは1d1ff6b。CanvasSelectionTestDriver.createSupportは既存SelectionとcurrentScope・clear／UI／drawから実ID観測を生成し、その同じreadSelectedGeometryを他driverと公開APIへ共有する。後段のcreateApiは既存Move観測→ID選択→重なり候補fixture→円弧端点fixture→context観測→Point追加を元の順序で生成し、既存七つの公開名への対応をdriver内に所有する。appはtest query内の元の二箇所で生成し、返された公開objectを展開する。現在scope・Selection／Geometry・Hover／viewport・Block定義／採番と履歴／UI／drawは既存ownerの入口を共有し、通常機能の実装・UIや独自状態は変更しない。既存の個別factoryも保持する。test hooksを巨大なapp contextごと別fileへ移す方法は採らない。

app.jsは2,381→2,365行（16行減）、対象生成7→2、root内test組立ての延べ引数58→35、root／test組立ての未使用bindingと初期化前直接参照0（TEMP cad-selection-test-api-audit.cjs）。今回はブラウザテストAPIの契約・共通依存の所有を整理する単位であり、数百行の目標達成とは扱わない。

既存canvas-test-driver.test.jsへ追加した2単体は実Selection／Hover／GeometryCreation／GeometryIds／BlockDefinitionEditingと公開APIを使い、構築時のscope／通知無照会、選択参照とscope切替後の最新Geometry参照、共通ID照会の同一性、context／Move観測、選択ID配列コピー、重なりBlock生成とcache→fit→履歴→UI→draw順、円弧端点fixture、現在viewportでの固定Point挿入、UI例外後のdraw抑制と例外同一性を確認した。既存期待値は変更していない。関連単体10件、全単体1,948件、構文614ファイルが成功。関連16 E2E fileの288件（既存UI・Block／固定・派生pattern／free Instance・centerline・Hatch・phase0保存互換性／描画比較・PNG・Sketch権限／移動／投影・Spline・thread・toolbar・visibility）も全成功（4.4分、exit 0、runner93418）。公開API利用fileのうち長時間のadversarial-drag-fixture／adversarial-authoring-performance／constraint-drag-regressionsの3 fileは今回実行しておらず、最新全体基準a8e96f4の587件成功と区別する。TEMP cad-selection-test-api-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server19840の停止と製品source二つのhash不変を確認した。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。

週枠使用28%／残量72%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も公開APIの機能別責務と通常機能の構築依存を確認し、巨大なcontext／細分fileや中継を増やさずに閉じられる単位を選ぶ。


### 最新：Canvasメニューの早期生成と後段の操作接続を機能内へ統合（2026-10-24、検証完了）

基準develop／origin/developはebf5d45。CanvasContextInteraction.createMenuが既存CanvasContextMenuを元の早期位置で生成し、同じDocument・翻訳・CanvasHover・描画・menu element／controllerを保持するcreateInteractionを返す。appは後段の元の位置で実Interactionを生成し、従来どおりcontroller.startを呼ぶ。候補presenterとInteractionは二つの明示的なreaderから操作時だけ参照し、初期化時には照会しない。候補presenterのbare呼出し、Interactionのmethod receiver、Hover各関数の既存receiverと引数／結果・例外伝播を維持する。新しい操作state／listener・可変app contextやファイルは増やさず、Menuのsnapshot／復元とstart／dispose、Target・Entry・Actionsの判断を既存ownerへ残す。個別create APIも維持する。

app.jsは2,389→2,381行（8行減）、対象生成2→2、root直下の延べ引数74→67、未使用binding／初期化前参照0（TEMP cad-context-menu-audit.cjs）。rootの四つの中継関数と不要になった三つのHover別名を除去した。行数効果だけでなく、早期menuと後段interactionへの共通依存の重複接続を減らす単位として扱う。数百行の目標達成とはしない。

既存canvas-context-interaction.test.jsへ追加した2単体は、実CanvasContextMenu／Interaction／Selection／Hoverで、構築中の後段reader無照会、明示start前の無処理と重複start防止、候補previewの無選択変更と元hover参照の復元、候補確定、表示中に変更された最新拘束commandへの元pointer／対象の受渡し、閉じてからのaction実行、disposeの全listener解除を検証する。既存期待値は変更していない。関連単体16件、全単体1,946件、構文614ファイル、関連E2E214件（Block・Spline・Hatch・複数寸法・Sketch権限／移動・phase0保存互換性／描画比較・既存UI）が成功（3.2分、exit 0、runner34170）。TEMP cad-context-menu-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server40692の停止、二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準a8e96f4の成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdも更新した。

週枠使用28%／残量72%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る機能間接続・初期化段階とtest hooks公開境界を再監査し、同じownerで閉じられる責務を選ぶ。


### 最新：Propertiesの選択・編集・表示を共有ownerで段階構築（2026-10-24、検証完了）

基準develop／origin/developはa8e96f4（構文614・全単体1,942・全587 E2E成功）。本単位はcodex/properties-feature-compositionで実施した。PropertiesDisplay.createFeatureが同じDocument／DOM・currentScope・Selection／readServices／SketchContext／Hatch外観から実PropertySelectionを生成し、createEditing→createViewで同じ選択queryと実編集command／AppearanceUIを既存Controller／Viewへ接続する。共通通知・言語・HTML escapeを一度接続し、段階固有の依存は既存factoryの契約で転送して構築処理や引数宣言を重複実装しない。選択用selectionOperation（Block定義ID等）と表示用getOperation（配置Sketch ID・rotation lock等）、編集currentScopeと外観appearanceScopeの違いを維持する。旧生成順とappearanceUI.start／View render時機を変えず、新state／cache・palette／listenerや可変app contextは追加しない。既存の個別factoryも維持する。

app.jsは2,391→2,389行（2行減）、対象生成3→3、root直下の延べ引数74→55、未使用binding／初期化前参照0（TEMP cad-properties-feature-audit.cjs）。行数効果は小さいが、選択／編集／Viewへ同じ実体を繰り返し指定する接続を減らし、Props内の依存と外部actionの境界を明示する。

追加2単体は実PropertySelection／PropertyEditingFeature／AppearanceUI／PropertiesController／Viewを使い、構築時のDOM／operation無照会、同じSelectionとPointの同一性、previewで無履歴・commitで一回の履歴、選択変更後の別Point編集とlock拒否を確認した。さらに選択用と表示用で内容の異なる二readerを実配置Propertiesの表示とactionへ接続し、定義参照同一性・両readerの操作時読取りとaction結果を維持した。既存テストの期待は変更していない。関連単体19件、全単体1,944件は成功。構文614ファイルと関連E2E205件（Properties・Leader外観・注記・Hatch・派生pattern・画像・複数寸法・phase0保存互換性／描画比較・既存UI）も全成功（3.1分、exit 0、runner91697）。TEMP cad-properties-feature-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server31660の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準a8e96f4と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用26%／残量74%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る機能内構築と機能間接続を再確認し、共通ownerを生かすAPIと初期化段階を整理する。今回の2行減を200〜500行のcomposition root達成とは扱わない。


### 最新：拘束コントロールの表示と後段bindingを機能層へ統合（2026-10-24、全体検証完了）

基準develop／origin/developはcbb0d02。本単位はcodex/constraint-controls-featureで実施した。ConstraintEditing.createControlsが同じSelectionQuery・Target／DimensionPlacement・session／pendingと通知から実ConstraintControlsViewを生成し、返すcreateBindingで後段に実ConstraintControlCommand→既存button bindingを生成する。appから加える依存はdocument・button／menu／Fix・hasSelection・翻訳の六つ。拘束label等は先行生成、Viewは元の位置、ControlCommandとbinding生成／bindはFixedSelection準備後の元の位置を維持する。Pending distanceのannotationAnchor／interval除外、無効target時のcancel messageとDOM反映前の確認順、非Geometry modeでの短絡も同じFeatureへ閉じる。Target／Dimensionへの呼出しは旧root委譲と同じreceiver・引数／戻り値を維持し、操作優先順位は実ControlCommandへ残す。Selection・モード・Pending／listener状態を増やさず、個別factoryも維持する。

app.jsは2,409→2,391行（18行減）、対象生成／接続3→2、root直下引数30→6、未使用binding／初期化前参照0（TEMP cad-constraint-controls-audit.cjs）。不要になったcanApplyConstraint／distanceTargetFromSelection／startConstraintTargetCommandのroot委譲を除去した。三番目は最初の関連E2E中の監査で見つけたため、その実行終了後に除去し、製品sourceを固定して全体検証へ進んだ。

実Selection・TargetSession・SelectionQuery・Target／DimensionPlacementとView／ControlCommand／Bindingを使う追加2単体で、生成／bindまで無照会、bind前の無処理と重複防止・dispose再bind、menu→button、対象選択の開始／取消と表示、Fix、距離配置とpending target同一性、選択後の既存Fixed操作への委譲、distance取消と例外／exempt／Geometry mode短絡を検証した。既存テストの期待は変更していない。関連単体18件成功、最終コードの全単体1,942件と構文614ファイルも成功。

中間コードの関連E2E161件（複数寸法／Slot寸法・command panel・Block geometry fixed・派生pattern・phase0保存互換性／描画比較・既存UI）は全成功（2.4分、exit 0、runner91049）。TEMP cad-constraint-controls-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server14020の停止と中間source hash不変を確認した。

最終コードの全587 E2Eは全成功（27.7分、exit 0、runner51020）。TEMP cad-constraint-controls-full-run.ps1／cad-constraint-controls-full-e2e.log、full-e2e-receipt.jsonのexitCode 0／listeners 0、full-last-run.jsonのpassed／failedTests空、自己起動server35684の停止と二つの製品source hash不変を確認した。長時間のドラッグ検証fileは14.6分で正常終了した。制限時間・性能基準・期待値を変更せず、fillets 3,744 preview／最大30.6ms、offsets 10,296／67.3ms、aircraft 1,872／331.1msもfailures空を確認した。最終製品sourceのGit blobはapp.js b859699cb2aa41ae80fd630ee89e5f349ff067c4、constraint_editing.js f6dd96e3fecfb0f5d157fcc38f3bf57e7badde04。これを最新の全体検証基準とし、旧f6727f7の基準とは区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用26%／残量74%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。今回の生成／接続の整理や全体検証だけで200〜500行のcomposition root達成とは扱わない。次は最新rootの機能内構築と機能間接続を再確認し、狭い機能APIでまとめられる単位を選ぶ。Commit／Push／develop統合後の実際のrefはGitで確認する。


### 最新：Block編集とViewの共有結線（2026-10-24、検証完了）

基準develop／origin/developは7833e02。本単位はcodex/block-view-featureで実施した。BlockEditingFeature.createCommandsがcreateViewを返し、同じBlockEditorSession／Queries・CanvasSelection・実Definition／Completion command、updateBlockUI・履歴を実BlockViewへ結線する。appから追加するのはdocument／escapeHtml／配置開始／localizeの四つ。編集名／一覧／使用数／選択IDは操作時に同じownerを読み、nameのinputとchangeの区別・sessionがある場合だけの履歴、refresh→localize→dialog表示、入力保持、cancel／completeの既存順を維持する。View生成とbindは旧位置、commandのView参照は既存の遅延callbackで、追加session／state・汎用app contextは作らない。

app.jsは2,420→2,409行（11行減）。対象生成1→1、root直下引数16→4、未使用binding／初期化前参照0（TEMP cad-block-view-feature-audit.cjs）。name／使用数等の内部照会と編集操作の個別接続をfeatureへ閉じ、不要なroot query／rename／remove aliasを除去した。

実BlockView・session・query・Definition／Completionを使う追加2単体で、生成時のDOM／model無読取り、定義scopeと使用数・Selectionの共有、escape・編集中name入力保持、inputとchange時のhistory区別、配置のdialog終了→callback、cancelのhost復元と古い入力の無履歴、registry rename・使用中削除拒否・定義削除、実Viewからのcomplete成功と一回のhistoryを確認した。既存のテスト期待は変更していない。関連単体19件、全単体1,940件は成功。構文614ファイルと関連E2E185件（Block・Block geometry fixed・派生pattern・phase0保存互換性／描画比較・既存UI）も全成功（2.7分、exit 0、runner17592）。TEMP cad-block-view-feature-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server25312の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用24%／残量76%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存rootの構築と機能間接続を再確認し、既存ownerの公開APIと共有依存を使える単位を選ぶ。11行減を最終の200〜500行達成と扱わず、責務境界を優先して継続する。


### 最新：Sketch編集とTreeの共有依存を機能層へ集約（2026-10-24、検証完了）

基準develop／origin/developは15736d8。本単位はcodex/sketch-tree-featureで実施した。SketchEditingFeature.createTreeで実SketchTreeController.createWithDocumentObjectsを生成し、既存SketchContext・Selection・基本SketchCommand・共通UI／draw・選択解除・編集guardを共有する。Move／Deletionの実owner、object metadata・readServices／Hover／Highlight、外部の編集操作は個別に接続する。TreeのdimensionScope、Viewのbound viewScope、commandのcurrentScopeを区別し、Objects／View／Controller／menuの実APIとmenu後段代入／startの時機を維持する。Treeの操作状態・DOM表示、モデルの更新は既存ownerに残す。新しい可変context・session・UI stateやlistenerは作らない。

app.jsは2,421→2,420行（1行減）。対象生成1→1、root直下引数38→26（nested objectOptionsのmetadataは維持）、未使用binding／初期化前参照0（TEMP cad-sketch-tree-feature-audit.cjs）。不要となったensureSketchState／renameSketch／toggleSketchLockのroot aliasを除去した。行数効果は小さいが、同じ編集ownerからUIの操作を接続して個別の受渡しを減らす変更である。

実Tree／View／Objects／menuと実SketchCommand／Move／Deletionを使う追加2単体で、無model読取りと既存の四DOM照会順、View／dimension／commandの三scopeの区別と同じSelection、行の選択と明示編集の違い、表示切替／lockと削除拒否、同じMove sessionでの移動先選択→確定→一回の履歴、Geometry移動後の削除を確認した。fixtureの外観照会はSketch外観と要素外観を合成する実契約へ補正し、既存テストの期待は変更していない。関連単体36件、全単体1,938件は成功。構文614ファイルと関連E2E212件（Sketch権限／移動・Block・Hatch・派生pattern・phase0保存互換性／描画比較・既存UI）も全成功（3.1分、exit 0、runner47065）。TEMP cad-sketch-tree-feature-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server5376の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用23%／残量77%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る機能内部の構築と機能間接続を再確認する。共有ownerの狭いAPIを生かす単位を選び、今回の1行減や部分成果を200〜500行のcomposition root達成と扱わない。


### 最新：PNG書き出しとCanvas基盤の共有結線（2026-10-24、検証完了）

基準develop／origin/developは33215fe。本単位はcodex/canvas-png-compositionで実施した。CanvasDisplay.createWorkspaceが返すcreatePngExportで実PngExportを生成する。同じCanvas／document／browser window・viewport・exportRenderer・Geometry read cache・言語／hint／drawを共有し、追加依存はDocument名・画像準備・Lifecycle／Pending／fileSession／拘束session・snap／pointer flushの八つ。readMode／setModeは同じLifecycle、出力倍率は同じviewportから取得する。実feature APIを返し、commandの後段代入とstartは元の位置を維持する。PNGの範囲・save／mode／busyとframeは各既存ownerが持ち、cache／viewport／renderer・listenerや可変app contextを追加しない。

app.jsは2,424→2,421行（3行減）。対象生成1→1、root直下引数19→8。未使用binding／初期化前参照0（TEMP cad-canvas-png-audit.cjs）。root削減量よりも、同じ描画基盤と機能固有の依存の境界を整理する変更である。

実PngExport／Command／CanvasExport／renderer・PngFileを使う追加2単体で、生成時の無読取り、明示start／disposeと同じfileSessionの拒否、flush例外の短絡、現在viewport倍率とsnap tolerance／cache戻り値、同じLifecycle／Pendingの遷移と取消を確認した。保存はfonts→画像準備→実renderer frame→bitmap copy→blob→書込みの順で、描画例外でもframe・bitmap寸法・viewportを復元し、PNG sessionを維持してerrorを表示する。FixtureのGeometry cache入口は実契約どおりcallbackの戻り値も返すよう補正し、既存テストの期待は変えていない。関連単体22件、全単体1,936件は成功。構文614ファイルと関連E2E141件（PNG書き出し・画像・command panel・phase0保存互換性／描画比較・既存UI）も全成功（2.1分、exit 0、runner90428）。TEMP cad-canvas-png-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server34952の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用22%／残量78%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残る機能内部の構築と機能間接続を再確認し、同じ所有者のAPI・共有依存を利用してまとめられる単位を選ぶ。3行減を最終の200〜500行の達成と扱わず、責務境界を優先して継続する。


### 最新：DXF読込をDocumentファイル機能へ接続（2026-10-24、検証完了）

基準develop／origin/developは51784c5。本単位はcodex/document-dxf-compositionで実施した。既存DocumentFileFeature.createDxfが実DxfImportCommandを構築し、同じfileSession・serializeModel／変更signature・選択dialog・言語／hint・fit／drawを共有する。appから追加するのはGeometry／IDs・currentScope／activeSketchId・canImport／最小長さと成功時のSelection解除／UI更新／履歴。成功通知順と保存checkpointを変更しない点を維持し、createControlsで同じcommand／許可readerとsessionを実DocumentFileControlsへ接続する。command構築・control生成／bindは既存の位置で行い、Document start／disposeとDXF bindingの寿命を勝手に統合しない。読み込み中の図面／scope／作図先の変更やlockを拒否し、ID／Geometryの挿入・復元・busy解除は元commandが所有する。新file／global state／sessionは追加しない。

app.jsは2,436→2,424行（12行減）。対象生成／接続2→2、root直下の延べ引数20→10。root未使用binding／初期化前参照0（TEMP cad-document-dxf-audit.cjs）。DXF固有の完了callbackをファイル機能内へ閉じ、ボタンのイベント解釈は既存UI moduleに維持する。

追加2単体で実parser／Geometry／IDs／fileSessionと返された実controlを使い、構築時の無実行・bind時機と重複防止／dispose再bind、flush→busy拒否またはpicker、input値の即時clear、Geometry同一性・Sketch／座標／非construction、一回の履歴と通知順、checkpointを更新せずDocumentをdirtyにすることを確認した。shared dialogでの単位選択取消、非同期読取中の図面内容／scope／作図先／許可変更の四ケースは無挿入・ID無消費・履歴なしでbusyを解除する。既存テストの期待は維持した。関連単体19件、全単体1,934件は成功。構文614ファイルと関連E2E178件（DXF読込・Block・Sketch権限・phase0保存互換性／描画比較・既存UI）も全成功（2.6分、exit 0、runner43503）。TEMP cad-document-dxf-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server40948の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用22%／残量78%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存rootの機能生成とbind／startの段階を再確認する。関連する責務と共有依存を実ownerへ集める方針を維持し、今回の12行減を200〜500行のcomposition root達成と扱わない。


### 最新：Sketch移動後の更新手順を所有者へ統合（2026-10-24、検証完了）

基準develop／origin/developは8de34b0。本単位はcodex/sketch-move-refreshで実施した。SketchEditingFeature.createMoveが既定のrefreshGeometryを構築し、同じBlock projections・Geometry readerを用いて、Block cache→Geometry cache→Hatch cache→実editing scopeとBlock／派生Instance bundleで拘束再接続→分析無効化→参照有効性更新の順に委譲する。移動planのcurrentScopeと再接続対象のreadEditingScopeを混同せず、後者とbundleは更新時に読み、従来のmethod receiver／bare callbackを維持する。途中例外の捕捉・所属／参照metadata／描画順／元拘束配列の復元は実SketchMove.apply、成功／失敗通知とsession／Selection／履歴は実SketchMoveCommandに維持する。新たな求解・cache巻戻し・stateは追加しない。明示refresh callbackを使う旧createMoveも維持し、この場合は既定の更新依存を読まない。

app.jsは2,443→2,436行（7行減）。対象生成1→1で、root直下の引数は2→6へ増加する。旧refresh callback内でappに閉じていた更新手順を既存Sketch編集ownerへ移管する変更であり、引数削減の成果と取り違えない。root未使用binding／初期化前参照0（TEMP cad-sketch-move-refresh-audit.cjs）。

追加2単体で、実移動commandが所属変更後に更新を始め、各method／bare callbackのreceiverと更新順、操作時のbound scopeと投影bundleを使い、成功時だけ一回の履歴を記録することを確認した。九つの途中段階（Block／Geometry／Hatch cache・bound scope・Block／Instance bundle・再接続・分析・参照）それぞれの例外では後続が停止し、Geometry／元拘束配列の同一性と所属／描画順・Selectionが復元／維持され、移動sessionで再試行できる。関連単体37件、全単体1,932件は成功。構文614ファイル、関連E2E212件（Sketch権限／移動・Block・Hatch・派生pattern・phase0保存互換性／描画比較・既存UI）も全成功（3.1分、exit 0、runner33537）。TEMP cad-sketch-move-refresh-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server26096の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用21%／残量79%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存rootの機能生成とbind／startの段階を再確認する。app内に残るoperation手順と機能間接続を区別し、既存ownerが共有する依存を使ってまとめられる単位を選ぶ。今回の7行減を200〜500行のcomposition root達成とは扱わない。


### 最新：Sketch編集の段階的な生成を機能層へ集約（2026-10-24、検証完了）

基準develop／origin/developは9b4aa8e。本単位はcodex/sketch-editing-compositionで実施した。新しいsrc/application/sketch_editing_feature.jsのSketchEditingFeatureが実SketchCommand、実SketchMove query→SketchMoveCommand、実SketchDeletionCommandの生成・共有依存接続を所有する。currentScope・SketchContext・Document IDs・Selection・Geometry read・Block projections・ConstraintReferencesとinteraction reset／選択解除・UI／履歴を共有する。基本commandはcreate、移動は後段createMove、削除はHatch生成後のcreateDeletionで生成し、旧constructor順とTree外入力bindingの時機を維持する。Lock準備とMove準備の取消順は別のcallbackのままで、移動先選択・削除plan・モデル変更・復元・履歴は既存ownerに残す。新feature自身はsessionやcacheを持たず、巨大app contextや新global操作状態は追加しない。

app.jsは2,451→2,443行（8行減）。対象生成4→3、root直下の延べ引数68→32、未使用binding／初期化前参照0（TEMP cad-sketch-editing-audit.cjs）。新fileの有無や行数を目的にせず、同じSketch編集の共有依存と内部構築をまとめた。index.htmlと構文検査・単体一覧・unified-uiの読込期待へ新source／testを明示登録した。

実SketchContext・Selection・ConstraintReferencesと三つの実commandを使う追加2単体で、生成時の無照会、移動前後のGeometry同一性・精度・一回の履歴、active切替時の移動reset、現在scope差替え後のSketch作成／削除、IDsのreceiver、削除拒否・lock拒否とモデル無変更を確認した。移動refresh例外は既存Queryで捕捉して所有と描画順を復元し、sessionを維持してhistoryを記録しない（例外伝播へ変更しない）。既存テストの期待は維持した。関連単体35件、全単体1,930件、構文614ファイルは成功。関連E2E212件（Sketch権限／移動・Block・Hatch・派生pattern・phase0保存互換性／描画比較・既存UI）は全成功（3.1分、exit 0、runner7235）。TEMP cad-sketch-editing-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動server19448の停止と二つの製品source hash不変を確認した。今回は全体587件の再実行ではなく、最新全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用21%／残量79%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次はSketch移動後のprojection／Geometry／Hatch cacheと拘束再接続・分析／参照有効性更新を実行するrefreshSketchMoveGeometryを検討する。新featureが既に共有するreaderとBlock projectionsを使えるが、workspace.currentとeditingScopeBinding.currentの違い、更新順、失敗時の復元との境界を確認してから扱う。小さいcallback移動だけで200〜500行へ届くと見積もらず、段階的な構築・接続の整理を継続する。


### 最新：右クリック候補照会とscene読取りの共有（2026-10-24、検証完了）

基準develop／origin/developはf5908fa。本単位はcodex/context-hit-compositionで実施した。CanvasHitInteraction.createScene().createQueries()が返すcreateContextQueryで既存CanvasContextQueryを生成する。同じcurrentScope・viewport・pointUsage・Sketch可視性・projection／Geometry read・寸法layout・Hatchと実regionsの画像hitを共有し、appから渡す後段依存は編集中SplineのfitPoints readerと注記context hitだけ。候補の受付とrankは既存Query、Selection・編集guard・menu状態は元ownerに残す。通常のmode／pending／編集可否によるhit制限をcontext候補へ持ち込まず、ContextのcurrentScopeと寸法hitのdimensionScopeを区別する。初期化位置と各callbackのreceiver／例外伝播を維持し、モデル／候補／cacheは増やさない。

app.jsは2,462→2,451行（11行減）。対象生成1→1、root直下引数12→2。context専用の点選択predicateと未使用になったpointUsage／Hatch aliasを除去した。未使用binding／初期化前参照0（TEMP cad-context-hit-audit.cjs）。既存Sceneに必要な情報を利用する変更で、引数の袋を別moduleへ移すだけの上位contextは作らない。

追加2単体は、構築時の無照会、可視かつlocked／inactiveの候補受付と通常mode／pendingからの独立、明示点predicateの短絡と端点判定、編集fit point優先、現在scope／倍率／表示判定の反映を実Queryで確認する。さらにDocument寸法と別のdimensionScope、実layoutのreceiver、Block／派生Instance bundleと注記hit／画像の同一参照、例外後の後続projection短絡とモデル無変更を検証した。関連単体21件、全単体1,928件、構文612ファイルは成功。関連E2E245件（Block・Hatch・注記・画像・寸法・派生pattern／copy・Spline・phase0保存互換性／描画比較・UI）は全成功（3.6分、exit 0、runner22140）。追加でSketch権限／移動19件も成功（17.4秒、exit 0、runner86879）。TEMP cad-context-hit-{focused,unit,check,e2e}.logとcad-context-sketch-e2e.log、両receiptのexitCode 0／listeners 0、両last-run passed／failedTests空、自己起動server38268／24640の停止と二つの製品source hash不変を確認した。今回の関連E2E計264件は全体587件の再実行ではなく、最新の全体基準f6727f7と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用20%／残量80%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存rootの構築と起動の段階を再確認し、複数ownerの共有依存を減らせる機能単位を選ぶ。小さな照会分離だけで200〜500行へ届くと扱わず、現物の依存と責務から進める。


### 最新：Canvas入力とPointerの共有結線（2026-10-24、検証完了）

基準develop／origin/developはbcddba8。本単位はcodex/canvas-pointer-contextで実施した。CanvasCommandInputs.createFeatureが従来の五つの入力をinputsとして返し、bindPointerで既存PointerInteractionController sessionへ結線する。旧createは五つの入力APIだけを返す互換入口として維持する。入力とPointerが共有するmode／pending reader、Selection・Hover・矩形選択・Annotation／Geometry drag・snap解除・描画・TransientAuthoring・viewportを一度受け、dimension dragには同じDimensionDragFeature.commandを使う。press query／activation操作、preview／hit更新・navigation・履歴等は別の明示依存として接続する。session生成とbindの位置、座標関数のpress receiver、入力生成順・処理優先順位・例外時の途中状態を維持し、新state・cache・listenerや汎用app contextは増やさない。

app.jsは2,465→2,462行（3行減）。対象二つの構築／接続のroot直下引数は63→54（nested press／activationの削減は別）。未使用binding／初期化前参照0（TEMP cad-pointer-context-audit.cjs）。削減量を行数目標の達成とは扱わない。実Pointer sessionと実入力adapter／Selection／Hoverを使う追加2単体で、bind時の無照会、同じsession・Selection、live mode／pending、preview・注記配置・double click、query例外の途中状態、drag終了順と履歴抑止・hover解除を確認する。

初回E2EでPointer終了時のTransientAuthoring接続不足が発覚した。createDrawingInputを使うapp側にも同じownerを明示して渡すことで修正した（期待値の緩和なし）。初回ログはTEMP cad-pointer-context-before-fix-e2e.logへ保存した。修正後の関連単体33件、全単体1,926件、構文612ファイルが成功。同じ関連E2E182件（command panel・注記入力／drag・ReferenceImage・寸法drag・派生pattern／選択copy・Spline・phase0保存互換性／描画・既存UI）も全成功（2.8分、exit 0、runner52870）。TEMP cad-pointer-context-{focused,unit,check,e2e}.log、e2e-receipt.jsonのexitCode 0／listeners 0とlast-run passed／failedTests空、自己起動server39444の停止、二つの製品source hash不変を確認した。今回の全E2Eは未実行で、最新全体基準f6727f7の587件成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用20%／残量80%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存する機能間接続と機能内部構築を再確認する。入力まわりの小さな移動だけを続けず、生成・bind／start段階と既存ownerの狭いAPIでまとめられる単位を検討し、200〜500行の目標を維持する。


### 最新：Pointと通常作図入力の所有者への接続（2026-10-24、検証完了）

基準develop／origin/developは6cd037e。本単位はcodex/authoring-canvas-inputで実施した。BasicDrawingTools.createCanvasInputが実PointCommand→DrawingCommandInputを構築し、createAuthoring().createCanvasInputは共有済みGeometry／snap／transient／Selection／求解更新とprimitive input／Splineを接続する。外部依存はmode readerとCenterline／円中心十字／Fillet／Trim／Offsetの六つ。CanvasCommandInputs.createのcreateDrawingInput callbackを、従来のPoint生成位置（Annotation→Constraint→Instanceの後、Selectionの前）で一度だけ呼ぶ。raw依存による旧入口も同じ共通factoryを使い、構築処理を重複させない。既存のmode分岐・Point生成規則・draftやSelection状態は各childに残す。

app.jsは2,466→2,465行（1行減）。五つの作図handler中継bindingを撤去し、Point固有の依存をappから外した。対象構築1→1、root直下引数52→41。ただし新factoryへ六つの引数を渡しているため、容器callbackを除いて展開した末端は52→46であり、11依存減と過大に扱わない。未使用binding／初期化前参照は0（TEMP cad-authoring-input-audit.cjs）。物理行削減より内部構築と機能間接続の境界整理を目的とする。Point／Drawingを先行生成して他adapterの生成順を変えず、new state・model・巨大contextは追加しない。

追加3単体で、実Point／Drawing inputと共有authoring ownerのsnap tolerance／snap Object／新Point／Selection同一性、仮rollback順と失敗時の無生成、Centerline／円中心十字／Fillet／Trimの引数とbare callback、Offset receiver／hit束、未知mode拒否、factory一度の構築位置と返す実API、旧callback未参照とfactory例外後のSelection生成短絡を確認した。既存の互換入力テストと期待は変更しない。関連単体32件、全単体1,924件、構文612ファイルが成功。ログはTEMP cad-authoring-input-{focused,unit,check}.log。

Spline・円弧／Centerline・command panel・派生pattern・注記入力／drag・phase0保存互換性／描画比較・既存UIの関連E2E167件は全成功（2.4分、exit 0、runner9289）。cad-authoring-input-e2e-receipt.jsonのexitCode 0／listeners 0、last-run passed／failedTests空、自己起動port8799の停止、三つの製品source hash不変を確認した。今回の全E2Eは未実行で、最新全体基準f6727f7の587件成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。

週枠使用18%／残量82%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次はCanvas入力が共有するpointer bindingの生成段階を検討する。CanvasCommandInputsとPointerが同じmode／pending・Selection／hover・drag ownerを使う点、pressのquery／activationとevent処理の区別、現在のbind位置を確認する。旧createの五つの公開APIを維持し、別の可変app contextや操作状態の複製を作らずに既存ownerへ共有接続する。200〜500行の目標は維持する。

### 最新：空白ジェスチャーの後段生成と作図機能への接続（2026-10-24、検証完了）

基準develop／origin/developはf6727f7（構文612・全単体1,919・全587 E2E成功）。本単位はcodex/blank-gesture-compositionで実施した。BasicDrawingTools.createAuthoring().createBlankGestureが、同じline／Spline／snap／preview／transient／Selectionと通知・取消を既存BlankCanvasGestureへ結線する。外からLifecycle・pending／constraint session・Spline編集・寸法／Offset／Annotation入力・選択UI更新の八owner／入口を受ける。時計は既定performance.now、テストでは明示注入する。認識／優先順位・candidate／抑止stateは既存Gestureが所有し、複製しない。従来の直接create APIを維持する。

app.jsは2,486→2,466行（20行減）、対象構築1→1、明示port29→8、root未使用binding／追加接続の初期化前参照0（TEMP cad-blank-gesture-audit.cjs）。GestureをScene interactionの最初の直接consumer直前で生成し、前段Spline開始用resetBlankCandidateは遅延callbackを維持する。BasicDrawingTools／SplineCommand／Lifecycleのconstructorはresetを実行せず、mode・draft・timerを読まない。後段で実commandが揃うため、早期の27callbackによる接続を減らせた。新しい可変phase containerやglobal操作状態は持たない。

実BlankCanvasGesture／Lifecycleと組立て済みcommand・transientの追加2単体で、生成時にlive getterを評価しないこと、Spline確定→Spline編集→寸法／Offset／注記→pending／拘束取消の優先順位、Spline編集のraw戻り値、Annotation.finishのreceiver、現在Selectionの解除、実line／transient rollback→preview／snap／選択／UIの順と例外時の短絡を確認した。既存の450ms／6px・一回抑止・クリック意味・rollback範囲と、既存期待は変更していない。関連単体51件、全単体1,921件、構文612ファイルが成功。ログはTEMP cad-blank-gesture-{focused,unit,check}.log。

Spline・円弧／Centerline作図・command panel・注記入力／drag・保存互換性／描画比較・既存UIの関連E2E172件は全成功（2.6分、exit 0、runner93043）。cad-blank-gesture-e2e-receipt.jsonのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止、二つの製品source hash不変を確認した。全E2Eは今回未実行で、直前f6727f7の全587件成功と区別する。spec/architecture/モジュール構成.mdとimplementation-map.mdへ設計を記録した。

週枠使用16%／残量84%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次も残存rootの機能間接続と内部構築を区別する。CanvasCommandInputs／Pointer bindingはScene query・Selection・作図と同じownerを使うが、read／mutation・gesture状態とbind時機の境界を確認してから扱う。大量のAPIを別の袋へ移すだけの上位moduleは作らず、200〜500行の目標を今回の20行減で達成扱いにしない。

### 最新：Document保存・読込の内部構築（2026-10-24、全体検証完了）

基準develop／origin/developは2ed4adc。本単位はcodex/document-persistence-contextで実施した。DocumentWorkspace.createReadContext().createPersistenceが、同じDocument／Workspace・Parameter／Sketch／ID・実GeometryReadServicesを使う寸法codec／constraint metadata・保存前Preparation・Snapshot writer・読込codec群を構築し、実child七つを返す。八依存はplacement・PointUsage・bound編集scope／Block session reader・version・Point参照判定・投影共有点分離・Arc正規化。実load適用・reset・採番回復・履歴・ファイルUIは既存ownerに残す。新しい状態・cache・モデル・可変contextやfileは追加しない。

app.jsは2,504→2,486行（18行減）、対象構築6→1、明示port34→8、root未使用binding／追加接続の初期化前参照0（TEMP cad-document-persistence-audit.cjs）。構築をeditingCheckpoint直後へまとめた。各constructorはモデル・scope・UI・履歴を評価せず、早期のBlock編集／Historyへのserialize／decorate／deserializeはhoisted入口を維持する。Workspace.snapshotSource、Preparationのbound編集scope、固定Document catalogの違いを維持する。

追加2単体で、無照会構築、Hatch counterとDocument名、寸法／Parameter属性、geometry参照のround trip、decode時の入力／実Document無変更、Workspace切替／復元に追従するsnapshot、bound scopeだけのPreparation、不正単位の拒否、明示installの同一Object／Arc正規化を確認した。新fixtureはhatchSeqとlabelOffsetUを実schemaへ合わせ、既存期待は変更していない。関連単体36件、全単体1,919件、構文612ファイルが成功。ログはcad-document-persistence-{focused,unit,check}.log。

同じsourceを固定した全587 E2Eが27.5分、exit 0で全成功（native54101、最終観測cell1002も終了）。フィレット3,744 previews／maximumMs 29.2、Offset10,296／67.8、航空機1,872／344.1はいずれもfailures空。既存のtimeout・期待値・case数は変更しない。TEMP cad-document-persistence-e2e.log、-e2e-receipt.json（exitCode 0／listeners 0／owned server37076停止）、-last-run.json（passed／failedTests空）と二つの製品source hash一致を確認した。今回が最新の全体基準であり、17defd0の旧全体基準から更新する。実行中はsourceを変更せず、同じsessionを終了まで追跡した。

spec/architecture/モジュール構成.mdとimplementation-map.mdを更新し、bootstrap-boundary-audit.mdへ同条件の再集計を記録した。非空白2,042→2,024、member create構築154→149、構築部分953→931、hooks440／一文委譲209／root let6は維持。bare createPersistenceは従来分類の「その他」に入る点を明記する。hooks／一文委譲を除く仮定でも1,375非空白行が残るため、200〜500行の目標を小さなadapter削減で達成扱いにしない。

次はBlankCanvasGestureの生成段階を検討する。早期のBasicDrawingToolsへのreset入口はcallbackで、最初の直接捕捉は後段のScene interaction付近にある。constructor・各consumer・receiverと引数／戻り値・例外時の途中状態を確認し、既存operation／pending／Selection／transientの実ownerへ接続する。候補として記録しただけで、まだ実装していない。週枠使用16%／残量84%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。

### 最新：Canvas workspaceの入力生成と共有依存（2026-10-24、検証完了）

基準develop／origin/developは12bff79。本単位はcodex/canvas-workspace-inputで実施した。CanvasDisplay.createWorkspaceがcreateInputBindingを返し、同じcanvas／document・viewport／navigation・保留入力reader／寸法入力同期・menu終了を、既存CommandRoutingとInputBindingへ接続する。外から渡すのはpointer、panel／PNGの現在reader、blank gesture／空白判定、scheduler／commit計測だけ。実Bindingを返し、bindはappの従来位置に維持する。既存createとcreateCommandRouting APIを維持し、状態・cache・listenerやモデルを複製しない。

app.jsは2,508→2,504行（4行減）。対象構築2→1、明示port19→7、root未使用binding／追加接続の初期化前参照0（TEMP cad-workspace-input-audit.cjs）。wheel後の入力同期はresize／layoutと同じisValueInputPendingを使い、既存のdistance-value／offset-value判定を維持する。座標変換・書式・status DOM照会の接続をworkspaceへ集め、通常inputとcommand routingの処理規則は既存ownerに残す。rootに新たな操作状態や巨大contextを作らない。

実viewport／navigation／CommandRouting／InputBindingを使う追加2単体で、生成時の無照会・bind時機、処理済み座標表示・shift転送、wheelのflush→menu終了→zoom→保留入力判定→必要時同期、倍率増加とworld固定点維持、flush例外時の短絡とviewport無変更、panel消費とdouble click一回抑止、PNG左button完了抑止・通常pointer復帰・commit計測を確認した。新fixtureのwheelにはclient座標も与え、NaNによる見かけ上の成功を避けた。既存期待・E2E規則は変更しない。関連単体20件、全単体1,917件、構文612ファイルが成功。

command panel・zoom input・PNG出力・注記入力／drag・参照画像・selection zoom・phase0保存互換性／描画比較・既存UIの関連E2E158件は全成功（2.4分、exit 0、runner82840）。TEMP cad-workspace-input-e2e-receipt.jsonのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止、製品source二つのhash不変を確認した。ログはcad-workspace-input-{focused,unit,check,e2e}.log。spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を記録した。全E2Eは今回未実行で、17defd0の全587件成功および直前12bff79の性能を含む関連265件成功と区別する。

週枠使用14%／残量86%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次はrootの機能組立てと起動段階を引き続き再監査する。通常操作・UI・Document lifecycleを単一の大きなcontextへ移すだけの案は採用せず、同じ実ownerが持つ依存を共有して内部生成と機能間接続を分ける。200〜500行の目標は維持し、今回の4行減だけで大幅な縮小が済んだとは扱わない。

### 最新：共有求解準備と初期化段階の整理（2026-10-24、検証完了）

基準develop／origin/developは64233c5。本単位はcodex/shared-solve-preparationで実施した。ConstraintSolvePreparation.createForSolverが既存の型・幾何helperをcreateへ結線し、同じ実precondition／stepNorm／withStepNormを返す。実行時依存はsolver・直接半径寸法照会・OffsetChain計画・最小長二つに限定する。Offset生成後・DimensionValueCommand生成前に一度構築し、同じAPIを寸法値編集とConstraintCommitCommandへ渡す。createと各commandの個別関数注入を維持し、明示値を優先する。数値計算・幾何前処理・snapshot／rollback・求解条件・UI・保存形式は変更しない。

app.jsは2,516→2,508行（8行減）、対象構築3→3、明示port89→80。root未使用binding／初期化前参照0（TEMP cad-shared-preparation-audit.cjs）。constructorはSolver設定・scope／モデル・依存callbackを読まないため、この純粋な初期構築を前へ移せる。テスト用preconditionは同じ実関数を公開し、二つのhoisted設定wrapperを撤去した。状態やcache・可変contextは追加しない。

追加2単体で、新旧APIの実Arc前処理一致・遅延照会・現在のstep normを使うこと、実DimensionValueCommand→ConstraintCommitCommandの入れ子求解で同じSolver設定を共有し、例外時に各直前値へfinally復元することを確認した。モデルのexpressionが例外前に変わる既存境界も維持する。関連単体53件、全単体1,915件、構文612ファイルが成功。

関連E2E265件は全成功（18.4分、exit 0、runner32809）。拘束dragのfileは14.5分、fillets 3,744 previews／maximumMs 34.8、offsets 10,296／66.8、aircraft 1,872／300.3はいずれもfailures空。既存の600,000ms timeout・期待値は変更していない。寸法・Annotation・Block・Sketch編集・既存UI・phase0保存互換性／描画比較も通過。TEMP cad-shared-preparation-e2e-receipt.jsonのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止、四つの製品source hash不変を確認した。関連ログはcad-shared-preparation-{focused,unit,check,e2e}.log。source固定中に再開資料だけへ実行sessionを記録し、途中出力を成功扱いせず同じsessionを終了まで追跡した。

spec/architecture/モジュール構成.mdとimplementation-map.mdへ設計を記録した。全E2Eは今回未実行で、17defd0の全587件成功と区別する。週枠使用12%／残量88%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残存root構築を再監査し、同じ実ownerで完結する内部構築と機能間接続を分ける。起動／bind／startの生成段階は独立して扱い、単に大量のAPIを大きなcontextへ包む案は採用しない。200〜500行の目標は維持し、少数の引数削減で達成扱いにしない。

### 最新：寸法拘束の生成・候補分類と追加機能の接続（2026-10-24、検証完了）

基準develop／origin/developは79b87b1。本単位はcodex/constraint-dimension-compositionで実施した。Treeの残存照会を全owner付きのcontextで包む案は採用せず、先に同じ寸法生成器を共有する責務を整理した。ConstraintCommitCommand.createWithDimensionsが実DimensionConstraintFactory→CommitCommand→DimensionReadOnlyQueryを構築し、command／readOnlyを返す。候補生成と分類は既存childに残し、追加時の生成エラー通知adapterを同じcommandへ集める。静的拘束型とtargetItemsは既存namespaceから取得し、並行判定・所属付与・冗長probeとcommit依存は明示注入する。既存create APIを維持し、新しい可変context・cache・モデルは追加しない。

app.jsは2,536→2,516行（20行減）。対象構築3→1、明示port46→40。root未使用binding／初期化前参照は0（cad-constraint-dimensions-audit.cjs）。Treeや寸法配置の早期接続は従来のhoisted wrapperを維持し、候補照会は構築後に行う。Factory／Query／Commandのconstructorはモデル・scope・UIを評価しないため、この純粋な内部生成だけを集約する。求解準備と他機能への接続はappに残す。

実factory／query／commandと拘束classを用いる追加2単体で、PointAxisDistanceの型・geometry／placementの同一性、候補の無登録、同じ規則から別candidateを生成して追加すること、参照metadataと冗長probe、現在Sketchの変化、明示readOnly短絡、候補の無通知と追加時のhint→log、通知例外の伝播とモデル無変更を確認した。外側dimension options.silentを生成callbackへ渡さない既存挙動も維持する。既存期待やE2E規則を緩和していない。関連単体36件、全単体1,913件、構文612ファイルが成功。

複数寸法・寸法prefix・slot寸法・Annotation anchor／parameter・Block・Sketch編集・既存UI・phase0保存互換性／描画比較の関連E2E250件が全成功（3.9分、exit 0、runner57423）。cad-constraint-dimensions-e2e-receipt.jsonのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799停止、製品source hashの不変を確認。ログはTEMPのcad-constraint-dimensions-{focused,unit,check,e2e}.log。spec/architecture/モジュール構成.mdとimplementation-map.mdへ設計を記録した。今回の全E2Eは未実行で、17defd0の全587件成功と区別する。

週枠使用11%／残量89%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は残るroot構築を再監査し、実ownerの内部構築と機能間接続を分ける。Treeの拘束・寸法・Hatch読取りは、既存APIの参照を大きな袋に移すだけなら見送る。求解準備はDimensionValueCommandにも共有されるため、commitだけの内部処理と決めつけず、実使用と生成時機を確認する。200〜500行の目標は維持し、小さな引数削減だけで達成扱いにしない。

### 最新：Sketch Treeの行表示と操作の共有接続（2026-10-24、検証完了）

基準develop／origin/developはee3684b。本単位はcodex/sketch-tree-selection-contextで実施した。既存SketchTreeController.createWithDocumentObjectsが実Objects→Document View→Controller／Menuを組み立て、同じSelection・CanvasHover・SelectionHighlight・Geometry read serviceへ接続する。行選択・関連拘束・Sidebar hover関数とgeometry ID照会をappの中継bindingから外した。Objects／Controllerは既存dimensionPresentationScope、Viewはbound editing scope、展開keyは現在Block IDという違いを維持する。新しい状態・cache・可変context・ファイルは追加しない。既存の直接create APIを維持する。

app.jsは2,545→2,536行（9行減）。対象構築2→1、直下引数68→38。ただし新objectOptionsが21項目を持つため、これを隠して依存が30減ったとは扱わない。hoverも展開しgroup containerを除いた末端引数は74→59（15減）。root未使用binding／初期化前参照は0（cad-tree-selection-audit.cjs）。表示固有のobjectOptionsと操作接続を分け、共通scope・設定・escape・gutter・選択とhoverの結線を組立てownerへ集める。Tree側に選択・HTML生成・幾何計算の再実装を持たせない。

実Objects／View／Controller／Menu／Selection／Hover／Highlightを使う追加2単体で、構築時のscope遅延読取り、行選択の同一参照条件、Canvas／Sidebar hoverの更新と解除、共通geometry照会のbare呼出し、関連拘束照会、scope更新後の対象解決、ViewとControllerのscope差、DOM／resize初期化順・menu start／disposeを確認した。既存期待を緩和していない。関連単体33件、全単体1,911件、構文612ファイルが成功。Tree表示・可視性・削除・権限・Sketch編集／移動・Block・menu・既存UI・phase0保存互換性／描画比較の関連E2E220件が全成功（3.2分、exit 0、runner68528）。sourceを固定し、cad-tree-selection-e2e-receipt.jsonのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した。ログはTEMPのcad-tree-selection-{focused,unit,check,e2e}.log。

spec/architecture/モジュール構成.md・implementation-map.mdへ内部設計を記録した。今回の全E2Eは未実行で、17defd0の全587件成功と区別する。週枠使用11%／残量89%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。

次はrootの機能組立てを引き続き再監査する。TreeのobjectOptionsには拘束状態・寸法・Hatchの既存照会依存が残るため、実ownerの狭い読取りAPIで統合できるか確認する。各ownerを丸ごと渡すだけで境界を曖昧にせず、view／current／presentationのscope差と現在値の取得時機を守る。小さな配線削減だけで200〜500行へ到達するとは見積もらない。

### 最新：注記の描画と空間照会の共有（2026-10-24、検証完了）

基準develop／origin/developは133353b。本単位はcodex/annotation-spatial-compositionで実施した。AnnotationDisplay.createSpatialQueriesが同じ実rendererの文字layout・高さ・Leader表示geometryを既存AnnotationSpatialQueryへ接続し、AnnotationFeature.spatialから実APIを公開する。新しい状態・cache・モデル・広いcontextは持たない。従来の直接create APIを維持する。明示選択かつ編集可能というframe操作条件を、hover／inspectionによるframe表示と混同しない。resize可否と倍率・現在Sketch・一覧は遅延読取りを維持する。

app.jsは2,550→2,545行（5行減）、対象構築2→1、明示port61→48。root未使用binding／追加接続の初期化前参照は0（cad-annotation-spatial-audit.cjs）。BlockLayout／DrawingBoundsの早期構築にはhoistしたbounds委譲を渡し、実照会はFeature生成後に行う。空間計算・優先順位は既存SpatialQueryに残し、表示と照会の内部接続だけを表示ownerへ集めた。小さな接続削減だけで数百行へ届くとは見積もらない。

実renderer／SpatialQueryを使う追加2単体で、生成時にreaderを評価しないこと、回転0.7と複数倍率で同じlayout／bounds／hitを使うこと、モデル無変更・Canvas計測のsave／restoreのみで描画命令なし、選択・編集許可・resize・activeOnly・可視性の条件を確認した。関連単体22件・全単体1,909件・構文612ファイル成功。関連E2E278件は4.4分、exit 0（runner53194）、last-run passed／failedTests空、自己起動port8799停止／listeners 0。ログはTEMPのcad-annotation-spatial-{focused,unit,check,e2e}.log、receiptとlast-runも同prefixで保存。最初のE2E起動はPowerShellがNode警告を例外扱いして中断し、実プロセス終了を確認して実行wrapperのみ修正後に完走した。製品source・E2E期待値・timeoutは緩和していない。後続の回転fixture修正は単体だけで、製品sourceはE2E成功時と同一。

spec/architecture/モジュール構成.mdとimplementation-map.mdを更新した。全E2Eは今回未実行で、17defd0の全587件成功と区別する。週枠使用10%／残量90%、停止条件未到達。main／origin/mainはdf5aef2を保持し、停止／releaseの最後に反映する。全体目標はactive・未完了。次は既存ownerの内部構築と機能間接続を分ける。Sketch TreeはObjects／Controllerを広い引数のまま包まず、読取り・操作capabilityとview／current／presentationのscope差を確認して境界を決める。

### 最新：読取り基盤とscope／Solverの接続（2026-10-24、検証完了）

基準develop／origin/developはb339349。直前の幾何読取り接続58cd33cは統合・Push済み（構文612・単体1,905件・関連E2E247件成功）。main／origin/mainはdf5aef2を保持する。本単位はcodex/document-read-scopeで実施した。

DocumentWorkspace.createReadContextは既存の実ReadServicesと、その基盤専用のcreateScopeBindingを返す。ReadServicesは従来位置で生成し、Binding／Solverはlet初期化と周辺query／layout生成の後にある従来位置で生成する。初期scopeを読むBinding constructorを前へ寄せない。後段factoryはSolver constructor・メニュー終了・Sketch移動resetの3portから既存EditingScopeBindingを生成し、同じWorkspace・幾何read cache・Block投影cacheへ接続する。旧createGeometryReadServicesとEditingScopeBinding.createの直接APIを維持する。

app.jsは2,551→2,550行（1行減）、対象構築2→2、明示port11→8。root未使用bindingと追加接続の初期化前参照は0（cad-document-read-scope-audit.cjs）。cacheの解除先の接続を内部へ集める変更であり、新しいcache・current scope・可変phase containerやモデルを追加しない。メニュー終了→移動reset→Workspace.activate→bound scope／Solver更新→read clear→projection invalidateと、失敗時の途中状態を維持する。

実Binding／Solver／ReadServicesとcacheを使う2単体で、遅延Binding生成と実Solver／Workspace共有、同じ定義とrevisionのままgeometryを変えた投影cacheの解除、read cacheの解除、Workspace.restoreが先行した時のbound scope保持、移動reset失敗時の短絡と復帰を確認した。新fixtureは定義Objectの置換による自動cache失効を避け、同じObject内のgeometryを変える条件へ合わせた。既存期待や製品規則を変更していない。関連単体22件・全単体1,907件・構文612ファイルが成功（cad-document-read-scope-{focused,unit,check}.log）。新file／script一覧／UI／保存形式の変更はなく、spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

Block／Sketch編集・移動・派生選択copy・Hatch・ブックマーク・menu・既存UI・phase0保存互換性／描画比較の関連E2E208件が全成功（3.1分、exit 0、runner36117、cad-document-read-scope-e2e.log）。sourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-document-read-scope-e2e-receipt.json、cad-document-read-scope-last-run.json）。今回の全E2Eは未実行で、直前の全体基準17defd0の587件成功と区別する。週枠使用9%／残量91%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。

次も実owner・依存方向・初期化段階に沿って内部構築と機能間接続を分ける。現在Workspaceとbound scopeの一時的な違いを保ち、広いcontextで隠さない。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：Document基盤と幾何読取りの二段階接続（2026-10-24、検証完了）

基準develop／origin/developは17defd0。DocumentWorkspace初期構築f33bb4dの構文612・全単体1,903件・全587 E2E（27.9分）は成功・統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/document-geometry-readsで実施した。

DocumentWorkspaceの返却APIへcreateGeometryReadServicesを追加し、同じDocument・workspace.currentと実SketchContextのelementSketchId／sketchById／isRootSketch／activeSketchId、および同じapplicationTextを既存GeometryReadServices.createWithHatchesへ接続する。appに残すのはcurrentSketches・prepareBlocks・showHiddenElements・viewportScale・profileReadの5port。返すのは既存の実ReadServicesで、新しいcache／scope／モデルや可変phase参照は持たない。

固定DocumentのBlock catalog、現在Workspaceの図形、EditingScopeBinding側のcurrentSketchesを区別する。currentSketchesをworkspace.current().sketchesへ統一しない。Core生成時に読取り群を先行生成せず、旧ReadServicesの生成位置で同じ順序とcallbackを渡す。scope bindとcacheのclear／invalidate、Hatch／外観／投影の実装やUI・履歴・保存形式は変えない。

app.jsは2,552→2,551行（1行減）、対象構築1→1、明示port12→5。root未使用bindingと追加接続の初期化前参照は0（cad-document-geometry-reads-audit.cjs）。実componentの2単体で無照会の構築、固定DocのcatalogとliveなWorkspace図形、異なるbound Sketchからの寸法外観、scope変更／再bind、cache寿命と明示clear、prepare失敗の伝播とモデル不変を確認した。関連単体22件・全単体1,905件・構文612ファイルが成功（cad-document-geometry-reads-{focused,unit,check}.log）。新file／script一覧変更はなく、spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

Block／Sketch編集・投影／派生pattern・Hatch・選択glow・Tree表示／権限・既存UI・phase0保存互換性／描画比較の関連E2E247件が全成功（3.7分、exit 0、runner73989、cad-document-geometry-reads-e2e.log）。sourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-document-geometry-reads-e2e-receipt.json、cad-document-geometry-reads-last-run.json）。今回の全E2Eは未実行で、直前の全体基準17defd0の587件成功と区別する。週枠使用8%／残量92%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。

次も同じ実ownerを使う構築階層と依存方向を確認する。特に現在Workspaceとbound scope、Document固定情報の違いを広いcontextで隠さず、機能間接続と内部構築を区別する。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：構築階層の再監査とDocumentWorkspace（2026-10-24、全体検証完了）

基準develop／origin/developは64348ff。直前のSnapshot metadata分離6274ab1は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/document-workspace-compositionで実施した。

組立て階層を再監査し、20fbe41の既報値を同じBabel AST条件で再現した。64348ffは2,555物理行／2,092非空白行、構築1,004・test hooks440・一文call211・その他437、root構築167。DocumentWorkspace追加後は2,552／2,089、構築1,001・hooks440・call211・その他437、root構築161、root関数173・callback271・複文11・後段接続let6。test hooksとcallを全除去する仮定でも1,438非空白行が残る。小関数の移動や公開Objectを巨大contextで包む案では200〜500行に届くとは扱わない。根拠・候補比較・測定条件はbootstrap-boundary-audit.mdの最新節へ記録した。

src/application/document_workspace.jsへDocumentState→EditingWorkspace→ParameterNamespace→SketchContext→GeometryIds→DocumentIds→Reservationの七部品の初期構築を集約した。三依存はapplicationText／constraintGraphNodes／遅延nextHatchIndexだけで、返す七ownerは各既存factoryの実体。Document／scope／照会／採番のstateやreset／restoreは各ownerに残し、UI・Solver実行・履歴・保存sessionを取り込まない。Sketch照会とprivate採番の生成だけを前へ寄せ、七部品の相対順とUI・scope切替・reset／履歴の実行位置を保つ。Hatch getterは元のeditingScopeBinding readerを保持し、workspace.currentへ置換しない。広いapp contextや新しいmodelは追加しない。

app.jsは2,555→2,552行（3行減）、対象構築7→1、明示引数8→3（旧Workspaceの位置引数1も含む）。root未使用bindingと追加接続の初期化前参照は0（cad-document-workspace-audit.cjs）。全体ASTはcad-composition-hierarchy-audit／cad-document-workspace-hierarchy-auditの.cjs／.json／.logで、candidate app blobは3f8dd4e1b460005c3fef4ec19a2f77a2954471eb。

実componentの3単体で初期Document値と独立した複数組、workspace／Document同一性、local scope→復元に追従するSketch／Parameter、同じ採番ownerと遅延Hatch read／途中失敗の順序を確認した。関連47件・全単体1,903件・構文612ファイルが成功（cad-document-workspace-{focused,unit,check}.log）。index.html・tools/check-syntax.js・tools/run-unit-tests.js・unified-ui読込期待を同期し、file URL Help／script読込の先行E2E1件も成功（2.2秒、cad-document-workspace-loader.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を記録した。

モデルの初期構築全体に触れるため、同じsourceを固定して全587 E2Eを実行し、全件成功した（27.9分、exit 0、runner84270、cad-document-workspace-e2e-full.log）。初期性能12件、adversarial drag、Fillet 3,744 previews／32.2秒、Offset 10,296／2.7分、航空機1,872／8.7分とその後の全UI・保存／復元まで成功。先行loaderと全体検証のreceiptはloaderCode 0／exitCode 0／listeners 0、last-runはpassed／failedTests空で、自己起動port8799の停止も確認した（cad-document-workspace-e2e-receipt.json、cad-document-workspace-last-run.json）。app／新module／index／tools／変更testの固定hashも一致した（cad-document-workspace-source-hashes.json）。旧全体基準74a0d17の587件成功とは区別し、今回のcandidateを最新の全体検証済み基準とする。

週枠は終了時の再確認で使用8%／残量92%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。次も実owner・依存方向・初期化段階を確認して構築階層を育てる。Sketch TreeのObjects／ControllerやParameterのUI／計算／checkpoint、test支援の生成／公開は、まとまった名前だけで多数のportを包まず、各責務とscopeを先に整理する。

### 最新：スナップショット用図形metadataの照会（2026-10-24、検証完了）

基準develop／origin/developは3b9c67c。直前の拘束・寸法codec接続69a1c80は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/snapshot-geometry-metadataで実施した。

GeometryReadServices.createSnapshotMetadataは同じelementSketchIdと実PointUsageへ接続したread-only関数を返す。appのgeometryMetadata内にあったSketch所属とPoint instance／既存kind／primitive利用状況からのfallback分類をこの読取りownerへ移した。Snapshot writerのfield生成、保存形式・codec、Block定義内の独立したlocalGeometryMetadata、履歴や準備順は変えない。現在PointUsage scopeとsnapshotSourceを勝手に統一せず、kindやモデルへ書き戻さない。新しい可変state／cacheやapp contextは追加しない。

app.jsは2,558→2,555行（3行減）。writer生成1→1・writerの明示port7→7に加え、metadata reader生成のpointUsage 1portを接続する。全体の対象Call数1→2／Object port7→8で、単なる引数削減とは扱わず、rootの条件付きデータ照会を所有者へ移す変更である。AST監査でroot未使用bindingと追加接続の初期化前参照は0（cad-snapshot-geometry-metadata-audit.cjs）。

実PointUsage／GeometryReadServices／DocumentSnapshotの2単体で、無照会の構築、Point class判定、truthyなkindと空値fallback、現在scope変更、展開cache無参照、Sketch照会失敗時の短絡、旧callbackとの保存JSON一致とモデル不変、Block内の独立した分類を確認した。Snapshot用fixtureには正式入力で必須のparameters配列を補い、既存期待・製品規則は変更しない。関連単体20件・全単体1,900件・構文610ファイルが成功（cad-snapshot-geometry-metadata-{focused,unit,check}.log）。新file／script一覧・UI変更はなく、spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

既存UI・phase0保存互換性／描画比較・Spline・Sketch投影／編集・派生選択copy・ブックマークの関連E2E165件が全成功（2.4分、exit 0、runner18868、cad-snapshot-geometry-metadata-e2e.log）。sourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-snapshot-geometry-metadata-e2e-receipt.json、cad-snapshot-geometry-metadata-last-run.json）。今回の全E2Eは未実行で、直前の全体基準は74a0d17の全587件成功。週枠使用4%／残量96%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。

次は残るデータ照会・操作固有callbackと機能構築の依存を再監査し、既存ownerを共有する機能単位の組立て階層を検討する。Snapshot／現在scope／Block定義の意味を保ち、広いcontextでまとめない。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：拘束codecと寸法保存の接続（2026-10-24、検証完了）

基準develop／origin/developは123c50f。直前の寸法Preview接続10c48b1は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/constraint-dimension-codecsで実施した。

Documentの保存・読込・履歴全体を一括で包む案は、Document／Blockの復元範囲と初期化段階を隠すため採用しない。今回は既存ConstraintPersistenceへcreateWithDimensionsを追加し、同じDimensionPlacementの角度移行／anchor／保存axisをDimensionPersistenceへ接続し、constraint.dimensionと既存targetFromConstraintを渡す拘束codecを生成する。返すdimensions／codecsは各既存factoryの実APIで、診断も同じ寸法serializerを使う。旧createのdimensionData注入APIとcreateMetadata・Snapshot writer・Loading／Application・履歴の境界は維持する。

app.jsは2,563→2,558行（5行減）。対象のroot構築2→1、明示port5→2。不要になった角度移行・保存axisのroot別名を除き、AST監査でroot未使用bindingと追加接続の初期化前参照は0（cad-constraint-dimension-codecs-audit.cjs）。生成位置と順序を維持し、新しいscope・モデル・保存cacheや可変phase参照は持たない。

実DimensionPlacement／DimensionPersistence／ConstraintPersistenceを使う2単体を追加した。characterization fixtureの25種類以上の拘束で旧接続とJSON文字列一致および復号→再保存の一致、生成時の無照会、同じIDを持つDocument／Blockの明示Map別参照、寸法serializerの共有、anchor失敗の伝播とgeometry不変を確認した。既存期待は変更せず、関連単体17件・全単体1,898件・構文610ファイルが成功（cad-constraint-dimension-codecs-{focused,unit,check}.log）。新file／script一覧変更・UI／保存形式変更はない。spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

既存UI・phase0保存互換性／描画比較・Sketch投影／互換driver・派生pattern・ブックマーク・寸法prefix／複数寸法／Slotの関連E2E182件が全成功（2.6分、exit 0、runner74024、cad-constraint-dimension-codecs-e2e.log）。検証中はsourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-constraint-dimension-codecs-e2e-receipt.json、cad-constraint-dimension-codecs-last-run.json）。今回の全E2Eは未実行で、直前の全体基準は74a0d17の全587件成功。週枠使用4%／残量96%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。

次も復元scopeと初期化段階を維持しつつ、残る機能構築の依存を再監査する。codecの変換、モデルへの適用、履歴とUIの責務を名前だけでまとめない。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：寸法表示とプレビューの共有接続（2026-10-24、検証完了）

基準develop／origin/developはceab869。直前の基本作図プレビュー75ec188は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/dimension-preview-compositionで実施した。

DimensionDisplay.createPreviewは同じDimensionPlacement／Painterと既存NumberDisplay／DimensionQueriesをDimensionPreviewへ接続する。appから渡すのはpending照会・Fillet補助描画・式評価の3portだけで、実Preview APIを返す。Painterは元のreceiverで呼び、現在pendingの再照会・式評価のcatch範囲・既定の配置／axis／角度／書式を維持する。寸法入力・確定・取消・求解・履歴は移管せず、同じ表示機能の依存接続をまとめる。新しいstateや可変phase参照、app contextは追加しない。

app.jsは2,565→2,563行（2行減）。対象のroot構築1→1、明示port13→3。初期化と描画の位置・順序は変えず、不要なrootの円寸法配置関数の別名を除いた。AST監査でroot未使用bindingと追加接続の初期化前参照は0（cad-dimension-preview-audit.cjs）。既存factoryは直接注入APIとして維持し、script一覧・UI・保存形式は変更しない。

実DimensionDisplay／Painter／Previewを使った2単体で、構築時の無照会、現在pending／式の引数、配置／最新外観と倍率、Fillet geometry同一性と失敗短絡、モデル不変を確認した。新fixtureの文字表示と軸の最初の想定は、既存Painterのhidden文字と配置規則を確認して修正した。既存期待・製品の描画規則を変更していない。関連単体11件・全単体1,896件・構文610ファイルが成功（cad-dimension-preview-{focused,unit,check}.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

注記拘束・寸法prefix／複数寸法／Slot・command panel・PNG・既存UI・phase0保存互換性／描画比較の関連E2E202件が全成功（3.2分、exit 0、runner41050、cad-dimension-preview-e2e.log）。sourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-dimension-preview-e2e-receipt.json、cad-dimension-preview-last-run.json）。今回の全E2Eは未実行で、直前の全体基準は74a0d17の全587件成功。週枠使用3%／残量97%、停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。

次は残る機能構築の依存を再監査する。描画と入力・commandが持つ異なる責務を名前だけで包まず、同じownerと現在scopeを共有できる境界を選ぶ。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：基本作図とプレビューの共有接続（2026-10-24、検証完了）

基準develop／origin/developは214e7a8。直前の参照画像組立て32ba943は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/authoring-preview-compositionで実施した。

BasicDrawingTools.createAuthoringへcreatePreviewを追加し、同じprimitive commands・Spline draft・DrawingPreviewと、外部で生成済みのCenterline commandへAuthoringPreviewRenderer／Layerを接続する。幾何libraryと最小長は同じ作図機能の依存を用い、appからcommand状態やpointer／trimを組み直して渡さない。実renderer／Layerを返し、Filletの補助描画は同じrendererの関数を使う。新しいmode・draft・preview state、可変phase参照、開始／取消・履歴は追加しない。旧factoryのAPIは維持する。

app.jsは2,574→2,565行（9行減）。対象のroot構築2→1、明示port24→7。元のLayer生成位置で両者を生成し、副作用のない早期renderer生成だけを後ろへ集約する。最初の利用である後段DimensionPreviewまでにFillet painterを接続し、Centerline生成・Lifecycle bind・Canvas描画の段階とbind／startは維持する。不要になった静的libraryの4別名とrootのSpline draft別名を除き、AST監査でroot未使用binding／追加接続の初期化前参照は0（cad-authoring-preview-audit.cjs）。

実renderer／Layerを使った2単体で、構築時の無照会、同じcommand／Spline draftと最新pointer、Centerline guard／サイズ照会例外、Filletの現在倍率を確認した。既存テストの期待は変更せず、関連単体27件・全単体1,894件・構文610ファイルが成功（cad-authoring-preview-{focused,unit,check}.log）。既存fileだけの変更で、script一覧・保存形式・UIは変えない。spec/architecture/モジュール構成.mdとimplementation-map.mdへ内部設計を追記した。

Centerline・Spline・Slot・command panel・PNG・既存UI・phase0保存互換性／描画比較の関連E2E151件が全成功（2.2分、exit 0、runner34006、cad-authoring-preview-e2e.log）。sourceを固定し、receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-authoring-preview-e2e-receipt.json、cad-authoring-preview-last-run.json）。今回の全E2Eは未実行で、直前の全体基準は74a0d17の全587件成功。週枠使用2%／残量98%、停止条件未到達。mainは停止・release時の最後に反映する方針を維持し、全体目標はactiveで未完了。

次は残る構築依存と機能ownerを再監査する。previewという名前だけで異なるcommand／履歴／描画stateを一つに包まず、同じ実ownerを共有できる境界で生成・接続を整理する。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：参照画像機能の組立て（2026-10-24、検証完了）

基準develop／origin/developはc0eba74。直前のWorkspace描画接続ad37b16は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/reference-image-featureで実施した。

ReferenceImageFeatureをsrc/applicationへ追加し、resource renderer→表示Layer→移動／縮尺校正Interaction→読込／clipboard Inputを同じCanvas・viewport・Selection・通知／履歴へ接続する。実renderer／Layer／Interaction／InputとPNG前のprepareImagesを返す。cache／状態／編集・履歴の実装は既存ownerに残す。表示scopeと配置先の編集scopeを別portで維持し、Layerの較正markerは同じInteractionの現在値、PNG prepareは同じrendererのcacheを使う。静的な画像座標変換は既存libraryから利用する。全app contextや可変phase参照は追加しない。

app.jsは2,585→2,574行（11行減）。対象のroot構築4→1、明示port52→32。後段のInteraction／Input生成を前段のrenderer／Layer生成時へ集約するが、全子factoryは生成時にDOM／scope／model／画像や操作callbackを読み書きせず、listenerを登録しない。Input.bindClipboardとbindControlsは元の異なる位置に残す。先に取得できないclearSnapは操作時に呼ぶ遅延callbackで接続した。最初のAST監査でその直接参照を検出して修正し、再監査でroot未使用binding／初期化前参照は0（cad-reference-image-feature-audit.cjs）。markerとdrag／校正、非同期import後のscope／権限／viewport、表示scopeとcacheの共有、bind／disposeを実componentの3単体で確認した。

構文610ファイル・全単体1,892件・関連単体25件が成功。新module／単体の明示一覧をindex.html、tools/check-syntax.js、tools/run-unit-tests.js、unified-uiのfile URL読込期待へ同期し、依存moduleの後に読込む。先行のfile URL Help／script読込E2E1件も成功（2.3秒）。参照画像・PNG・既存UI・phase0保存互換性／描画比較・Sketch権限／削除・menu・派生選択copyの関連E2E172件が全成功（2.5分、exit 0、runner33775、cad-reference-image-feature-e2e.log）。検証中はsourceを固定し、receiptのloaderCode 0／exitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-reference-image-feature-e2e-receipt.json、cad-reference-image-feature-last-run.json）。spec/architecture/モジュール構成.mdとimplementation-map.mdを更新し、保存形式は変更しない。

今回の全E2Eは未実行。週枠使用1%／残量99%で停止条件未到達。mainは停止・release時に最後に反映する方針を維持し、全体目標はactiveで未完了。次も既存ownerと初期化段階に沿って複数の生成・接続をまとめられる境界を再監査する。小さな引数削減だけで数百行へ届くとは見積もらない。

### 最新：Workspaceと描画基盤の共有接続（2026-10-24、検証完了）

基準develop／origin/developはd815ea8。直前のCanvas周辺UI分離b8713c8は統合・Push済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/canvas-workspace-renderingで実施した。

CanvasDisplay.createWorkspaceの返却値へcreateRenderingを追加した。同じWorkspaceのCanvas・context・viewport・Surface・zoom controlと、CanvasExport rendererの現在frameを、既存の静的createRenderingへ接続する。appから渡す描画固有のportは23→17、対象3factory合計は46→40。rootの不要なzoomControl別名も除いた。初期のcreate→createWorkspace→後段のcreateRenderingという順序と、TransientAuthoringを挟む位置、各bind／startは維持する。frameは描画中に毎回既存ownerから読み、constructorで先読みしない。新たな可変phase参照・frameコピー・renderer cache・app contextはなく、旧静的APIは維持する。

app.jsは2,586→2,585行（1行減）。行数より、同じWorkspaceの描画基盤を組み合わせる責務と依存の削減を目的とする。AST監査でroot未使用bindingと追加接続の初期化前参照は0（cad-workspace-render-audit.cjs）。実componentを使い、遅延構築、同じviewport／bitmap／倍率表示／PNG frame、別Workspaceとの独立、対話→PNG→復元の描画順、例外時の既存frame／restore範囲を2単体で確認した。既存8単体は維持し、関連10件・構文608ファイル・全単体1,889件が成功。構文確認開始後のapp別名整理もnode --check app.jsで確認した。

PNG出力・Canvas zoom／選択glow・Hatch・画像・注記・既存UI・phase0保存互換性と描画比較の関連E2E182件が全成功（2.7分、exit 0、runner48093、cad-workspace-render-e2e.log）。sourceを固定し、専用receiptのexitCode 0／listeners 0、last-runのpassed／failedTests空、自己起動port8799の停止を確認した（cad-workspace-render-e2e-receipt.json、cad-workspace-render-last-run.json）。今回の全E2Eは未実行で、直前の全体基準は74a0d17の全587件成功。週枠使用1%／残量99%で停止条件未到達。mainは停止・releaseの区切りで最後に反映する方針を維持し、全体目標はactiveで未完了。

次はroot構築の依存を再監査し、表示以外の機能単位で共有できるownerと初期化段階を確認する。小さな引数削減だけで数百行へ届くとは見積もらない。test hooks全体や巨大なcontextの移動は採用せず、Document／Blockの異なる復元scope、通常入力とPNG／command panelの違いを維持する。

### 最新：Canvas周辺UIのDOM取得責務（2026-10-24、検証完了）

基準develop／origin/developは7313e39。PointUsage接続41793b1を統合・Pushし、構文608・単体1,882件・関連E2E239件は成功済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/canvas-view-dom-ownershipで実施した。

DimensionInput.createForDocument、CanvasContextMenu.createForDocument、SketchTreeController.createWithDocumentViewへ各UI固有のDOM取得を置いた。input→shell、Canvas menu、Tree overlay→resize handleを各ownerが取得し、既存factoryへ同じ設定と実要素を渡す。寸法は実inputと既存feature、Canvas menuは実elementと既存controllerを返し、Treeは既存View／Controller／menuの実体をそのまま返す。Document入口だけがundefined時に取得し、明示要素・nullは優先する。旧create／createWithViewを変更せず、genericなSketch menuの生成や旧APIの欠損／例外／listener挙動も維持した。各component固有のoptionsだけを渡し、UI全体のDOM registryやapp contextを新設しない。

app.jsは2,591→2,586行（5行減）、対象のroot構築3→3、明示port69→65。5つのDOM取得が各View生成時へ移るが、index.htmlにある対象要素は前段factoryが置換せず、View／Controller生成・bind／start・resize listener登録／幅設定の時機と順序は維持する。未使用bindingと追加接続の初期化前参照は0。明示要素とnullの優先、欠損とlookup例外、実input／menu要素の返却と更新、遅延bind、既存Treeのresize setup順・幅変更・live scopeを5単体で確認した。Canvas menuのnullは一律inertとは仮定せず、旧controllerのstart／close／open例外を直接比較して維持し、製品bodyは変更していない。関連33件・構文608ファイル・全単体1,887件は成功（cad-view-dom-{focused,check,unit}.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務とDOM取得時機を記録し、新file／script読込／保存形式は追加しない。

既存UI・寸法入力／Annotation anchor／prefix／複数寸法／Slot・Canvas menu・Sketch編集／移動／Tree削除／表示／権限／幅変更・Canvas zoom・画像・command panel／保存再読込の関連E2E238件が全成功（3.7分、cad-view-dom-e2e.log）。検証中のsourceは固定し、test-results/.last-run.jsonのpassed／failedTests空と自己起動port8799のlistener停止を確認した。runner77886は再接続時には終了済みで終了コードは再取得できず、成功件数は終端logとlast-runで確認した。今回の全E2Eは未実行で、74a0d17の全587成功を直前の全体基準として区別する。週枠は最新確認で使用1%／残量99%、停止条件未到達。以前の性能gateはSolver修正43ec1eaと74a0d17の全体検証で解消済みで、mainは各分離の途中では更新せず、停止・releaseの区切りで最後に反映する方針に従って保持する。全体目標はactiveで未完了。

次はCanvas表示のcreate／createWorkspace／createRenderingと、表示control・入力・描画の共通依存を確認する。生成段階の異なる部品を名前だけでまとめず、同じownerを共有する接続や公開portを整理する。通常入力とPNG／command panel、早期factoryとbind／startの順序の違いは維持する。
### 最新：PointUsageと幾何読取りの接続（2026-10-24、検証完了）

基準develop／origin/developは5876529。Canvas選択の二段階組立て9b9c980を統合・Pushし、構文608・単体1,880件・関連E2E268件は成功済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/point-usage-read-assemblyで実施した。

既存GeometryReadServicesの返却APIへcreatePointUsageを追加した。同じcurrentScopeとGeometryReadModelのLine／Circle／Arc／Spline readerを共有し、生成時には図形や編集中Splineの点を読まず、PointUsageの実体を返す。現在scopeの用途判定と展開図形の端点照会は統一せず、同じread窓／投影cacheと既存の無効化を使う。拘束のPoint参照判定と、編集中fit pointsのreaderだけをappから渡す。PointUsageの判定・短絡・Object同一性・例外、生成位置とCanvasHoverの生成／接続は元のままであり、hover／Spline sessionや新しいcacheをサービスへ取り込まない。

app.jsは2,594→2,591行（3行減）、root構築数はこの群1→1のまま、明示port7→2。rootの未使用bindingと追加接続の初期化前参照は0。生成時無照会、展開Block端点と通常scopeの用途判定の差、共有read窓のcache hit、同じIDのscope置換による参照更新、編集fit pointsの現在値、無効拘束の短絡と例外時無変更を2単体で確認した。関連14件・構文608ファイル・全単体1,882件は成功（cad-point-usage-read-{focused,check,unit}.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と依存を記録し、新file／script読込／保存形式は追加しない。

既存UI・Spline編集／端点選択・Block・派生／Sketch投影・選択glow・Sketch権限・Hatch／コピー／履歴／保存再読込の関連E2E239件は3.5分で成功（runner80269 exit 0、自己起動port8799停止、cad-point-usage-read-e2e.log）。file URL起動も成功し、.last-run.jsonはpassed／failedTests空。実装・仕様・単体と再開資料の検証を完了し、Commit／Push・develop統合の対象とした。統合後の現在branch／HEADはGit現物を確認する。今回の全E2Eは未実行で、74a0d17の全587成功を直前の全体基準として区別する。週枠使用28%／残量72%、停止条件未到達。全体目標はactiveで未完了。

次はCanvas表示の早期DOM依存と入力／描画の組立てを確認する。DOM参照の一覧やapp全体のcallbackを別fileの大きなcontextへ移すのでなく、既存View ownerに固有の生成責任、現在値を読む時機、bind／startの順序から境界を選ぶ。
### 最新：Canvas選択の二段階組立て（2026-10-24、検証完了）

基準develop／origin/developは190adbd。Hatch読取り接続9dbfc0dを統合・Pushし、構文606・単体1,876件・関連E2E226件は成功済み。main／origin/mainはdf5aef2を保持する。本単位はcodex/canvas-selection-assemblyで実施した。

src/application/canvas_selection_feature.jsへ初期のCanvasSelection→scope query→identity選択と、後段のSelectionHighlight→通常clearing→Document resetの組立てを集約した。初期5portと後段createPresentationの6portで同じ実ownerを共有し、hoverはPointUsage生成後の元の位置に残して後段へ渡す。Selection配列・target operands・hover／highlight・pointer・操作Sessionは既存ownerのままで、新たなstate・cache・可変phase接続・listenerは持たない。型と幾何ref／寸法照会は同じ不変libraryを共有する。rootのclearSelectionは早期identity callbackの遅延入口として保持し、生成時には操作を呼ばない。fixed state factoryより前へ通常clearingとDocument resetの生成を寄せたが、各constructorは照会・操作callback・表示更新を実行しないことを確認した。

app.jsは2,600→2,594行（6行減）、この群のroot構築6→2、明示port29→11。未使用binding・追加接続の初期化前参照は0。実部品を使い、二段階の生成時無照会、現在Selectionとscope／寸法hoverの共有、locked identityの選択→guard、通常clearがcommand本体を保持する範囲、Document resetの異なる解除範囲、snap例外のpointer解除後・Selection field解除前での停止を4単体で確認した。関連33件・構文608ファイル・全単体1,880件は成功（cad-selection-feature-{focused,check,unit}.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ責務と初期化段階を記録し、loader／単体・構文manifest／file URL読込期待も同期した。

既存UI・Sketch権限／表示／編集／移動／Tree削除・派生選択／コピー・glow・Annotation anchor・Block・command panel・保存再読込の関連E2E268件は4.2分で成功（runner41307 exit 0、自己起動port8799停止、cad-selection-feature-e2e.log）。file URL起動と読込順期待も成功し、.last-run.jsonはpassed／failedTests空。実装・仕様・loader同期・テストと再開資料の検証を完了し、Commit／Push・develop統合の対象とした。統合後の現在branch／HEADはGit現物を確認する。今回の全E2Eは未実行で、74a0d17の全587成功を直前の全体基準として区別する。週枠使用27%／残量73%、停止条件未到達。全体目標はactiveで未完了。

次はPointUsage／CanvasHoverを作る早期の幾何照会と、hit／矩形／表示側が使う実ownerの依存を確認する。今回の二段階APIへ目的なく部品を追加したり、root callback全体をcontextで渡したりせず、共有するstate／read ownerと生成段階から次の境界を選ぶ。
### 最新：Hatchと展開図形の読取り接続（2026-10-24、検証完了）

基準develop／origin/developはdf41dce。矩形選択組立て36f54c7を統合・Pushし、構文606・単体1,874件・関連E2E226件は成功済み。main／origin/mainはdf5aef2を保持する。現在はcodex/hatch-read-assemblyで作業中。

既存GeometryReadServices.createWithHatchesへHatchGeometryQueryの生成と、展開境界／実効外観との遅延接続を集約した。Hatch→Instance／Block投影→GeometryReadModel→外観の生成順を維持し、同じ実ownerをhatchesと従来の七ownerとして返す。appが各allGeometry readerを組み合わせていた相互接続は内部に収めた。Line→Circle→Arc→Splineの順序、現在Documentの数値線幅と同じDEFAULT_APPEARANCEへのfallback、後段Viewport／現在scope／Sketchの照会・計測を維持する。HatchのWeakMap／face cache、投影cache、read窓／外観memo、clear／forget／scope切替は既存ownerのままで、新たなcacheやmodel copyを持たない。外部Hatch照会を渡す既存createも維持し、file追加・読込順変更は行わない。

app.jsは2,605→2,600行（5行減）、この群のroot構築2→1、明示port19→12。rootの未使用bindingと追加接続の初期化前参照は0。新入口の生成時無照会、実際のHatch／派生Hatchの面積・source参照・境界cache・同じIDのscope置換・可視性変更、現在の線幅／Viewportとfallback／例外を2単体で検証した。初回は追加fixtureに既存Hatch仕様のseedがなく失敗したため、fixtureに正しいseedを加えて解決し、製品の仕様や計算は変更していない。関連16件・構文606ファイル・全単体1,876件は成功（cad-hatch-read-{focused,check,unit}.log）。spec/architecture/モジュール構成.mdとimplementation-map.mdへ所有境界と依存方向を記録した。

既存UI・Hatch・Block・派生／Sketch投影・画像・矩形選択／コピー・履歴・保存再読込・command panelの関連E2E226件は3.3分で成功（runner49624 exit 0、自己起動port8799停止、cad-hatch-read-e2e.log）。file URL起動・読込期待も成功し、.last-run.jsonはpassed／failedTests空。実装・仕様・単体と再開資料をこの単位でCommit／Pushし、developへ統合する区切りとする。今回の全E2Eは未実行で、74a0d17の全587成功は直前の全体基準として区別する。週枠使用26%／残量74%、停止条件未到達。全体目標はactiveで未完了。

次は早期のCanvasSelection／scope queryと、後段のhover／highlight／clear／Document resetの生成・接続を確認する。生成時期の異なるownerを巨大contextへまとめず、実際の選択と表示状態の所有、初期化段階、既存の参照・通知順から境界を選ぶ。
### 最新：矩形選択の機能組立て（2026-10-24、検証完了）

基準develop／origin/developは20fbe41。直前の拘束表示分離efcdefdを統合・Pushし、構文604・単体1,870件・関連E2E169件は成功済み。main／origin/mainはdf5aef2を保持する。現在はcodex/rectangle-selection-featureで作業中。

生成・接続の群を再監査し、RectangleSelectionQuery→通常選択適用→Instance参照元追加→SelectionRectangleをsrc/application/rectangle_selection_feature.jsへ集約した。queryと矩形Sessionの実体だけを返し、Selection／query／source command／Scope・外観・幾何・投影の既存ownerを共有する。通常選択とsource追加の判断、model編集、開始・更新・終了・reset、失敗時の解除・例外、通知・描画・履歴は各既存ownerへ残す。既存の不変な幾何計算を同じlibraryから使い、全app context／新state／model copyは追加しない。

app.jsは2,622→2,605行（17行減）、この群のroot構築4→1、明示port51→22。前段SketchProjectionFeatureのquery参照は遅延callbackのまま。instance adapterとSessionの生成をCanvas描画器の組立てより前へ寄せたが、実際の各constructorは生成時にscope／操作callback／描画／listenerを実行しないことを確認した。rootの未使用bindingと追加接続の初期化前参照は0。query・三経路・現在のscope／scale、source参照、追加選択のguard、例外の停止位置を実部品で確認する4単体を追加し、関連51件・構文606ファイル・全単体1,874件が成功。ログはcad-rectangle-feature-{focused,check,unit}.log。loader／構文・単体manifest／file URL読込期待も同期し、依存部品の後・appより前に新moduleを置いた。

bootstrap-boundary-audit.mdへ同じAST条件の再監査を記録した。root構築181→178、構築非空白1,064→1,053、test hooks440行のままで、200〜500行の最終目標は未達。Parameter群はDialog UI、計算、Document／Block別checkpointの混在を一括contextで包まず、初期化段階とportを改めて検討する。spec/architecture/モジュール構成.mdとimplementation-map.mdへ今回の所有境界・依存方向を記録した。

既存UI・Block・通常／派生／Sketch投影の矩形選択とコピー・履歴・保存再読込、Hatch・画像・command panelの関連E2E226件は3.3分で成功（runner79935 exit 0、自己起動port8799停止、cad-rectangle-feature-e2e.log）。file URL Help／読込順期待も成功し、.last-run.jsonはpassed／failedTests空。実装・仕様・再監査資料・loader同期・テストをこの単位でCommit／Pushし、developへ統合する区切りとする。今回の全E2Eは未実行で、74a0d17の全587成功は直前の全体基準として区別する。週枠使用25%／残量75%、停止条件未到達。全体目標はactiveで未完了。
### 最新：拘束コマンドのラベルと案内の接続（2026-10-24、検証完了）

基準develop／origin/developは74a0d17。前単位のConstraintEditing分離fbba968とSolver性能修正43ec1eaを統合・Pushし、全587 E2E（28.4分、exit 0）、構文604、単体1,867件の成功を確認済み。main／origin/mainはdf5aef2のまま。現在はcodex/constraint-target-feedbackで次の責務分離を実施中。

ConstraintControlsView.createFeedbackへconstraintLabel／constraintTargetHint／invalidConstraintTargetHintを集約した。ConstraintFeedbackはDOMを参照しないformatterという既存契約を保つため、ボタンの表示値読取りとSession／言語の接続は元のControls Viewが所有し、文面生成は同じConstraintFeedbackに委譲する。同じbutton配列・formatterと二reader、applicationTextの五portだけを受け、生成時照会・listener・DOM書込み・Session／Selectionの複製や更新を持たない。fixedの短絡、先頭一致とdataset.label→title→typeのtruthy fallback、最新operand→言語→必要時だけlabelの順序、receiver・返却値・参照・例外を維持した。appでは三入口を最初に直接使うConstraintEditing.createより前に生成し、旧hoisted宣言をconstへ移す際の初期化前参照を避けた。

app.jsは2,627→2,622行（5行減）。既存二moduleの責務境界を使い、新file／script読込／global state／保存形式を追加しない。spec/architecture/モジュール構成.mdとimplementation-map.mdへ所有境界と初期化順を記録した。Controls Viewの単体を3件追加し、現在値への追従、固定の短絡、fallback、元operand参照、遅延label、例外の停止順と委譲receiverを検証。関連単体20件・構文604ファイル・全単体1,870件が成功した（cad-target-feedback-{focused,check,unit}.log）。

既存UI・Annotation anchor・拘束メニュー・複数寸法・prefix・slot寸法の関連E2E169件は2.7分で成功（runner7701 exit 0、自己起動port8799停止、cad-target-feedback-e2e.log）。AST監査でもrootの未使用bindingなし、追加接続の初期化前参照なし。明示portは既存ConstraintEditingの50に表示接続の5を追加し、責務をUI ownerへ移した。実装・仕様・テストをこの単位でCommit／Pushし、developへ統合する区切りとする。前単位の全587成功を今回の全体検証とは扱わない。週枠使用24%／残量76%、停止条件未到達。全体目標はactiveで未完了。

次は最新appの構築・接続の群を再監査する。小関数の移動だけで数百行へ届くとは見積もらず、既存ownerを共有する機能の組立て、初期化とbind／startの段階、test hooksの公開境界を、依存portと生成順を明示して検討する。単なる一括移動・巨大context・state複製は採用しない。
### 最新：機体ドラッグのprofileに基づく行列アクセス削減（2026-10-24、検証完了）

直前のCholeskyだけの候補は機体E2Eが600,000ms timeoutで失敗（10.1分、exit 1）。runner38131は終了しport8799も停止済み、後続の全E2Eは起動していない。電源接続はユーザーから報告を受けたが、電源状態を原因とは断定しない。この時点ではmain／developへの統合を保留した。最終の検証結果は以下のとおり。

実際のA2／A3・fraction .2／.8の遅い反復120 previewをCPU profileし、最大hotspotがreducedRowEchelonとredundancyのaddIndependentRowであることを確認した。各操作は成功し、30 previewの所要時間は4.9〜8.2秒。診断は一時directoryのcad-aircraft-path-profile.cjs／.logとcad-aircraft-path.cpuprofile、runner13791はexit 0で自己起動port8798停止済み。

Solverだけに、行簡約の走査行／pivot行のローカル参照と疎な基底entryの添字アクセスを追加した。pivotの探索順・同値の扱い、積和・減算の順序、二回の再直交化、ゼロ／非有限値の演算、閾値を変えない。旧fbba968と候補の行簡約を10,000行列でdeep比較しbitwise一致（入力不変も確認）。代表200×256行列4回は旧86.4→新45.4msであり、全体速度の保証ではない。診断はcad-rank-access-differential.cjs。構文604・全単体1,867件はexit 0（cad-rank-access-{check,unit}.log）。app.jsは2,627→2,627行（0行差）。

旧Solver sourceを実配信するrouteをassertした実ブラウザ比較は成功（runner94275 exit 0、port8798停止、cad-rank-access-browser.cjs／.log／-records.json）。拘束状態と120 preview、保存modelが一致。代表4操作の合計は旧31.294→新21.406秒、状態照会3回は旧214.5〜221.9→新141.8〜168.3ms。未変更の機体E2Eは8.9分で成功（1 passed、1,872 preview、failures空、maximumMs=288.9）。fixture・timeout600,000ms・期待値は維持した。ログはcad-rank-access-aircraft.log、結果はcad-rank-access-aircraft-results。続けて同じrunner1441／自己起動port8799で全587 E2Eを実行した（cad-rank-access-e2e-full.log）。全587 E2Eは28.4分で成功（exit 0、runner1441終了、.last-run.jsonはpassed／failedTests空、自己起動port8799停止を確認）。フィレット3,744 preview（33.3秒）、Offset10,296 preview（2.7分）、機体1,872 preview（8.9分）もfailures空。機体は単独・全体の両実行で600,000ms以内に成功した。この性能修正は責務分離checkpoint fbba968とは別の論理的commitとしてCommit／Pushし、両変更をdevelopへ統合する区切りとする。mainは停止／release checkpointまで保持し、通常の分離途中で自動反映しない。経過時間とsavedAtのみ比較対象外とし、期待値・ケース数・timeoutは緩和しない。全検証が成功したため、developへの統合後に次の責務分離へ進める。週枠使用23%／残量77%、停止条件未到達。作業branch checkpoint fbba968、develop1592058、main df5aef2、追加差分はSolver／unit／仕様と本資料だけである。
性能対策後の次単位はConstraintFeedbackへの拘束label／hintの集約を検討する。現物ではconstraintLabel／constraintTargetHint／invalidConstraintTargetHintをConstraintEditing.create（現在1481行）が直接捕捉し、三関数の宣言はその後にある。constへ置換して同じ場所に残すと初期化前参照になるため、最初の直接利用より前で生成する必要がある。constraintButtonsは783行、target sessionは338行で準備済み。固定labelの短絡、dataset.label→title→typeのtruthy fallback、操作時の最新dataset／言語／operandの読取り、汎用hintでだけlabelを読む順序、例外の伝播を維持する。新たな状態複製やDOM listenerを持たせず、既存ownerに狭い読取りportを渡す。これはまだ実装していない。

### 経過：SolverのCholesky先頭ゼロ部分の省略（2026-10-24、旧候補）

作業branch codex/constraint-editing-assemblyのcheckpoint fbba968から、既存の機体E2E timeoutの性能対策を別の論理的変更として実施中。develop／origin/developは1592058、main／origin/mainはdf5aef2で、統合は保留する。src/solver/constraint_solver.jsのsolveDampedLeastSquaresで、Cholesky入力行の最初の非ゼロ列を記録し、二行の先頭ゼロ部分の積だけを省略する。fill-inはこの先頭より左には生じないため、残る積・減算の順序を変更しない。非有限の入力行列では旧dense範囲に戻し、正定性判定1e-12・QR fallback・減衰・許容誤差・反復回数を維持する。app.jsは2,627→2,627行（0行差）。UI・操作・保存形式は変更しない。

旧fbba968のprivate methodと候補を抽出した一時診断で20,000組の結果をObject.isで比較し一致。疎／密・不連結／rank不足、ゼロ減衰／負減衰、非常に大きい／小さい値と非有限値を含め、null判定も一致した。一時診断はcad-cholesky-prefix-{differential,same-realm,extremes}.cjs／.log。初回のVM内microbenchmarkは遅く出たため、それだけで採否を決めず同一realmと実ブラウザで比較した。同一realmの帯行列3回ではn=128が旧3.65→新1.17ms、n=256が旧6.08→新1.39ms。特定matrixの数値であり一般的な速度保証とはしない。

実ブラウザの同一機体fixtureで旧Solverだけをroute差替えし、旧source配信1回をassertして比較した。拘束状態3回、9 previewの全計算値・最終図形・保存modelが一致し、除外はelapsedMsとsavedAtのみ。照会前後のmodel不変も確認した。旧照会174.3〜192.2ms、新152.2〜160.7ms。一時診断はcad-cholesky-prefix-browser.cjs／.log／-browser-records.json。

geometry-solverの追加2件は公開solveCoreから、不連結な線形blockと変数順の入替え、元のゼロ箇所に必要なfill-inを保つ一意解、undampedな特異系のQR fallbackと有限解を確認する。private APIを公開せず既存の形状／drag検証を維持した。構文604ファイル・全単体1,867件・関連単体46件が成功。ログはcad-cholesky-prefix-{focused,check,unit}.log。

この旧候補の機体E2Eはtimeoutで終了し、後続の全E2Eは起動しなかった（tool session38131終了、自己起動port8799停止）。最終候補の結果は上節を参照。baselineのNode hookは適用せず、fixture・timeout600,000ms・期待値も変更しない。観測が途切れても同じhandle／実processを確認し、終了を確認せず重複起動しない。ログはcad-cholesky-prefix-aircraft.logと-e2e-full.log、機体の結果directoryは一時directoryのcad-cholesky-prefix-aircraft-results。この旧候補だけでは全E2E成功を確認できず、profileに基づく上節の追加対策へ進んだ。

修正の計算方法はspec/calculation/拘束と依存更新.mdへ記録した。Source構築のcheckpointはfbba968、現在の追加実装はSolver／対応unit／仕様・再開資料だけ。性能検証を通すためのテスト緩和やケース削除は行わない。性能問題が解決するまで新しい責務分離は止め、ConstraintFeedbackのlabel／hint移管は後続候補として残す。全体目標はactiveのまま。
### 最新：拘束照会・対象指定・寸法配置の組立て（2026-10-23）

基準develop 1592058からcodex/constraint-editing-assemblyで実施。src/application/constraint_editing.jsへConstraintSelectionQuery→ConstraintTargetCommand→DimensionPlacementCommandの生成・接続を集めた。同じSelection／target session・pending、Lifecycleと値入力Controllerを共有し、返すのは実際の三owner。型別の実操作・求解・履歴・復元は既存commandに残し、model／session／rollbackやapp contextを追加しない。

app.jsは2,645→2,627行（18行減）、この群のroot構築3→1、明示引数78→50。現在active Sketchのcreate guard→Selectionのconstraint guardを同じ関数で短絡評価し、二つの元のguardの戻り値・例外を保持する。通常拘束開始／取消と寸法開始の準備は別々のLifecycleメソッドのまま。queryの能力／現在選択照会と、targetから寸法配置・値入力への進行、寸法からtarget取消への接続はowner間のcallbackへまとめ、同じreceiver・引数境界・戻り値・例外を維持した。

元の三つの構築の間はfunction宣言だけで、実際の構築順序は維持した。constructorはこれらの操作callbackを呼ばず、データを先読みしない。appに残るhoistedな公開入口と、後段ConstraintIntentResolver／ConstraintCommitCommandへの既存接続は保持する。移管後に参照0になったprivate canCompleteConstraintCommandだけを除去し、残るrootの自己外参照なしbindingは0、直接引数を含む初期化前参照0をAST監査した。一時診断はcad-constraint-editing-audit.cjs。旧appと新moduleのASTで三childへ渡す全property key集合が一致することも確認し、子の依存契約を欠落させていない。

新moduleは三child scriptの後へ配置し、index.html／構文一覧／unit一覧／file URL Helpのscript期待値・namespace確認を同期した。構文604ファイル・全単体1,865件・関連単体37件・file URL Help読込1件が成功。追加3件で実owner／session／Selection／pending readerの同一性、別々のLifecycle／入力callback、起動時の遅延参照、開始guardの現在Sketch・評価順／短絡／戻り値・例外、交差callbackの引数数・receiverと元の例外を確認した。既存三childの振る舞いテストも維持する。

旧1592058のindex／appを実際に差し替え、両route利用と旧版に新namespaceがないことをassertしたブラウザ比較で125状態が一致。model・clipboard・mode・履歴・Selection・Hint・command panel・寸法／注記入力・drag中classとAPI204 key順に加え、拘束対象の順序／kind／endpointとcommand種別を比較した。savedAtだけ除外。寸法対象選択→preview→配置→値確定、円弧端点の水平拘束、同種toggle取消、Undo／Redoを追加し、以前の注記／コピー／削除・再読込も含む。一時診断はcad-constraint-editing-equivalence.cjs／.log。

全E2E587件は586件成功・1件失敗で終了（32.9分、exit 1）。機体A2／A3（constraint-drag-regressions.spec.js:92）が600,000msでtimeoutし、stackはload後のconstraintStatusesForTest照会（同file:14）を示す。図形・拘束結果の不一致とは未確定。runner44536終了と自己起動port8796のserver停止を回収した。完了扱い・Commit／Push・main反映は保留。全体のlast-runとerror-contextは一時directoryのcad-constraint-editing-full-last-run.json／-aircraft-full-error-context.mdへ保全した。閾値や期待値は緩和しない。ログはcad-constraint-editing-{focused,check,unit,loader,e2e-full}.log。UI期待値・性能上限・timeout・保存versionは変更しない。前単位の関連317件とreleaseの全587件を今回の検証へ代用しない。

変更前1592058のindex／appをpage routeで配信するNode hookを一時directoryに準備した。他source・図面・テストは同refから差がなく、fixtureもtimeoutも変更しない。既存の短いreloadテスト1件でsource配信を検証（1.5秒、exit 0）し、両routeの実配信と旧sourceのSHA256をprovenance JSONへ記録した。同じ機体テストの単独実行でも600,000ms timeoutが再現（10.1分、exit 1）。96通り中92通りのdrag呼出し終了までprogress記録がある。全体検証と同時には動かしていない。Node側に操作所要時間だけを記録し、browser内のmodel／測定値は変更していない。session59956は終了済み。診断はcad-constraint-editing-baseline-{hook.cjs,sources.json,preflight.log,aircraft.log,provenance-*.json,progress-*.jsonl}。追加のCPU診断（cad-constraint-analysis-profile.cjs／.log／.cpuprofile）では照会235.2ms、stable／freeDof=2、model不変を確認。Jacobian・nullspace／Damped least squares・redundancyが時間を使う。

main／origin/mainはdf5aef2、develop／origin/developは1592058のまま。週枠は開始使用17%／残量83%、診断後使用21%／残量79%で停止条件未到達。責務分離は作業branchだけへcheckpoint Commit／Pushし、既存timeoutの性能問題を別の論理的なcommitとして調査・修正する。全検証の成功までdevelop／mainへの統合は保留し、目標はactiveのまま継続する。次はprofileのhotspotと実matrixの疎性を確認し、式・許容誤差・fallback・図形結果を変えない計算の省略だけで改善できるか調べる。Choleskyの先頭zero prefixなどを候補とし、採用前に旧計算とのbitwise比較・代表matrix benchmark・既存Solver検証で判断する。テストのtimeoutや期待値は緩和しない。次のSolver変更後にbaselineを再実行する場合、旧app／indexの二つだけでなく変更したSolver sourceも旧refへ固定すること。ConstraintFeedbackへのUI label／hint集約は性能問題解決後へ延期する。性能修正の実装はまだ行っていない。
### 最新：通常注記ドラッグの生成・接続（2026-10-23）

基準develop 33832ecからcodex/annotation-drag-assemblyで実施。既存AnnotationFeature.createDragへ通常AnnotationDragの生成、共有renderer／materialization・Selection・通知／履歴の接続と現在editing scopeのID照会を集めた。実drag ownerを返し、session／resize handle状態は既存AnnotationDragだけに残す。pointer開始／終了・外観resize・拘束付きbegin callbackは同じ関数をそのまま渡し、DOM操作の順序や例外を変えるwrapperを加えない。新file／folder／scriptやモデル・履歴の複製は追加しない。

app.jsは2,652→2,645行（7行減）、該当生成のroot引数15→4。IDが偽値ならscopeを読まずnullを返し、正の照会では現在editing scopeを毎回読む。Workspace.currentによるインライン編集の照会と区別し、編集許可には注記自身のsketchIdを直接渡す。早期のAnnotationDrag.createConstrainedとSolveScopeQueryのscope／additionalVariables接続は維持した。pointer capture→class追加の順、class除去→release試行と例外抑制、後段appearanceEditingによるresizeはapp側の既存callbackのまま。

構文602ファイル・全単体1,862件・関連単体21件・file URL Help読込1件が成功。追加2件で実drag ownerとrenderer／materialization／Selection／操作callbackの共有、初期化時にdragを生成しないこと、偽値IDの短絡・scope切替後の参照同一性と未検出null、raw sketch IDのguardを検証した。自己外参照なしroot bindingは0、直接引数を含む初期化前参照0をAST監査した。一時診断はcad-annotation-drag-assembly-audit.cjs。

旧33832ecのindex／app／Featureを差し替え、全route利用と旧factoryにcreateDragがないことを確認したブラウザ比較で110状態が一致。model・clipboard・mode・履歴・Selection・Hint・command panel・寸法入力／注記textareaとAPI204 key順に加え、drag中classも比較した。本文移動・frameリサイズ・Leader端点の開始／移動／確定、Undo／Redo・再読込を含み、savedAtだけ除外する。

最初の追加診断は旧版でframe開始の前提を満たさず停止。既存E2Eと同じ基準点right-top／paddingと注記選択をfixtureに明示し、frame-enable→frameをassertした。次の診断はUndo／Redo後のProperties未選択でattachボタンを取得できず旧版で停止したため、既存UIのTreeから再選択する手順を追加した。製品側は変更せず、診断の既定値・選択前提を修正した。初回／一回目修正はcad-annotation-drag-assembly-equivalence{,-corrected}.log、成功した最終比較は-equivalence-selected.cjs／.logに残す。関連E2Eとは結果を区別し、失敗を上書きして通過扱いにしない。

関連E2E15ファイル317件が全成功（5.7分、exit 0）。runner終了と自己起動port8795のserver停止を確認済み。Commit／Pushしてdevelopへ統合し、検証済みsourceとのtree同一性を確認する。ログはcad-annotation-drag-assembly-{focused,check,unit,loader,e2e}.log。UI期待値・性能上限・timeout・保存versionは変更せず、最新全E2Eは未実行。前単位の317件やrelease587件を今回の全体検証に代用しない。

main／origin/mainはdf5aef2のまま。週枠は開始使用16%／残量84%、検証後使用17%／残量83%で新たな分離の停止条件未到達。次はConstraintSelectionQuery・ConstraintTargetCommand・DimensionPlacementCommandの生成・接続を監査する。共有Selection／target session・pending／operand values、二つの開始guard、現在選択の照会とcommand確定の境界を確認する。初期化順・hoisted入口、注記拘束への振分けと特殊寸法の継続、取消・初回寸法・権限拒否の意味を維持し、単に広いapp contextへ包む変更にはしない。早期のConstrained注記ownerを無理に後段へ移すことはしない。次単位の実装はまだ行っていない。
### 最新：既存注記の編集UIと本文確定（2026-10-23）

基準develop 5c51921からcodex/annotation-text-editingで実施。AnnotationFeature.createEditorへAnnotationParameterCommandとAnnotationInputControllerの後段生成・接続、開始準備／選択・layout解決を集約した。通常本文の代入→履歴記録とParameter式への分岐は既存AnnotationCommand.createTextEditingへ移管し、application／UIがモデル更新を再実装しない構成にした。返す実ControllerとParameter commit関数は既存の呼出し先へそのまま渡す。新しいfile／folder／script、model／pending／履歴の複製を追加しない。

app.jsは2,668→2,652行（16行減）、この群のroot構築2→1、明示引数25→11。textareaの生成・append・bindは従来の位置に維持し、最初のAnnotationFeature生成時には行わない。作図終了→拘束対象取消→pending取消→drag resetと、選択解除→注記選択の順序、guardを先に読む投影拒否、Workspace.currentのfindと現在Parameter namespaceの読取りを維持した。layout優先とtext／Leader metrics fallback、元boxを変更しない画面font size計算、Parameter編集時の全Sketch安定化とsnapshot復元、通常本文の履歴例外時に新たなrollbackを行わない境界も保持する。後段annotationDrag.resetは遅延callbackのまま。

構文602ファイル・全単体1,860件・関連単体19件・file URL Help読込1件が成功。追加4件で本文／式の履歴と結果・例外、実child／commit関数とpending readerの共有、現在Workspace／Parameter namespace、準備順・投影guard、倍率とlayout fallbackを検証した。新テスト初回のSelection配列比較はVMとhostのArray prototype差で失敗したため、順序・個数・各要素の参照同一性を個別にassertして修正した。製品の挙動や期待する選択結果は変更していない。初回はcad-annotation-editor-focused.log、修正後は-focused-corrected.log。

rootの自己外参照なしbindingは0、直接引数を含む初期化前参照0をAST監査した。一時診断はcad-annotation-editor-audit.cjs。既存scriptから追加本文確定入口をfile URLで確認する。旧5c51921のindex／app／Feature／AnnotationCommandの四つを実際に差し替え、全route利用と旧版に追加入口がないことをassertしたブラウザ比較で91状態が一致した。model・clipboard・mode・履歴・Selection・Hint・command panel・寸法入力に加え、注記textareaの値／表示／検証／行数／式表示／aria-label／styleとAPI204 key順を比較し、savedAtだけ除外した。本文編集・取消・Undo／Redoと、LeaderのParameter式の拒否・訂正・確定・再読込を含む。診断はcad-annotation-editor-equivalence.cjs／.log。

関連E2E15ファイル317件が全成功（4.9分、exit 0）。runner終了と自己起動port8794のserver停止を確認した。Commit／Pushしてdevelopへ統合し、検証済みsourceとのtree同一性を確認する。ログはcad-annotation-editor-{check,unit,loader,e2e}.log。UI期待値・性能上限・timeout・保存versionは変更せず、最新全E2Eは未実行。以前の304件やrelease587件を今回の全体検証へ代用しない。

main／origin/mainはdf5aef2のまま。週枠は開始使用15%／残量85%で新たな分離の停止条件未到達。次は通常AnnotationDragの生成とannotationById照会の境界を監査する。constrained版のscope／additionalVariablesは早期のSolveScopeQuery生成へ渡しており、全てを後段へ単純移動できない。早期のConstrained ownerと後段の通常drag sessionを共有したまま、Featureの実renderer／materialization・Selectionを用いて接続を減らせるか確認する。pointer capture／class表示、後段appearanceEditingによるresize、求解失敗時の復元と各scopeの違いを先に追う。次単位の実装はまだ行っていない。
### 最新：寸法値編集と特殊寸法支援の生成（2026-10-23）

基準develop 2be5478からcodex/dimension-value-assemblyで実施。既存DimensionValueCommandにcreateWithEditingSupportを追加し、createEditingSupport→createの生成・接続を同じownerへ集約した。共通の式評価／対象解決／エラー通知／履歴を一度だけ受け取り、同じ関数と実Selection／特殊操作ownerを渡す。返すのは実際の値編集commandであり、新たなwrapper state／model／pending／rollbackを持たない。app全体のcontextを渡す変更ではなく、両既存factoryの限定された編集依存を共有する。新しいfile／folder／scriptは追加しない。

app.jsは2,671→2,668行（3行減）、この群のroot構築2→1、明示引数45→38（旧側のsupport spreadも一項として数える）。依存の重複を減らす単位であり、38項の構築がまだ大きいことと200〜500行の全体目標が未完了であることを隠さない。最初の寸法のfootprint取得／復元、通常寸法のsnapshot復元、入力Controllerの接続は現在の呼出し側・ownerに残す。後段dimensionDrag.resetは遅延callbackのまま。既存create／createEditingSupportの本体は改行形式を揃えたAST範囲比較で一致し、旧公開APIも維持した。最初の文字列比較はGitと作業treeのCRLF／LF差で不一致だったため、改行だけ正規化して確認した。

自己外参照なしroot bindingは0、直接引数を含めた初期化前参照0をAST監査。一時診断はcad-dimension-value-audit.cjs。新たなscript登録は不要で、file URL Helpでは既存scriptから追加入口を確認する。UI期待値・性能上限・timeout・保存versionは変更していない。

構文602ファイル・全単体1,856件・関連単体18件・file URL Help読込1件が成功。追加2件で新しい生成入口から通常寸法の求解失敗時の式復元／入力保持・最初の寸法のscale→挿入→画面復元を確認し、特殊寸法の成功／拒否と同じpendingの保持、現在Parameter名前空間と符号付き角度の評価、履歴の重複がないことを確認した。既存の個別factoryテストも引き続き実行する。

旧2be5478のindex／app／DimensionValueCommandの三つを実際に差し替え、旧版に追加入口がないことと全route利用をassertしたブラウザ比較では、77状態でmodel・clipboard・mode・履歴・Selection・Hint・command panel・寸法入力欄の値／表示／検証状態／配置style／式highlightとAPI204 key順が一致した。savedAtだけ除外。一時診断はcad-dimension-value-equivalence.cjs／.log。

関連E2E14ファイル304件が全成功（4.8分、exit 0）。通常寸法の13fileにfree-instanceを追加し、派生Instance／角度間隔・注記基準点・Propertiesと求解を含めて確認した。runner終了と自己起動port8793のserver停止を確認済み。Commit／Pushしてdevelopへ統合し、検証済みsourceとのtree同一性を確認する。ログはcad-dimension-value-{focused,check,unit,loader,e2e}.log。最新全E2Eは未実行で、前単位282件やrelease587件を今回の全体検証に代用しない。

main／origin/mainはdf5aef2のまま。週枠は開始使用14%／残量86%、検証後使用15%／残量85%で新たな分離の停止条件未到達。次はappに残るAnnotationInputControllerの組立てを監査する。AnnotationFeatureの生成段階と既存注記の編集開始段階を区別し、textarea生成・bindの時機、準備取消とSelection、layout／metrics fallbackと画面font size、通常本文のmodel更新・履歴とParameter確定の責務境界を確認する。UIやapplication組立てへmodel変更を移さず、既存command ownerを使う方針で検討する。次単位の実装はまだ行っていない。
### 最新：寸法入力UIの生成・接続（2026-10-23）

基準develop b1c8bb9からcodex/dimension-input-assemblyで実施。src/application/dimension_input.jsへDimensionInputView／Controllerの生成、共有DimensionDisplayのlayout／placement／label offset、現在viewport倍率、後段の入力bindを接続する責務を集約した。入力表示と操作をDimensionDisplayへ混在させず、同じ実ControllerをOffset／Fillet／寸法編集／KeyboardInputへ公開する。pending sessionのreaderをそのまま使い、新たなbuffer／モデル／履歴／rollbackを追加しない。app.jsは2,675→2,671行（4行減）、この群のroot構築2→1、明示引数25→20。行数のための圧縮や全体目標の完了とは扱わない。

View生成後にControllerを生成する順序を維持し、生成段階にDOM bindやscope読取りを追加しない。appに残るplacement／layoutsの分解は凍結された通常propertyの取得のみであり、入力の生成時機との入替えに副作用はない。Canvas bindの後で入力をbindする順序、focusのframe予約、現在倍率と最新pendingの再読取り、Offset／Distance確定の後段callback、共用hoisted layout入口を維持した。自己外参照なしroot bindingは0、直接引数を含めた初期化前参照0をAST監査した。一時診断はcad-dimension-input-audit.cjs。

classic scriptを入力View／ControllerとDimensionMetricsの後に登録し、index.html／構文一覧／file URL Helpのscript期待値とnamespace確認／unit一覧を同期した。初回の一時script順診断はMetricsより前の登録を検出したため、定義時には実行されない依存も含めて読込み順を整理し、再監査した。既存UI期待値・timeout・性能上限・保存versionは変更しない。

構文602ファイル・全単体1,854件・関連単体14件・file URL Help読込1件が成功。追加3件は実View／ControllerとFeatureを組み合わせ、bind前にイベントがないこと、古いpendingを捕捉せず現在objectを編集すること、Offset／Distance別確定、遅延focus時の倍率／所有Sketch／符号付き角度の検証、入力要素なしのCanvasキー経路を確認した。

旧b1c8bb9のindex／appを実際に差し替えたブラウザ比較では、両route利用と旧版に新DimensionInputがないことをassertし、77状態でmodel・clipboard・mode・履歴・Selection・Hint・command panel・寸法入力欄の値／表示／検証状態／配置style／式highlightとAPI204 key順が一致した。savedAtだけ除外。式の不正／拒否／取消／確定、Offsetのpreview／不正値／確定、Undo／Redoを含む。一時診断はcad-dimension-input-equivalence.cjs／.log。

関連E2E13ファイル282件が全成功（4.5分、exit 0）。file URL loader→旧版比較→関連E2Eの順に実行し、runner終了と自己起動port8792のserver停止を確認した。作業branchをCommit／Pushしてdevelopへ統合し、検証済みsourceとのtree同一性を確認する。ログはcad-dimension-input-{focused,check,unit,loader,e2e}.log。最新全E2Eは未実行。以前の全587件や前単位317件を今回の全体検証に代用しない。

main／origin/mainはdf5aef2のまま。週枠は開始使用13%／残量87%、検証後使用14%／残量86%で新たな分離の停止条件未到達。次はDimensionValueCommand.createEditingSupportとcreateの生成・接続を監査する。特殊寸法／注記の既存ownerを維持し、共通する式評価・pending・入力Controller・履歴の依存を減らせるか確認する。初回寸法の画面範囲復元、求解失敗のsnapshot復元と特殊寸法の扱い、後段dimensionDragの遅延参照を先に追う。次単位の実装はまだ行っていない。
### 最新：注記機能の生成・接続と基準点開始の所有（2026-10-23）

基準develop 5c68decからcodex/annotation-feature-assemblyで実施。src/application/annotation_feature.jsへAnnotationDisplay→Materialization→基準点操作→表示用dimensions→AnnotationCommandの生成・接続を集めた。表示／draft／履歴／WeakMapは同じ実childに残し、Featureは必要な入口と実childを返す。巨大context、複製model／session、独自rollbackを追加しない。app.jsは2,711→2,675行（36行減）、この群のroot構築5→1、明示引数76→48。200〜500行の全体目標は未完了である。

startAnnotationAnchorConstraintの対象取得・対象数検査・同種toggle取消は既存AnnotationAnchorConstraints.startFromSelectionへ集約し、UI既定候補はFeatureに残した。注記が一つなら混在選択でも既定候補になる入口と、全選択数一つだけを許す既存startの既定候補を混同しない。取消前にoperandsをコピーし、pending取消の例外なら現在command／draftを保持する。基準点編集と配置の投影guardの評価順も維持した。Workspace.currentと現在editing scopeを区別し、Parameter名候補の浅いコピーとensure後のscope再読取り、dimension表示の二回のscope読取り・実entriesを保持した。

previewと後段AnnotationDrag／appearanceEditingは遅延callbackのままとし、早期のAnnotationSpatialQueryに渡すhoistedなannotationPlacementAnchorをappへ残した。rootの自己外参照なしbindingが0、直接引数も含めた初期化前参照0とchild script順をAST監査した。一時診断はcad-annotation-feature-audit.cjs。classic script追加に合わせindex.html、check-syntax、unit登録、file URL Helpのscript期待値とnamespace確認を同期した。

構文600ファイル・全単体1,851件・関連単体33件・file URL Help読込1件が成功。追加6件で生成時の遅延参照、実child／receiver、混在選択、取消例外時のstate保持、対象コピー、最新scopeと浅いコピー境界を検証した。新しいrenderer模擬がsloppy modeでthisをglobalへ変換していた初回単体失敗は、fixtureを製品と同じstrict modeにして修正した。製品側の呼出し方や既存期待値を変更して通したものではない。

旧5c68decのindex／app／基準点commandを差し替え、旧版にFeatureがないことと三つのroute利用をassertしたブラウザ比較で62状態が一致。注記の作成・連続配置・Parameter名／式・Leader・基準点開始／toggle取消、Sketch間copy／pasteと参照ID、削除、Undo／Redo・再読込を含み、model・clipboard・mode・履歴・Selection・Hint・command panel表示／入力値とAPI204 key順を比較した。除外はsavedAtのみ。一時診断はcad-annotation-feature-equivalence.cjs／.log。

関連E2E15ファイル317件が全成功（5.2分）。Playwrightの最終status=passed／failedTests=[]とrunner終了、自己起動port8791のserver停止を確認した。作業branchをCommit／Pushしてdevelopへ統合し、検証済みsourceとのtree同一性を確認する。ログはcad-annotation-feature-{focused,check,unit,loader,e2e}.log。最新の全E2Eは未実行で、以前のrelease全587件を今回の結果に代用しない。既存UI期待値・性能上限・timeout・保存versionを変更しない。

ユーザーから電源接続の報告を受けた。以前のbaseline／candidate双方の実行時間変動に影響した可能性はあるが、原因の確定とは扱わない。main／origin/mainはdf5aef2のまま。週枠使用12%／残量88%で新規分離の停止条件未到達。

次はDimensionInputView／ControllerとDimensionDisplayの境界を監査する。既存表示ownerに入力の確定／取消まで押し込まず、viewと入力操作の接続を独立した責務として減らせるか、DOM bind／初期化時照会とOffset／Distanceの後段callback、実際のplacement／layouts共有、hoisted layout入口を先に確認する。次単位の実装はまだ行っていない。
### 最新：注記の保存値を操作から分離（2026-10-23）

基準develop 4b3f726からcodex/annotation-anchor-dataで実施。src/document/annotation_anchor_data.js（31行）へ基準点・関係の軸／拘束数・normalize／refs／参照依存照会を集め、AnnotationDataとBlockSelectionQuery／ClipboardPayload／SketchMoveのデータ読取りをこのownerへ直接接続した。document／editingのこれらの処理からAnnotationAnchorConstraintsへの依存を除去した。appの依存照会aliasもデータownerへ接続する。AnnotationAnchorConstraintsにはUI日本語labelと位置解決／一時Geometry／操作draft／表示用寸法の所有を残し、既存の六つのデータAPIは同じ配列／関数を再公開する。独自model／cache／context、複製したルールやsetterを追加しない。

app.jsは2,711→2,711行（0行差）。今回は逆向きのデータ→command依存を除き、保存形式を操作・Solver・DOMなしで検証できる境界を作る単位であり、行数削減や200〜500行の全体目標の完了とは扱わない。command fileは252→227行。新data moduleの7宣言と残るcommandの7宣言は4b3f726の本体と一致することをASTで確認した。normalizeの適否、数値変換、dimensionのJSONコピー、refsの順序・短絡、AnnotationDataのfield順と検査失敗前の途中反映を保持した。

新しいclassic scriptをGeometryRefの後／AnnotationData・操作ownerの前へ追加し、index.html、tools/check-syntax.js、tools/run-unit-tests.js、unified-uiのfile URL script期待値／API確認を同期。CommandPanelの単体fixtureは新しいデータ定義も読込み、期待動作は変更していない。構文598ファイル・全単体1,845件・関連単体58件・file URL Help読込1件（2.5秒）が成功。追加3件でcommand／Solverへアクセスすると失敗するdata-only contextから保存／再読込・編集object identity・不正関係の例外と途中反映を確認し、既存command公開APIが同じ配列／関数を共有することも確認した。

旧4b3f726のnormalizer／refs／AnnotationDataと現在data-only実装の18,000組で、結果・保存JSON・例外message・失敗時の入力stateまで一致した。補助診断は一時directoryのcad-anchor-data-audit.cjs。ブラウザ比較ではappだけでなく旧index・command・AnnotationData・三つのediting moduleの計7fileを差し替えたことと、旧版には新Data namespaceがないことをassert。注記付き図形のSketch間copy→pasteの参照ID張替えとBlock候補の拒否／受入、削除・Undo／Redo・再読込を含む47状態でmodel・clipboard・mode・履歴・Selection・HintとAPI204 key順が一致した（savedAtだけ除外）。診断はcad-anchor-data-equivalence.cjs／.log。

関連E2E13ファイル304件が全成功（5.1分、exit 0）。前単位の12fileにsketch-move全8件を加え、annotation-anchors／annotation-display-size／unified-annotations／blocks／derived-patterns／free-instance／parameter-dialog-controller／phase0-characterization／sketch-edit／sketch-permissions／spline／unified-uiと合わせて検証。全runnerの終了と自己起動port8790のserver停止を回収した。ログはcad-anchor-data-{focused,check,unit,loader,e2e}.log。最新全E2Eは未実行で、以前の305件やreleaseの587全成功を今回の全体検証に代用しない。テストの既存UI期待値・性能制限・timeout・保存versionは変更していない。

仕様と実装mapを更新し、作業branchをCommit／Pushしてdevelopへ統合し、tree同一性を確認する。main／origin/mainはdf5aef2のまま。週枠は開始使用8%／残量92%、検証後使用10%／残量90%で停止条件未到達。検証後の変更は本記録を含む文書だけとし、停止条件に達した区切りで最新の全体検証・main反映とdevelop同期を行う。

次は通常機能の生成・接続へ戻り、AnnotationDisplay→Materialization→基準点command→表示用dimensions→AnnotationCommandの群を再監査する。startAnnotationAnchorConstraintの既定選択・同種toggle取消・対象数検査は、既存操作ownerへ寄せられるか確認する。renderer／WeakMapを含む実child・session・Parameter名前空間と採番、Workspace.currentと同期済みediting scopeの違い、後段AnnotationDragへの遅延callbackとhoisted入口を保持する。各factoryの初期化時照会・DOM登録と戻り値／例外を先に追い、単なる全app context包装や新たなモデル／履歴／rollbackを導入しない。この次単位の実装はまだ行っていない。

### 最新：注記の参照依存照会（2026-10-23）

基準develop d10adb8からcodex/annotation-reference-queryで実施。AnnotationAnchorConstraints.referencesRemovedGeometryへ、既存refs（leader付着先と正規化したanchorConstraints／対称軸）から完全なGeometryRef ID／kind付きkeyを調べる照会を集めた。appは同じ関数をInstance参照元、Block構成、Spline編集、Block完了、Geometry／Selection削除、Sketch削除の六つの構築箇所へ接続する。各commandの削除計画・guard／通知・求解・履歴と部分失敗の復元は変更していない。照会は注記やSetを変更せず、一般文字列再帰・親／末端IDへの自動展開・新しいcache／contextを追加しない。

app.jsは2,724→2,711行（13行減）。自己再帰以外の参照0だったvalueReferencesRemovedGeometryを撤去し、残るroot functionの自己外参照も監査した。旧binding.referencedだけの未使用0判定を無使用の証明にしない。geometryRefIdはHatch転送のtest driverで使用中のため保持する。新しいscript／folderは追加せず、関係の正規化・refsと依存照会を既存ownerにまとめた。GeometryRef関数の取得は照会時とし、CommandPanelが定義だけを読むscript評価の段階へ新たな必須依存を加えない。

構文596ファイル・全単体1,842件・関連単体48件が成功。追加3件でtyped refs／対称軸と完全path、kind付きkey、任意文字列を対象にしないこと、現在の関係の再読取り・正規化による除外、入力不変、ID先行の短絡／例外を確認した。d10adb8の元関数と現在関数の12,800組で結果と入力不変が一致し、rootの六consumerを保持・自己外参照のないbindingが0であることをASTで確認した。補助診断は一時directoryのcad-annotation-reference-audit.cjs。

旧d10adb8のappを実際に差し替えたブラウザ比較（route1回をassert）では、Geometry／Blockのcopy／Cut・削除、派生source／parent拒否、leaf削除、依存するanchor注記／leaderの削除と無関係な文字列を含む注記の保持、Undo／Redo／再読込を含む41状態でmodel・clipboard・mode・履歴・Selection・HintとAPI204 key順が一致（savedAtだけ除外）。最初の一時診断はfixture読込の既定resetLoadedHistory=falseを考慮しないUndo期待で旧版側で停止した。既存optionをtrueにして履歴初期化を明示し、製品や期待する削除挙動を変えずに修正後41状態を完走した。診断logはcad-annotation-reference-equivalence.log（初回）、cad-annotation-reference-equivalence-corrected.log（修正後）。

関連E2E12ファイル296件が全成功（4.9分、exit 0）。annotation-anchors／annotation-display-size／unified-annotations／blocks／derived-patterns／free-instance／parameter-dialog-controller／phase0-characterization／sketch-edit／sketch-permissions／spline／unified-uiを実行し、file URL Help読込も含む。runnerの終了と自己起動port8789のserver停止を回収済み。ログはcad-annotation-reference-{focused,check,unit,e2e}.log。期待値・性能制限・保存形式は変更せず、最新全E2Eは未実行。前回単位の305成功と今回の296成功、前回releaseの587全成功を混同しない。

仕様／実装mapを更新してCommit／Pushし、developへ統合してコード同一性を確認する。main／origin/mainはdf5aef2を維持。週枠は開始使用7%／残量93%、検証後使用8%／残量92%で停止条件未到達。200〜500行への全体目標は未完了。

次はAnnotationDataがPOSITIONS／normalize／axes／degreeをcommands層のAnnotationAnchorConstraintsから読む方向を確認する。純粋な基準点・関係の保存値定義／正規化・参照照会をdocument層へ分離し、実際の操作・求解・DOMを現在ownerに残す案を検討する。日本語UI labelはデータと区別し、既存公開API・同じ配列／関数の共有、変換条件／JSON field順と例外・評価時機を保持する。appを別の巨大contextへ移さず、既存classic scriptの追加が必要ならloader／check／unit／file URL期待値を同期する。まだこの次単位の実装は開始していない。

### 最新：表示機能の関連検証完了（2026-10-23）

製品コード9f700d5を固定した関連E2E18ファイル305件が全成功（5.0分、exit 0）。既存の性能12件を含み、空白矩形217ms（250ms未満）、pan144ms（175ms未満）。構文596・単体1,839・関連単体15・file URL読込1と、差し替え確認済みの旧mainとの86状態一致も同じ製品コードの結果。検証中・検証後にapp／src／tests／index／tools／specの内容を変更していない。この追記は文書だけで、app.jsは2,724→2,724行（0行差）。表示機能分離単位の前後は2,738→2,724行（14行減）、構築5→3・明示引数36→25。

再確認の前に、数値rule候補との固定4回の診断で無変更側の線選択103／103ms・空白矩形201／200msを観測し、実行条件による変動があることを確認した。候補も含めmodel／操作state／SelectionとCanvas PNGが全て一致したが、候補は採用しない。その新しい観測を根拠に元のassertion付き関連E2Eを一度通して確認し、305全成功を得た。以前の304／305失敗、baselineでも超過した比較、assertion省略診断を成功結果で上書きせず、[調査記録](presentation-performance-investigation.md)へ残す。根本原因の完全な特定や性能問題全般の解消とは扱わない。その後ユーザーから「先ほど電源につなぎました」と報告があり、電源状態の違いは測定値の改善と整合する有力な要因。接続時刻と各測定、CPU設定を厳密に記録していないため単一原因とは断定しない。

この記録を作業branchへCommit／Pushし、コード同一性を確認してdevelopへ統合・Pushする。main／origin/mainはdf5aef2を維持する。最新全E2Eは未実行で、前回releaseの587全成功を今回の全体検証へ代用しない。週枠使用7%／残量93%で停止条件未到達。通常の分離を続け、停止条件に達した区切りで最新の全体検証・develop先行／main最後の反映と同期を行う。全体の200〜500行への目標は未完了。

次はAnnotation参照依存照会と自己再帰だけの古い汎用参照探索を確認する。全JS検索とASTでvalueReferencesRemovedGeometryの外部参照0を確認した。binding.referencedだけの旧「未使用0」監査では自己参照を使用と数えていたため、今後は自身のbody以外の参照も調べる。実際の注記参照はAnnotationAnchorConstraints.refsの正規化済みtyped refsからID／kind付きkeyを読む。削除・Block変換／投影・Sketch削除・求解の各利用先を保ち、文字列再帰探索を参照判定へ戻さない。この実装はまだ変更していない。

### 前段の表示機能checkpoint（2026-10-23、当時の性能gateは未通過）

PresentationFeatureへ設定・計測・通知とUI／Canvas更新の接続をまとめた。既存五ownerの処理と状態は移さず、共有settings／profiler／formatterと八つの更新入口を一つの機能として公開する。appの当該構築は5→3、明示引数36→25、app.jsは2,738→2,724行（14行減）。private二参照は構築段階の接続専用で、モデル／UI stateや全app contextを追加しない。UIとCanvasの生成位置は保持し、Settingsのstorage／DOM反映より前に他ownerを実行しない。新moduleはsrc/applicationに配置し、既存UI ownerはsrc/uiに維持する。

構文596ファイル・単体1,839件・関連単体15件・file URL読込1件は成功。旧main df5aef2のappへの差し替えを実際に1回確認する修正済み診断で、UI／設定／コピー／Sketch切替16状態、作図／取消／Document置換48状態、寸法22状態が一致した。比較対象はmodel・履歴・mode／Selection、UI文言／状態、API204 key順等で、除外はsavedAtだけ。

関連E2E305件は304成功・性能1失敗（6.2分）。空白矩形333msで250ms未満の基準を超えた。無変更の旧mainでも選択性能が失敗することを確認したが、今回の差分の影響がないとは断定しない。性能制限・既存testの期待値は変更していない。最新全E2Eは未実行であり、前回release df5aef2の587全成功と区別する。詳細と再現入口は[presentation-performance-investigation.md](presentation-performance-investigation.md)。このcheckpointはタスク完了／release合格ではなく、develop／mainへの統合を保留した作業branchの保存とする。

再開時はGit状態／usage／同じ診断の進行中handle有無を確認する。次は性能のwall時間とCPU／描画回数を分離し、観測した処理に根拠のある改善だけを検討する。採用しなかった寸法hit／数値rule試作を無断で製品へ戻さない。mainはdf5aef2を保持し、全体の200〜500行への目標も未完了。週枠使用4%／残量96%で停止条件には達していない。

### 最新の削除機能組立て単位

基準はdevelop c02a9d6。DeletionFeatureがGeometryDeletion→GeometryDeletionCommand→SelectionDeletionCommandを同じ順序で生成し、削除候補の参照key／最初のowner pathによる依存判定と拒否通知を共有する。既存PointUsageの四つの実照会と、同じAnnotationDimensions／Geometry plan・Selection／sessionを渡す。返却はremove／removeSelection／rejectReferencesだけで、同じrejectを既存GeometryInstanceLifecycleへも接続する。削除計画・データ除去・求解・履歴と途中反映は各既存ownerに残す。

Geometry削除のrefreshはToolbar→UI→draw、混在SelectionはUI→drawという違いを保つ。guardや通知失敗を捕捉せず、元の結果・例外と後続短絡を伝播する。対象なしのrejectは通知せず、参照ありは既存ID順／文言でHint→log。注記拘束のremoveとcommand.removeのreceiverを保つ。Geometry／Dimension／Annotation dragは実際には後段で生成されるため、resetを同じ操作時callbackのまま渡す。Workspace current readerと同期済みediting scopeを混同しない。独自のtransaction／全体rollbackや、新model／Selection stateを加えない。

app.jsは2,765→2,738行（27行減）。root構築3→1、明示引数64→47、構築群の群外root binding参照49→47。不要になったisPointUsedBySpline別名を除きroot未使用bindingは0。全単体1,835件・関連単体26件が成功（exit 0）。追加4件で生成順と共有実体・live scope、PointUsage関数／Annotation receiver、command receiverと結果／例外、依存keyとowner判定、空候補・拒否通知順、遅延reset、二つのrefresh順と解析readerを確認した。既存plan／Geometry／Selection削除の単体も全成功。AST診断は一時directoryのcad-deletion-feature-audit.cjs。

新しいclassic scriptと単体fileを追加し、index.html・tools/check-syntax.js・tools/run-unit-tests.js・unified-uiのscript順期待値を同期した。三つの依存scriptの後／appの前に配置する。構文594ファイルが成功。生成直下が三factoryとObject.freezeだけであることをASTで確認した（cad-deletion-feature-loader-audit.cjs）。

旧c02a9d6のappと現在module群の実ブラウザ比較では、Geometry／Blockのコピー／Cutと連続貼付け21状態、各削除→Undo／Redo→再読込10状態、派生のsource／親削除拒否とleaf削除→Undo5状態の計36状態でmodel・clipboard・mode・履歴・選択・HintとAPI204 key順が一致した（savedAtだけ除外）。削除の成否とGeometry／Block件数、参照拒否、leaf削除成功と復元も確認した。診断は一時directoryのcad-deletion-feature-equivalence.cjs／.log。実file URL Help／script読込E2E1件が成功（2.1秒、exit 0）。同じ製品コードの全E2E587件・50ファイルが全成功（24.9分、exit 0）。拘束drag回帰15件も全成功（file全体12.3分）し、以前の保留対象の航空機A2／A3は1,872 preview・失敗0・最大265.8ms、既存600000ms上限に対して7.2分で成功した。性能全12件も成功しpan142ms（175ms未満）、空白矩形202ms（250ms未満）。期待値・制限・timeoutを変更せず、再試行で失敗を置き換えた結果ではない。全runnerのexit 0と専用server停止を確認した。ログは一時directoryのcad-deletion-feature-{focused,check,unit,loader,full}.log。検証対象の製品／test／manifest七fileのSHA256一致を確認し、検証後の変更はこの記録だけとする（cad-deletion-feature-tested-files.json）。

開始時週枠使用49%／残量51%、全体検証開始時は使用50%／残量50%。全体検証中に使用51%／残量49%を確認し、ユーザー指定の停止条件に達したため新たな分離を停止した。進行中の同じ全E2Eを終えて検証済みの区切りを反映する。停止条件の直前のため製品コードを固定し、全E2E587件（一覧50ファイル）を実行する。以前のmain保留理由だった検証gateは今回の全587成功で解消した。c3a213cの全584成功は過去の基準と区別する。停止条件に従って新しい分離は停止し、この記録を含む検証済み区切りをdevelop先行／main最後で反映・Pushする。main Push直後にdevelopをmainへff-only同期してPushし、local／originの両者一致・祖先関係、clean状態とruntime-versionの最終commitを確認して一時停止する。200〜500行の全体目標は未完了。次回は最新refsと本節から、残る通常機能の構築・hoisted委譲・bind／startを再監査し、既存ownerへ閉じられる生成・接続群を選ぶ。巨大な別rootや単なるcontext包装を採らない。


### 最新のClipboard機能組立て単位

基準はdevelop cbc981d。通常構築の再監査から、連続しているClipboardの生成・接続を独立した機能境界として選んだ。新しいsrc/application/clipboard_feature.jsがTransfer→Payload→Session→Geometry→PasteCheckpoint→Graph→Commandの七つを元の順序で生成する。返却は同じ実session／commandとcopyableSelectionPayload／canOfferCopyに限定した。appはscope・共有query／codec・ID・Parameter・UI・求解を明示して渡す。Payload、Geometry複製／転送、Graph追加、保持state、復元と操作の七既存ownerの処理本体は変更しない。

コピー候補の現在Block scope取得→同期済みediting scope取得→namespace付きbuild→error hint→payload返却を機能側へ集めた。Parameter targetのBlock scopeは従来どおり条件と値で別々に読む。現在viewport倍率、Document／Blockの採番と既存checkpoint列、Cut通知→削除、貼付けselect→solve、失敗時の復元→projection無効化→Selection→UI→drawを維持する。拒否Cutのpayload保持と、solve失敗時に貼付け回数／modeを戻さない既存の限定復元を拡張しない。新しいclipboard／model／ID状態、保存形式やUI操作は加えない。

app.jsは2,805→2,765行（40行減）。root構築7→1、明示引数合計60→45、群外root binding参照45→45（種類の削減ではなく共有接続と内部生成の移管）。root未使用bindingは0。全単体1,831件・関連単体17件が成功（exit 0）。追加4件で生成順・同じowner／Geometry／ID／session／checkpoint、生成時無操作、live scopeとnamespace／倍率、serializer順、採番receiver、拒否Cut、guard、成功とappend／solve失敗時のmodel／採番・回数／modeの境界を確認した。AST診断は一時directoryのcad-clipboard-feature-audit.cjs。

新しいclassic scriptと単体fileを追加し、index.html・tools/check-syntax.js・tools/run-unit-tests.js・unified-uiのscript順期待値を同期した。ClipboardFeatureは依存七scriptより後、appより前へ配置する。構文592ファイルが成功し、読込順の調整後は変更したsyntax manifest／E2E fileも単独構文確認した。実file URL Help／script読込E2E1件も成功（2.2秒、exit 0）。生成直下は七factoryとObject.freezeだけであることをASTで確認した（cad-clipboard-feature-loader-audit.cjs）。

旧cbc981dのappと現在module群の実ブラウザ比較では、Geometry／Blockのコピー・Sketch間の連続貼付け・Undo／Redo・保存再読込とCut／貼付け・取消履歴の21状態でmodel・clipboard・mode・履歴・選択・HintとAPI204 key順が一致した（savedAtだけ除外）。貼付け回数、Cutによる元Geometry削除とUndo復元も確認した。診断は一時directoryのcad-clipboard-feature-equivalence.cjs／.log。関連E2E372件が全成功（7.0分、exit 0）。adversarial-authoring-performance／adversarial-drag-fixture／annotation-anchors／blocks／document-bookmarks／derived-selection-copy／file-safety／free-instance／hatching／phase0-characterization／reference-images／sketch-move／sketch-permissions／sketch-projection／sketch-tree-delete／sketch-tree-visibility／spline／unified-uiを実行した。各Geometry・Block／派生／Hatch／Spline／注記／画像のコピー・転送、Cut／貼付けと取消／Undo／Redo、Sketch権限／参照・Document置換／保存再読込と既存UIを確認した。性能全12件を含みpan128ms（175ms未満）、空白矩形199ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-clipboard-feature-{focused,check,unit,loader,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準と区別する。開始時週枠使用48%／残量52%、検証後使用49%／残量51%で停止条件未到達。通常構築全体の200〜500行への収束は未完了であり、今回のClipboard集約だけで完了とはしない。次は残る通常構築を同じ尺度で再監査し、既存ownerの生成・接続を機能として閉じられる群を選ぶ。巨大な別root／可変app contextや、引数を名前付きObjectに包むだけの集約を避ける。停止条件に到達した場合は新しい分離を始めず、最新コードの全体検証・develop先行／main最後の反映と両者同期を行う。


### 最新の寸法テスト支援共有接続単位

基準はdevelop d4f9e9e。既存DimensionTestDriver.createSupportがfixture／interaction／displayで共通の20 capabilityを共有し、各createFixtures／createInteraction／createDisplayへ専用依存14／21／20個を渡す。旧createFixtureSupport／createInteractionSupport／createDisplaySupportの実体を元の生成位置で作り、各操作・観測の処理と返却する公開名／key順を保持する。test条件外では生成しない。通常機能をtest ownerへ移さず、scope／モデル／Selection／session／Canvasの独立コピーや新stateを持たない。

app.jsは2,803→2,805行（2行増）。構築入口3→4と共有段階を増やす費用があり、行数削減とは扱わない。明示引数合計は100→75へ重複25個を除き、異なる入力種類75個は変わらない。個別の責務と生成時機を保ちながら、共通capabilityを一度だけ接続する単位である。全テストAPI127項目／140行／91入力の丸ごとの移動案は引き続き採用しない。

全単体1,827件・関連単体13件が成功（exit 0）。追加2件で三つの段階の生成時無照会、親で共有したlive scope／Selection／viewportと各専用入力の区別、実寸法選択・fitの通知順、同じCanvas rendererと選択／hover／strokeの失敗時復元を確認した。既存fixture／interaction／displayの全テストも維持した。AST診断で元の100引数すべてが同じ式から接続され、既存driverの処理本体が改行形式を除き全文一致することを確認した（一時directoryのcad-dimension-testing-audit.cjs、cad-dimension-testing-ports.json）。新file・script順変更はない。

構文590ファイルが成功（exit 0）。旧d4f9e9eのappと現在module群の実ブラウザ比較では、寸法表示精度／角度・引出線／角度label追従、読取専用寸法、外観／描画metrics／terminator／色、Sketch可視、click配置／Line-Circle／drag、位置／選択／fit／式編集の22状態で返却値・model・mode・履歴・選択とAPI204 key順が一致した。返却model内も含めsavedAtだけを除外し、元の寸法結果を維持した。診断は一時directoryのcad-dimension-testing-equivalence.cjs／.log。関連E2E347件が全成功（6.5分、exit 0）。公開25 APIの全利用先14ファイル（blocks／bolt-diameter／annotation-display-size／annotation-anchors／adversarial-authoring-performance／leader-appearance／free-text-input-drag／dimension-prefix／sketch-tree-visibility／slot-dimension／multiple-dimensions／unified-annotations／view-visibility／unified-ui）とphase0-characterizationを実行した。実行前の一覧で15ファイル347件を確認し、Windows path区切りの指定によって起動検証21件だけ実行された最初のrunとは区別する。寸法の値入力／配置・読取専用・ドラッグ／整列、注記／引出線・精度／外観、Sketch可視とBlock・保存再読込／Undo／Redoを確認した。性能全12件を含みpan142ms（175ms未満）、空白矩形218ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-dimension-testing-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準と区別する。開始時週枠使用46%／残量54%、検証後使用47%／残量53%で停止条件未到達。次は通常機能の構築・bind／startとhoisted委譲を含む全体依存の再監査へ戻る。rootの操作stateは前単位までで既存ownerへ移り、六つのletは後段接続用。test driver内だけの小さい集約を続けても200〜500行に届かないため、共通サービスを共有する通常機能の生成・接続で残る結合を確認する。予備監査ではroot構築の明示引数はCanvasContextInteraction64、CanvasCommandInputs52、GeometryDragFeature49、PropertiesDisplay45、SketchTreeController38、ConstraintCommitCommand38、SketchProjectionFeature36だった（一時directoryのcad-root-construction-candidates.cjs）。いずれも既存の集約済境界なので、さらに一枚で包むだけでなく、同じowner APIの共有とconsumerの必要能力を基準に再検討する。単なる移動、巨大な別root／app context、必要な遅延参照の安易な解消を避ける。全体目標と全体検証は未完了。


### 最新のpointer入力状態所有単位

基準はdevelop 0aad34b。PointerInteractionController.createSessionが最後の生world座標と実down／move／doubleClick／leave／finishを所有する。appの旧lastPointerWorld初期化位置で生成し、既存位置のbindで入力・command・drag／hover依存を接続する。context menuの更新とDocument／Sketch resetの解除、Block配置・Fillet・寸法／拘束・Hatch・keyboard・ラベル描画の読取りを同じ限定APIへ接続した。生の座標参照を保持し、snapやpreview消去を伴うDrawingPreview.pointerとは統一しない。

早期座標利用と後段入力構築だけを二段階で接続し、可変app contextや独立した座標コピーを増やさない。既存createの全入力処理本体は改行形式を除き完全一致する。pressのworld取得→座標保存→hit照会、moveのpan消費→座標保存→各mode処理、右／中buttonのdownとpointerleaveで座標を保持する順序、例外時の途中更新と後続短絡を維持した。生成／bind時に入力・DOM・scopeを照会しない。旧createも保持する。

app.jsは2,803→2,803行（変化0）。独立したlastPointerWorldの7参照・4書込みをownerへ接続し、root letは7→6。残る六つはpngExportCommand／sketchMoveCommand／sketchContextController／commandPanel／derivedPanel／toolFlyoutsの後段接続参照で、rootが所有するmodeとpointerの操作stateはなくなった。全単体1,825件・関連単体37件が成功（exit 0）。追加3件で早期座標の参照共有、bind時無操作、pan優先、pressでの右／中buttonとhit照会前の保存、移動／hit失敗時の座標、pointerleaveでの保持と明示解除を確認した。AST監査と旧入力本体の一致診断は一時directoryのcad-pointer-state-audit.cjs。

構文590ファイルが成功（exit 0）。旧0aad34bのappと現在module群を実ブラウザで比較し、基本作図・取消／終了・Document置換48状態とOffset／Fillet13状態の計61状態でmodel・mode・履歴・選択とAPI204 key順が一致した。後者はpending／Hintも一致し、savedAtだけを除外した。実図形の生成件数とSpline取消／Document置換後の点数も確認した。診断は一時directoryのcad-pointer-state-equivalence.cjs／.logとcad-pointer-offset-fillet-equivalence.cjs／.log。関連E2E302件が全成功（5.8分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／derived-patterns／sketch-permissions／sketch-projection／centerline／spline／command-panel／hatching／file-safety／png-export／sketch-edit／sketch-move／adversarial-authoring-performance／adversarial-drag-fixtureを実行した。pointer／右クリック選択と取消、Block／派生／Hatch配置、寸法・拘束入力、Sketch切替／移動／権限、Document置換・保存再読込・Undo／Redoと既存UIを確認した。性能全12件を含みpan141ms（175ms未満）、空白矩形216ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-pointer-state-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準と区別する。開始時週枠使用45%／残量55%、検証後使用46%／残量54%で停止条件未到達。test API公開表は127項目・140行・91入力だった。丸ごとの移管では巨大な診断contextを作るため見送り、現在のtest条件内の生成・公開を維持する。次は既存driverの責務ごとにfixture／観測／操作の接続と公開名の境界を確認し、少数の共通capabilityで組立てを集約できる部分を選ぶ。構築監査ではConstraintTestDriverは16入口／30行、PropertiesTestDriverは11入口／27行、DimensionTestDriverは3入口／22行、SketchTreeTestDriverは8入口／21行だった（一時directoryのcad-test-driver-assembly-audit.cjs）。まずDimensionのfixture／interaction／displayの共通scope・layout／serialize・Selection／UIを現物で確認し、専用依存を隠さず接続を絞れるか検討する。生成時の副作用とtest条件、公開順・戻り値／例外を維持する。公開API204 keyの順と、通常機能をtest ownerに移さない境界を保つ。200〜500行、通常構築・test hooks・全体検証の目標は未完了。


### 最新のmode／作図Lifecycle状態所有単位

基準はdevelop 7a14e2c。DrawOperationLifecycle.createSessionがmodeと既存開始／準備・取消・終了・各resetの遷移APIを所有する。appの旧mode初期化位置で作り、各command・表示・診断へ同じreadMode／setMode／selectModeを渡す。後段BasicDrawingTools.createLifecycleで生成済みcommand群をbindし、同じsessionを使用する。早期mode利用と後段command構築の循環をこの初期化段階だけで解消する。可変app contextや状態だけの容器、二重のmode／command draftを作らない。

既存DrawOperationLifecycle.createの遷移本体と外部mode portを受ける旧APIは保持する。bind時にscope・command・DOMを照会せず、操作時は同じdraft・reset／rollbackと通知・例外順を利用する。外部commandからの生のmode変更も同じstateへ反映する。開始guard、取消のmode維持／終了のselect、Sketch限定reset、Document破棄とrollbackの違い、途中失敗時に既に変わったmodeを保持する。

app.jsは2,803→2,803行（行数変化0）。rootの独立mode変数を廃止し、元の34参照・17書込みをownerへ接続、rootの可変letは8→7。行数削減ではなく、状態と実際の遷移処理の所有を揃える単位である。全単体1,822件・関連単体34件が成功（exit 0）。追加3件で早期mode／遅延bind、共有commandでの取消と終了、guardと部分失敗時のmode、Sketch／Documentのreset範囲と独立state廃止を確認した。

構文590ファイルが成功（exit 0）。旧7a14e2cのappと現在module群の実ブラウザ比較では基本作図8種と取消／終了・Document置換48状態、Offset／Fillet13状態の計61状態でmodel・mode・履歴・選択とAPI204 key順が一致し、後者はpending／Hintも一致した（savedAtのみ除外）。各図形の生成件数とSpline取消／置換後の点数も確認した。診断は一時directoryのcad-drawing-mode-equivalence.cjs／.logとcad-drawing-mode-offset-fillet-equivalence.cjs／.log。AST監査でroot mode bindingの廃止とlet7個、既存createの遷移本体が改行形式を除き完全一致することを確認した（cad-drawing-mode-audit.cjs）。関連E2E302件が全成功（5.8分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／derived-patterns／sketch-permissions／sketch-projection／centerline／spline／command-panel／hatching／file-safety／png-export／sketch-edit／sketch-move／adversarial-authoring-performance／adversarial-drag-fixtureを実行した。作図／拘束・Block／派生／投影／Hatchと各取消、Sketch切替・権限・移動、PNG出力と保存読込・Document置換・Undo／Redoを確認した。性能全12件を含みpan143ms（175ms未満）、空白矩形216ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-drawing-mode-lifecycle-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準として区別する。開始時週枠使用44%／残量56%、検証後使用45%／残量55%で停止条件未到達。次は残るpointer stateの実利用・入力／描画への所有関係と、test hooksの生成・公開境界を確認する。lastPointerWorldはpress／moveとcontext menuから更新し、Selection／Sketch切替で解除する生のworld座標であり、snapやpreview解除を伴うDrawingPreview.pointerと同一視しない。test APIはtest query条件内だけで組み立てる現在の境界、204 keyの公開順、各既存driverへの委譲を維持し、公開名の組立てとfixture／通常操作の所有を区別して検討する。通常機能をtest ownerに移したり、別の巨大rootへ移すだけの分割を避ける。200〜500行・他の通常構築・全体検証の目標は未完了。


### 最新のOffset／Fillet共有capability接続単位

基準はdevelop d9d04e7。既存BasicDrawingTools.createAuthoringのcreateOffset／createFilletへ、同じGeometry・ID・Selection／preview・snap解除・通知を共有する組立てを集約した。Offsetの同期済み編集scope、Filletの実EditingCheckpoint・pointer reader・stabilize、後段Lifecycle.prepareは個別依存のまま保持する。元の生成位置と実featureを維持し、数値処理・求解・取消／復元・履歴の所有者を変更しない。新file・script順変更、新たな操作state／scopeはない。

app.jsは2,805→2,803行（2行減）。対象構築引数56→28（Offset30→15、Fillet26→13）、異なるroot binding参照41→25、root未使用bindingは0。構文590ファイル・全単体1,819件・関連単体22件が成功（exit 0）。追加2件で共有参照、Offsetの独立したlive scope、Filletの実checkpoint、生成時無操作、遅延Lifecycleとpointerの最新値、元の例外伝播を確認した。

旧d9d04e7のappと現在module群を実ブラウザで比較し、Offsetの開始／入力／完成／undo／redo／取消とFilletの初選択／半径／完成／undo／redo／再読込／取消の13状態でmodel・mode／pending・履歴・選択・Hintとtest API204 key順が一致した（savedAtのみ除外）。実際の生成件数も確認した。診断は一時directoryのcad-offset-fillet-authoring-equivalence.cjs／.log。関連E2E270件が全成功（5.3分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／derived-patterns／sketch-permissions／sketch-projection／centerline／spline／command-panel／hatching／adversarial-authoring-performance／adversarial-drag-fixtureを実行した。Offset／Filletの作図・取消・寸法編集、既存図形・Block／派生／投影と権限、Undo／Redo・保存再読込を確認した。性能全12件を含みpan141ms（175ms未満）、空白矩形216ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-offset-fillet-authoring-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準と区別する。週枠使用44%／残量56%で停止条件未到達。次はmodeの所有とDrawOperationLifecycleの開始・終了／取消・resetの境界を監査する。早期に必要なmodeと後段commandの初期化順を確認し、状態と実際の遷移処理を同じownerへ集められるか検討する。get／set容器だけへの移動、巨大app context、単純な別rootへの移動は採らない。200〜500行、mode・test hooks・他の通常構築の全体目標は未完了。


### 最新の作図owner／Lifecycle接続単位

基準はdevelop ce47479。authoringTools.createLifecycleが、既に生成したprimitive command／Spline draft・snap／preview／projection・transientと共通通知を、既存DrawOperationLifecycleへ接続する。後段の9依存（開始guard・Instance／参照元編集・Centerline／Fillet／Offset／Hatch・mode reader・trim hover解除）だけをappから渡す。親のresetEditing callbackと後段Hatchは操作時に呼び、実ownerのreceiverを維持する。select modeは同じ共有setModeを使い、新たなmode／draft／Lifecycle stateや可変bind容器を作らない。

Lifecycle生成は元の位置のまま、生成時にHatch・編集session・mode等を照会しない。core DrawOperationLifecycle.createと全処理本体は変更せず、開始・準備／終了・取消・Sketch切替・Document置換で異なるreset対象とrollback、現在modeの読取り、UI／履歴の有無、例外時の途中反映を維持する。InstanceやFillet等の開始／確定や求解を親へ移管せず、各command／featureの責務として保持する。

app.jsは2,810→2,805行（5行減）。対象構築引数28→9、異なるroot binding参照30→12、不要になったtransient別名3個を除きroot未使用bindingは0。構文590ファイル・全単体1,817件・関連単体29件が成功（exit 0）。追加2件は実DrawOperationLifecycleと境界用commandで生成時無照会、同じ生成済みdraft／外部ownerのreceiver、Sketch限定reset、Spline取消とresetの違い、transient rollback／clear、modeと通知順、Document破棄の範囲、reset失敗時の選択mode・後続短絡を確認する。既存Lifecycle／実Spline／Centerlineの動作テストも成功。新file・script順変更はない。

旧ce47479のappと現在module群の実ブラウザ比較では、基本作図8種の入力／完成28状態、線・矩形・円・円弧・長穴・Splineの入力途中／Escape取消／終了18状態、Spline作図中のDocument置換前後2状態の計48状態でmodel・mode・履歴・選択とtest API204 key順が一致した（savedAtのみ除外）。Splineの仮点取消と置換後の点数、各図形の生成件数も確認した。診断は一時directoryのcad-authoring-lifecycle-equivalence.cjs／.log。関連E2E282件が全成功（4.7分、exit 0）。unified-ui／phase0-characterization／spline／centerline／blocks／sketch-permissions／sketch-edit／sketch-projection／free-instance／derived-patterns／command-panel／hatching／file-safety／adversarial-authoring-performanceを実行した。作図とSpline／Centerline・Block／派生／Hatchの取消・確定、Sketch切替とlock、Document置換／読込失敗時保持、Undo／Redo・保存再読込と既存画面を確認した。性能全12件を含みpan142ms（175ms未満）、空白矩形217ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-authoring-lifecycle-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功を過去の基準として保持する。開始時週枠使用42%／残量58%で停止条件未到達。次はOffsetFeature／FilletFeatureの構築と現在の作図ownerが共有するGeometry・ID・snap／Selection／preview／通知・Lifecycle準備を確認する。Offsetの同期済み編集scopeと基本作図のWorkspace scope、Filletの独立checkpoint／stabilize、後段Lifecycle.prepareの遅延callbackとcommit／Parameter／UIの時機を同一視しない。数値処理・rollbackを既存featureに残し、共有capabilityで接続を絞れるかを先に検討する。異なる開始／取消を無理に統一せず、全app contextや別の巨大root、modeのget／set容器だけへの移動を避ける。200〜500行、mode・test hooks・他の通常構築の全体目標は未完了。

### 最新の基本作図二段階組立て単位

基準はdevelop ce82291。既存BasicDrawingTools.createAuthoringがDrawingSnap→SplineDraft／SplineCommand→SnapConstraints→Line／Rectangle／Circular／Slot toolsetを生成・接続する。SketchContext・PointUsage・Geometry read、同じGeometry／ID・Selection／preview／checkpointと限定操作を共有し、各子へ必要な元の関数だけを渡す。返すsnap・Spline draft／command・snapConstraints・toolsは同じ実体で、新しい操作state／scope／cacheやGeometryを複製しない。

Centerlineは後段createCenterlineへcommit／parallelTolerance／invalidateの3依存だけを渡し、既存の三部品を元の後段で生成する。共有snap解決は毎回10/scaleを読み、解決後の同じactive snapを使用する。Geometry生成／endpointと交差するSketchProjectionEditing、Offset／求解は独立した既存ownerに残す。Spline編集・checkpointの後段const参照は従来どおりcallbackのまま。実factoryのcreate直下の呼出しがObject.freezeのみで、生成時にscope・モデル・checkpoint・入力／DOMを操作しないことを確認した。reset／取消／復元・履歴を統一せず、旧create／createSpline／createCenterlineも維持する。

app.jsは2,822→2,810行（12行減）。対象構築5→2、明示引数合計93→39（前段36／後段3）、異なるroot binding参照55→41。未参照になったPointUsage別名2個を除きroot未使用bindingは0、app単体構文も再確認した。構文590ファイル・全単体1,815件・関連単体19件が成功（exit 0）。追加2件は境界用factoryで生成順／後段Centerlineの遅延、同じ返却owner・Geometry／ID／Selection／checkpoint関数、最新scaleとsnap解決後の値／receiver、作成Splineの同じ選択参照→select modeを確認する。既存の実Spline／Centerlineのguard・取消・失敗復元と実snap／拘束付与のテストも成功した。新file・script順変更はない。

旧ce82291のappと現在module群の実ブラウザ比較では、線・矩形・円・円弧・3点円弧・長穴・Splineの各クリック途中／完成、Centerlineの開始／初点／完成の28状態でmodel・履歴・選択とtest API204 key順が一致した（savedAtのみ除外）。各図形の生成件数も確認し、両版が何も生成しないだけの一致ではない。診断は一時directoryのcad-basic-authoring-equivalence.cjs／.log。関連E2E268件が全成功（4.5分、exit 0）。unified-ui／phase0-characterization／spline／centerline／blocks／sketch-permissions／sketch-projection／free-instance／derived-patterns／command-panel／hatching／adversarial-authoring-performanceを実行した。各基本作図とsnap／拘束付与、Spline／Centerlineの開始・取消・失敗復元、Block／投影／派生・権限と既存画面・保存再読込を確認した。性能全12件を含みpan141ms（175ms未満）、空白矩形218ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-basic-authoring-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準として保持する。開始時週枠使用41%／残量59%で停止条件未到達。次は同じ作図ownerを終了・reset・取消へ接続するDrawOperationLifecycleの組立てを確認する。親の共通snap／preview／draft／Geometryと、後段のCenterline・Instance／参照元編集・Fillet／Offset／Hatch等を必要な時機で接続し、Lifecycle自身のstart／exit／cancel／Sketch変更／Document置換の異なるreset対象とrollbackを維持する。modeをgetter／setter容器へ移すだけの案、全app context、別の巨大rootは避ける。200〜500行、mode・test hooks・他の通常構築の全体目標は未完了。

### 最新の採番予約／Block重複ID照会単位

基準はdevelop 09d38c6。DocumentIds.createReservationは同じGeometryIds／DocumentIdsと現在Hatch採番readerの3依存で、Geometry→添付要素の予約と、その後の現在Hatch値→Block scope予約を所有する。生成時にscope／counterを照会せず、新しい採番状態やrollbackを持たない。元のallocator receiverとsource、readerの実行時機、undefined返却、各段階の例外と既反映counterを保持する。DocumentSequencesは読込後の純粋な復元計算に残し、予約手順をcodecへ持ち込まない。

duplicateBlockElementIdは複製・採番ではなく重複検査だったため、同じ本体をBlockCatalog.duplicateElementIdへ移管した。対象8 collectionの順と一括展開後のID走査、String(item?.id || "")、最初の重複・空文字列／null、検査しないcollectionを維持する。registry・ID状態やモデルを変更せず、BlockCompletionCommandは既存catalogの照会を既定値として使い、明示checkerとnullをundefined以外で優先する。拒否判断・Hint／drawと確定／履歴はCommandに残す。appからcollection規則とchecker portを除き、予約は既存入口から限定APIへ接続した。

app.jsは2,837→2,822行（15行減）、root未使用bindingは0。構文590ファイル・全単体1,813件・関連単体14件が成功（exit 0）。追加4件は実allocatorの共有／high watermarkとGeometryのみ／Block scopeの予約差、各receiver・添付予約後のHatch読取りと途中失敗、registry無照会・8 collectionの先行展開／変換順・除外対象／空ID、catalog既定checkerと明示関数／null・重複拒否時のsession／未採番を確認する。初回は追加した拒否テストが既存drawを期待に含めず1件失敗した。元のCommandのHint→draw→returnを確認して新テストだけ訂正し、既存期待値と製品の拒否挙動は変えていない。新file・script順変更はない。

旧09d38c6のappと現在module群の実ブラウザ比較では、Document／Blockの変更・Undo／Redo・取消／確定・再読込と再読込後の新規採番の14状態でmodel内ID・履歴・Block editor・選択とボタンが一致した。test API204 key順も一致し、savedAtだけ除外した。診断は一時directoryのcad-id-reservation-equivalence.cjs／.log。関連E2E266件が全成功（4.4分、exit 0）。unified-ui／phase0-characterization／file-safety／blocks／free-instance／derived-patterns／sketch-projection／hatching／derived-selection-copy／command-panel／adversarial-authoring-performanceを実行した。Block／子Block編集と取消／確定、Geometry／Hatch／派生のcopy／paste・Block化、保存済み状態と旧形式移行／再読込、既存画面・Undo／Redoを確認した。性能全12件を含みpan144ms（175ms未満）・空白矩形219ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-id-reservation-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功を過去の基準として保持する。開始時週枠使用40%／残量60%で停止条件未到達。次は小さい単独helperだけを追わず、通常機能の構築境界へ戻る。BasicDrawingTools周辺のGeometry生成／endpoint／DrawingSnap／Spline／SnapConstraints／primitive toolsetと後段Centerlineを確認し、現在scope・同じGeometry／snap／draft・checkpoint／取消を共有する機能組立てとして集約できるか検討する。交差して生成するSketchProjectionEditing／Offset／求解への依存と後段reader、生成時の副作用を現物から確認し、全app contextや別の巨大rootへ移す案は避ける。200〜500行、mode・test hooks・他の通常構築の全体目標は未完了。

### 最新のHint／log表示owner単位

基準はdevelop e5972ab。src/ui/application_feedback.jsへApplicationFeedbackを追加し、DOMのdocument・ApplicationSettings・InteractionProfiler・重複件数readerの4依存でHint／logのDOM出力、Hint計測とSolver結果の表示接続を所有する。既存ConstraintFeedbackを一つ生成し、同じ純粋なformatterをTree／Properties／拘束入力へも返す。文言・判定はConstraintFeedback、翻訳／再翻訳はApplicationSettings、計測はInteractionProfilerのまま。モデル・Solver・履歴や独自のHint／言語／error stateを持ち込まない。

formatter生成をprofiler直後へ早めたが、生成時はDOM・言語・active・重複件数を読まず、後段のConstraintRedundancyは限定readerで遅延参照する。log要素は操作時に取得し、不在ならmessage変換を短絡する。HintはhintSourceのString代入→元messageの翻訳→textContent→error classとし、途中失敗の既反映値と例外を保持する。profile非activeは直接出力、activeは元の非bind workのui phaseと返却値を維持し、Solver結果表示自体はundefinedを返す。appのhoisted三入口は既存操作へ接続する。

app.jsは2,853→2,837行（16行減）、root未使用bindingは0。構文590ファイル・全単体1,809件・関連単体12件が成功（exit 0）。追加4件は実ConstraintFeedbackを使い、生成時無照会、log要素の再取得と不在時無変換、Hintの順序と最新言語、raw profileと返却値、最新重複件数と渡された結果の無変更、翻訳／profile／DOM不在の例外・部分反映を確認した。index.html、構文一覧、単体一覧、unified-uiのscript順期待を同じ位置へ同期し、先行ConstraintFeedback→ApplicationFeedback→appを確認した。既存sourceの役割とロード方式は変えず、起動ごとのqueryも維持する。

旧e5972abのappと現在module群の実ブラウザ比較では、Document／Block編集・Undo／Redo・取消／確定／再読込と日英切替の15状態でHint本文／原文／error class／log、model・履歴・Block editor・選択とボタン、test API204 key順が一致した（savedAtだけ除外）。診断は一時directoryのcad-application-feedback-equivalence.cjs／.log。関連E2E249件が全成功（4.2分、exit 0）。unified-ui／phase0-characterization／file-safety／blocks／command-panel／derived-patterns／sketch-permissions／sketch-projection／unified-annotations／parameter-dialog-controller／adversarial-authoring-performanceを実行した。script読込順・起動とfile URL、日英切替、求解／拘束／権限・Parameterの案内、Block／派生の操作・取消と履歴、既存画面・保存再読込を確認した。性能全12件を含みpan141ms（175ms未満）・空白矩形234ms（250ms未満）。E2E本体／期待値・性能基準は変えず、unified-uiは新script読込期待だけ同期した。runner終了と専用server停止を確認済み。ログは一時directoryのcad-application-feedback-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準として保持する。開始時週枠使用39%／残量61%で停止条件未到達。次はappに残るBlock編集／Geometry複製の採番・ID予約と既存GeometryIds／DocumentSequencesの境界を確認する。reserveBlockEditorSequences／reserveGeometryElementSequences／duplicateBlockElementIdの呼出し元と型分岐、元のscope・ID共有／予約時機を追い、重複する採番状態や新しいID規則を加えず既存ownerへ集められるか検討する。200〜500行、mode・test hooks・通常構築の全体目標は未完了。

### 最新のDocument準備と保存writer単位

基準はdevelop 09ab703。DocumentApplication.createPreparationが6依存（Document固定参照・現在scope／Block session照会・SketchContext・ParameterNamespace・BlockCatalog）から既存BlockStateを構成し、appearance／blocks／prepareを公開する。準備はunits→Sketch→外観→Block→現在scopeと全定義の描画順→Parameterの既存順とし、scopeやBlock編集判定／draft IDを各段階で再取得する。読込後の個別正規化も同じAPIへ接続し、Workspaceと同期済み編集scopeの区間差を統一しない。

DocumentSnapshot.createWriterは7依存でprepare→Workspace snapshotSource→ISO時刻／名前／Hatch採番→既存codecを接続する。生成時はモデル・scope／session・metadata／fieldを照会せず、準備・直列化を実行しない。codecのcreate・保存fieldとversionは維持し、新file／state／snapshot cacheや独自normalizeは加えない。新入口は準備の副作用を明示して受け取り、例外では既反映値を保持して後続を短絡し、次回は準備から再実行する。

app.jsは2,866→2,853行（13行減）、root未使用bindingは0、両構築の後段const直接参照は0。構築引数は従来BlockState／codecの6個から準備6＋writer7の計13個へ増えるが、app本体に暗黙だった準備・保存metadataの依存を二つの責務境界で明示したもので、引数削減とは扱わない。準備手順と保存候補生成はappから除き、既存normalize／codecは各ownerに残した。構文588ファイル・全単体1,805件・関連単体17件が成功（exit 0）。追加4件は生成時無照会、各工程で変わるscopeとBlock編集状態、unitsの新Objectと順序／途中失敗、準備後の保存元とmetadata時機、旧codecとの保存値一致、失敗時の短絡と次回の再実行を確認する。

旧09ab703のappと現在module群の実ブラウザ比較では、Documentの初期／変更／undo／redo、Block開始／変更／undo／redo／取消、確定／確定undo／redoと再読込の13状態でmodel、履歴、Block editor、選択、ボタンとtest API204 key順が一致した（savedAtだけ除外）。診断は一時directoryのcad-document-preparation-equivalence.cjs／.log。関連E2E273件が全成功（4.6分、exit 0）。unified-ui／phase0-characterization／file-safety／blocks／free-instance／derived-patterns／sketch-projection／unified-annotations／hatching／parameter-dialog-controller／adversarial-authoring-performanceを実行した。DocumentとBlock編集中の保存元・旧形式移行／byte-shape、保存済み状態と失敗時保持、Undo／Redo・取消／確定、派生／参照・Hatch／Annotation／Parameter、既存画面と再読込を確認した。性能全12件を含みpan142ms（175ms未満）、空白矩形203ms（250ms未満）。既存期待値・性能基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-document-preparation-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準として保持する。開始時週枠使用38%／残量62%で停止条件未到達。次はappに残るlog／HintのDOM出力と計測、Solver結果の表示接続をUI責務としてまとめる。ConstraintFeedback／AuthoringFeedbackは純粋な文言生成、ApplicationSettingsは翻訳と設定、ToolbarViewはcontrol／command statusとして維持し、Hint／logのDOM寿命・出力を扱う限定ownerが必要か検討する。log要素不在の短絡、hintSource代入→翻訳→error class、profile非active／active時の元workと戻り値、重複件数の操作時取得、例外の途中反映を維持する。通常機能をtest ownerへ移さず、単なるget／set容器や全app contextにしない。200〜500行、mode・test hooks・他の構築の全体目標は未完了。

### 最新のDocument／Block履歴機能組立て単位

基準はdevelop 423dadd。既存HistoryController.createFeatureがDocument履歴→core Controller→BlockHistorySnapshot→HistoryRestorationを生成・接続し、Block履歴は要求ごとに独立生成する。履歴snapshotからsavedAt／documentNameを除く方針とrecord計測も同入口へ集約した。EditHistoryのstack／signature、Block snapshotの複製、RestorationのDocument／Block別復元とControllerの抑止flagは既存ownerのまま。document引数はname／loadのadapterであり、DOMをeditingへ持ち込まない。モデル・scope・履歴・flagやglobalを複製しない。

純粋なfactoryを早期にまとめたが、生成時はDocument直列化・Block session／定義・profile activeを照会せず、capture・復元・通知を実行しない。既存serializer／clone／restore／UIの関数とreadyなownerを渡し、後段constを直接捕捉する新引数は0。Document履歴の同じ実体をTransientAuthoringのdiscardLatest／Document名UIのcurrentSnapshotへ返す。core Controllerのrecordは非計測のまま、featureのrecordだけが最新activeと元の非bind workを使い、profileの戻り値と例外を維持する。Document restoreの成功true、Blockの既存返却値、stack移動後の例外とfinally通知、変更なしでも通知・新記録時だけlog、Document名／補助作図設定の保持を維持する。

app.jsは2,905→2,866行（39行減）。対象factory呼出し5→1、構築引数合計30→16、異なるroot binding参照21→17、root未使用bindingは0。snapshot／Block履歴生成／recordの実装と未参照になった二つの復元委譲をappから除いた。構文588ファイル・全単体1,801件・関連単体15件が成功（exit 0）。追加2件は実EditHistory／BlockHistorySnapshot／Restorationで生成・Block履歴準備時の無照会、同じDocument履歴と独立Block stack、metadataだけの変更の非記録・元serializer結果の維持、undo／redoと現在session切替、復元中の再record抑止、profileのraw receiver／戻り値、capture／load／profile例外時のstack・後続短絡とfinally通知を確認した。旧各createは維持し、新file・読込方式変更はない。

旧423daddのappと現在module群の実ブラウザ比較では、Documentの初期／変更／undo／redo、Block編集開始／変更／undo／redo／取消、確定／確定undo／redoと再読込の13状態でmodel、Document／Block履歴、Block editor、選択とUndo／Redoボタン状態が一致した。test API204 key順も一致し、savedAtだけ除外した。診断は一時directoryのcad-history-feature-equivalence.cjs／.log。関連E2E252件が全成功（4.3分、exit 0）。unified-ui／phase0-characterization／blocks／sketch-edit／sketch-move／command-panel／free-instance／derived-patterns／sketch-projection／sketch-tree-delete／adversarial-authoring-performanceを実行した。Document／Block／子Blockの履歴と取消・確定、仮作図、複数選択・削除、参照／派生と既存画面・保存再読込を確認した。性能全12件を含み、pan141ms（175ms未満）・空白矩形203ms（250ms未満）。さらにfile-safety全11件も成功（9.8秒、exit 0）し、保存済み状態のedit／undo／redo追従、開く前の保存確認、遅いsave／load中の変更検知、無効fileで履歴／保存先を保持、離脱guardを確認した。計263件は関連二実行であり全E2Eではない。既存期待値・性能基準を変更していない。両runner終了と各専用server停止を確認済み。ログは一時directoryのcad-history-feature-{focused,check,unit,related,file-safety}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、最新全E2Eは未実行。c3a213cの全584成功を過去の基準として保持する。開始時週枠使用37%／残量63%で停止条件未到達。次はappに残るDocument準備・直列化の境界を確認する。ensureModelStateはunits→Sketch→外観→Block→現在scopeと全Block定義の描画順→Parameterの順で既存ownerを呼び、serializeModelはWorkspaceのsnapshotSourceを使う。DocumentSnapshotはcodec、DocumentApplicationは読込／置換、DocumentState／Workspaceは値とscopeを所有する現行境界を基準に、モデル準備の所有と保存用metadataの組立てを整理する。現在BlockとDocument固定参照、各normalizeの実行時機・例外と後続短絡を維持し、読取りを装った新たな副作用や独自scope・snapshot cacheを増やさない。200〜500行の全体目標、mode・test hooks・他の構築は未完了。

### 最新の共通コマンドパネル組立て単位

基準はdevelop 520f329。既存CommandPanel.createFeatureがDerived→Hatch→Annotation→routing→DOMの5 factoryを生成・接続する。SketchContextから名称／active／所属の元の関数を取り出し、既存commandと23個の限定依存を各子へ接続する。新file・global／draft／rollbackはない。二つの実panelを返し、appの前段からの遅延照会と同じ位置での構築を維持する。生成時はmode／commandを照会せず、DOMのsection追加と4 listener登録、mode／Annotation外観のactive Sketchの操作時取得を保つ。

Derivedの参照元編集取消はfinish(false)の結果を即returnし、他のDerivedはexit→解析を更新しないUI更新→取消hint→draw、Hatchは同順で追加hintなし、refreshはProperties→draw。共通cancelDrawingは通知手順だけを共有し、commandの取消／復元を再実装しない。途中例外と後続の短絡、旧create／createRouting、PNG／Annotation／Hatchの優先と既存DOM／入力保持を維持する。

app.jsは2,924→2,905行（19行減）。対象factory呼出し5→1、構築Objectの明示property合計32→23、引数内の異なるroot binding参照27→22、root未使用bindingは0。構文588ファイル・全単体1,799件・関連単体21件が成功（exit 0）。追加2件は実adapter／共通DOMで生成時無照会・登録順、同じderivedPanel実体、選択／解除／確定とProperties更新、active Sketch変更時の外観・元draft無変更、PNG優先、取消の分岐・返却値・raw receiver・UI例外時の途中状態を確認する。最初の単体実行は補助関数のrest引数内のuse strictが構文エラーとなり、fixture外側のstrictへ直して成功した。製品コード・既存期待値を変えて成功させたものではない。

旧520f329のappと現在module群の実ブラウザ比較では、投影の未選択／選択／確定、参照元編集／取消、Hatch選択／取消、Annotation開始／取消、PNG開始／取消の11状態でpanel HTMLとfield値、model・選択・履歴が一致した。test API204 keyの順序も一致し、savedAtだけ除外した。初回診断はAnnotation継続中にPNG開始を試み、旧版でも開始拒否されたためcancelボタン待ちでtimeoutした。AnnotationをEscapeで終了してPNG表示を確認する診断手順へ訂正し、初回ログも保持した。製品コード・E2E本体・期待値は変更していない。診断は一時directoryのcad-panel-assembly-equivalence.cjs／.logとequivalence-initial.log。関連E2E246件が全成功（4.3分、exit 0）。unified-ui／phase0-characterization／command-panel／png-export／unified-annotations／hatching／free-instance／derived-patterns／sketch-projection／sketch-permissions／adversarial-authoring-performanceを実行した。panel行の選択・解除・確定／取消、PNGの解像度・描画復元と出力、Annotation入力／外観、Hatch領域、投影・派生／Instance参照元編集、Sketch権限、既存画面・履歴／保存再読込を確認した。性能全12件を含み、pan122ms（175ms未満）・空白矩形199ms（250ms未満）。既存期待値・性能基準を変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-panel-assembly-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fのまま保留、最新全E2Eは未実行。c3a213cの全584成功は過去の基準であり、今回の関連検証とは区別する。開始時週枠使用36%／残量64%で停止条件未到達。次はDocument／Block履歴のcapture・record／restore・通知の構築境界を既存HistoryController／HistoryRestoration／Snapshot／UIの役割と照合する。documentHistoryの早期生成と後段のsnapshot／restoration、Block編集中のactive history、復元中のrecord抑制・finally通知、Document名の保存外／履歴外の扱いとprofile時の戻り値を維持し、DOMをediting ownerへ持ち込まず、単なる全依存contextへの包装を避ける。documentHistoryはTransientAuthoringのdiscard／Name UIのcurrentSnapshotにも使われるため、Controller内部へ隠すだけの案は採らず、同じ実historyを共有する。EditHistoryはsnapshot方針を呼出し側へ委ね、HistoryRestorationはDocumentとBlockで異なる復元を所有する現行契約を基準に、機能の組立てと各ownerの責務を区別して検討する。200〜500行の全体目標、mode・test hooks・他の構築の課題は未完了。

### 最新の構築境界再監査（2026-10-21）

develop caf19a0の現物を再集計し、[再監査](bootstrap-boundary-audit.md)に残存責務・候補の依存と次の実装案を記録した。app.jsは2,924→2,924行（0行差）、今回は文書のみ。旧46dd77dからは164行減、構築216→209文／1,354→1,266非空白行、test hooks478→438行。modeの20代入と二つの操作state＋六つの後段接続は残る。後段const参照117回は全て関数内だが、生成時に呼ばれない証明とは区別する。hooksを全移動しても数百行へ届かず、通常機能の構築境界を引き続き整理する。

次はCommandPanelの表示機能を生成・接続する入口を既存src/ui/command_panel.jsへ集約する案を実装する。Derived→Hatch→Annotation→routing→DOMの5 factoryの順、二つの実panelを返すこと、前段からの遅延照会、mode／styleの操作時取得、DOM／listenerの登録寿命を保つ。SketchContextと既存commandを必要な限定APIへ接続する。Derivedのinstance-sources取消の即return、他のDerived取消とHatch取消のhint差、refreshの順・例外を維持する。独自state／rollbackや巨大なcontextは加えない。共通UIの組立てだけで全体目標へ到達したとは扱わない。mode・test hooks・他の通常構築も未完了として継続する。

旧集計の再現・分類／folder合計、modeと後段参照、実panel sourceと利用箇所を確認した。製品コード差分なしのため製品テストは再実行せず、直前の構文588・単体1,797・関連E2E246成功を同一製品コードの証拠として保持する。全E2Eはc3a213c時点の584成功が過去の基準。mainは5ee5f3fのまま保留。週枠使用36%／残量64%で停止条件未到達。

### 最新の拘束解析の照会owner共有単位

基準はdevelop 5425e7c。ConstraintAnalysis.createWithRedundancyがSketchContextのmembershipQuery・子孫／所属・Root／編集可否と、GeometryReadServicesのInstance／Block bundle・参照元Pointの9関数を共有する。個別引数はundefinedだけ同じ関数で補い、明示関数とnullを優先する。所有者Objectを各子へそのまま横流しせず、従来の限定関数を取り出して渡す。生成時のqueryは追加せず、元の引数とraw receiver、membershipのrefreshごと取得を維持する。

Document／Block modelのcurrentScope、注記dragの補助scopeを使うscopeQuery、readServicesの読取りscopeを別のまま明示し、モデルやqueryを複製・cache／snapshot化しない。通常／重複・Block／派生の計算、profile／許容差とcache・例外境界は変えない。旧各createと個別接続のAPIを維持し、新file・global／stateはない。

対象構築の引数19→12、引数内の異なるroot binding参照20→13。app.jsは2,926→2,924行（2行減）、root未使用bindingは0。構文588ファイル・全単体1,797件・関連単体16件が成功（exit 0）。既存の二組立て方式と共有owner方式で遅延cache・重複state／count・scope切替・前計算再利用・例外時の部分更新を比較し、新規1件で明示membershipの優先／refreshごとの呼出し・raw receiver、明示nullが既存TypeErrorと未更新stateを保つことを確認した。旧5425e7cのappと現在module群の実ブラウザ比較でも、5図面と各再読込後の10状態で分類の反復照会・解析・展開Tree・model・historyが一致した（savedAtのみ除外）。診断は一時directoryのcad-analysis-owners-equivalence.cjs／.log。関連E2E246件が全成功（6.7分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／derived-patterns／sketch-permissions／sketch-projection／parameter-dialog-controller／view-visibility／adversarial-authoring-performance／adversarial-drag-fixture／geometry-drag-smoothnessを実行した。分類・重複／支持状態と参照、Block／派生、Parameter・scope切替、実drag、保存再読込・既存画面を確認した。性能全12件を含み、pan140ms（175ms未満）・空白矩形220ms（250ms未満）。既存期待値・基準と計算処理は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-analysis-owners-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と前単位の関連246成功は過去の基準として保持する。開始時週枠使用35%／残量65%で停止条件未到達。分類／重複診断のcanonical接続は12引数の境界として保持し、さらに小さいwrapperを増やすだけの変更は優先しない。次は現行appの通常構築・test hooks・起動とmode接続を再監査する。直近のTree／Properties／解析等の機能境界を基準に、残る構築量・共有依存・後段const参照と生成／bind／startの段階を現物から集計し、よりまとまった分離単位を選ぶ。単なるcallback集合の移動や空行削減で数値を達成せず、200〜500行の全体目標を維持する。

### 最新の拘束分類／重複診断の組立て単位

基準はdevelop aeadad9。ConstraintAnalysis.createWithRedundancyへ既存ConstraintRedundancy→ConstraintAnalysisの生成・接続を集約した。共通currentScope・Solver・scopeQuery・許容差を共有し、Redundancyの変数照会はscopeQueryの同じsketchSolveVariables、分類からの重複refreshも元の同じ関数を渡す。profile hookは包み直さず、生成時にscope・Solver・参照有効性・profileを実行しない。返すanalysis／redundancyは既存各ownerで、分類cacheと重複Map／countを統合・複製しない。旧各createは独立APIのまま残し、新file・state・contextは追加しない。

分類invalidateは重複状態を消さず、候補probe／forgetConstraintとcountの更新時機は既存Redundancyに残す。参照更新→所属照会→分類計算とcache設定→重複refreshの順、各段階の例外とprofile呼出しを維持する。重複refreshで例外が出た場合にも、新しい分類cacheと以前の重複状態が残る元の境界を保ち、一括rollbackを加えない。Rootの不要なrefreshConstraintRedundancy aliasを除去した。

対象構築は2→1、引数合計24→19、引数内の異なるroot binding参照22→20。app.jsは2,929→2,926行（3行減）、root未使用bindingは0。構文588ファイル・全単体1,796件・関連単体15件が成功（exit 0）。追加2件は旧二factoryでの組立てと比較し、生成時無照会、遅延cache／同じ診断owner・count、forget後／invalidate後の診断、事前計算結果の再利用、scope切替、参照／Solver／重複の例外時のcacheと診断の部分更新・後続短絡を確認する。旧aeadad9のappと現在module群の実ブラウザ比較では、支持状態／Sidebar／Block／参照subtree／派生作図の5図面と各再読込後の10状態が一致した。分類の反復refresh・解析値・展開Tree HTML・model・historyを比較し、savedAtだけ除外した。診断は一時directoryのcad-analysis-assembly-equivalence.cjs／.log。関連E2E246件が全成功（6.7分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／derived-patterns／sketch-permissions／sketch-projection／parameter-dialog-controller／view-visibility／adversarial-authoring-performance／adversarial-drag-fixture／geometry-drag-smoothnessを実行した。通常・支持・派生／Blockの分類、参照／重複拘束・追加拒否と回復、Parameter／scope切替、実drag・保存再読込と既存画面を確認した。性能全12件を含み、pan140ms（175ms未満）・空白矩形216ms（250ms未満）。既存期待値／基準や計算処理は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-analysis-assembly-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と前単位の関連252成功は過去の基準として保持する。開始時週枠使用33%／残量67%で停止条件未到達。次は分類／重複が使うSketchContext・GeometryReadServicesの既存照会を共有できるか確認する。membershipQueryはrefreshごとの取得、Sketch所属／Root・編集可否とbundle照会は現在のowner・元の引数／receiverを保つ。scopeQueryの注記drag補助scopeと、currentScopeのDocument／Block modelを無断で統一しない。計算規則やcache・許容差を変えず、単なる大きなcallback集合にせず依存を絞る。mode・他の通常構築・test支援も残り、200〜500行の全体目標は未完了。

### 最新のTree View／Controller組立て単位

基準はdevelop 08b030c。SketchTreeController.createWithViewで既存View→Controller→menuの生成と相互callbackを集約した。同じCanvasSelectionから選択Sketch、同じObjectsから対象解決、SketchContextからRoot／active照会、ApplicationSettingsから翻訳、SketchMoveCommandから現在state／activeと元のchoose／commit／cancelを接続する。Controller固有の限定portは既存createWithContextMenuへ渡し、全app context・別の編集stateは作らない。旧View.create／Controller.create／createWithContextMenuも独立APIとして残す。

viewScope＝editingScopeBinding.currentの遅延readerと、ControllerのcurrentScope＝dimensionPresentationScopeを別に渡す。getScopeKeyは同じBlock Editorの現在draft IDに基づくreaderのままとし、Document／Blockの開閉stateを混同しない。View生成時のresize listener6個の登録→幅設定→menu用二つのDOM取得、初回render時の行event設定、appの外部close入口への接続後のmenu.startを元の順に維持する。生成時にはscope／モデル／移動状態を読まず、move.stateのreceiverとControllerへ渡す元methodを保つ。返すview／controller／menuは同じ各ownerで、幅・開閉、選択・hover、移動／menu sessionを複製しない。新file・global／stateはない。

対象構築は2→1、引数合計49→38、引数内の異なるroot binding参照47→42。app.jsは2,940→2,929行（11行減）、root未使用bindingは0。構文588ファイル・全単体1,794件・関連単体38件が成功（exit 0）。追加2件は実View／Controller／menuを使い、生成時のresize／DOM処理順とscope無照会、表示と操作で異なるmodel／scope、同じSelectionの最新値、ControllerとViewの同じ開閉Map、Document／Block key、移動中のstate表示と選択先通知・作図先不変を確認する。旧08b030cのappと現在module群の実ブラウザ比較でも初期／Sidebar／複数／Block／寸法／非表示／lockとメニューの12状態でHTML・model・historyが一致した（savedAtだけ除外）。診断は一時directoryのcad-tree-view-equivalence.cjs／.log。関連E2E252件が全成功（4.3分、exit 0）。unified-ui／phase0-characterization／sketch-edit／sketch-move／sketch-permissions／sketch-tree-delete／sketch-tree-visibility／sketch-projection／blocks／command-panel／view-visibility／adversarial-authoring-performanceを実行した。Treeの選択・hover・編集／menu・開閉、移動の指定／取消、Point固定解除と作図先制限、lock・可視性、Block編集中のscopeと既存画面・履歴／保存再読込を確認した。性能全12件を含み、pan125ms（175ms未満）・空白矩形199ms（250ms未満）。既存期待値や基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-tree-view-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と前単位の関連252成功は過去の基準として保持する。開始時週枠使用32%／残量68%で停止条件未到達。Treeの二つの構築境界は既存queryとUI機能として維持し、さらに単なる包装を増やす案は優先しない。次は通常のConstraintRedundancy／ConstraintAnalysisの生成・共有ownerを確認する。前者は重複状態、後者は分類cacheを持ち、scope／Solverと変数照会が重なる。状態／count・初期化／refresh順、scopeQuery・参照有効性と例外、profile hookを保持した組立てにできるかを先に検討する（未実装）。mode・他の通常構築・test支援も残り、200〜500行の全体目標は未完了。

### 最新のTree Point固定解除の編集owner単位

基準はdevelop 77c3f08。TreeのunfixPoint callbackにあった所属照会→constraint guard→Point.fixed=false→solveAndRefresh(label)を既存FixedToggleCommand.createOperandのunfixPointへ集約した。新しいcommand instance・state・global／contextは追加せず、同commandのguard／所属照会を共有し、求解通知だけを既存portとして加えた。Pointは同じObject、拒否時の無変更とundefined、既に解除済みの対象でも求解すること、一引数label・求解結果を返さないこと、lookup／guard例外の無変更と求解例外時の更新済みflagを維持する。新しいrollbackや履歴・対象Sketch指定を加えず、既定active Sketchの求解・解析／UI／履歴は既存SolveRefreshCommandに残す。

operand commandの生成は入力依存が確立した後、Tree生成前へ移した。createOperand本体は関数構築とfreezeだけで、guard／scope／求解を実行しない。ASTで新位置より後のconst直接捕捉が0、最初の利用より前の宣言であることを確認した。Treeは同じraw unfixPoint関数を直接受け取り、後段commandを読む新しい遅延wrapperは残さない。既存toggleGeometryFixedOperandのhoisted接続とSelection commandの生成位置は維持する。

app.jsは2,940→2,940行（0行差）、root未使用bindingは0。固定解除のUI引数内のroot binding参照は3→1で、UI内のPoint flag代入を撤去した。構文588ファイル・全単体1,792件・関連単体25件が成功（exit 0）。訂正後の関連E2E結果は次段に記載する。追加単体2件は現在所属／guard拒否と同一Point更新、求解label・引数数／receiver・戻り値破棄、既に解除済みの再求解と例外時の更新境界を確認する。E2Eへactive ownerでの固定解除・一回のUndo／Redo・保存再読込、非activeでの拒否と案内・モデル／履歴不変、lock時の手動click拒否の3ケースを追加した。既存テストの期待値や性能基準は変更していない。

初回関連E2E252件は251成功・1失敗（4.3分、exit 1）。追加した非activeの固定解除ケースが許可を期待していたが、既存SketchContext.canEditSketchのconstraint操作は作図先限定であり、正式な[所属と編集可否契約](../../spec/contracts/所属と編集可否.md)も既存の固定図形の直接編集制限を維持する。旧77c3f08と現在appの実ブラウザ比較でも非activeの固定flag／モデル・履歴は変わらず、同じ拒否だった。製品コードを変更せず、新規ケースの前提を既存契約に沿う拒否・案内へ訂正した。初回ログはcad-point-unfix-related-initial.logとして保持する。旧版比較には非activeのモデル／履歴不変とactiveのflag解除の明示assertも加え、8状態のTree／Properties HTML・モデル・履歴が一致した（savedAtのみ除外）。診断は一時directoryのcad-point-unfix-equivalence.cjs／.log。訂正後の関連E2E252件が全成功（4.2分、exit 0）。unified-ui／phase0-characterization／sketch-edit／sketch-move／sketch-permissions／sketch-tree-delete／sketch-tree-visibility／sketch-projection／blocks／command-panel／view-visibility／adversarial-authoring-performanceを実行した。追加3ケース、既存固定／拘束・Block、Tree／Canvas操作、権限・移動、既存画面比較・保存再読込を確認した。性能全12件を含み、pan150ms（175ms未満）・空白矩形224ms（250ms未満）。初回結果を隠さず、初回E2E以降の製品コードや既存期待／性能基準を変えず、新規テストの契約上の前提を訂正した再検証として記録する。runner終了と専用server停止を確認済み。ログは一時directoryのcad-point-unfix-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と前単位の関連249成功は過去の基準として保持する。開始時週枠使用30%／残量70%で停止条件未到達。次はTree View／Controllerの共有ownerと構築段階を確認する。Point操作の直接APIを維持し、View listener登録、表示scope／Controller scopeの違いと後段menuのstart、選択／hoverの所有を揃えられる機能境界を検討する。単純な関数移動や巨大なcallback集合で数百行へ到達したことにせず、mode・他の通常構築・test支援も含めて200〜500行の目標を維持する。

### 最新のTree Controller／Context menu結線単位

基準はdevelop a11426a。既存SketchTreeController.createWithContextMenuへ、Controller→CanvasContextMenuの生成と相互callback、Root／active／lockからの編集／名前変更項目表示、メニュー確定の通知を集約した。旧Controllerの限定引数はそのまま既存createへ渡し、共有SketchContext／ApplicationSettingsとdocument／window・escapeHtml・Canvas menuのclose通知を接続する。自由に探索できるapp contextは追加しない。従来createは独立APIのまま維持する。

生成時にはSketch用DOM二参照を元の順で取得するだけで、scope／active／lock／言語の照会やlistener登録を行わない。Viewは元の時機で生成し、遅延callbackで同じControllerを参照する。メニュー表示時の行選択→Canvas menuのclose→RootならSketch menuをclose、他は項目表示の順を維持する。名前変更は同じraw関数、編集は同じController.editSketchへ、既存menuが閉じてから通知する。移動中・子rowの抑止、元の例外・途中状態、最新言語／lockとactiveを維持する。appには他の操作から閉じるためのsketchContextController aliasと、その接続後の明示startを残す。menu session／選択・hover stateは元ownerのまま、新file・state・contextを持たない。

対象構築は2→1、引数合計36→32、引数内の異なるroot binding参照39→36。app.jsは2,953→2,940行（13行減）、root未使用bindingは0。構文588ファイル・全単体1,790件・関連単体36件が成功（exit 0）。追加2件は実Controller／CanvasContextMenuを使い、生成時の無照会／無startとDOM取得順、listenerの重複防止／dispose・再start、Root／active／lockの項目と選択、最新言語、閉じてからのraw rename／編集、移動中／子row短絡と例外伝播を確認する。旧a11426aのappと現在module群の実ブラウザ比較で、前単位の7状態にlocked／Root／別Sketch menu・編集後／blur後の5状態を加えた12状態が一致した。Sketch menuのHTML／hidden／aria-label、展開TreeとProperties HTML・model・historyを比較し、savedAtだけ除外した。診断は一時directoryのcad-tree-menu-equivalence.cjs／.log。関連E2E249件が全成功（4.2分、exit 0）。unified-ui／phase0-characterization／sketch-edit／sketch-move／sketch-permissions／sketch-tree-delete／sketch-tree-visibility／sketch-projection／blocks／command-panel／view-visibility／adversarial-authoring-performanceを実行した。Sketch menuを直接使う既存三fileを含め、Root／active／lock、別Sketchの選択・明示編集、移動・削除／可視性、Canvas menuとcommand取消、Block編集中のUI、履歴／保存再読込と既存画面を確認した。性能全12件を含み、pan126ms（175ms未満）・空白矩形219ms（250ms未満）。基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-tree-menu-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と前単位の関連286成功は過去の基準として保持する。開始時週枠使用29%／残量71%で停止条件未到達。次はTreeの固定解除callbackと既存FixedToggleCommandの責務を確認する。単なる1行wrapperを別fileへ置くのでなく、guard・モデル更新・求解／履歴と既存の固定切替の違いを先に確認する。View／Controllerの組立て、mode、他の通常構築・test支援も残り、200〜500行の全体目標は未完了。

### 最新のTree行分類／照会owner共有単位

基準はdevelop d7ff210。SketchTreeObjectsへTree category→可視性照会対象kind／元Objectの分類を集約した。行表示時だけisHiddenへ同じ対象arrayを渡し、Point／Line／Circle／Arc／Spline→geometry、instance→geometryInstance、dimension行を既存rowでconstraintへ正規化して元の拘束を照会する。従来のobjectVisibleを優先し、新たにisHiddenを指定しない旧APIの既定表示も維持する。後段生成のPropertySelectionはrootの同じ遅延照会入口から読むため、create時に未初期化ownerへアクセスしない。

GeometryReadServicesのscope図形検索・Instance bundle・Block投影・定義照会、SketchContextの所属／active、ConstraintFeedbackの拘束名、ApplicationSettingsの翻訳／現在言語を共有した。個別引数はundefinedだけ補完し、同じ関数のreceiverをbindし直さず、設定言語は表示時の最新値を読む。dimensionPresentationScopeは明示readerのままとし、Workspace／editingScopeBindingへ置き換えない。新file・state・context・可視性編集は追加していない。

app.jsは2,957→2,953行（4行減）、対象構築の引数38→32、引数内の異なるroot binding参照36→30、root未使用bindingは0。構文588ファイル・全単体1,788件・関連単体26件が成功（exit 0）。追加2件は9種類の可視性行のmarkup・元Objectと対象kind・無変更、最新hidden／lockと設定言語、生成時の無照会、raw readerの引数／receiver、明示objectVisible／翻訳／言語の優先と例外伝播を確認する。旧d7ff210のappと現在module群を使う実ブラウザ比較でも初期／Sidebar／複数選択／Block／寸法／非表示／lockの7状態で、展開TreeとProperties HTML・model・historyが一致した（savedAtだけ除外）。診断は一時directoryのcad-tree-owners-equivalence.cjs／.log。関連E2E286件が全成功（4.7分、exit 0）。unified-ui／phase0-characterization／sketch-tree-visibility／sketch-tree-delete／sketch-permissions／sketch-edit／sketch-move／sketch-projection／blocks／derived-patterns／derived-selection-copy／hatching／view-visibility／adversarial-authoring-performanceを実行した。9種類のTree可視性・削除、他Sketchの選択／lock・移動、Block編集中scopeと投影・派生、既存画面比較、履歴／保存再読込を確認した。性能全12件を含み、pan158ms（175ms未満）・空白矩形216ms（250ms未満）。基準は変更していない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-tree-owners-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留、現行コードの全E2Eは未実行。c3a213cの全E2E584成功と、直前のdrag支援単位の関連181成功は過去の基準として保持する。開始時週枠使用28%／残量72%で停止条件未到達。次はTree ControllerとContext menuの結線・固定解除操作の既存ownerを確認する。View生成時のlistener登録、後段Controller／menuの遅延接続、選択とhover・guardを維持し、大きなcallback集合を別fileへ移すだけの案は採用しない。mode・他の通常構築・test支援の整理も残り、200〜500行の目標は未完了。

### 最新のdrag実行テスト支援組立て単位

基準はdevelop f6caae7。Propertiesに残るBlock操作は既存commandの直接接続であり、さらに単なるwrapperへ包む分離は見送った。Geometry／Point dragの実行テスト入口は同じGeometryDragFeatureのbuild／prepare／preview／finishとSolverを重複して接続していたため、既存GeometryDragTestDriver.createExecutionSupportへ組立てを集約した。同じfeatureとSolver、現在scope・正規化・誤差計算・時計・拘束観測の九つを明示して受け、Geometry→Pointの順に生成する。featureの同じ関数を渡し、誤差計算は元のSolver receiverで呼ぶ。生成時のscope／Solver／drag／時計読取りはない。

guidedPointDragForTest／guidedPointDragPathForTest／geometryDragPathForTestの三つの名前と登録順を同じownerが公開し、appはtest query内で登録する。旧二factoryは維持し、製品のsession・Solver・正規化／測定・履歴・計測処理を変更せず、通常起動からtestingへ依存させない。rootで不要になったprepare／preview／finishの三つのaliasを除去した。新file・state・汎用contextはない。

app.jsは2,964→2,957行（7行減）、対象構築2→1、引数合計23→9、引数内の異なるroot binding参照11→7。root未使用bindingは0。構文588ファイル・全単体1,786件・関連単体8件が成功（exit 0）。追加1件は旧組立てとの三経路の全結果と呼出し順、対象Object／sessionの共有、現在scope切替、対象／sessionなし、preview例外で後続finalを実行しないことを確認する。旧f6caae7のappと現在module群の実ブラウザ比較でもAPI全204名の順序と三経路の結果・model・historyが一致した（保存時刻savedAtと実測elapsedMsだけ除外）。診断は一時directoryのcad-drag-execution-equivalence.cjs／.log。関連E2E181件が全成功（18.4分、exit 0）。変更した三つの公開drag入口を使う既存六file（adversarial-drag-fixture／constraint-drag-regressions／blocks／drag-smoothness／geometry-drag-smoothness／unified-ui）と性能file全12件を実行した。拘束drag回帰fileは12.4分、航空機は7.4分・1,872preview、Offset10,296／Fillet3,744／連成線5,304previewはいずれも失敗0。航空機の最大previewは275.2ms。性能fileのpan137ms（175ms未満）／空白矩形217ms（250ms未満）と区別し、航空機の全previewが250ms未満とは扱わない。基準の変更や成功までの再実行はしていない。runner終了と専用server停止を確認済み。ログは一時directoryのcad-drag-execution-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。

mainは5ee5f3fで保留し、現行コードの全E2Eは未実行、c3a213cの全E2E584成功は過去の基準として保持する。開始時週枠使用26%／残量74%で停止条件未到達。mode・通常機能の構築・残るtest支援の整理と200〜500行の全体目標は未完了。小関数の移動やtest専用部の削減だけで到達できるとは見積もらない。

次はSketch TreeのObjects／View／Controllerの生成と既存owner共有を確認する。appにはcategory→可視性対象kindの分類、Context menuの組立て、Point固定解除の操作も残る。Block表示用dimensionPresentationScopeと編集用editingScopeBinding.currentの違い、View生成時のlistener登録、後段Controller／Context menuへの遅延参照、hover／選択／構造guardを維持する。多数のcallbackを新contextへまとめるだけの案は採用せず、各照会・操作ownerへ寄せられる境界から整理する。この候補は未実装で、開始前に現行コード／仕様／テストを確認する。

### 最新のProperties表示owner共有／Geometry ID変換単位

基準はdevelop cb17f56。PropertiesDisplay.createWithControllerでParameterNamespaceの式入力／寸法式、ConstraintFeedbackの拘束名／badge、ApplicationSettingsの翻訳／localize、BlockPlacementCommandの回転lock／Sketch指定を共有した。従来の個別引数を優先しundefinedだけ同じ関数で補完する。receiverをbindし直さず、式評価・配置state・設定更新の所有は元のownerに残す。選択→編集／AppearanceUI→表示の生成段階、各scope／operation readerとstart時機を維持する。

Properties以外の保存・Tree等にも使われるObject→ID／key変換は表示層へ移さず、既存GeometryObjectsへ集約した。同じGeometryRefと型判定、投影Hatchのslash→@正規化、無効ID=null／key=空文字、例外の伝播を維持する。appの同名入口は同じ純粋関数のaliasになり、初回参照より前に確立する。新file・state・汎用contextはない。不要なconstraintStatusBadgeのroot aliasを削除した。

app.jsは2,973→2,964行（9行減）。対象表示構築の引数49→45、引数内の異なるroot binding参照46→43。Geometry ID／keyは二つの実装をrootから既存のdomain ownerへ移したもので、表示callbackを単に一つのObjectへ包んだ変更とは区別する。

構文588ファイル・全単体1,785件・関連単体16件が成功（exit 0）。追加2件で、共通Geometry ID／型付きkey・投影Hatchの元ID不変・無効対象と例外、共有owner／従来指定の寸法markup・localize・配置lock／Sketch操作とhint／drawの同等性を確認した。旧cb17f56のappと現在のmodule群を使う実ブラウザ比較で、初期／複数選択／bulk編集／Document既定値／Palette使用色と確定後のHTML・model・historyが一致した（savedAtだけ比較対象外）。診断は一時directoryのcad-properties-owner-equivalence.cjs／.log。

関連E2E306件が全成功（5.2分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／sketch-permissions／sketch-projection／unified-annotations／leader-appearance／multiple-dimensions／hatching／parameter-dialog-controller／spline／derived-selection-copy／selection-zoom-shadow／adversarial-authoring-performanceを実行した。Propertiesの式・外観・配置操作、Block／投影・派生・Hatch／Splineの参照、権限・選択／Tree、履歴・保存再読込と既存画面比較を確認した。性能全12件を含み、pan144ms（175ms未満）、空白矩形199ms（250ms未満）。基準を変更せず、runner終了と専用server停止を確認した。ログは一時directoryのcad-properties-owner-{focused,check,unit,related}.log。root未使用bindingは0。この単位をCommit／Pushしdevelopへ統合する。

次はPropertiesに残るBlock操作／寸法確定actionと既存commandの所有境界を調べ、同じownerの限定APIとして接続できるか確認する。callback一覧を移すだけのfactoryや単なる行詰めは行わない。mode・他の通常構築群・test支援も未完了であり、200〜500行の目標を維持する。mainは5ee5f3fで保留、現行コードの全E2Eは未実行、c3a213cの全E2E584成功は過去の基準として保持する。開始時週枠使用26%／残量74%で停止条件には未到達。

### 最新のInstance参照元編集開始単位

appのstartInstanceSourceEditの判定と開始調整を、既存InstanceSourceCommand.startForInstanceへ集約した。placementがfalsyなら従来startへ委譲し、同一Objectのmodel所属とactive Sketch確認・従来sessionを維持する。placementがtruthyなら、所属Sketchと現在activeの比較→構造編集guard→既存GeometryInstanceCommand.startEdit(instance,"sources")という順に元Objectを渡す。未登録の配置draftに新たなmodel所属条件を加えず、guard拒否前の取消／Selection解除／session変更や履歴を追加しない。戻り値・receiver・例外と部分状態も保持する。従来startとfinish等は独立APIとして残す。

InstanceSourceCommandの生成へ、先に生成済みのgeometryInstanceCommandとguardSketchEditの二つの限定依存を追加した。PropertiesControllerへは新しい開始操作だけを渡し、appの条件分岐とstartProjectionSourceEdit aliasを撤去した。従来source候補はInstanceSourceCommand、配置draftはGeometryInstanceCommandが所有し、mode／model／Selection等の新stateはない。生成時のqueryや順序変更はない。app.jsは2,978→2,973行（5行減）、root未使用bindingは0。仕様書と実装mapを更新した。

構文588ファイル・全単体1,783件・関連単体13件が成功（exit 0）。追加2件は従来startの所属確認・session・取消、現在activeとguardの短絡／拒否時のmodel・mode無変更、元Instanceと未登録draftの同一参照、配置actorのreceiver・sources引数・戻り値、例外伝播を確認する。旧7532202の実app関数と新入口を、placement有無×active Sketch×guard結果×model所属×通常／guard例外／start例外の48ケースで比較し、呼出し順・session・結果と例外・providerの部分状態が一致した。診断は一時directoryのcad-instance-source-start-equivalence.cjs／.log。

関連E2E266件が全成功（4.5分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／sketch-permissions／sketch-projection／derived-patterns／command-panel／derived-selection-copy／hatching／adversarial-authoring-performanceを実行した。Propertiesからの参照元指定、配置有無の編集・取消と確定、Mirror／Pattern・投影・派生鎖、Root／Sketch権限、既存画面比較・履歴・保存再読込を確認した。性能file全12件を含み、pan139ms（175ms未満）、空白矩形217ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-instance-source-start-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、現在コードの全E2Eは未実行、全体目標は未完了。c3a213cでの全E2E584成功は過去の基準として保持する。開始時の週枠使用24%・残量76%で停止条件未到達。

次はPropertiesDisplay.createWithControllerの表示情報と残るactionについて元のownerを確認する。ParameterNamespaceの式表示・ConstraintFeedbackのラベル／badge・BlockPlacementCommandの設定操作など、既存ownerを固定fieldとして使ってroot callbackを減らせるか検討する。constraintGeometryIdはGeometryRef／GeometryObjectsからの純粋な変換であり、rootに残る理由と配置を確認する。操作開始の条件／guardをUIの単なるaliasへ戻さず、各commandの責務とPropertiesの三段階構築・各scopeを維持する。mode／他の通常構築群／test支援も未完了で、200〜500行の目標は維持する。


### 最新のProperties編集／AppearanceUI組立て単位

PropertiesDisplay.createEditingへPropertyEditingFeature→AppearanceUIの生成と共有APIの接続を集約した。Checkpoint・ParameterStabilization・SketchContext・readServices・ApplicationSettings等の既存ownerと限定callback、計23個の依存から各子へ必要な入口を渡す。Checkpointの元のcaptureValues／restoreValuesを使い、Parameter安定化とLeader外観は元のreceiver・引数で呼ぶ。可視性の照会は同じPropertySelectionへ委譲し、query／編集・復元・commit・Palette stateは既存ownerに残す。

編集のcurrentScopeと、使用色を読むappearanceScopeを明示して別々に渡す。Document既定値は固定Document ownerの最新fieldを使い、同じAppearanceEditing／Controls／PaletteをPropertiesとDocument設定で共有する。編集command群→Controls→Paletteという生成順とappearanceUI.startの時機・Document設定→Palette bind順は維持する。appの早期Annotation callback等が読むappearanceEditing aliasはhelper直後に確立し、内部UI構築では生成済みeditingの同じAPIを直接使う。生成時にDOM／scope／query／通知callbackやstartを呼ばないことを単体と実起動で確認した。新file・汎用context・stateはない。不要になったrootのLeader外観委譲と二つのAPI aliasを除去した。

対象構築は2呼出し→1、canonical引数38→23、引数内の異なるroot binding参照30→22。app.jsは2,984→2,978行（6行減）、root未使用bindingは0。前の共通reader単位の前（aa596a9）と同じ条件でPropertiesの全構築を比較すると、4呼出し・119引数・90 root参照から、3呼出し・78引数・60 root参照になった。これは個別引数の広いconfig移動ではなく、既存のquery／編集ownerと生成段階を使った結線整理である。仕様書と実装mapを更新した。

構文588ファイル・全単体1,781件・関連単体16件が成功（exit 0）。追加1件は実編集／UI部品を使い、生成時の無照会・無bind、求解失敗時のCheckpoint復元と履歴なし、成功時の確定、ParameterStabilizationのreceiver、編集scopeとPalette scopeの分離、同じPaletteの登録順と色確定、Documentの置換済み既定値／現在viewportの表示scaleを確認する。既存の独立factoryの検証も維持した。旧b5aff45との実ブラウザ比較で初期Properties／複数選択／bulk編集／Document既定値／Palette使用色と確定後のHTML・model・historyが一致した（savedAtだけを比較対象外）。診断は一時directoryのcad-properties-editing-equivalence.cjs／.log。

関連E2E293件が全成功（5.0分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／sketch-permissions／sketch-projection／unified-annotations／leader-appearance／multiple-dimensions／hatching／parameter-dialog-controller／spline／adversarial-authoring-performanceを実行した。単独／複数Properties、PaletteとDocument既定値・継承外観、Spline編集、寸法／注記・Block／Instance・Hatch、lock／権限、式とParameter、既存画面比較・履歴・保存再読込を確認した。性能file全12件を含み、pan142ms（175ms未満）、空白矩形215ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-properties-editing-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、現在コードの全E2Eは未実行、全体目標は未完了。c3a213cでの全E2E584成功は過去の基準として保持する。開始時の週枠使用23%・残量77%で停止条件未到達。

次はPropertiesDisplay.createWithControllerに残るconstraint表示情報・Parameter式・編集action等の元ownerを確認し、読取りと操作を分けて同じ既存ownerを共有できるか検討する。今回の選択→編集／AppearanceUI→表示という三段階を維持し、各scope／operationとPaletteの共有・startを混同しない。単なるraw callback集合の包装やapp context化を避け、Propertiesの構築境界をさらに狭める。modeの所有・他の通常構築群・test支援も未完了であり、200〜500行の目標は維持する。


### 最新のProperties共通reader構築単位

通常機能のProperties選択queryと表示へ、同じ既存GeometryReadServices／SketchContextを共有した。PropertiesDisplay.createSelectionはCanvasSelection・getOperation・Document・readServices・SketchContext・Hatch外観の六つから、既存PropertySelection.createへ必要な個別依存を渡す。queryの対象優先順位・混在値・参照・可視性／lock等の実装はediting層のPropertySelectionに残し、application層が型・正規化・read ownerとの結線だけを所有する。外観は元のreceiverと引数を維持するadapterを使い、静的namespaceの型／正規化／寸法種別queryも元の値を使う。

GeometryReadServicesの生成結果を名前付きで保持し、直後に従来の各ownerへdestructureする。新規生成・state／cacheのcopyや初期化位置の変更はない。PropertiesDisplay.createWithControllerにもreadServices／SketchContextの任意指定を追加し、従来の個別指定を優先、undefinedのfieldだけを補う。両getOperationの形と読取時機、AppearanceUIのeditingScopeBinding.currentと他のWorkspace current reader、編集action・Controller／PaletteとDOMの生成順は変えない。新file・汎用app contextはなく、rootの不要なnormalizeAnnotationStyle／resolveGeometryAppearance aliasを除去した。

対象二構築のcanonical引数合計81→55、引数内の異なるroot binding参照71→47。app.jsは2,990→2,984行（6行減）。行数差よりも、共有ownerと結線の所有・24個の個別root依存削減を評価する。root未使用bindingは0。仕様書と実装mapを更新した。

構文588ファイル・全単体1,780件・関連単体20件が成功（exit 0）。追加2件は共有reader／従来構成の実markup・混在値・所属表示とモデル無変更、現在operation・lockと編集routeの同等性、生成時の無照会、Geometry／Annotation／Dimension外観のreceiver・引数・例外境界を確認する。fixtureのDOM模擬は既存Viewの所属表示を扱えるよう補完した。旧aa596a9との実ブラウザ比較では、初期／同種複数／異種複数／固定対象／Geometry／BlockのProperties HTMLと保存値が一致した（savedAtだけを比較対象外）。診断は一時directoryのcad-properties-scene-equivalence.cjs／.log。

関連E2E287件が全成功（5.0分、exit 0）。unified-ui／phase0-characterization／blocks／free-instance／sketch-permissions／sketch-projection／unified-annotations／leader-appearance／multiple-dimensions／hatching／parameter-dialog-controller／adversarial-authoring-performanceを実行した。単独／複数Properties、既定値と継承外観、Geometry・寸法・注記・Block／Instance・Hatch、lock／権限、式とParameter、既存画面比較・履歴・保存再読込を確認した。性能file全12件を含み、pan141ms（175ms未満）、空白矩形217ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-properties-scene-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、現在コードの全E2Eは未実行、全体目標は未完了。c3a213cの全E2E584成功は過去の基準として保持する。開始時の週枠使用21%・残量79%で停止条件未到達。

次はPropertiesの編集側／AppearanceUIと表示Controllerに残る接続を、既存のcommand・query ownerで整理する。今回共有したreadServices／SketchContextを起点にし、constraint表示情報・Parameter式・編集action等の元ownerを確認する。広い引数をそのまま一つのconfigへ移さず、役割ごとのread／edit能力を明示して、Propertiesの生成・接続をまとまった境界へ近づける。各getOperation／scope・遅延callback・startの違いは維持する。modeの所有・他の通常機能の構築・test支援も未完了で、200〜500行の目標を縮小しない。


### 最新のClipboardテスト支援組立て単位

既存ClipboardTestDriver.createSupportへ観測→Geometry fixture→Block fixtureの生成と三つの公開API名の接続を集約した。ClipboardSession・CanvasSelection・現在scope・履歴、既存GeometryCreation／SketchContextと型namespace等24個の限定依存を受ける。両fixtureのreadStateは同じ観測関数を参照し、session／Selection／モデル／履歴・採番の新たなcopyを持たない。コピー／貼付け本体、commit／rollbackとID発行の時機は既存command／fixtureに残す。従来の個別factoryも維持する。

元factoryは関数宣言と不変APIの生成だけで、同じ位置・生成順で組み立てる。生成時に全callbackとviewport／Selection／ClipboardSessionの読取りを拒否する一時VM診断で無照会を確認し、childの順と両readStateが公開clipboardStateForTestと同じ関数であることも確認した。rootの不要になったPointVerticalConstraint／EqualRadiusConstraint aliasを除去した。対象factory呼出し3→1、引数内の異なるroot binding参照35→21。app.jsは3,004→2,990行（14行減）。新file・汎用context・stateはない。仕様書と実装mapを更新した。

構文588ファイル・全単体1,778件・関連単体29件が成功（exit 0）。関連単体はClipboard command／session／transfer／graph／paste checkpoint。今回は既存fixtureの組立てだけを扱い、同じ実装名を固定するtestは追加していない。型alias削除後のapp個別syntaxも確認した。旧079c1d9と実ブラウザで比較し、公開API全204名の順序、初期Clipboard観測、Geometry／Block fixtureの結果と再観測、Selection・履歴・保存値、BlockからGeometryへの再初期化が一致した（savedAtだけを比較対象外）。診断は一時directoryのcad-clipboard-support-equivalence.cjs／.log。

関連E2E274件が全成功（4.6分、exit 0）。unified-ui／phase0-characterization／derived-selection-copy／blocks／free-instance／sketch-permissions／sketch-projection／unified-annotations／hatching／spline／adversarial-authoring-performanceを実行した。通常Geometry・Block／派生／投影・Hatch／Splineと拘束のコピー／貼付け、Sketch権限、履歴と保存再読込、既存画面比較を確認した。性能file全12件を含み、pan149ms（175ms未満）、空白矩形216ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-clipboard-support-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、現在コードの全E2Eは未実行、全体目標は未完了。c3a213cでの全E2E584成功はその時点の基準として保持する。開始時の週枠使用20%・残量80%で停止条件未到達。

次は通常機能のProperties／Appearanceの構築・接続へ戻る。appにはPropertySelection、PropertyEditingFeature、AppearanceUI、PropertiesDisplay.createWithControllerの連続した構築が残る。まず既存SketchContext／GeometryReadServices／外観／Selection等のowner APIを使い、rootの個別callbackを減らせるか確認する。広い引数Objectをそのまま別fileへ包まない。PropertySelection用と表示用のgetOperationは異なるfieldを返し、AppearanceUIのeditingScopeBinding.current readerと他のWorkspace current readerも同一視しない。各ownerの副作用・生成順・遅延callbackを確認してから機能単位の組立てへ進む。test支援の残り、modeの所有とbind／startも未完了であり、200〜500行の目標は維持する。


### 最新のCanvas表示テスト支援組立て単位

CanvasTestDriver.createDisplaySupportへ表示・座標・hit／snap・fit fixtureの11 factoryの生成と既存12個のテストAPI名の接続を集約した。既存viewportとGeometryCreationを共有し、readUnits・現在scope・fit／bounds・hit・snap等の19個の限定依存から各子へ必要な入口だけを渡す。focus／clientPositionは同じ元関数を他driverと公開APIへ共有する。作図sessionを読むAuthoringObservationと表示切替のViewObservationはこの表示支援に混ぜず、従来どおり別に生成する。新file・state・cache・app contextはない。

元の個別factoryは関数宣言とObject.freeze APIの返却のみで、生成時にmodel／DOM／Canvas／viewportを読まないことを確認した。test guard内の最初のfit支援の位置で同じ11支援をまとめて生成し、fixtureやquery・resize／drawは実行しない。Viewportの五つの関数とGeometry生成の二つの関数は元の非bind値を共有する。不要になったrootのcurrentCanvasCenterWorld／formatZoom／screenBoxForBounds aliasも除去した。app内の対象factory呼出し11→1、引数内の異なるroot binding参照29→23。app.jsは3,026→3,004行（22行減）。仕様書と実装mapを更新した。

構文588ファイル・全単体1,778件・関連単体8件が成功（exit 0）。追加2件は実CanvasViewportと共有geometryを使い、生成時の無照会、focus／clientPositionの関数同一性、現在scope差替え・unitsのcopyとviewport更新、描画失敗時の部分state、fit既定値とall／middle／fixed-point fixtureの元の呼出し順を確認する。root alias削除後もappの個別syntaxを確認済み。

旧361d890のappと現在appを同じmodule群で実ブラウザ比較し、テストAPI全204名の集合、初期保存値、zoom／focus／world-client／Geometry位置、all fit／middle fit／固定点の結果と各fixtureの保存値が一致した（savedAtだけを比較対象外とした）。通常起動でテストAPIがないことと両起動の例外なしも確認した。診断は一時directoryのcad-canvas-display-support-equivalence.cjs／.log。公開名・引数・戻り値は維持し、publicAPIは表示familyとして接続する。関連E2E225件が全成功（3.8分、exit 0）。unified-ui／phase0-characterization／free-instance／hatching／sketch-projection／png-export／reference-images／view-visibility／selection-zoom-shadow／annotation-display-size／multiple-dimensions／adversarial-authoring-performanceを実行した。表示倍率・全体／中button fit・座標／実hit・選択表示・画像／注記・投影とInstance・Hatch・権限・履歴・保存再読込を確認した。性能file全12件を含み、pan142ms（175ms未満）、空白矩形216ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-canvas-display-support-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。前単位c3a213cの全E2E584成功を現在コードの全体成功とは扱わない。mainは5ee5f3fのまま保留し、全体目標は未完了。開始時の週枠使用20%・残量80%で停止条件未到達。

次はtest hooksの残るfamilyの構築と公開境界を確認する。表示支援と同様に、既存owner・現在scope・読取りと操作を共有できる実際のまとまりを選び、104 bindingを渡す単一contextや、細かい委譲factoryの乱立にしない。modeの所有・通常機能の構築群・bind／start段階も未完了のままであり、test支援の整理だけで200〜500行の目標を達成したとは扱わない。


### 最新のCanvas command終了判定単位

command panelの空白判定を、同じpress／参照／Hatch照会を持つ既存CanvasHitInteraction.createInteractionへ集約した。blankCanvasGesture・instanceSourceCommand・hatchCommandの三つの既存ownerを追加指定すると、press／hoverとともにisBlankCommandPanelPointを返す。press snapshot→blankAnnotationHitによるblank判定→投影参照除外→Hatch face除外の順と短絡、元参照、owner receiver、現在mode／source／includeConstructionと例外を維持する。pressやscene queryを再生成せず、新しいhover／model／gesture stateを持たない。追加owner未指定時の従来APIはpress／hoverのまま。

作図tool modeの分類は既存DrawOperationLifecycle.isToolModeへ集約した。内部modeやdraftを持たない純粋なqueryで、進行中の下書き有無を読むactiveとは異なる。appのhoisted wrapperは生成前の早期callbackからも使われるため、Lifecycleインスタンスへ依存させず、現在modeをstatic queryへ渡す。元のapp関数を実行した25種類の値で分類が一致し、未知値の文字列変換も行わない。Canvasの空白判定bindingは生成2,349行目、参照2,380行目で、前方参照なし。rootの未使用bindingは0。app.jsは3,037→3,026行（11行減）。新file／script・汎用app context・state containerはない。仕様と実装mapを更新した。

構文588ファイル・全単体1,776件・関連単体29件が成功（exit 0）。追加4件は生成時の無照会、実press snapshotと注記のblank除外、元のsource点参照・現在投影typeとquery短絡、Hatchの現在optionとreceiver、例外時のhover無変更、初期化前のtool分類とdraft有無の区別を確認する。関連E2E230件が全成功（4.0分、exit 0）。unified-ui／phase0-characterization／command-panel／sketch-projection／free-instance／hatching／spline／circular-authoring／png-export／adversarial-authoring-performance／unified-annotationsを実行した。panelの空白double click取消と通常配置／source指定の継続、Hatch／修復・作図／Splineの終了、PNG出力の取消・retry、権限・履歴・保存再読込を確認した。性能file全12件を含み、pan141ms（175ms未満）、空白矩形203ms（250ms未満）だった。全runner終了と専用server停止を確認した。ログは一時directoryのcad-command-canvas-{focused,check,unit,related}.log。この単位をCommit／Pushしdevelopへ統合する。前単位c3a213cの全E2E584成功を、今回コードの全E2E成功へ読み替えない。mainは5ee5f3fのまま保留し、全体目標は未完了。開始時の週枠使用19%・残量81%で停止条件未到達。

次は構築・接続の中心を扱う。test API公開Objectは現時点で142 property（うちspread12）、参照するbinding104、inline method5だった。単一の104引数のcontextへ移す案は採らず、既存test driverのfamilyごとに共通ownerと構築を集められるか確認する。Canvas／viewportの支援群など、既存owner・生成順・query／操作の契約を持つまとまった単位を選ぶ。rootのmodeそのものの所有とbind／start段階も引き続き未完了であり、小さなquery移管だけで200〜500行へ届いたとは扱わない。


### 最新の旧root接続整理単位

既存ownerへ移管済みで参照のなくなったローカルalias・委譲関数を整理した。ASTのroot binding参照から65個の未使用分割代入と4個の委譲関数を確認し、委譲の撤去後に不要になるannotationColorも除去した。計70 bindingを除去し、rootの未使用bindingは0。Selection・Sketch／Block／Instance・Parameter・Solver照会・snap／rollback・寸法描画・注記／画像・保存読込の機能APIとowner生成は維持する。共有ownerから直接使う経路とtest hooksの公開は残す。新しい責務分離として水増しせず、これまでの移管で残った接続の整理として扱う。

変更前244db06の実ブラウザ起動へ読取り監査を挿入し、31箇所で削除対象65プロパティが全て存在するdata descriptorであり、getterではないことを確認した。追加のannotationColorはAnnotationDisplayのObject.freeze({color,renderer,layer})を確認した。削除した分割代入の右辺は既存owner参照だけで、factory呼出しの削除はない。4委譲は未参照の関数宣言で、呼出しも生成時処理もない。変更前ASTからこの70 bindingだけを除いた結果と変更後ASTが一致した（位置・comment・raw表記metadataを除外）。実ブラウザ起動後も例外がなく、test APIの全204 keyが変更前と同じ順序で一致した。診断は一時directoryのcad-retired-root-{audit,post-audit,ast}.cjsとaudit／post-audit.json。app.jsは3,055→3,037行（18行減）。仕様書と実装mapには現在のroot接続方針を追記した。

構文588ファイル・全単体1,772件・全E2E584件が成功（全runner exit 0、全E2E24.3分）。機能を変えず未参照接続だけを除去したため、実装名を固定する新testは追加しない。性能file全12件を含み、pan142ms（基準175ms未満）、空白矩形233ms（250ms未満）だった。長時間の拘束drag回帰も全成功し、fillet3,744・Offset10,296・航空機円弧1,872 previewを確認した。航空機caseは7.4分、拘束drag file全体は12.5分。省略・filter・timeout／期待値／閾値変更や成功までの再実行はない。全runner終了と専用server停止を確認した。ログは一時directoryのcad-retired-root-{check,unit,e2e}.log。最新全E2E未確認という状態は解消したが、過去の性能ばらつきが根本解消したと断定しない。mainは5ee5f3fのまま保留の合意を維持し、この単位をCommit／Pushしてdevelopへ統合する。全体目標は未完了。終了時の週枠使用19%・残量81%で、50%未満の停止条件には達していない。

次は既存ownerによる構築・接続・起動の境界へ戻る。入力終了判断では、appのisBlankCommandPanelPointがpress snapshot→blank gesture→投影参照除外→Hatch face除外を実装している。既存CanvasHitInteraction.createInteractionは同じpressとscene queryを生成済みで、createSceneはreadMode／hatchesも保持しているため、この既存ownerに判定を集められるか確認する。isDrawToolModeの分類も既存DrawOperationLifecycleの現在mode queryと照合する。いずれも未実装候補であり、例外／短絡・live state・投影／Hatchの配置と空白double click取消を変えない。今回の未使用alias整理だけで数百行の目標へ届いたとは扱わず、残るfactory群・test公開・mode更新のまとまった境界も引き続き検討する。単純な関数移動や汎用contextへの包装、細かいwrapperの追加を避ける。


### 最新のConstraint入力組立て単位

既存ConstraintCommandInput.createFeatureへ寸法継続と通常拘束入力の共通owner接続を集約した。六つの限定依存からdimensionを先に作り、既存DimensionDragFeatureの生成後にcreateInputで通常入力を作る。CanvasCommandInputs内のAnnotation→Constraint→Instance→Point→Drawing→Selectionという生成順を維持する。共有するのは既存session／commandとdragのbegin／selectedLineGroupであり、新たな可変context・state・cache・model・fileはない。Placement／Constraint commandのreceiver、pending.readとdrag関数の非bind呼出し、現在stateの読取り、入力優先順・例外伝播を維持し、従来の個別callback構築も残す。

appの不要になったretarget委譲関数を除去し、DimensionDragFeatureの生成結果を名前で保持した。CanvasCommandInputsへのcanonical構築引数55→52、引数内root参照54→51。app.jsは3,055→3,055行（0行差）。行数を削るための整形は行わず、共有ownerと二段階構築の境界を明示した。ASTで新bindingの生成2,236／2,240行目に対し参照が2,243／2,248／2,358行目以降であり、新たな未使用bindingがないことを確認した。正式仕様と実装mapを更新した。

構文588ファイル・全単体1,772件・関連単体23件が成功（exit 0）。追加3件は二段階生成時の無照会、共通sessionのlive state、retarget優先と値入力、拘束operandと元参照、group選択維持と非group解除、drag関数の非bind、例外伝播、数値入力中のclick消費、実子factoryの生成順とlegacy callback未使用を確認する。

関連E2E183件が全成功（3.4分、exit 0）。unified-ui／phase0-characterization／multiple-dimensions／slot-dimension／dimension-prefix／sketch-permissions／command-panel／unified-annotations／adversarial-authoring-performanceを実行し、性能file全12件、寸法／拘束入力・group drag・式／prefix・read-only・Root／Sketch権限、既存画面比較・履歴・保存再読込を確認した。pan158ms（175ms未満）、空白矩形218ms（250ms未満）だった。過去の線選択157／158msやpan超過の失敗を今回の成功で置き換えず、全性能問題の解消や最新全E2E成功とは扱わない。全runner終了と専用server終了を回収済み。ログは一時directoryのcad-constraint-feature-{focused,check,unit,related}.log。mainは5ee5f3fのまま保留、最新全E2Eは未実行、全体目標は未完了。週枠使用15%・残量85%を確認した。この単位をCommit／Pushしdevelopへ統合する。

次はCanvasの入力構築に残る共有Selection／drag／command ownerと、app全体の構築・起動段階を再確認する。小さなalias置換だけを反復せず、既存owner単位の組立てと操作開始／終了の境界を選ぶ。未使用bindingも実際の参照と公開境界を確認し、不要なroot接続を残さない。main反映には未解決の性能問題と最新全E2Eの確認が残る。


### 最新の寸法入力継続単位

appのDimensionDrag用continueCommandClickとisDimensionConstraintCommandActiveを既存ConstraintCommandInput.createDimensionContinuationへ集約した。六つの限定依存（CanvasHover／canvasPoint／pending session／constraint target session／DimensionPlacementCommand／ConstraintTargetCommand）からisActiveとcontinueClickだけを返す。有効判定はtarget→pendingの短絡を維持し、継続clickはhover解除→座標変換→pending読取り→retargetまたはoperand入力の順を維持する。hitsのundefinedだけを呼出し分岐で新しい空Objectへし、nullは保持する。command ownerのreceiver・戻り値undefined・例外と部分状態も維持する。新たなmode／pending／履歴／modelは持たない。

DimensionDragFeatureには同じ専用commandInput APIを共有し、CanvasCommandInputsには必要なisActive一関数を渡す。従来のFeatureの個別callback指定も維持する。新APIはPlacement／Constraint commandの後・DimensionDragの前（app 2,237行目）で生成し、全参照2,244／2,358行目に前方参照がないことをASTで確認した。新たな未使用bindingなし。app.jsは3,063→3,055行（8行減）、今回再開時3,652行から597行減。新file・script・cacheはなく、正式仕様と実装mapを更新した。

構文588・全単体1,769・関連単体20件が成功（exit 0）。追加4件は生成時の無読取り、predicate短絡とlive state、retarget優先・defaults／null・owner receiver、各例外の境界とhover部分状態、既存drag sessionの継続条件と履歴・参照を検証する。変更前appの実際のarrow／predicate／委譲関数を取り出した一時診断で、pending6種×target3種×hits3種×retarget5種と例外6種の276ケースが新APIと一致した。診断scriptは一時directoryのcad-dimension-continuation-equivalence.cjs。

関連E2E183件は182成功・1失敗（4.1分、exit 1）。unified-ui／phase0-characterization／multiple-dimensions／slot-dimension／dimension-prefix／sketch-permissions／command-panel／unified-annotations／adversarial-authoring-performanceを実行した。失敗はselection/line-pointerdown-up 158ms（150ms未満が基準）。変更前08ec689でも同じ線選択157msの失敗を確認しており、pan調査記録に保持する。寸法入力・drag／line group・角度・read-only寸法・式／prefix・優先入力、Root／Sketch権限、既存画面比較・履歴・保存再読込の関連ケースは成功したが、全検証成功とは扱わない。期待値や性能閾値を変えず、成功するまでの反復も行わない。全runner終了と専用server終了を回収済み。ログは一時directoryのcad-dimension-continuation-{focused,check,unit,related}.log。既存性能問題を明記してこの単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、最新全E2Eは未実行、全体目標は未完了。

次はDimension／Constraint入力の構築で使うDimensionDragFeature・DimensionPlacementCommand・ConstraintTargetCommandの既存APIを確認する。今回取り除いたrootの状態判定／分岐を別のcallback束で再導入せず、各ownerのquery／操作を使って入力familyの構築境界をさらに狭める。個別aliasの移動や巨大contextへの包装だけを目的としない。

### 最新のInstance入力照会共有単位

CanvasCommandInputsへ既存sceneHitQueriesを共有し、operandsの三つの投影／参照関数を元の値でInstanceCommandInputへ渡す。Hatchは構築時のregions ownerを保持し、呼出し時に同じreceiverへx／y／activeOnly:falseを渡す。共有API未指定時は従来の個別query指定を維持する。生成時のquery／model読取り、scopeやGeometryのcopy、query／command生成し直し、新state／cache／file／scriptはない。

operand側は実使用を確認し、親子factory間で受け渡すだけだったmakeConstraintOperand依存を除去した。必要なoperandElement一関数を明示したままにし、operandValues全体を包む案は採用しない。appの未使用Hatch委譲関数と投影二関数aliasも除去した。app.jsは3,064→3,063行（1行減）、今回再開時3,652行から589行減。canonical構築引数59→55、引数内のroot binding参照58→54、新たな未使用bindingなしをASTで確認した。正式仕様と実装mapを更新した。

構文588・全単体1,765・関連単体25件が成功（exit 0）。追加2件は生成時の無照会、derived→Block優先、参照／Source mode切替、元item参照とlive query値、Hatchのowner・options・座標、例外の同一性と無変更、legacy query未使用を確認する。既存の個別query指定の単体も維持している。関連E2E203件も全成功（3.2分、exit 0）。unified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／hatching／command-panel／adversarial-authoring-performanceを実行し、性能file全12件を含む。panは121msで元の175ms未満の基準内、空白矩形は201msで250ms未満だった。権限・投影／Instanceのsource／参照指定、Hatchのsourceとhit・保存再読込、優先入力と既存画面比較も確認した。以前の性能失敗を消したり、全性能問題の解消や全E2E成功へ読み替えたりしない。全runner終了と専用server終了を回収済み。ログは一時directoryのcad-instance-input-queries-{focused,check,unit,related}.log。mainは5ee5f3fのまま保留、最新全E2Eは未実行、全体目標は未完了。

次はCanvas入力familyの残る構築契約を見直す。個別aliasだけを小さく移し続けず、Dimension／Constraint入力など既存ownerの複数APIを共有できる箇所と、controller／bindingの生成段階を確認し、意味のある機能組立てへ収束させる。55入口をそのまま別の巨大contextへ包まない。

### 最新の基本作図入力API共有単位

CanvasCommandInputsが既存BasicDrawingTools.inputのline／rectangle／slot／circle／arc／threePointArcをbasicDrawingInputとして受け、DrawingCommandInputへ元の関数値を渡す。appに保持していた六つの関数aliasを除去し、同じownerのAPIを一度共有する。共有API未指定時は従来の個別callback portを使い、既存呼出しも維持する。lineのpoint・Shift、他の基本作図のpoint引数、receiverを付けない呼出し、Root拒否・入力消費・例外伝播を維持する。snap／Selection／commandの生成し直しや新たなstate・cache・file・scriptはない。

app.jsは3,066→3,064行（2行減）、今回再開時3,652行から588行減。ASTで構築引数64→59、引数内のroot binding参照63→58、新たな未使用bindingなしを確認した。59はcanonical APIを使うappの引数数であり、互換用の個別portを含むfactory全体の受付数ではない。BasicDrawingToolsの生成位置とCanvasCommandInputsの後段生成位置は維持し、遅延scope／snap読取りを元ownerへ残す。正式仕様と実装mapを更新した。

構文588・全単体1,763・専用単体18件が成功（exit 0）。追加2件は共有API優先、全6modeの元引数／receiver・構築時の無呼出し、子routerの関数保持、Root拒否・未対象mode、互換の個別指定、例外同一性と無変更を確認した。変更前後のfactoryを共通portで構築する一時診断で、DrawingCommandInputへ渡す15項目の値と六つの子factoryの生成順が一致した。

関連E2E200件は199成功・1失敗（4.1分、exit 1）。unified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／command-panel／slot-dimension／file-safety／adversarial-authoring-performanceを実行した。失敗は既存のview/middle-button-pan 188ms（175ms未満が基準）。基本作図、優先入力、Root・Sketch権限、投影／Instance、既存画面比較、履歴・保存再読込の関連ケースは成功したが、全検証成功とは扱わない。性能caseの過去の失敗・変更前比較はpan調査記録と以前の単位に保持する。今回の変更は構築時の関数共有だけで、pan／描画・UI更新の実装と操作時の呼出しは追加していない。性能問題を隠す閾値変更や成功するまでの反復は行わない。全runner終了と専用server終了を回収済み。ログは一時directoryのcad-primitive-input-{focused,check,unit,related}.log。

既存性能問題を明記してこの単位をCommit／Pushしdevelopへ統合する。mainは5ee5f3fのまま保留、最新全E2Eは未実行、全体目標は未完了。

次は同じCanvasCommandInputsでscene query／operand ownerの再利用を検討する。既存sceneHitQueriesのprojection／reference／Hatch照会とconstraintOperandValuesの変換APIを、役割のあるownerとして共有できるか確認する。呼出し時のscope・options・receiverを維持し、単なる汎用app context化や未使用wrapper追加を行わない。

### 最新のpan CPU／描画順照会調査単位（製品変更なし）

pan frameのCPU samplingでSketchの外観正規化とensureの反復を確認し、GeometryPresentation.createSketchStyle.drawOrderBySketchのsort comparatorを調べた。同じObjectのactive照会を一回の呼出し内で共有するMap案を試したが、性能改善を示せず不採用とした。製品にMapや照会契約の変更を追加していない。

08ec689との交互固定3回の診断で、106点×5sortのactive照会は各回1,050→530、sort／Canvas描画は5、通常preview4、Geometry reader21のままだった。Canvas PNG、authoring state、serialized model（savedAtのみ除外）は一致。しかしwallに改善は確認できず、candidateの関連E2E238件は237成功・1失敗（空白矩形252ms、基準250ms未満）。固定3回の既存性能caseは変更前2成功・1失敗（線選択157ms、空白矩形は成功時249ms）、候補3失敗（空白矩形251ms／pan182ms／空白矩形283ms）だった。cacheを追加する複雑さに見合う効果を示せないため撤回した。[調査記録](pan-latency-investigation.md)に全結果と退避先を保持し、成功結果だけを採用しない。

候補の構文588・単体1,763・関連単体40件は成功したが、採用していない。Map実装・追加単体・正式仕様／実装mapを08ec689へ戻し、app／src／tests／spec／index／tools／package／Playwright設定の差分なしを確認した。app.jsは3,066→3,066行（0行差）、確定変更は文書3fileのみ。現在の製品は前単位で構文588・単体1,761・関連E2E233成功を確認したcodeと同じ。今回の文書修正で製品テストの再実行は行わない。

次はCanvasCommandInputsで既存BasicDrawingTools.inputの共有を検討し、rootに列挙する同じownerのcallback依存を狭める。生成順・receiver・既存routerの呼出し契約・互換APIを先に確認し、汎用app contextへ包まない。mainは5ee5f3fのまま保留し、最新全E2Eは未実行、全体目標は未完了。

### 最新のTree hover描画責務とpan調査単位

pan計測中にTreeを離れる経路で、SelectionHighlightの即時描画→Tree pointerOutの描画→空になったleaveの描画が重複していた。[調査記録](pan-latency-investigation.md)に3版比較と呼出しstack・計測方法を記録した。SelectionHighlightは状態所有と既定の即時描画を維持し、redraw:falseとclearの変更有無を使ってTreeControllerが同じイベントの更新後に一度描画する。no-op leaveは描画しない。object exit／leaveの解除範囲、別の寸法hoverの保護、通常frame描画・scope・選択・Document・保存形式を維持する。

app.jsは3,066→3,066行（0行差）。実装は既存SelectionHighlight／SketchTreeController内だけで、rootや新たな可変contextに処理を増やさない。正式仕様と実装mapを更新した。追加単体4件を含む全単体1,761件・構文588ファイル・専用12件が成功（exit 0）。関連E2E233件も全成功（4.7分、exit 0）。unified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／unified-annotations／hatching／reference-images／multiple-dimensions／adversarial-authoring-performanceを実行し、性能file全12件を含む。panは165msで元の175ms未満の基準内。Tree連携・ロック／非表示・既存画面比較・注記／寸法／Hatch／画像・Instance／投影・保存再読込を確認した。全runner終了と専用serverの終了を回収済み。ログはcad-pan-fix-{focused,check,unit,related}.log。

修正後3回ともCanvas描画は7→5、通常preview／drawは4、Geometry reader呼出しは21のまま。操作全体wallには146.5／222.8／161.5msのばらつきがあり、重複描画の是正を全性能問題の解消とは扱わない。別の終了後比較ではmain／分離前／修正後のCanvas PNGとauthoring state、serialized model（savedAtのみ除外）が完全一致した。mainは5ee5f3fのまま保留、最新全E2Eは未実行、全体目標は未完了。

### 最新のscene query共有単位

sceneHitQueries.createInteractionで構築済みのGeometry／region／dimension／instance／operand queryからpress／hoverを接続する。appの接続に列挙するroot binding参照は25→4（canvasHover、sameArcEndpoint、hitBlockRotationHandle、hitAnnotationTarget）となり、sceneHitQueries自体の依存は別に保持する。新たな大contextを渡すのではなく、既に構築したqueryを同じowner内で共有する。後段の接続位置、既存createのreader直接指定API、注記interactionとpress／hoverの優先順、receiver・遅延読取り・例外伝播を維持する。scope policy／query／hoverの生成し直し、新state／cache／fileはない。不要になったhitGeometryInstance／hitDerivedGeometryForDragのroot委譲二関数を除去した。app.jsは3,072→3,066行（6行減）、今回再開時3,652行から586行減。

正式仕様と実装mapを更新した。構文588ファイル・全単体1,757件・専用単体10件が成功（exit 0）。新単体2件は後段生成の無読取り、同じGeometry参照・scope／可視性変更をpress／hover両方へ反映すること、注記anchor／frame優先・投影除外、外部handle／target callbackの更新、例外時のhover維持を確認した。ASTで引数内のroot参照25→4と新たな未使用bindingなしを確認した。scene owner自体を含めた全依存が4個という意味ではない。

関連E2E233件は232成功・1失敗（4.7分、exit 1）。unified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／unified-annotations／hatching／reference-images／multiple-dimensions／adversarial-authoring-performanceを実行した。失敗は同じ性能caseのview/middle-button-pan 178ms（175ms未満が基準）で、選択・削除・Undo／Redoからpanまで進んだ。既存の変更前比較でもpan超過の履歴があり、直前のscene構築単位の現在版でも199／185msが記録されている。ただし今回の不合格を過去の成功で置き換えず、性能同等や原因解決とは扱わない。期待値・閾値・fixtureは変更していない。全runner終了を回収し、専用serverを終了した。ログは一時directoryのcad-shared-scene-{focused,check,unit,related}.log。

週枠残量93%で開始し停止条件には未到達。mainは5ee5f3fのまま保留し、全体目標は未完了。最新全E2Eは未実行。この共有単位は既存性能問題を明記してCommit／Pushしdevelopへ統合する。次は新しい分離を追加する前に、現在コードのpan処理・描画／UI／hit照会の時間と呼出しを計測し、変更前の同じ経路と比較する。成功するまでの再実行や基準緩和で完了とせず、必要な修正があれば既存仕様内で行う。最終main反映前に最新全体検証を行う。

### 最新のscene hit構築単位

監査案に従い、既存CanvasHitInteraction.createSceneへscope policyとregion／dimension／instance／基本Geometry／operand queryの構築を集約した。早期policyと後段createQueriesの二段階を維持し、25個の限定依存から各子へ必要なAPIを接続する。既存SketchContextを名前付きで保持して共有し、GeometryReadModel／PointUsage／外観／寸法／Hatch／Block ownerを再生成しない。判定処理・cache・選択規則は既存GeometryHitQuery／OperandHitQueryへ残す。Workspace currentと寸法scopeの違い、owner receiver、可変長引数・既定options・後段callback・呼出し時のscale／mode／scope取得と例外伝播を維持した。新file・script・state・保存形式変更はない。

app.jsは3,088→3,072行（16行減）、今回再開時3,652行から580行減。新しいowner参照の宣言前利用はなく、依存25個をASTで確認した。未使用になったreferenceSourceSketchIds／dimensionTextDrawingMetrics／dimensionTextWidthとoperandFromReferenceTargetのroot aliasを除去し、新たな未使用bindingがないことを確認した。正式仕様はspec/architecture/モジュール構成.mdと実装mapを更新した。

構文588ファイル・単体1,755件が成功（exit 0）。追加単体4件は生成時遅延、mode／pending／command・権限／可視性／scale・scope差替え、別の寸法scopeとreceiver、inactive options／注記引数、Block／derived operandと元Object参照・例外伝播を確認する。既存query単体と合わせた35件も成功。関連E2E233件は232成功・1失敗（4.8分、exit 1）。unified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／unified-annotations／hatching／reference-images／multiple-dimensions／adversarial-authoring-performanceを実行し、線選択154msが150ms未満の基準を超えた。性能fileは11成功・1失敗であり、全成功とは扱わない。後続の未使用alias除去後にapp構文・全単体1,755件・ASTを再検証した。

変更前e3dece3をGit archiveで一時directoryへ展開し、同じ性能test／fixtureで変更前と現在版を交互に固定3回ずつ実行した。変更前は2成功・1失敗（線選択145／133／151ms）。現在版は1成功・2失敗（pan 199／185／173ms、前2回が175ms未満を超過）。変更前にも今回の線選択超過が再現し、panも既存の失敗履歴がある。ただし小標本から性能同等や原因解決とは判断せず、今回だけが原因とも断定しない。成功するまでの再実行や基準変更は行っていない。初回の比較filterは先頭anchorにより対象0件だったため、filterを修正して実際の6件を測定した。比較終了と全runnerのexitを回収し、専用serverを終了した。ログは一時directoryのcad-scene-{check,unit,focused,related,final-unit}.logとcad-scene-compare-v2-{baseline,current}-{1,2,3}.log。製品test／閾値／fixtureを緩めていない。

mainは5ee5f3fのまま保留し、全体目標は未完了。最新全E2Eは未実行。線選択の変更前再現と既存pan超過を明記して、この責務分離単位をCommit／Pushしdevelopへ統合する。次はscene query ownerをpress／hover側へ共有し、rootの重複したreader接続を狭められるか検討する。既存createの利用契約と優先順・hoisted wrapperを保ち、単に大量の依存をObjectで包むだけにしない。最終main反映前には最新コードで全体検証し、性能問題が残れば原因調査を続ける。

### 最新の構築境界再監査（文書のみ）

develop 46dd77dを基準に構築依存を再集計し、[監査記録](bootstrap-boundary-audit.md)へ比較・次の境界案を記録した。現在はapp.js 3,088行、非空白2,595行、構築1,354行、hooks478行、一文call248行。root構築216文、複文callback33個、root let8個。旧63c886c集計は監査記録に比較基準として保持する。今回のapp.jsは3,088→3,088行（0行差）。hooks／一文callを全て除いても1,869非空白行が残るため、小関数の移動だけでは数百行へ届かない。

次の実装候補は既存CanvasHitInteractionへのscene照会組立ての追加。scope policyを早期、region／dimension／instance／基本hit／operand hitを後段に生成する二段階を維持する。6構築30物理行・62root参照をそのまま大引数factoryにせず、既存canonical ownerと限定callbackを使う25依存案を検討した。これは未実装。Workspace scopeと寸法scopeの違い、receiver・毎回の状態読取り・後段callback・同一ownerと生成順を維持する。TreeとPropertiesは各76／90参照と広く、先に契約整理が必要なため後回しとした。

今回は集計再現・合計・factory bodyのAST・製品source差分なし・Markdown参照を検証する。製品テストは再実行せず、直前の構文588／単体1,751／関連E2E187成功と最新全E2E未実行を区別する。正式仕様・実装の変更はない。週枠残量95%で継続可能。mainは5ee5f3fのまま保留し、最終反映前に最新全体検証を行う。全体目標は未完了。

### 最新のoperand Sketch関係照会単位

operandRelationForSketchを既存SketchContextへ集約し、表示用sketchRelationToActiveも同じ判定を利用する。operandの未指定ID／該当なしはnull、表示用のfalsy ID補完とinactiveへの変換は分けて維持した。新しい依存port・state・cache・file・scriptはない。appの既存destructure 158行目で取得し、利用494／1,481行目に前方参照がないことをBabelで確認した。hoisted wrapper・新たな未使用root bindingなし。app.jsは3,094→3,088行（6行減）、今回再開時3,652行から564行減。

最終コードで構文588ファイル・単体1,751件・関連E2E187件（3.3分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／sketch-permissions／sketch-projection／free-instance／command-panel／adversarial-authoring-performanceで、file URL起動、通常／参照拘束のoperand・Sketch権限／Root・投影とInstance、既存画面比較・履歴・保存再読込を確認した。パンは152msで元の175ms未満の基準内。追加単体2件は未指定／無関係／Rootとactive・ancestor・descendantの返値差、lock／visibilityと別の階層照会、生成時遅延、同IDのDocument／Block切替と階層差替え、scope例外の伝播を確認する。既存6件と合わせたSketchContext単体8件成功。初回新単体1件は派生fieldのvisibleへ直接代入したfixtureにより失敗し、既存正規化に従いappearance.visibleの設定とensure後のsnapshotへ修正した。製品の正規化・期待する関係値は変更していない。変更前のroot operand関数とSketchContextを別VMへ読み、4種類のscope×11種類のID×2入口の一時診断88ケースで返値・scope読取り回数・正規化後状態が完全一致した。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-operand-relation-{check,unit,related}.log。

基準はdevelop 955f82b（前実装3f6a736）。開始時週枠残量98%／検証後97%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は今回までに揃えたowner APIを基にroot構築依存を再監査する。残る小関数の移動だけで数百行へ届くとは見積もらず、現在のfactory群・canonical ownerの再利用・初期化段階・後段callbackを実物から集計し、よりまとまった機能組立てを選ぶ。旧63c886cの集計は同条件の比較基準として保持し、巨大app contextや既存状態の再生成で行数を減らさない。次の実装単位は分析結果から決め、全体目標を縮小しない。


### 最新の拘束所属付与／挿入単位

既存ConstraintCommitCommand.createInsertionへassignConstraintSketchId／pushModelConstraintの所属選択・metadata付与・同期済みscopeへの同一Object追加・現在Parameter namespaceでのparameter確保を集約した。六つの限定依存とassignSketch／pushの二APIで、求解・重複判定・復元・UI／履歴とParameter計算は元ownerへ残す。同期済みscopeとWorkspace namespaceの読取りを別依存のまま保持し、default引数とfallbackの評価時機・nullの受渡し・戻り値・例外時の部分更新を維持する。新file・state・cache・scriptはない。app 216行目で構築し、所属付与の最初の参照2,226行目／pushの721行目に前方参照がないことをBabelで確認した。hoisted wrapper・新たな未使用root bindingなし。app.jsは3,101→3,094行（7行減）、今回再開時3,652行から558行減。

最終コードで構文588ファイル・単体1,749件・関連E2E222件（3.8分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／parameter-dialog-controller／sketch-permissions／blocks／free-instance／command-panel／multiple-dimensions／adversarial-authoring-performanceで、file URL起動、通常／暗黙拘束・寸法parameterと所属、Sketch権限・Block／Instance、既存画面比較・履歴・保存再読込を確認した。パンは149msで元の175ms未満の基準内。追加単体4件は生成時遅延、drawable／first／active fallbackとdefault引数の再評価、null受渡し、同じObjectの所属付与→配列追加→現在の別namespace照会とparameter確保、scope／namespace差替え、guard／metadata setter／配列追加／namespace／parameter例外の部分状態、既存implicit commitとの接続と重複拒否を確認する。既存21件と合わせたcommand単体25件も成功。新file・script・保存形式変更はない。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-constraint-insertion-{check,unit,related}.log。

基準はdevelop 21f5f07（前実装336a861）。週枠残量は開始時／検証後とも98%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はoperandRelationForSketchの階層関係照会を、既存SketchContextへ集約できるか確認する。active→descendant→reference→nullの優先と現在scope／activeの読取りを維持する。既存sketchRelationToActiveはfalsy IDをactiveへ補完し、該当なしをinactiveとするため、単純なaliasへ置換しない。共通判定を同じownerへまとめつつ両入口の相違、正規化／照会時機・例外と既存CanEdit／参照元規則を維持できるか検証する。新file・state・callback容器は増やさない。


### 最新の固定拘束照会単位

既存ConstraintReferences.createFixedStateへ円弧端点固定・線固定の先頭検索と、点が固定線端点かの照会を集約した。既存の型importを共有し、同期済みcurrentScope／表示要素比較の二portから三つの読取りAPIだけを返す。enabled厳密false・型・比較とendpointの短絡順、Block投影の参照比較と点端点のObject同一性の違い、現在配列・返却Object・undefined／boolean・例外を維持する。SelectionHighlight生成後の359行目で構築し、最初の利用は円弧固定580／線固定1,799／point lock583行目であることをBabelで確認した。hoisted wrapperや新file・state・cache・scriptは増やしていない。app.jsは3,107→3,101行（6行減）、今回再開時3,652行から551行減。新たな未使用root bindingなし。

最終コードで構文588ファイル・単体1,745件・関連E2E193件（5.0分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／fixed-command／block-geometry-fixed／blocks／selection-zoom-shadow／geometry-drag-smoothness／adversarial-authoring-performanceで、file URL起動、Fix／Unfix・Block内部の固定、拘束付きPoint／Line／Circle／Arc／端点drag、選択表示、既存画面比較・履歴・保存再読込を確認した。パンは163msで元の175ms未満の基準内。新単体4件は実拘束型・SelectionHighlight／GeometryRef／GeometryObjectsを組み合わせ、生成時遅延、enabled厳密falseと型・先頭の元Object、現在配列／scope、再生成Block投影と通常同ID別Objectの区別、Arc比較→endpointの順序、point lockの生の参照同一性と短絡、scope／比較／不正constraint例外の伝播と無変更を確認する。既存14件と合わせた関連単体18件も成功。新file・script・保存形式変更はない。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-fixed-queries-{check,unit,related}.log。

基準はdevelop ce37d28（前実装0e59ee8）。開始時週枠残量99%／検証後98%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はassignConstraintSketchId／pushModelConstraintを既存ConstraintCommitCommandの早期insertion APIへ集約できるか確認する。drawable判定→最初のdrawable／active fallback→metadata付与→同期済みscopeのconstraints追加→現在Parameter namespaceでの寸法parameter確保の順を維持する。currentScopeはEditingScopeBinding、currentParameterNamespaceは既存Workspace readerの別依存であり、一括して同じscopeへ寄せない。初期値／default引数の評価・現在値の照会・無効constraintと例外時の部分更新、後段のcommit／求解／履歴の所有を維持する。必要な関数・scopeが揃う初期化地点と最初の利用を確認し、全app context・新state・不必要なwrapperを増やさない。


### 最新のInstance参照元の矩形入力単位

既存InstanceCommandInput.createRectangleSourcesへSketchProjection型のentry→itemと、通常の六Geometry一覧→readProjection／active・visible条件→現在modeに応じたcommandへの追加を集約した。九つの限定APIからaddだけを返し、Geometryの選別・command state／確定・通常Selection／gestureとUI通知は元ownerへ残す。生成時照会、新file・state・cache・scriptはない。元の短絡とquery後のmode再読取り、同じreader／provider構造・候補array／item参照・receiver・undefined戻り値・例外の短絡を維持する。app.jsは3,114→3,107行（7行減）、今回再開時3,652行から545行減。新たな未使用root bindingがないことをBabelで確認した。

最終コードで構文588ファイル・単体1,741件・関連E2E239件（4.0分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／free-instance／sketch-projection／sketch-projection-compatibility-driver／blocks／hatching／command-panel／adversarial-authoring-performanceで、file URL起動、参照元編集・投影entry／互換経路、Block／Instance、Hatch・command panel、既存画面比較・履歴・保存再読込を確認した。パンは164msで元の175ms未満の基準内。追加単体4件は実RectangleSelectionQuery／SplineGeometryと組み合わせ、生成時遅延、projection型のentry順・重複／item参照とquery後も同じcommand、通常の六reader／包含とcrossing／active・visible短絡と新しい一覧、provider再生成・同じ関数、query後のmode変更による追加先再選択、戻り値とreceiver・query／predicate／command例外の短絡を確認する。既存click APIの5件も維持し、関連単体23件成功。新file・script・保存形式変更はない。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-instance-rectangle-{check,unit,related}.log。

基準はdevelop 99daae2（前実装ada73d2）。開始時週枠残量59%。検証後はusage toolの週枠reset時刻とusedPercentの表示が更新され、used 1%／残量99%を確認したため継続する。mainは5ee5f3fを維持し、全体目標は未完了。次はfindArcEndpointFixedConstraint／findLineFixedConstraint／pointLockedByLineFixedの三つの読取りを、既に両拘束型を参照するConstraintReferencesへ集約できるか確認する。currentScopeはEditingScopeBindingの同期済みscopeを使い、enabled厳密false・型判定・表示要素比較とpoint端点のObject同一性、現在配列の先頭一致／undefined／booleanと例外を維持する。同じ比較関数はSelectionHighlight生成後に利用可能になるため初期化順を確認し、必要のないhoisted wrapperや新たな小file・cache・編集stateは増やさない。


### 最新の通常矩形選択の適用単位

既存CanvasSelectionInteraction.createRectangleSelectionへ追加選択のSketch整合guard→Instance内部選択解除→矩形query→Selection反映を集約した。四つの限定APIとselectだけで、図形選別は既存RectangleSelectionQuery、集合更新はCanvasSelection、gesture／UI通知は既存SelectionRectangleに残す。生成時照会や新state・cache・scriptはない。元の短絡・照会回数、query前の解除、同じObject／rect・options・receiver・undefined戻り値・例外時の部分状態を維持する。selectByRectの唯一の参照は宣言後のSelectionRectangleへの接続であることをBabelで確認し、不要なhoisted wrapperを追加せずselectを直接接続した。app.jsは3,118→3,114行（4行減）、今回再開時3,652行から538行減。

最終コードで構文588ファイル・単体1,737件・関連E2E214件（3.7分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／sketch-permissions／free-instance／blocks／selection-zoom-shadow／command-panel／adversarial-authoring-performanceで、file URL起動、Sketchをまたぐ追加選択・lock／inspection、Block／Instance、通常選択・矩形・寸法と選択表示、既存画面比較・履歴・保存再読込を確認した。パンは150msで元の175ms未満の基準内。新単体4件は実CanvasSelectionと組み合わせ、生成時遅延、Sketch不一致時の無変更と空選択の短絡、全11カテゴリの置換・同じObject／metadata解除、追加時のObject同一性と同IDの別Object、現在query／rect／crossing・繰返しguard読取り、guard／解除／query／適用例外の部分状態と同じerrorの伝播を確認する。関連単体60件も成功。新file・script・保存形式の変更はない。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-rectangle-selection-{check,unit,related}.log。

基準はdevelop 84ac3c9（前実装e9ae445）。週枠残量は開始時／検証後とも59%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はSelectionRectangleへ渡すInstance参照元の矩形追加callbackを、既存InstanceCommandInputへ集約できるか確認する。SketchProjection型の参照元編集は投影entry→item、その他は同じGeometryReadModelの六一覧→既存readProjectionとactive／visible条件→現在modeに応じたcommandへ追加する。modeをquery前だけに固定せず、query後のcommand選択も従来時機で読み、provider Objectとpredicate・返却参照・例外／更新短絡を維持する。通常Selection・投影専用経路・gestureは混ぜず、全app contextや新stateを持ち込まない。


### 最新の編集scope／Solver同期の所有単位

EditingScopeBindingへ従来rootのmodel別名とSolver初期生成、context終了→move reset→Workspace切替→同期済みscope更新→Solver更新→Geometry read／projection無効化の手順を集約した。六つの明示依存とsolver／current／activateの三APIで、状態と更新の所有を揃えた。Workspace・Block session・Solverの計算／capture／restoreを移さず、cloneやscope stackは増やしていない。Block復帰のworkspace.restoreが同期処理より先に実行されるため、終了処理中のWorkspace currentと従来model／Solverの参照差をそのまま保つ。50読取りは同期済みcurrentへ接続し、DocumentApplicationの初期model捕捉、Clipboard targetのmodel property、Document固定参照とWorkspace直読は維持した。root letは9→8、app.jsは3,124→3,118行（6行減）、今回再開時3,652行から534行減。appのactivateEditingScopeは先行callback用hoisted委譲として残す。

最終コードで構文588ファイル・単体1,733件・関連E2E242件（4.0分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／blocks／block-geometry-fixed／free-instance／sketch-projection／file-safety／parameter-dialog-controller／png-export／adversarial-authoring-performanceで、file URL起動、Block入れ子編集・host復元・独立履歴、投影／Instance・拘束・Parameter、Document読込・保存再読込、PNGと既存画面比較を確認した。パンは164msで元の175ms未満の基準内。新単体4件は実Workspace／Solverで同じGeometry参照・単一Solverと生成時遅延、Workspace復元先と同期済みscopeが異なる途中状態、終了／prepare／Solver／read cache／projectionの例外と部分状態、遅延controllerのreceiverとconstructor例外を確認する。既存Workspace／Block feature単体10件も成功。初回AST置換の編集範囲重なりは構文検査で検出し、移管領域を置換対象から除外して再生成した。最終版は逆AST変換で元appを完全再現し、50読取りと切替protocolの移管以外に変更がないことを確認した。root letは9→8、新たな未使用bindingなし。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-scope-binding-{check,unit,related}.log。

基準はdevelop e8537c7（前実装4b94cc6）。開始時週枠残量60%／検証後59%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はappのselectByRectに残る追加選択のSketch整合guard、Instance内部選択解除、矩形query結果のSelection反映を、既存CanvasSelectionInteractionへ集約できるか確認する。RectangleSelectionQueryはGeometry選別、CanvasSelectionは集合更新、UI通知は既存終了処理へ残す。短絡・query前の解除・現在scope／参照・例外時の部分状態を維持し、新しいstateや選択ルールは追加しない。


### 最新のCanvas描画段階の組立て単位

既存CanvasDisplay.createRenderingへinteractive renderer→frame rendererの生成と、共通content（画像→Hatch preview→描画stack）／PNG出力（寸法→注記→点）の接続を集約した。Surfaceのtransform・stroke resetと18段階の対話描画、各rendererの描画内容とstate、PNG frame・read cacheは元ownerに残す。23個の明示portで同じGeometryDisplay・寸法／注記／作図／配置／Offsetを共有し、drawだけを返す。既存のcreate／createWorkspaceの初期生成順、後段PNG command／schedulerの遅延、各ownerのreceiver、現在frameの再照会と短絡・例外・既存のCanvas復元範囲を維持する。新file・state・scriptは追加しない。Babelで参照0になったSpline handle／Annotation描画のroot委譲二入口を確認して除き、他の先行callback／診断に必要な入口は残した。app.jsは3,132→3,124行（8行減）、今回再開時3,652行から528行減。

最終コードで構文586ファイル・単体1,729件・関連E2E177件（3.1分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／png-export／reference-images／drawing-order／canvas-zoom-input／selection-zoom-shadow／command-panel／hatching／adversarial-authoring-performanceで、file URL起動、共通描画と重なり順、画像・Hatch preview、倍率表示／選択強調、既存画面比較、PNG・履歴・保存再読込を確認した。パンは133msで元の175ms未満の基準内。追加単体4件は実Surface／Exportと組み合わせ、生成時遅延、共通contentと18段階の対話描画、各ownerのreceiver／現在method・後段overlay・viewport／DPR、PNG時の計測・対話描画の短絡と復帰、共通描画後のframe再照会、各段階の例外と後続短絡・既存の復元範囲を確認する。既存単体11件（CanvasDisplay 4件／CanvasSurface 7件）も維持した。Babelで新たな未使用root bindingがないことを確認済み。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-rendering-{check,unit,related}.log。

基準はdevelop 1c16328（前実装3da1bff）。開始時週枠残量61%／検証後60%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はrootのmodel別名とactivateEditingScopeの接続境界を分析する。現在はworkspace.activateの前にSketch contextをcloseしmoveをreset、返ったscopeをmodelとsolver.modelへ順に反映してGeometry read／projection cacheを無効化する。Workspaceは値とscopeの所有に限定し、UI／Solverを持ち込まない。後段controllerの遅延・Document固定参照と現在scope・例外時の部分状態を維持できる単位かを確認する。単なるgetter／setter容器や可変app contextへの移動は採用しない。


### 最新のGeometry描画群の組立て単位

GeometryDisplayへ描画policy・line display・renderer・Layerの四構築と、点一覧の整列／円弧端点の可視filter／Spline編集ハンドル状態の接続を集約した。既存PointUsage・command targets・Sketch style・CanvasSurface・GeometryReadModelを共有し、描画policy／Canvas命令／編集stateは元ownerに残す。24個の明示portから各子へ必要なものを接続し、10個の描画・照会APIを返す。全app contextや新stateを持ち込まない。Babelで参照0を確認したlineDisplaySegment／drawOrderBySketchのroot委譲とappearanceLineDashのroot aliasを除き、先行callback登録に必要なhoisted描画入口は維持した。app.jsは3,138→3,132行（6行減）、今回再開時3,652行から520行減。生成順、遅延照会、明示itemsと既定一覧の順序・options、同じObject／scope、viewport／DPR、exportとCanvas状態復元を維持する。

最終コードで構文586ファイル・単体1,725件・関連E2E210件（3.6分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／spline／blocks／selection-zoom-shadow／png-export／hatching／adversarial-authoring-performanceで、file URL起動、点・円弧・Spline編集、scope・投影・選択表示とzoom、既存画面比較、Hatch境界再描画、PNG・履歴・保存再読込を確認した。パンは150msで元の175ms未満の基準内。新単体4件は実Presentation／command targets／Sketch style／Renderer／Layer／CanvasSurfaceを組み合わせ、生成時遅延、既定一覧のinactive→active整列と明示itemsの順序／filter、Selection無変更、DPR／viewport／export、補助線延長、四種類の描画とSpline path、点の固定ラベル、現在scopeと同じIDの別Object、reader例外とSpline描画例外のCanvas復元を確認する。初回の新単体はVM由来arrayのprototypeを直接比較して1件失敗し、内容を確認するassertへ直した。製品の期待値・性能基準は変更していない。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-geometry-display-{check,unit,related}.log。

基準はdevelop c3c05e4（前実装cc7c11b）。週枠残量は開始時／検証後とも61%。mainは5ee5f3fを維持し、全体目標は未完了。次はCanvasSurface.createInteractiveRendererとcreateFrameRendererの接続、通常content／export／interactiveの描画順を分析する。GeometryDisplay・Annotation／Dimension等の既存APIを使い、Bitmap／Canvas resetはSurfaceへ残し、後段PNG command・scheduler・viewportの遅延と起動時機を維持できる機能組立てか確認する。二つのfactoryの全引数を広いcontextへ移すだけの案は採用しない。


### 最新の描画policy owner依存整理単位

GeometryPresentationへ既存commandTargetPresentation／sketchPresentationを共有し、六つの個別policy関数を二つのowner APIへ整理した。個別関数だけの既存呼出しも維持し、Hatch／他UI／test supportで使う四つのroot委譲入口は残す。参照0をBabelのbindingで確認したisReferenceHoverElement／isPendingReferenceTargetの未使用委譲二入口は除いた。後段sidebar／drag callbackや判定の実装・優先順位は変更しない。対象factoryのroot binding参照は27→23（PointUsage整理前33から計10減）。新file・state・script・保存形式変更はない。app.jsは3,142→3,138行（4行減）。

最終コードで構文584ファイル・単体1,721件・関連E2E176件（3.1分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／hatching／command-panel／sketch-permissions／png-export／adversarial-authoring-performanceで、file URL起動、operand／reference／選択強調、Sketch status／errorと関係色、Hatch・権限、既存画面比較、PNG・履歴・保存再読込を確認した。パンは157msで元の175ms未満の基準内。新単体4件は実CommandTargets／SketchStyleを共有し、生成時遅延と旧portよりowner優先、panel短絡とSelection無変更、現在status／solve error／relation、pendingとinactive reference hover・Arc endpoint options、旧portと新owner APIのpaint／width一致を検証する。既存22件も維持した。初回関連176件成功後、Babelで参照0を確認したroot委譲二入口を除去し、上記の構文・単体・関連全件を最終コードで再実行した。Hatch／test supportに必要な四委譲は維持した。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-geometry-policies-{focused,check,unit,related}.log、cleanup前ログはcad-geometry-policies-before-cleanup.log。

基準はdevelop 33a95a5（前実装c51f79e）。開始時の週枠残量63%／検証後62%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は依存を整理したGeometryPresentationとline display／GeometryRenderer／geometry Layerの生成結線を、同じPointUsage・command targets・Sketch styleとCanvasSurface／GeometryReadServicesの限定APIを使ってまとめられるか確認する。presentationの状態・renderer・Layerを重複生成せず、Point分類・style・queryとCanvas描画を元のownerに残す。既存readers・export frame・draw順・DPR・shadow／stroke・後段drag／Spline／sidebarの遅延を維持する。全appの可変contextを渡す／67個の参照をそのまま並べる構成を作らず、公開ownerと必要なqueryを限定した機能組立てへ進める。

### 最新の描画PointUsage依存整理単位

GeometryPresentationの七つの点分類依存を、同じPointUsage ownerのAPIへ整理した。appは既存生成結果を保持し、分類queryを個別列挙せず共有する。runtimeのdrag／center／sidebar／固定線queryは分けて遅延接続し、従来のpointQueriesだけの呼出しも維持する。対象factoryのroot binding参照は33→27。新file・state・script・保存形式変更はない。app.jsは3,142→3,142行（0行差）。owner保持の宣言が一行増え、個別点queryの列挙が一行減った。行数ではなく依存と所有の整理を行った。

構文584ファイル・単体1,717件・関連E2E182件（2.6分）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／spline／blocks／selection-zoom-shadow／png-exportで、file URL起動、点・Spline編集点・投影点、scope切替、選択とzoom、既存画面比較、PNG出力・履歴・保存再読込を確認した。新単体4件は実PointUsageとGeometryPresentationを組み合わせ、生成時遅延と同じIDの別Object、現在scope／拘束／Spline編集点／投影一覧、例外伝播とモデル・Selection無変更、runtime drag／center／sidebar queryの分離、新旧APIの選択・hover・status・fixed・export結果一致を検証する。既存の描画policy単体18件も維持した。既存Babel parserによる同factoryのroot binding参照数は33→27で、PointUsageの再生成やmodel cacheはない。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-geometry-point-usage-{focused,check,unit,related}.log。

基準はdevelop a134db9（前実装3c5d58b）。開始時の週枠残量64%／検証後63%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は同じGeometryPresentationに個別で渡すcommand targetの三照会とSketch styleの三照会を、既存commandTargetPresentation／sketchPresentationの限定APIとして共有できるか確認する。rootのhoisted入口はHatch／他UI・早期生成で使われるものを残す。PointUsageと同様に従来portの互換性、predicateの短絡と同じSelection／scope／status、後段ownerへの遅延参照を維持する。sidebar／drag等の後段ownerを早期にObjectへ置換せず、広い描画factoryをそのまま包む前に契約を減らす。

### 最新の特殊寸法編集支援単位

特殊寸法submit／Properties適用と編集対象選択を既存DimensionValueCommand.createEditingSupportへ集約した。一般commandへ返す三つのcallbackと11依存を明示し、非対象null／拒否false／成功、型・propertyの短絡順、式評価scope、例外、履歴・選択／drag解除の順を維持する。一般createのpending／入力表示／UI更新は変更しない。新file・state・script・保存形式変更はない。app.jsは3,162→3,142行（20行減）、今回の再開から3,652→3,142行（510行減）。

構文584ファイル・単体1,713件・関連E2E227件（3.5分）が成功（全runner exit 0）。関連はunified-ui／derived-patterns／annotation-anchors／unified-annotations／parameter-dialog-controller／blocksで、file URL起動、角度間隔の値／式、注記の距離・anchor拘束、Parameter依存・Document／Block scope、Undo／Redo・保存再読込を確認した。新単体5件は実InstanceAngleIntervalConstraint型と一般commandとの結線を用い、生成時遅延・選択同一性とdrag reset、特殊submitの優先／null・拒否・成功、現在の評価入口とAnnotationのnull constraint／property短絡、submitの例外伝播とPropertiesのhint化、履歴とpending／入力終了の順を検証する。interval submitの既存の二回の式正規化も保持し、拒否時はpendingを残す。既存一般commandの単体11件は維持した。support生成は関連する三ownerの生成後で、後段dimensionDragだけを遅延callbackで接続する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-special-dimension-editing-{focused,check,unit,related}.log。

基準はdevelop 2028fb4（監査4dcaa45、実装618b17d）。開始時の週枠残量65%／検証後64%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は描画の広い構築契約を減らすため、既存PointUsageを再利用できるownerとして保持し、GeometryPresentationに渡す点分類queryと、command targets／Sketch styleの既存APIとの関係を分析する。現在の個別queryと同じ判定／scope／参照を保ち、後段drag・Spline・sidebar hoverは操作時に読む。PointUsageを複製せず、全app contextを渡さず、既存呼出しとテストの互換性を維持する。67依存の描画factoryをそのまま包む案は採用せず、ownerの限定APIで依存を減らしてから生成群をまとめる。

### 最新の構築依存再監査単位

develop 63c886c（app blob 881fd70a4785a78445236016d0c6b64d705a118a）を基準に構築依存を再監査した。旧f37edc6の集計を同条件で再現し、root構築232→214文／1,564→1,376非空白行、test hooks488→478行、call一文261→264行、複文callback47→38個を確認した。stateはroot let9個、mode代入20箇所（通常19＋test1）、pointer代入4箇所。test hooks／一文callを仮に全て外しても非空白1,923行が残る。今回のapp.jsは3,162→3,162行（0行差）で、実装・UI・保存形式・正式仕様は変更していない。

監査の分類合計・Git blob・state更新元・初期化順を現物照合した。Geometry描画六構築は24物理行でもroot参照67種類を持つため、これを平坦な67依存の新factoryへ包む案は採用しない。既存のPointUsage／command targets／Sketch style／GeometryReadServices等のAPIを使う契約削減を先に検討する。後段constの静的参照121回は全てcallback内だが、constructorが即呼出ししない保証とは区別する。CanvasDisplayの二段階生成、DimensionDisplay.createTraversal、BlockEditingFeature.createCommands、DOM登録／startの既存順を維持する。詳しい数値・比較条件・採用基準は[再監査](bootstrap-boundary-audit.md)を参照する。

基準コードは前単位で構文584ファイル・単体1,708件・関連E2E189件が成功済み。この文書のみの監査で再実行した結果ではなく、全E2Eの代用にしない。開始時の週枠残量66%／監査後65%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はDimensionValueCommand.createのsubmitSpecialDistance／commitSpecialPropertyと対象選択callbackを分析する。Instance角度間隔、Annotation寸法、Annotation anchor距離の分岐・式評価・hint／履歴を既存の寸法値編集ownerへ集められるか確認する。非対象null／拒否false／成功、propertyによる短絡、現在scopeとAnnotationのnull constraint評価、履歴回数、submitとProperties編集で異なる例外境界、一般command側のpending／入力／UI更新の順を維持する。単なるcallback file・汎用context・モードsetter容器を作らず、状態所有と契約を整理してから上位の描画／入力／編集構築をまとめる。

### 最新のCanvas hit組立て単位

CanvasHitInteractionへpress query／hoverの共通hit入口の結線と注記interaction hit判定を集約した。Geometry／scene readerを共有しながら各子の依存は限定し、press読取りと既存CanvasHover更新を区別した。active SketchとGeometry／寸法／投影／注記の優先順位・参照・短絡・例外は既存ownerに維持する。classic scriptと構文・単体・E2E読込一覧を同期し、新state・cache・保存形式変更はない。app.jsは3,170→3,162行（8行減）、今回の再開から3,652→3,162行（490行減）。

構文584ファイル・単体1,708件・関連E2E189件（2.9分）が成功（全runner exit 0）。関連はunified-ui／annotation-anchors／command-panel／sketch-permissions／phase0-characterizationで、file URL起動、注記anchor／frame／本文と重なるGeometryの入力、Block投影、権限と所属、panel取消、既存画面比較、Undo／Redo・保存再読込を確認した。新単体4件は実PressQuery／PointerHoverと同じCanvasHoverを用い、生成時の遅延、active Sketch変更とpress／double clickの参照・照会順とhover無変更、注記部位／anchor-only／投影の優先条件、現在の寸法・endpoint・projection operand、query例外時の伝播とhover無変更を検証する。各queryの既存実装は変更せず、script／syntax／unit／E2E読込一覧を同期した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-hit-interaction-{focused,check,unit,related}.log。

基準はdevelop 01f4851（前実装e03f311）。開始時の週枠残量67%／検証後66%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は現在のcomposition rootの構築依存と残るcallback／stateを再監査する。旧f37edc6の集計を上書きせず、最新revisionのfactory群・外へ返すAPIと利用先・mode／pointerの更新入口・後段接続・bind／startを現物から整理する。小さな結線抽出だけを続けて200〜500行へ届くとは扱わず、UI／入力／描画／編集の機能境界と初期化段階を使って、次のまとまった生成責務を選ぶ。巨大context／service locatorや別の巨大bootstrapへ移す方針は取らない。64入口のCanvasCommandInputsを含む広い契約も再検討対象とし、責務と依存の削減を行数より優先する。

### 最新のCanvas command入力組立て単位

CanvasCommandInputsへ五つのCanvas入力adapterとDrawing専用PointCommandの生成結線を集約した。同じreader／Selection／command・queryを明示し、focus解除／pointer captureを共有する。入力優先順位はPointerInteractionControllerに残し、各adapterの実装・command確定／取消／rollback・現在のsnap条件は変更しない。classic scriptと構文・単体・E2E読込一覧を同期した。新たな操作stateや保存形式変更はない。app.jsは3,200→3,170行（30行減）、今回の再開から3,652→3,170行（482行減）。

構文582ファイル・単体1,704件・関連E2E150件（2.2分）が成功（全runner exit 0）。関連はunified-ui／command-panel／derived-patterns／sketch-permissions／unified-annotationsで、file URL起動、通常作図・寸法／拘束・Selection、派生配置と参照、注記・panel focusとblank double click、lock／Sketch所属、Undo／Redo・保存再読込を確認した。新単体4件は実五adapterとPointCommandを用い、生成時のDOM／scene遅延、Root拒否と点rollback／snap／同一Selection、注記とInstanceのfocus／source矩形／capture順、現在sourcesとviewportのorigin snap許可・通常snap、寸法group dragとpending／Selectionの共有を検証する。新module／testの構文・単体一覧とscript／E2E読込順を同期し、後段constの直接捕捉を増やしていない。appの最終整形後も個別syntaxを確認した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-command-inputs-{focused,check,unit,related}.log。

基準はdevelop 255db86（前実装508c916）。週枠残量67%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はCanvasPressQueryとPointerHoverの生成で重複するGeometry／scene hit入口と、appに残るAnnotation interaction hit判定を分析する。press／hoverの優先順位、通常hitとanchor-only hitの違い、Block投影の編集不可、現在Selection／active Sketchとの関係を維持し、共通の読取queryの組立て境界を作れるか確認する。入力commandの確定や新しいhover stateを読み取り側へ混ぜない。CanvasCommandInputsの64入口を汎用contextへ置き換えるのでなく、既存ownerを使う上位機能の公開APIを整理する。数百行という全体目標は未達である。

### 最新のCanvas command入力routing単位

共通command panel／PNG／通常pointerの入力振分けを既存CanvasInputBinding.createCommandRoutingへ統合した。九つの明示的な入口と後段panel／PNGの遅延readerで、press・move・finish・double clickの優先順位、座標、抑止・例外・参照を維持する。既存native event登録とschedule／flushは変更せず、新file・script・state・保存形式変更はない。app.jsは3,225→3,200行（25行減）、今回の再開から3,652→3,200行（452行減）。

構文580ファイル・単体1,700件・関連E2E165件（2.4分）が成功（全runner exit 0）。関連はunified-ui／command-panel／png-export／derived-patterns／hatching／unified-annotationsで、file URL起動、共通panelの空白double click取消と通常配置、PNG cropとpan、派生／Hatch／注記の入力、Undo／Redo・保存再読込を確認した。追加単体5件はpanelの左press優先・座標／prevent／suppression／例外、PNGと通常pointerへのfallback、inactive panelへのmove後の現在PNGとpan優先、finishと一回のdouble click抑止、実native bindingのflush／座標status／終了profileとの結線を検証する。生成時に後段readerを読まず、同じevent・world／screen・receiverを保持する。既存bindingの単体3件は変更しない。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-command-routing-{focused,check,unit,related}.log。

基準はdevelop e881647（前実装fd0efea）。開始時の週枠残量68%／検証後67%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は五つのCanvas command input（Instance／Annotation／Constraint／Drawing／Selection）の生成群を分析する。現在はappが共有mode／pending／Selection・command・hit queryとfocus／pointer captureを各dispatcherへ接続し、全五つをPointerInteractionController.press.inputsだけへ渡す。PointCommandの生成を含め、共有ownerを一つの機能として構築できるか確認する。個別のcommandの確定／取消・snap条件・panel focus解除は既存ownerと既存順に保つ。read portsと操作portsを明示し、各dispatcherへ不要な依存を渡す巨大contextにせず、初期化前constを直接捕捉しない。最終200〜500行という目標は未達であり、機能組立てと残るstate所有の整理を継続する。

### 最新のCanvas表示基盤組立て単位

CanvasDisplayへ座標・navigation・zoomと、surface・PNG renderer・workspace layoutの生成結線を集約した。create→既存TransientAuthoring→createWorkspaceの二段階で生成順を保ち、同じviewport／ctx／surfaceへの接続を明示する。六つの既存ownerのstateや処理は移さず、Zoomの生成時DOM接続・後段bind／start・flush／倍率変更／寸法入力同期・resizeとexport復元の順を維持する。classic scriptと構文・単体・E2E読込一覧を同期した。app.jsは3,247→3,225行（22行減）、今回の再開から3,652→3,225行（427行減）。

最終コードで構文580ファイル・単体1,695件・関連E2E149件（2.7分、性能file全12件を含む）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／png-export／selection-zoom-shadow／adversarial-authoring-performanceで、file URL起動・倍率入力と画面座標・resize／選択表示・既存画面比較・PNG出力／復元を確認した。パンは140msで元の175ms未満の基準内。新単体4件は実Viewport／Navigation／Zoom／Surface／Export／Layoutの二段階生成、倍率適用の拒否／flush例外、明示Observer開始と最新pending、同じCanvas／viewportのbitmap・export frame復元を検証する。初回E2Eは後段constであるsyncDimensionValueInputの直接参照による起動ReferenceErrorを検出し、中断した。従来の遅延callbackへ修正して全関連149件を再実行した結果が上記であり、初回から成功とは扱わない。最終構文一覧は新testも追加済み。初回ログはcad-canvas-display-related-initialization-failure.log、最終ログは一時ディレクトリのcad-canvas-display-{focused,check,unit,related}.log。専用serverはrunner終了後にPID／command lineを照合して終了した。この単位で全E2Eは未実行。最終main反映前に最新コードで全体検証する。

基準はdevelop 581d65b（前実装aa6342c）。開始時の週枠残量69%／検証後68%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は残る構築依存と初期化順を再監査し、Canvasの入力command群／pointer controllerの組立てと、表示側へ返している公開ownerの利用範囲を確認する。互いに参照する全stateを一つのcontextへ詰めず、入力のrouting・command確定・Selection・描画の担当を区別する。生成時に参照するconstと操作時に読むcallback、bind／start、既存ownerの同一性を保持する。小さなcallback抽出だけで数百行へ到達するとは扱わず、機能単位の公開APIを整理する。

### 最新のCanvas press選択準備単位

Canvas pressのselectInactive／prepareSelectionを、同じSelectionとidentity選択を扱う既存CanvasSelectionInteraction.createIdentitySelectionへ統合した。別Sketchへの追加拒否・lock時の選択→guard・inspection保持／解除・Tree選択解除・早期returnと例外伝播を維持し、PointerInteractionControllerには従来のmode／pending条件とroutingを残した。新file・script・state・保存形式変更はない。app.jsは3,260→3,247行（13行減）、今回の再開から3,652→3,247行（405行減）。

構文578ファイル・単体1,691件・関連E2E163件（2.4分）が成功（全runner exit 0）。関連はunified-ui／sketch-permissions／blocks／derived-selection-copyで、file URL起動、同一Sketch内の追加選択・別Sketch拒否、lock対象の確認と解除後編集、Block／派生Geometryの選択・コピー・履歴・保存再読込を確認した。追加単体4件はCtrl／Shiftの短絡とinspection保持、最新lockと選択→guardの順・拒否時終了、inspection／Tree選択解除と通常継続、非active選択後の最新lock照会・拒否後guard・例外伝播を検証する。既存selectIdentityの優先・型対応・参照同一性のテストは維持した。生成時にSelection／Sketch／guardを読まず、同じownerへ接続する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-press-selection-{focused,check,unit,related}.log。

基準はdevelop 784ab24（前実装771d208）。週枠残量69%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はCanvasのviewport／navigation／zoom control／surface／workspace layoutの構築境界を分析する。画面座標と倍率・Canvas bitmap・resizeを同じviewportで扱う生成群を、機能単位で組み立てられるか確認する。共有viewport／ctxの同一性、生成とbind／start、pointer move flush→scale変更→寸法入力同期、resize時のdraw→値入力同期、PNG export時の一時変更と復元を維持する。初期化順にまたがるTransientAuthoringやmodel編集は混ぜず、明示的な公開ownerと必要な遅延callbackに限定する。初期化順や依存が悪化するなら統合範囲を見直し、全app contextや別の巨大bootstrapへ移さない。

### 最新のCanvas描画診断組立て単位

CanvasRenderTestDriver.createRenderingSupportへ、既存の描画診断五部品の生成・接続を集約した。appは同じcommand／preview Layer／scope／Canvasを明示し、三つの既存ブラウザAPIへ接続する。test hooksの有効条件とAPI順・準備／描画／観測の実装は維持し、通常描画や新たなstateをtestingへ持ち込まない。新file・namespace・script・保存形式変更はない。app.jsは3,270→3,260行（10行減）、今回の再開から3,652→3,260行（392行減）。

構文578ファイル・単体1,687件・関連E2E140件（2.1分）が成功（全runner exit 0）。関連はunified-ui／phase0-characterization／png-export／annotation-display-sizeで、変更した三つの診断APIの破線・補助線overhang／marker、file URL起動、既存画面比較、PNG出力と注記表示を確認した。追加単体3件は生成時のscene無参照・共有ownerの結線と12case順、mode／reset、現在scope／viewport／外観、Block参照同一性、描画失敗時の停止とCanvas methodの同一参照復元を検証する。既存helperの本体・公開API名／順とtest hooks guardは変更しない。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-render-test-support-{focused,check,unit,related}.log。

基準はdevelop 4b679b9。週枠残量70%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はPointerInteractionControllerのpressへappが渡す非active identity選択と通常選択の事前処理を分析する。既存CanvasSelectionInteractionのidentity選択と同じSelection／Sketch照会へ責務を揃えられるか確認する。Ctrl／Shiftの異なるSketch拒否、lock時の選択→guard通知、inspection保持／解除、clearの条件と早期returnを維持し、pointer captureやcommand routingを変更しない。既存ownerへまとめられる場合だけ採用し、mode容器・巨大な入力context・新しい小fileは作らない。機能組立ての整理も継続し、細かなcallback抽出だけで200〜500行へ届くとは扱わない。

### 最新のAnnotation Parameter候補検証単位

AnnotationCommandのvalidateParameter本体を既存ParameterNamespace.validateNewDimensionParameterへ統合した。appは現在modelを明示して依頼し、名前／式／symbols／read-only値／Engine評価の順・一度のsymbol収集・例外・現在言語errorを同じownerで調整する。ensure・採番・target更新を行う通常評価とは別の読取り入口とし、draft／model無変更と有限の0／負数の許可を維持した。確定時のcommitParameterや履歴は変更しない。新file・state・script・保存形式変更はない。app.jsは3,281→3,270行（11行減）、今回の再開から3,652→3,270行（382行減）。

構文578ファイル・単体1,684件・関連E2E162件（2.4分）が成功（全runner exit 0）。関連はunified-ui／unified-annotations／parameter-dialog-controller／blocksで、file URL起動、Annotation Parameter作成・編集と式／依存、Document／Blockの名前空間、Undo／Redo・保存再読込を確認した。追加単体4件はParameter・可変寸法・注記・read-only定数の実Engine評価、symbol一度収集とdraft／model無変更、明示Document／Blockと最新値・0／負数、重複／prefix／未知参照／循環の失敗順序、非有限結果に対する現在言語のerrorを検証する。既存16件のNamespace評価／rename／Clipboard／削除依存等の期待値も維持した。候補検証は採番・target／評価値更新を行わず、appのmodelを明示する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-annotation-parameter-validation-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 40c41f3（前実装e6973ad）、開始時の週枠残量71%／検証後70%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はinstallTestHooks内のCanvas描画診断groupの構築・公開を分析する。既存CanvasRenderTestDriverのDraftDashCases／BlockDashCases→DashIsolationとConstructionHoverFixture／ConstructionLineObservationの五部品間の結線を、同じtesting ownerで閉じられるか検討する。既存三つのブラウザ公開API（canvasDashIsolationCases、constructionLineHoverDisplayCasesForTest、constructionLineRenderingForTest）の名前・関数契約・同じ描画／モデルowner・scene reset／mode変更順を維持する。test hooksの有効条件と生成時のread／副作用を監査し、通常描画の実装をtestingへ移さず、既存helperの組立てだけを担当させる。read／draw layer等の公開APIを必要な範囲で共有し、app全体や可変contextを渡さず、installTestHooks全体を別の巨大closureへ移さない。

### 最新の拘束保存metadata単位

ConstraintPersistence.createMetadataへ共有decorateとDocumentSnapshot用snapshotDataを統合した。raw codecを変更せず、null／未指定・data同一性・field順、read-only／式fallback、Document／BlockのSketch IDと参照情報の扱いを維持する。metadata ownerは早いBlock機能より前に生成し、raw codecの後段初期化はhoisted serializerの遅延呼出しで保つ。装飾のhoisted入口はBlock履歴・Clipboard・test support向けに残し、Snapshotには同じownerの保存用methodを直接接続する。新file・state・script・保存形式変更はない。app.jsは3,295→3,281行（14行減）、今回の再開から3,652→3,281行（371行減）。

構文578ファイル・単体1,680件・関連E2E177件（2.5分）が成功（全runner exit 0）。関連はunified-ui／file-safety／blocks／derived-patterns／derived-selection-copyで、file URL起動、保存読込・Block履歴／編集、Clipboard・派生参照、円形配列と角度間隔寸法、Undo／Redoを確認した。追加単体4件はdata／拡張Objectの同一性・field順、read-onlyと式fallback、null／未指定、DocumentだけのSketch queryとBlockの元field、遅延生成・raw失敗／数値式例外時の停止と途中効果、実Snapshot／raw codecのDocument・Block別JSONと復元・元拘束無変更を検証する。既存raw codec4件の参照scope・型判定・legacy読込の期待値も維持した。metadata初期化はParameterNamespace／SketchContext後・早いBlock機能前で、raw codecは後段まで読まない。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-constraint-save-metadata-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 1aa49fb（前実装0c0bf86）、開始時と検証後の週枠残量72%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はAnnotationCommand.validateParameterのapp内候補検証を分析する。名前のtrim／式正規化→現在modelのsymbol収集→名前検証→Parameterと可変寸法のdefinitions＋新候補→read-only寸法の定数Map→ParameterEngine評価→有限値検査という読取り処理で、既存ParameterNamespaceが同じsymbol・分類・式変換・Engineを所有する。既存Namespaceへ新規候補の検証を統合できるか確認し、model aliasを明示してDocument／Blockのscopeを保持する。ensure／evaluateParameterNamespace等のモデル更新経路へ一律置換せず、symbol収集回数、read-onlyの値、名前重複／未知参照／循環の例外・現在言語のerror、入力draft／modelの無変更を検証する。commitParameterの適用・評価・履歴は既存の担当に残す。新たな小fileや汎用contextは作らない。

### 最新のGeometry削除の操作終了単位

GeometryDeletionCommandへ削除前の限定された操作終了手順を統合した。appのendInteraction callbackを除去し、後段で生成する三種類のdragは遅延reset callback、既に生成済みのSession／Line／Circular／previewは同じowner、modeは既存setterへ接続する。guardと依存／空plan／symbol検査後・実削除前の位置、clearとcancel／resetの違い、operand／trim保持と非対象draft、途中例外・求解／履歴の順序を維持した。不要になったArc reset aliasも除去した。新file・state・scriptや保存形式変更はない。app.jsは3,307→3,295行（12行減）、今回の再開から3,652→3,295行（357行減）。

構文578ファイル・単体1,676件・関連E2E192件（2.8分）が成功（全runner exit 0）。関連はunified-ui／sketch-permissions／derived-selection-copy／multiple-dimensions／blocks／unified-annotationsで、file URL起動、削除・派生参照拒否・権限・寸法／Block／注記、Undo／Redo・保存再読込を確認した。追加単体3件は実PendingCommandSession／ConstraintTargetSession／DrawingPreviewを使い、成功時のclearとcancel／resetの区別、operand配列とtrimの参照保持、選択mode依頼、四種の拒否時の状態無変更、drag／Arc reset例外時の停止を検証する。既存5件のguard・削除／選択整理／求解・履歴の期待順は維持し、操作終了の内訳を別traceで検証できるfixtureへ更新した。後段dragは初期化時に読まないこと、不要なArc reset aliasの参照が残らないことを確認した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-geometry-deletion-interaction-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop dd8e6e2（前実装1f3d954）、開始時の週枠残量74%／検証後73%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はdecorateSerializedConstraintとDocumentSnapshot.constraintDataの保存用metadata生成を分析する。既存ConstraintPersistence／DocumentSnapshotとの責務を確認し、raw codecのserialize／deserialize契約を変えず、readOnlyDimension・parameterName・expression、DocumentとBlockのsketchId、参照flag／referenceSketchIdの既存条件・null／未指定・field順とdata同一性を保持する。Block編集・履歴、Clipboard、test supportにも同じdecorate入口を渡すため、用途別にscope情報を混ぜない。早いBlock機能への登録はhoisted関数を使い、constraintCodecs生成は後段にあるので、新metadata ownerの生成位置と読取り遅延を監査して未初期化constを直接渡さない。新たな小fileや可変contextを増やさず、既存ownerで役割をまとめられるか検証する。

### 最新の拘束・寸法開始準備単位

拘束・寸法開始前のreset進行を既存DrawOperationLifecycleのprepareConstraintStart／prepareDimensionStartへ、mode別の拘束取消準備をprepareConstraintCancelへ統合した。Pending／Centerline／Slotの先行処理と共通のreset subsetを区別し、mode条件は各reset直前に読み取る。角度間隔寸法の開始は既存DimensionPlacementCommandへ統合し、通常寸法と異なる取消・select・anchor／target・Pending生成の経路を維持した。開始処理の三つの直接mode書込みを既存selectModeポートへ接続し、mode変数やdraft／sessionの新ownerは作らない。新file・script・保存形式変更はない。app.jsは3,331→3,307行（24行減）、今回の再開から3,652→3,307行（345行減）。

構文578ファイル・単体1,673件・関連E2E133件（1.9分）が成功（全runner exit 0）。関連はunified-ui／command-panel／derived-patterns／circular-authoring／multiple-dimensionsで、file URL起動、作図・拘束／寸法への切替、CommandPanel、円形配列の角度間隔寸法の直接操作・符号付き編集、Undo／Redo・保存再読込を確認した。追加単体6件は二種類の開始reset順・取消のmode別の独立した二回のread・reset例外時の停止、角度間隔寸法の拒否順／既存操作保持、実InstanceAngleIntervalConstraintのanchor／現在angleStepとtarget／pointer同一性、取消／target生成の例外時の途中効果と後続無実行を確認する。既存の関連単体21件も維持した。Centerline／Slot／Arcの旧aliasは同じ閉包resetを指し、isPlacingは同じownerのarrow query、既定pointerは同じplacement serviceであることを確認した。最終差分確認で不要になったCenterline／Slotのreset aliasを除去し、app構文・全単体1,673件・同じ関連E2E133件（1.9分）を再確認した（すべてexit 0）。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-dimension-start-lifecycle-{focused,check,unit,related,unit-final,related-final}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 5658e62（前実装d10eda4）、開始時の週枠残量75%／検証後74%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はGeometryDeletionCommand.endInteractionのapp側callbackを分析する。現在はGeometry／Dimension／Annotation drag reset→Pending.clear→拘束commandだけclear（operandは保持）→Line／Circle／Arc reset→preview pointerだけnull→select modeという限定的な操作終了を行う。削除commandのguard／依存参照検査後、実削除前に呼ばれる契約を維持し、GeometryDeletionCommand自身が具体的な操作ownerへ依頼する責務を持てるか検討する。cancel／rollbackやresetForDocument／通常寸法開始へ一律置換せず、Rectangle／Slot／Centerline等の未対象draftやoperands保持、拒否時の無変更、途中例外の停止位置を検証する。新しい汎用reset容器や可変app contextを作らず、既存APIの必要な範囲で接続する。

### 最新のCanvas context interaction単位

CanvasContextInteractionへTarget selection／Fix照会・Items・CandidateAction・Entry・Actionsの生成と結線、およびhover preview通知を集約した。候補Queryとpresenter、既存UI controllerのsessionは独立したまま使う。appは四つの操作入口へ委譲し、六部品間の一時的な参照を保持しない。早いcallback登録とcloseAppMenusの遅延参照、後段生成→controller.start、選択保持／明示置換・拘束振分け・pointer同一性・guard・履歴順は維持する。新しい操作stateや巨大contextを作らず、既存componentの明示portを接続する。外部依存64項目は残り、単一facade化で全体の依存整理を完了したとは扱わない。新classic script／単体testと四つの読込・検証一覧を同期した。app.jsは3,348→3,331行（17行減）、今回の再開から3,652→3,331行（321行減）。

構文578ファイル・単体1,667件・関連E2E169件（2.4分）が成功（全runner exit 0）。関連はunified-ui／blocks／fixed-command／sketch-permissions／drawing-order／multiple-dimensionsで、file URL起動、候補menu・Fix／寸法整列・描画順・権限、Block、Undo／Redo・保存再読込を確認した。追加単体4件は実Target／Items／Entry／Actions／CanvasSelection／CanvasHoverを接続し、単一対象での選択集合保持と最新Fix表示、重複候補のpreview無変更・明示置換・最新拘束commandへの振分け、取消時のquery省略と拘束時の例外・mode短絡、pointer／item同一性・編集guard・寸法整列のUI／draw／履歴順を検証する。生成時のDOM／Fix／Selection読取りがないことも確認する。新script／testの四一覧を同期した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-canvas-context-interaction-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 1f83000（前実装a0cf3be）、開始時の週枠残量76%／検証後75%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は拘束・寸法配置の開始準備を分析する。appのConstraintTargetCommand.prepareStartとDimensionPlacementCommand.prepareStartはmode変更とLine／Rectangle／Fillet／Circle／Arc／previewのresetを行い、前者だけPending取消とCenterline／Slotのresetが先行する。既存DrawOperationLifecycleが同じcommand実体を所有しているため、元の順序・reset範囲・途中例外とread時機を保って開始準備を担当できるか検証する。startInstanceAngleDimensionもappに残り、guard／配置中／circular判定→Pending取消→拘束取消→select mode→anchor／拘束target→pending置換→案内／toolbar／drawという独自経路を持つ。既存DimensionPlacementCommandへ統合できるか合わせて確認し、通常の寸法開始と一律に同じresetへ正規化しない。単なるmode getter／setter容器を新設せず、現在の状態ownerと開始・確定・取消の責務を揃える。

### 最新のProperties Panel組立て単位

既存PropertiesDisplayへcreateWithControllerを追加し、ControllerとViewの生成・編集command／選択照会／共有AppearanceUIの結線を集約した。appはPropertyEditingFeatureの結果を一つのAPIとして渡し、個別geometry／element command・controls／Palette入口・Controllerの中継参照を除去した。PropertySelection／EditingFeature／AppearanceUIの生成位置と既存state、選択の遅延照会、権限・preview／commit・操作の戻り値を維持する。新file・state・汎用contextは追加せず、表示専用create APIも維持する。外部actionとread ownerのportはまだ多く、引数を隠すだけで全体を分離済みとはしない。app.jsは3,354→3,348行（6行減）、今回の再開から3,652→3,348行（304行減）。

構文576ファイル・単体1,663件・関連E2E194件（2.9分）が成功（全runner exit 0）。関連はunified-ui／blocks／free-instance／sketch-permissions／unified-annotationsで、file URL起動、Properties編集・Palette・複数選択、配置状態・Block／Instance／注記・権限、Undo／Redo・保存再読込を確認した。追加単体3件は実Controller／View／PropertySelectionをつなぎ、生成時のDOM／scope遅延、描画後の選択変更と外観preview／commit、geometry結果のchecked／更新、element／multiple編集、owning Sketch lockでinput／change／clickを短絡すること、最新配置状態・構造guard・action戻り値と共有Palette接続を検証する。従来表示APIの3件も維持し、既存fixtureのSketch名readerを実APIに合わせて補完した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverはrunner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-properties-panel-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop a6d51fd（前実装395d892）、開始時の週枠残量77%／検証後76%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はCanvas context menuの機能組立てを分析する。Query・Presentation・Targetの選択／Fix照会／候補確定・Items・Entry・Actionsに散る結線を、既存ownerと外部で必要なopen／execute／candidate選択／表示APIに沿って整理する。早いCanvasContextMenu生成のcallbackは後段のpresenter等を操作時に参照し、test supportにも同じpresenterを渡すため、生成順・初期化時read・startの時機を照合する。候補hoverの復元、選択集合の保持／明示置換、拘束command時の候補振分け、mode／pointerと取消を維持し、新たなmenu sessionや任意commandを操作できるcontextを作らない。既存CanvasContextTargetで閉じられる依存と、applicationの機能組立てに属する依存を区別し、薄いwrapperの積み重ねだけで全体完了としない。

### 最新の共有外観UI組立て単位

PropertiesとDocument設定で共有するAppearanceControls／AppearancePalette、および起動時のDocumentAppearanceEditorの生成・接続をAppearanceUIへ集約した。同じAppearanceEditing・選択照会・外観commandを使い、appは外部portとcontrols／openPalette／startだけを接続する。Document設定の生成時機、設定start→Palette.bind、他の起動処理との順序、Palette session・最新scope／既定値・倍率・履歴／UI／drawの動作を維持する。共有componentや編集stateを再生成せず、移動で不要になったaliasを整理した。新classic scriptと単体testをindex／構文一覧／単体一覧／読込期待へ同期した。app.jsは3,375→3,354行（21行減）、今回の再開から3,652→3,354行（298行減）。

構文576ファイル・単体1,660件・関連E2E195件（2.9分）が成功（最終全runner exit 0）。関連はunified-ui／leader-appearance／blocks／hatching／unified-annotationsで、file URL起動、PropertiesとDocument既定値・Palette、使用中色・継承・複数選択、Block／Hatch／注記、Undo／Redo・保存再読込を確認した。追加単体3件は生成時のDOM／選択照会の遅延、Document設定start→Palette.bindの順、同じcontrolsによる全設定group、PropertiesとDocument設定から同じPaletteへの接続、取消・captured ownerと最新scopeの使用中色、置換された既定値と現在倍率、履歴→UI→drawを検証する。新単体の構文一覧への追加を最終確認し、構文・単体を再実行した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。専用serverを非表示で先に起動し、runner終了後にPID／command lineを照合して終了した。ログは一時ディレクトリのcad-appearance-ui-{focused,check-final,unit-final,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 25f9124（前実装c595f3b）、開始時の週枠残量78%／検証後77%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は残るPropertySelection・PropertyEditingFeature・PropertiesController・PropertiesDisplayの生成と接続を分析する。geometry／appearance／element／multiple編集のapp内利用はControllerと共有AppearanceUIに集中し、appearanceEditingはAnnotationの編集にも公開される。対象・可視性照会は早いappのhoisted入口からも呼ばれるため、生成順と操作時readを維持する。Panelとして共有選択・編集・表示の結線を閉じられるか、既存のread owner／command APIを使って検討する。外部に必要なappearanceEditing・可視性操作・対象照会・表示更新を明確にし、共有AppearanceUIやDocument既定値をPanel内部で再生成しない。巨大contextやController引数の横流しだけなら境界を見直す。

### 最新の注記Clipboard変換単位

ClipboardTransferへdetachedAnnotationの実処理を統合し、appは必要な表示照会と現在倍率を渡して同じ関数をClipboardPayloadへ接続する。元のserialize→layout／metrics→anchorPosition→Leader形状／anchor複製→倍率計算の順を維持する。参照を外す判断とmetadata除去はPayload、貼付け移動・再接続はTransfer、表示位置の解決は既存Renderer／Anchor queryが所有する。新file・state・汎用contextを増やさず、Transfer生成は読取り無処理であることと、全portの初期化済みを確認してPayloadより前へ移した。app.jsは3,386→3,375行（11行減）、今回の再開から3,652→3,375行（277行減）。

構文574ファイル・単体1,657件・関連E2E170件（4.7分）が成功（全runner exit 0）。関連はunified-ui／annotation-anchors／annotation-display-size／derived-selection-copyで、file URL起動、単独注記と参照先を含むコピー、Leader表示形状・倍率、派生参照、Undo／Redo・保存再読込を確認した。追加単体3件はlayout／metrics fallbackと明示anchor、生成時の遅延読取り、現在外観／倍率、解決pointの独立copy、元注記・表示geometryの無変更、実TransferとPayloadの接続による参照保持／除去を確認する。変換本体はserialize呼出先と倍率readerへの置換を除き移動前と一致した。この単位で全E2E・性能fileは未実行。最終main反映前に最新コードで全体検証する。E2E全170件の成功表示後、worker不在とこのrunが起動したserverを確認し、終了待ちの専用server（port8784）だけを終了して同じrunnerのexit 0を回収した。E2Eの再起動・既存テストの期待値変更はしていない。ログは一時ディレクトリのcad-clipboard-annotation-copy-{focused,check,unit,related}.log。

この単位をCommit／Pushしてdevelopへ統合する。基準はdevelop 11c6b16、開始時の週枠残量79%／検証後78%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はPropertiesの機能組立てを分析する。AppearanceControlsとPaletteはPropertiesだけでなくDocumentAppearanceEditorにも共有され、AppearanceEditingも同じ実体を使う。PropertySelection／PropertyEditingFeature／PropertiesDisplay／Controllerとの共用依存と、create・操作時read・bind／startの順序を照合し、重複する接続を同じownerで閉じる。共有部品をProperties専用に再生成せず、現在scopeとDocument既定値・Palette sessionを維持し、外部に必要なAPIだけを公開する。大量callbackの単なる横流しや新しい巨大contextになれば境界を見直す。未使用aliasは実際の利用先を確認して同単位で整理する。

### 最新の拘束確定performance owner単位

前単位はfab4473をdevelopのc99da9aへ統合・Push済み。今回はcodex/constraint-performance-ownerで継続中。週枠使用20%／残量80%で停止条件には達していない。

ConstraintCommitCommandへ最後の性能traceの保持・読取り・解除を集めた。生成と成功後の公開を同じownerで行い、既存observerの同一Object通知と公開位置、失敗／短絡時の以前のtrace保持、Document resetの無通知null化を維持する。appのlastAuthoringPerformanceと生成／観測／resetの三つの中継callbackを除去し、readPerformance／clearPerformanceを直接接続した。新fileや汎用state容器は追加しない。app.jsは3,387→3,386行（1行減）、今回の再開から3,652→3,386行（266行減）。

構文574ファイル・単体1,654件・関連E2E122件（1.7分）・性能file全12件（48.0秒）が成功（全runner exit 0）。関連はunified-ui／command-panel／fixed-command／file-safety／parameter-dialog-controllerで、file URL起動、拘束確定・Fix／Undo、操作取消、Document reset・保存再読込を確認した。パンは150msで元の175ms未満の基準内。追加単体3件は成功後の公開順とobserverの同一Object、command間の独立、拒否・失敗・参照への切替時の旧trace保持、公開前例外時の旧trace保持、無通知の反復clearを確認する。このコードで全E2Eは未実行であり、最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-constraint-performance-owner-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量79%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はClipboardPayload.detachedAnnotationの値変換を既存ClipboardTransferの責務へ統合できるか分析する。現在表示中のanchor／文字layout／Leader geometry・倍率と保存用copyの関係、元Annotationの無変更、参照を持つ項目の扱いを確認する。現在TransferはPayloadより後で生成されるため、必要な読取り依存と生成時の無処理を確認して接続順を整理し、未初期化constを直接渡さない。Materializationやモデル編集と混同せず、新たな小fileや汎用contextを作らない。その後は再監査のProperties／context menu等の意味のある機能組立てへ進む。

### 前単位のcomposition root再監査単位

前単位はb6e825fをdevelopのf37edc6へ統合・Push済み。今回はcodex/bootstrap-boundary-auditで監査した。開始時は週枠使用19%／残量81%。実装・テスト・設定は変更していない。

[bootstrap-boundary-audit.md](bootstrap-boundary-audit.md)へ、app.jsのAST集計、十個のletの役割、残るcallbackの実処理、遅延依存、機能単位の構築と起動段階、数百行へ近づけるための判断、次の具体的な実装単位を記録した。section 5を現在の構成へ更新し、Hatchの薄い分割を見送る判断とmainの検証gateを維持する。app.jsは3,387→3,387行（0行変化）。全体目標は未完了。

監査文書の関連local link 7件、ASTの分類と非空白行の合計、十個のletの読取り／代入先、次のtrace生成／reset／観測の呼出し箇所を確認した。app.jsのSHA-256一致と実装・テスト・設定のGit差分なしを確認した。文書のみの変更のため構文・単体・E2Eは再実行していない。同一実装の直前結果は構文574ファイル・単体1,651件・関連E2E163件成功であり、全E2E成功とは扱わない。この監査記録をCommit／Pushしてdevelopへ統合する。週枠残量80%で継続中、mainは5ee5f3fを維持する。次は再監査で特定したConstraintCommitCommandの性能trace生成・最後の結果・Document reset／test読取りの所有を揃える。全体目標は未完了。

### 前単位のSketch正規化copy単位

前単位は499abbaをdevelopの02f580bへ統合・Push済み。今回はcodex/sketch-normalized-copyで継続した。開始時は週枠使用18%／残量82%で停止条件には達していない。

normalizedSketchCopyの本体をSketchHierarchy.copyWithNormalizedAppearanceへ統合した。Block clone／apply・Session同期・Block履歴が同じ関数を使う。四種の外観は独立して正規化し、その他のfieldはshallow copyで参照を維持する。ID／親／Root名の補正や読込版移行は行わず、null／未指定の継承用空外観、元Sketchの無変更を維持する。新file・state・依存portは増やさず、appは関数の接続だけを保持する。app.jsは3,396→3,387行（9行減）、今回の再開から3,652→3,387行（265行減）。

構文574ファイル・単体1,651件・関連E2E163件（2.3分）が成功（全runner exit 0）。関連はunified-ui／blocks／block-geometry-fixed／derived-selection-copy／sketch-editで、file URL起動、Blockのclone／編集／確定・取消と履歴、Sketch外観・階層、複写回帰、Undo／Redo・保存再読込を確認した。追加単体3件は四種の外観正規化・入力無変更・コピー間の独立性、未知fieldと外観以外の参照の維持、Root／親／IDを修復しないこと、空値と継承を確認する。呼出し監査では直接利用はBlock編集とSession同期、clone経由のBlock履歴であり、当初のClipboard経由という説明を修正した。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-sketch-normalized-copy-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量81%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は現在のapp.js全体の残存責務と依存を再監査する。初期分析から大幅に構成が変わっており、残るstate・実処理・feature組立て・test hooks・起動を現在のownerと照合する。数百行のcomposition rootへ進むため、既存ownerを束ねる意味のある機能境界と初期化段階、循環参照・遅延callbackの理由を具体化してsection 5と再開候補を更新する。巨大context／app本体の移動／空行削除だけで目標を達成した扱いにせず、薄いfileを増やすだけの分割も見送る。監査結果から次の実装単位を選び、現在の中間成果で全体完了としない。

### 前単位の読込codec生成単位

前単位は9976050をdevelopの6a26548へ統合・Push済み。今回はcodex/document-loading-codecsで継続した。開始時は週枠使用17%／残量83%で停止条件には達していない。

DocumentLoading.createWithCodecsへGeometry／Block／Instance読込codecの組立てを統合した。BlockとDocumentの共通の接続・Parameter準備依存を共有し、同じInstance codecの検査・正規化・移行を直接接続してappへの中継依存を除いた。既存のcodec注入APIと通常編集用normalizerのactive Sketch fallback、候補decode→reset→installの順、読込形式と参照同一性を維持する。新file／state／registryは増やさず、不要になった検査用中継関数を削除した。app.jsは3,409→3,396行（13行減）、今回の再開から3,652→3,396行（256行減）。

構文574ファイル・単体1,648件・関連E2E220件（3.1分）が成功（全runner exit 0）。関連はunified-ui／blocks／file-safety／free-instance／sketch-projection／derived-selection-copy／hatching／reference-imagesで、file URL起動、候補拒否、Block／Instance／投影参照・複写、Hatch・画像、Undo／Redoと保存再読込を確認した。追加単体3件は実Block／Geometry／Instance codecと投影ownerによる生成時の遅延、Root／Blockの拘束参照とnamespace独立性、入力無変更、install時の配列／Object同一性と無効化順、同じInstance検査のRoot／Block拒否とDocumentApplicationのreset無実行、共通pattern正規化を確認する。読込では各namespaceの明示Sketch resolverを使い、通常編集時のactive fallbackはappの既存入口に維持する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-document-loading-codecs-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量82%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はappに残るnormalizedSketchCopyを、既存Sketchデータownerへ統合できるか分析する。Block編集とClipboardが共有する四種の外観正規化、未知fieldとObject参照を保つshallow copy、空値の既存規則を維持し、UI・採番・履歴へ依存させない。新たな小fileは追加せず、既存SketchHierarchy／Appearanceの責務との整合と読込時の正規化との違いを確認する。Hatch描画は既存境界で維持し、必要な依存整理が見つかった時点で再検討する。

### 前単位のDocument編集reset単位

前単位は2feab48をdevelopの3d8625cへ統合・Push済み。今回はcodex/document-editing-resetで継続した。開始時は週枠使用16%／残量84%で停止条件には達していない。

DocumentEditingResetへresetModelStateの進行を分離した。DocumentStateの二段階reset、scope復帰と保留pointerの破棄、cache／Selection／draft／session／採番／Block編集のreset、既定値復元後のHatch／Tree／Annotation／画像操作の順を維持する。既存の重複resetも省略せず、例外境界・配列参照・取消／履歴なしの契約を維持する。各ownerを生成後に接続し、初期化前のconstを直接捕捉するgetter集合や汎用app contextを作らない。Hatchのcontent／Layerは既存renderer内に責務がまとまり、包むだけでは効果が小さいため今回は追加分割しない。app.jsは3,433→3,409行（24行減）、今回の再開から3,652→3,409行（243行減）。

構文574ファイル・単体1,645件・関連E2E189件（2.6分）が成功（全runner exit 0）。関連はunified-ui／blocks／file-safety／sketch-move／command-panel／reference-images／phase0-characterizationで、file URL起動、読込候補の拒否時に現在Documentを保持すること、Block／Sketch移動・取消、参照画像、既存画面比較、Undo／Redo・保存再読込を確認した。追加単体3件は実DocumentState／EditingWorkspace／Selection／Geometry・Document IDsによるscope復帰・入力破棄・二段階resetの配列参照と既定値／採番／session、画像操作二回のreset、例外の同一参照・停止位置と後続の無処理、繰返しresetを確認する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-document-editing-reset-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量83%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はDocumentLoading／DocumentApplicationとGeometry・Block・Instance persistenceの生成依存を分析する。decode／候補検証が成功する前に現在Documentをresetしないこと、Tree状態の退避／復元、install先のDocumentと編集scope、line repair・既定寸法・採番復旧・外観／drawing orderの更新順を確認する。codecの互換性責務と編集状態のresetを区別し、共有registry／ID ownerを増やさず、生成を束ねるだけの薄いfileを追加しない。Hatch描画は既存境界で維持し、必要な依存整理が見つかった時点で再検討する。

### 前単位の注記表示生成単位

前単位はd641f39をdevelopのc196916へ統合・Push済み。今回はcodex/annotation-displayで継続した。開始時は週枠使用15%／残量85%で停止条件には達していない。

AnnotationDisplayへColor／Renderer／Layerの生成・接続とframe／resize／Leader終端handleの表示規則を集約した。同じSelection／hover／export／実効外観とCanvasSurfaceを共有し、後段のAnnotation drag／commandはresize可否とpreviewの遅延callbackで参照する。アンカー解決、文字layout・Leader geometry、色の優先順位、保存frameのPNG表示、投影／編集不可・active／anchorのhandle抑制を維持する。Anchor materializationとモデル編集は既存ownerに残す。app.jsは3,437→3,433行（4行減）、今回の再開から3,652→3,433行（219行減）。

構文572ファイル・単体1,642件・関連E2E239件（3.8分）が成功（全runner exit 0）。関連はunified-ui／unified-annotations／annotation-anchors／leader-appearance／free-text-input-drag／annotation-display-size／png-export／phase0-characterizationで、file URL起動、選択／hover／投影／read-onlyの表示、frame／resize／Leader、アンカー追従と解除、既存画面比較、PNG・Undo／Redo・保存再読込を確認した。新単体4件は生成時のread遅延、色とframe／handle条件の共有、PNGでも保存frameは維持すること、elementとhover handleの同一性、遅延resize可否、Leaderのactive／投影／anchor／preview条件、アンカーの最新参照・保存座標無変更、通常表示の可視性とpreviewの違いを実Renderer／外観queryで確認する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-annotation-display-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量84%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はHatchRendererのcontent／Layerの生成・接続を分析する。境界Geometryの解決は既存HatchGeometryQueryに維持し、Geometry描画器の境界stroke、Sketch alpha、通常／Constructionの選択表示、PNG world bounds・alpha、previewの既存順序を確認する。後段のHatch commandとmode／hover／exportは現在の遅延readerで接続し、境界cacheやauthoring stateをもう一組作らない。静的なGeometry型・Painterと実行時の照会を区別し、単なる巨大contextへの移動を避ける。

### 前単位の寸法表示traversal単位

前単位は39d998cをdevelopの378a8b5へ統合・Push済み。今回はcodex/dimension-display-traversalで継続した。開始時は週枠使用14%／残量86%で停止条件には達していない。

DimensionDisplay.createTraversalへ寸法のSelection bounds／Layerの生成・接続を統合した。前段で作成した同じplacement／metrics／layout／Painterを使い、後段のhover／drag／pending／export／statusはread portで操作時に読む。通常寸法とAnnotation表示寸法を含むdimensionPresentationScope、active順のsort、解決済み外観の一回受渡し、label・選択境界、PNG時のflags抑制を維持する。新しいstate・cache・fileは増やさない。app.jsは3,443→3,437行（6行減）、今回の再開から3,652→3,437行（215行減）。

構文570ファイル・単体1,638件・関連E2E169件（2.5分）・性能file全12件（48.9秒）が成功（全runner exit 0）。関連はunified-ui／multiple-dimensions／unified-annotations／phase0-characterization／png-export／annotation-display-sizeで、file URL起動、通常／Annotation寸法、矩形選択、既存画面比較、PNG・寸法移動・保存再読込を確認した。パンは147msで元の175ms未満の基準内。追加単体3件は後段組立て時のread遅延、合成scopeのsortとモデル配列／Object同一性、表示寸法ごと一回の外観解決、最新scope／defaults・文字サイズ／bounds・active／hidden短絡、hover／drag／Selection／inspection／編集／PNG flagsとCanvas保存復元を確認する。fixtureは既存CanvasSelection.set APIを使い、製品の選択規則は変更していない。このコードで全E2Eは未実行であり、最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-dimension-traversal-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量85%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はAnnotationRendererのColor／本体／Layerの生成・接続を分析する。文字layout・Leader geometry・描画は同じownerを共有し、選択／inspection／hover／PNGによる色・frame・handleの表示規則とアンカー解決を維持する。Annotation dragとcommandは後段に生成されるため、resize可否とpreviewは現在の遅延callbackとして接続し、未初期化constを早期に渡さない。Anchor materializationやモデル編集を表示featureへ混ぜず、表示用state・cacheをもう一組作らない。

### 前単位の寸法表示生成単位

前単位は391d78aをdevelopのe298a50へ統合・Push済み。今回はcodex/dimension-displayで継続した。開始時は週枠使用13%／残量87%で停止条件には達していない。

DimensionDisplayへMetrics／Placement／Layout／Renderer／Painterの生成・接続を集約した。入力・drag・hit・Annotation・テスト支援にも同じmetrics／placement／layoutsを公開し、独自の計算やcacheを増やさない。layoutの省略外観fallback、Painterの解決済み外観受渡し、現在scopeの接続線、Canvas theme／式マークprobe、zoomとlabel配置を維持する。Input Controllerと表示traversalは既存の初期化位置に残す。app.jsは3,452→3,443行（9行減）、今回の再開から3,652→3,443行（209行減）。

構文570ファイル・単体1,635件・関連E2E152件（2.2分）・性能file全12件（48.6秒）が成功（全runner exit 0）。関連はunified-ui／multiple-dimensions／dimension-prefix／phase0-characterization／png-export／annotation-display-sizeで、file URL起動、既存画面比較、寸法表示・移動・編集、PNG・表示倍率・保存再読込を確認した。パンは151msで元の175ms未満の基準内。追加単体3件は生成時のCanvas／scope／外観の遅延、現在scopeの接続線とPoint同一性、最新Document既定外観と明示外観の受渡し、モデル無変更、実Painterの直線／角度描画とscope・zoom変更、式マークprobe・theme flags、編集時label非表示とCanvas save／restoreを確認する。このコードで全E2Eは未実行であり、最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-dimension-display-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量86%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は同じDimensionDisplayからDimensionPresentationのSelection bounds／Layerを生成・接続する境界を分析する。寸法labelは先に生成され、Layerは後段のdrag／export／hover／pendingを操作時に読む。初期化順・dimensionPresentationScopeの実体とsort・一回の外観解決・選択境界／描画の同じmetrics／placement／Painterを保ち、別の描画stateや早期読取りを増やさない。入力Controllerの確定処理やモデル編集を表示側へ混ぜない。

### 前単位の寸法drag生成単位

前単位は374ed80をdevelopのd4b6365へ統合・Push済み。今回はcodex/dimension-drag-compositionで継続中。週枠使用13%／残量87%で停止条件には達していない。

DimensionDragFeatureへDimensionLineGroup、選択group照会、角度同期とDimensionDragの生成・接続を集約した。DimensionLineGroup.createSelectionへ現在scope・Sketch権限／可視性・寸法実効外観の照会を分離し、純粋なgroup配置計算とは別factoryにした。dragとcontext整列・入力／menu判定は同じ入口を使い、既存DimensionDragだけがsessionを所有する。既存配置、pointer capture、継続command click、display／label offset、角度参照値、通知と履歴の順を維持する。app.jsは3,468→3,452行（16行減）、今回の再開から3,652→3,452行（200行減）。

構文568ファイル・単体1,632件・関連E2E165件（2.4分）が成功（全runner exit 0）。関連はunified-ui／multiple-dimensions／dimension-prefix／sketch-permissions／blocksで、file URL起動、複数寸法の移動／整列と非平行時の単独操作、角度寸法、権限、Block scope、Undo／Redo・保存再読込を確認した。新単体4件は生成時の遅延、現在scopeへの所属と権限／可視性・実効外観の更新、Object同一性と選択無変更、実配置によるgroup移動／整列とsnapshot・一回の履歴、guard拒否と元のhits／3px閾値、角度同期・参照値維持とresetを確認する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-dimension-drag-feature-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量87%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次は寸法表示のMetrics／Placement／Layout／Renderer／Painterの生成依存を分析する。既存の寸法入力・drag・hit・Annotationと共有する同じ配置／metricsを維持し、描画専用ownerと入力Controllerを区別する。解決済み外観の受渡し、Canvas probe・PNG描画・label配置と単独呼出しのfallbackを保持し、巨大contextや描画間cacheを導入しない。

### 前単位のProperties対象context単位

前単位はc1b89dbをdevelopの17af9feへ統合・Push済み。今回はcodex/property-target-contextで継続中。週枠使用12%／残量88%で停止条件には達していない。

PropertySelection.selectedDisplayTargetへProperties対象のlock／readOnlyと所有Sketch／作図Sketch labelの照会を統合した。元のraw対象APIと優先順位を維持し、複数対象は全ownerでlock判定・先頭ownerのlabelを使う。現在registryの置換、lock／名前／作図Sketch変更は操作時に取得し、選択配列とモデルObjectを変更しない。appの早期callback用hoisted入口は委譲だけを残し、Properties表示・Controller・palette・観測の同じ入口を保つ。新しいファイルやstateは増やさない。app.jsは3,476→3,468行（8行減）、今回の再開から3,652→3,468行（184行減）。

構文566ファイル・単体1,628件・関連E2E175件（2.6分）が成功（全runner exit 0）。関連はunified-ui／sketch-permissions／free-instance／blocksで、Properties表示・編集、ロック／参照表示、配置中対象、file URL起動、Undo／Redo・保存再読込を確認した。追加単体3件は生成時の遅延、registry置換と名前／lock／作図Sketchの最新照会、raw対象・選択配列・モデルの無変更とObject同一性、複数owner判定／先頭label、inspectionのreadOnly維持、Sketch／操作中対象の優先順位と所属不在を確認する。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-property-target-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量88%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はDimensionDragとDimensionLineGroup、角度同期の生成・接続と選択group照会を分析する。現在scopeへの所属、Sketch編集／可視性、寸法の実効外観、parallel groupのsnapshot、drag時とcontext整列時の共通入口を確認する。純粋な配置計算とSelection照会、sessionの所有を区別し、pointer capture／継続command click／historyの順を保ってまとまった責務へ寄せる。巨大contextや新たなdrag stateは作らない。

### 前単位のProperties編集生成単位

前単位は741e4feをdevelopの88017c6へ統合・Push済み。今回はcodex/property-editing-compositionで継続中。週枠使用12%／残量88%で停止条件には達していない。

PropertyEditingFeatureへGeometry／Appearance／Bulk／SelectionVisibility／Elementの編集commandと共有AppearanceEditingの生成・接続を集約した。表示・対象決定・操作stateは移さず、現在scope、guard、snapshot／復元、Parameter安定化、投影metadata同期、anchor具体化、cache無効化と履歴／通知の順序・範囲を維持する。外観変更、複数編集、派生Instanceを含む可視性変更は同じ値変換とcommandを共有し、palette／Document設定にも同じ変換入口を渡す。app.jsは3,495→3,476行（19行減）、今回の再開から3,652→3,476行（176行減）。

構文566ファイル・単体1,625件・関連E2E205件（3.0分）が成功（全runner exit 0）。関連はunified-ui／blocks／free-instance／unified-annotations／dimension-prefix／hatching／reference-imagesで、file URL起動、Properties編集、外観継承、ロック、Undo／Redo、保存再読込を確認した。新単体4件は生成時の無処理、現在scopeでの接線拘束拒否と失敗checkpoint復元、通常／派生対象の可視性変更・guardと一回の履歴、単体／複数／外部設定での同じ値変換、anchor具体化と参照画像previewを確認する。新fixtureの外観fieldは既存の対応項目lineWidthと正規化上限10に合わせた。製品の正規化規則や既存期待値は変更していない。この単位で全E2Eと性能fileは未実行。最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-property-editing-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。週枠残量88%で継続中。mainは5ee5f3fを維持し、全体目標は未完了。次はappに残るProperties対象のロック判定・所有Sketch／作図Sketch labelを分析する。既存PropertySelectionへ読み取り専用の表示対象照会として統合できるか確認し、元のraw対象優先順位とObject参照を維持する。権限guardやモデル編集を照会側へ混ぜず、新たな小ファイルや可変contextを作らない。

### 前単位のProperties表示生成単位

前単位は776d458をdevelopの39068c5へ統合・Push済み。今回はcodex/properties-displayで継続した。週枠使用11%／残量89%で停止条件には達していない。

PropertiesDisplayへPropertyRows／PropertyPresentation／PropertiesContent／PropertiesViewの生成・接続を集約した。PropertySelection、Geometry／Dimension／Annotation外観、Block／Instance投影とGeometryReadModelの同じownerを使う。対象決定とモデル編集は移さず、共有AppearanceControlsはpalette／Document設定にも使うため外で生成する。Controllerの元のinput／change／click関数をそのままViewへ渡し、eventのreceiverを維持する。section開閉とDOM lifecycleは同じPropertiesViewが所有し、Contentからのsection callbackは生成後のrender時に解決する。app.jsは3,516→3,495行（21行減）、今回の再開から3,652→3,495行（157行減）。

構文564ファイル・単体1,621件・関連E2E205件（3.0分）・性能file全12件（47.9秒）が成功（全runner exit 0）。関連はunified-ui／blocks／free-instance／unified-annotations／dimension-prefix／hatching／reference-imagesで、file URL起動、Properties編集、型別表示、継承、参照画像、保存再読込を確認した。パンは135msで元の175ms未満の基準内。新単体3件は生成時のDOM／data遅延、実際のRow／Presentation／Content／Viewとread ownerによる最新外観／scope置換／HTML escape、モデル無変更、Controllerの同じ関数とreceiver、実PropertySelectionの混在値・read-only、section開閉の継続とDOM不在の短絡を確認する。このコードで全E2Eは未実行であり、最終main反映前に最新コードで全体検証する。ログは一時ディレクトリのcad-properties-display-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次はGeometryPropertyCommand／AppearanceEditing／AppearancePropertyCommand／BulkPropertyCommand／SelectionVisibilityCommand／ElementPropertyCommandの生成・接続を分析する。Properties表示とは分け、Toolbarにも使われる可視性変更、Document設定にも使う値変換、Annotation anchorの具体化、元のsnapshot／復元／Parameter安定化／履歴／通知範囲を保つ。PropertySelectionと既存read owner・editing ownerを共有し、DOM表示・選択状態・編集checkpointをもう一組作らず、巨大contextへ移すだけの変更を避ける。

### 前単位のBlockコマンド生成

前単位はd1c182aをdevelopのbab5b44へ統合・Push済み。今回はcodex/block-command-compositionで継続した。週枠使用10%／残量90%で停止条件には達していない。

BlockEditingFeature.createCommandsへBlockDefinitionCommand／BlockCompletionCommandの生成・接続を集約した。model側で作成したediting／Session／queryを共有し、host捕捉も一つのadapterを使う。choiceDialog準備後にcommandを生成し、後段BlockViewはcallbackで操作時に参照する。確定のhost復帰は同じDefinitionCommand.restoreHostへ接続し、Editor表示の同期を省略しない。既存の開始・取消・検証・確認・確定・求解・履歴と失敗復元は各commandに残し、追加Session／model／確認状態は作らない。appから不要になったrestoreHost／依存循環／参照Instanceのaliasも除いた。app.jsは3,533→3,516行（17行減）、今回の再開から3,652→3,516行（136行減）。

構文562ファイル・単体1,618件・関連E2E199件（2.8分）が成功（全runner exit 0）。関連はblocks／block-geometry-fixed／unified-ui／free-instance／derived-selection-copy／hatching／parameter-dialog-controller。file URL起動、入れ子編集、取消、回転確認、拘束、Parameter、複写、保存再読込を確認した。追加単体3件は生成時の遅延と共通host捕捉、既定名とID owner、同じSessionの開始／取消、確認の多重要求抑制・取消後の再要求・確定前のhost復帰と一回の履歴、拒否時と取消後の古い応答での無変更を確認する。新fixtureは既存の「選択から作成した場合に回転確認」と選択queryの独立した配列という契約に合わせ、製品側の条件や期待値は変更していない。この単位で全E2Eと性能fileは未実行。最終main反映前には最新コードで全体検証する。ログは一時ディレクトリのcad-block-commands-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次はPropertiesの表示側の生成・接続を分析する。PropertyRows／PropertyPresentation／PropertiesContent／PropertiesViewが共有するread ownerとAppearanceControlsを確認する。AppearanceControlsはDocument外観editorやpaletteにも共有され、Controllerはpaletteを使うため初期化順を先に確認し、表示の組立てにモデル編集commandを混ぜない。section開閉の状態はPropertiesView、対象／共通値の照会はPropertySelection、編集は既存commandに維持し、巨大contextや一律UI更新へ統合しない。

### 前単位のBlock編集生成

前単位はdc45908をdevelopの5fc6a5fへ統合・Push済み。今回はcodex/block-editing-compositionで継続した。週枠使用9%／残量91%で停止条件には達していない。

BlockEditingFeatureへBlockDefinitionEditing／BlockEditorSession／BlockEditingQueriesの生成・接続とhost捕捉／復元adapterを集約した。既存のcatalog・投影・Instance・constraint rebinding・Document ID ownerを共有する。下書き・Session・rollback・queryの所有者は変更せず、同じSessionを各入口から利用する。host捕捉はworkspace.capture→viewport.snapshot、復元はworkspace.restore→既存activateEditingScope→viewport.updateを維持し、model alias／Solverの切替とread cache無効化は従来app入口へ委譲する。viewportは後段生成のためgetterで操作時に読み、生成時のscope／registry／採番／履歴操作は追加しない。app.jsは3,549→3,533行（16行減）、今回の再開から3,652→3,533行（119行減）。

構文562ファイル・単体1,615件・関連E2E199件（2.9分）が成功（全runner exit 0）。関連はblocks／block-geometry-fixed／unified-ui／free-instance／derived-selection-copy／hatching／parameter-dialog-controllerで、file URL起動、入れ子編集、取消、拘束、Parameter、複写、保存再読込を確認した。新単体5件は生成時の遅延と現在registry、入れ子のhost配列・viewport・独立履歴、実Geometry clone／apply／取消でのObject同一性とrevision、stageChildrenのregistry復元と共有query、host捕捉失敗の停止位置を確認する。この単位で全E2Eと性能fileは未実行であり、前単位の結果を最新コードの全件成功として流用しない。最終main反映前には最新コードで全体検証する。ログは一時ディレクトリのcad-block-feature-{check,unit,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次は同じBlock編集ownerを使うBlockDefinitionCommand／BlockCompletionCommandの生成・接続を分析する。開始・取消・確定の各責務は既存commandに維持し、host捕捉、定義反映、scope復帰、確認dialog、Solver／Parameter安定化、履歴と例外の順を保つ。choiceDialogやBlockViewは後段に生成されるため、生成位置とcallback参照時点を先に確認する。編集stateをもう一組作ったり、callbackを巨大contextへ束ねたり、UI仕様／失敗時の復元範囲を変えたりしない。

### 前単位のGeometry readサービス

前単位はdb8ef55をdevelopの2c89a9cへ統合・Push済み。今回はcodex/geometry-read-servicesで継続した。週枠使用8%／残量92%で停止条件には達していない。

GeometryReadServicesへBlockCatalog／InstanceProjection／BlockProjection／GeometryReadModelとGeometry・Dimension・Annotation Appearance queryの生成・接続を集約した。固定containerから既存ownerのAPIを返し、modelやcacheを複製しない。同期read窓と外観memoはGeometryReadModel、Block投影cacheはBlockProjectionに残す。Geometryのworkspace.current、Dimension／Annotationの従来model aliasを読むcurrentSketches、DocumentのBlock registryを別々の入口として維持する。Hatchの解決とprimitive照会は注入し、空間照会・Annotation描画・選択やcommand状態は取り込まない。生成時のscope／view／profile読取りを追加せず、後段の依存は操作時に解決する。app.jsは3,562→3,549行（13行減）、今回の再開から3,652→3,549行（103行減）。

構文560ファイル・単体1,610件・関連E2E205件（2.9分）・性能file全12件（48.1秒）が成功（全runner exit 0）。関連はunified-ui／blocks／sketch-projection／derived-selection-copy／free-instance／hatchingで、file URL起動、投影参照と継承、Block編集、複写、保存再読込を確認した。パンは166msで元の175ms未満の基準内。新単体5件は生成時の遅延、現在registry、実Block／派生投影のObject・参照同一性と入れ子read窓、外観と別のSketch読取り源、同一IDでのscope／定義置換と無効化、Hatch解決の委譲を確認する。新しいfixtureは既存の先祖Sketch制限・parentSketchId・注記継承の形式に合わせ、製品側の規則は変更していない。このコードで全E2Eは未実行。最終main反映前には最新コードで全体検証する。ログは一時ディレクトリのcad-geometry-services-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次はBlockDefinitionEditing／BlockEditorSession／BlockEditingQueriesの生成依存を確認する。現在のread owner、Document IDs、constraint rebindingと共有される入口を使い、下書きとSessionの接続をまとまった責務へ寄せる。viewportを含むhost捕捉／復元、activateEditingScopeのread cache無効化、履歴／失敗復元と採番の時機を維持する。共有ConstraintRebindingやモデル切替を無断でBlock専用へ移したり、早期callbackで後段constを直接捕捉したりしない。

### 前単位のUI更新調整

前単位は294a03bをdevelopのc1119cfへ統合・Push済み。今回codex/application-refreshで継続した。週枠使用7%／残量93%で停止条件には達していない。

ApplicationRefreshへ通常UI更新、Geometry選択更新、Sketch／Properties更新のprofile境界を集約した。Annotation resize選択の同期、Parameter名前空間の準備、refreshAnalysis省略指定、Document名／Toolbar／Tree／Block／Properties／Status／拘束button／翻訳／寸法入力とProperties inertの順序を保つ。選択更新は解析やTree全再生成を行わず、Block dialogが開いている場合だけBlock表示を更新する。appのhoisted入口から委譲し、後段で生成するview／AnnotationDrag／dimension inputは操作時に読取り、生成時には実行しない。新たなmodel／cache／sessionや共通resetは作らない。app.jsは3,591→3,562行（29行減）、今回の再開から3,652→3,562行（90行減）。

構文558ファイル・単体1,605件・関連E2E163件（2.3分）・性能file全12件（47.9秒）が成功（すべてexit 0）。関連はunified-ui／blocks／sketch-permissions／parameter-dialog-controller／command-panel／annotation-display-sizeで、file URL起動も確認した。パンは149msで元の175ms未満の基準内。新単体4件は生成時の遅延、現在の名前空間と選択の更新、選択更新の範囲／dialog条件、ui／tree／propertiesのprofile包含、DOM不在と例外時の停止境界を確認する。最新コードで全E2Eは未実行。前単位の失敗履歴とその後の関連検証を区別し、最終main反映前には最新コードで全体検証する。ログは一時ディレクトリのcad-application-refresh-{check,unit,related,performance}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次はGeometryのread側の生成・接続を分析する。BlockCatalog／InstanceProjection／BlockProjection／GeometryReadModelとGeometry／Dimension／Annotation appearance queryの共有依存を確認し、実際のownerのAPIをまとめる方向で検討する。HatchやAnnotationの空間照会・描画依存まで無条件に一体化せず、currentScopeと従来model aliasを読む時機、read cacheの寿命／無効化、既存Object同一性を維持する。巨大なmutable contextへ移すだけの変更を避ける。

### 前単位の寸法外観受渡し

Geometry dragはb6bae17をdevelopの36e4216へ統合・Push済み。比較用worktreeはarchive済みで、C:/dev/cadのみが作業中。今回codex/pan-draw-queriesで継続した。週枠使用6%／残量94%で停止条件には達していない。

寸法外観の解決と描画への受渡しを整理した。DimensionPresentationのlayer／Selection boundsが解決した外観をラベルと線形／角度painterへ渡す。GeometryAppearanceQueryは表示値の整形をdimensionDisplayStateForAppearanceへ分離し、既存のqueryと解決済み外観の両方から共有する。描画間cacheは作らず、次のdraw、Document／Sketchの外観変更、同一IDの別Objectやscope置換を新しく評価する。従来の単独label／painter／previewの呼出しは外観が渡されなければ従来どおり取得する。描画順・可視性短絡・PNG flags・Canvas状態・precision／affix／公差・保存形式は維持する。app.jsは3,591→3,591行（0行変化）。

構文556ファイル・単体1,601件・関連E2E157件（2.2分）・性能file全12件（48.4秒）・固定3回の性能case（9.9秒）が成功（すべてexit 0）。関連はunified-ui／dimension-prefix／png-export／drawing-order／phase0-characterization／unified-annotationsで、既存画面比較も含む。パンは全性能実行で131ms、固定3回は151／150／135msで元の175ms未満の基準内。基準や期待値は変更していない。最新コードで全E2Eは未実行であり、前単位の583成功・1失敗を全成功へ書き換えない。最終main反映前の最新コードで全体検証する。

変更前のCPU診断は同じ選択／削除／Undo／Redo／ツリー展開／zoom後に3回実施し、normalizeDimensionAppearanceの重複解決を主な負荷として観測した。変更後も描画4回を維持し、合計描画時間は変更前47.6／41.7／39msに対して42.5／35.7／36ms。診断全体の時間にはばらつきがあり、Profiler計測をE2E合格の代用にしない。診断scriptとbefore／afterログは一時ディレクトリのcad-pan-fullstate-profile.cjsとcad-pan-fullstate-{before,after}.log。検証ログはcad-dimension-appearance-{check,unit,performance,pan-repeat,related}.log。全runnerの終了を回収済み。

この単位をCommit／Pushしてdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。次はapp内のupdateUI／updateGeometrySelectionUIの更新進行を分析し、Annotation選択の同期、Parameter名前空間の準備、解析更新の省略指定、各viewの更新順・Propertiesのinert、profileの種別を保つ所有者へまとめる。DOM表示とmodel編集を混ぜず、巨大contextや一律resetへ統合しない。

### 前単位のGeometry drag

前単位は2b9144fをdevelopの54fbaf1へ統合・Push済み。今回はcodex/geometry-drag-compositionで実装した。週枠使用5%／残量95%で停止条件には達していない。

GeometryDragFeatureへGeometryDragSolver／GeometryDragPlan／GeometryDragEditing／GeometryDragと派生Instance entryの生成・接続、preview／finishのprofile接続を集約した。appはbuild／prepare／preview／finish／beginDerivedとcommand／targetConstraintCountを共有し、Annotation／Block／テスト支援も同じ入口を使う。数値進行のWeakMap、snapshot、入力session、復元／onEnd／historyは既存ownerに残し、計算方法・許容値・保存形式・UIを変更していない。app.jsは3,622→3,591行（31行減）、今回の再開から3,652→3,591行（61行減）。

構文556ファイル・単体1,600件は成功（exit 0）。全E2E584件は583成功・1失敗（25.7分、exit 1）。失敗はmiddle-button-pan 178ms（基準175ms未満）。航空機は全96経路・1,872previewを7.5分で成功（最大276.9ms、失敗0）。フィレット3,744preview・オフセット10,296previewも成功した。全体結果を回収後、変更前54fbaf1の独立worktreeと現在版で同じ性能caseを固定3回ずつ順番に比較し、両版とも2成功・1失敗。変更前panは163／177／162ms、現在版は160／150／183msだった。変更前にも同じ基準超過が存在し、panは変更のないCanvasNavigation／Canvas描画経路を通る。今回の分離だけが原因とは判断できないが、全テスト成功や性能問題解消とは扱わない。期待値・性能基準は変更していない。

ログは一時ディレクトリのcad-drag-feature-{check,unit,full-e2e,baseline-performance,current-performance}.log。全runnerの終了を回収済み。新単体5件は遅延読取りとscope置換、実際のplan〜commandによる座標更新と履歴、失敗復元、権限／投影拒否、派生座標変換、例外時のprofile／onEndを確認する。

変更前でも再現する性能問題を明記して責務分離をCommit／Pushしdevelopへ統合する。mainは5ee5f3fを維持し、全体目標は未完了。比較用managed worktreeは検証完了後archiveする。次はpan描画の重複正規化・照会とDOM更新の負荷を測定し、結果に基づいて責務境界を整理する。成功するまで同じテストを再実行すること、基準緩和、描画省略や動作変更で合格させることは避ける。最終main反映前には最新コードで必要な全体検証を行う。

### 前単位のSketch投影

週枠使用2%／残量98%への回復を確認し、5ee5f3fでlocal／originのmain・developの同期とcleanを確認してcodex/sketch-projection-interactionで再開した。現在の週枠は使用3%／残量97%。全体目標は未完了で、停止条件には達していない。今回の単位は作業branchをCommit／Pushしdevelopへ統合・Pushする。mainは停止条件到達時の最終検証後に反映する。

SketchProjectionFeatureへ投影元query／commandの生成・接続、矩形候補取得、旧投影拘束の形状編集guardを集約した。shared queriesと読込時editingは従来の初期化位置・所有者を維持する。source factoryはcommandと同時に生成するがscope等を読まず、後段のoperand変換と矩形照会は操作時に委譲する。staged sources、重複・coverage判定、確定時の再照会、取消・履歴、Sketch権限の短絡と共有node判定、文言、保存形式は変更しない。巨大contextや新cacheは追加していない。app.jsは3,652→3,622行（30行減）。

構文554ファイル・単体1,595件・関連E2E140件が成功（全runner exit 0、E2E1.7分）。関連はsketch-projection／sketch-projection-compatibility-driver／sketch-permissions／command-panel／unified-uiであり、file URL起動も含む。このコードで全E2Eは未実行。新単体4件は遅延依存とscope置換、source共有と確定のObject同一性、権限短絡／共有node／稼働判定、確定時coverage再確認／取消を確認する。ログは一時ディレクトリのcad-projection-feature-{check,unit,e2e}.log。

前単位終了時の候補はGeometry dragのplan／solver／editing／commandの組立て境界だった。buildDragSession／prepare／preview／finishはAnnotationやテスト支援にも共有され、profile処理とCanvas pointerの開始終了も接続されている。共有先・初期化順・失敗復元と履歴の所有を保ち、別の巨大contextへまとめない。現在のSketch投影query／旧形式修復を再分離するだけの変更も避ける。

### 前回の停止・リリース（2026-10-16）

週枠使用51%／残量49%を確認し、指定の停止条件に達したため新たな分離を停止する。この区切りのmain反映と同期を完了して目標を一時停止し、クレジット回復後に再開する。全体目標は未完了。app.jsは今回の開始3,949→3,652行（297行減）。直近の所属照会と寸法描画の整理は3,652→3,652行（0行変化）であり、数百行のcomposition rootへ収束したとは扱わない。

コード最終commitはaa9e3af、develop統合commitは1be84e3。旧入口・未使用alias、Selection／表示照会、Annotation、拘束確定、Toolbar、Tree hover、Canvas描画、Offset／Fillet／Trimの機能組立てを整理した。さらにSketchContextの正規化と所属照会、ConstraintAnalysisの照会入口、寸法描画内のActive判定の責務を整理した。UI・求解方法・保存形式、テストの期待値・性能基準は変更していない。Solverループの試作は取り下げ済み。現在の責務と依存はimplementation-map.mdと正式なモジュール構成を参照する。

最終コードで構文552ファイル・単体1,591件・全E2E584件が成功（すべてexit 0、全E2E23.7分）。全E2Eはdevelopの1be84e3で一括実行し全件成功を確認した。aa9e3afと1be84e3のファイル内容は同一であり、構文・単体も同じコードの結果。以前の失敗や部分検証だけを最終結果として流用していない。航空機は96経路・1,872previewが7.1分で成功（最大237.2ms、失敗0）、パンは164msで175ms未満の基準内。全runnerの正常終了を回収済み。ログは一時ディレクトリのcad-dimension-draw-{check,unit}.logとcad-dimension-release-final-e2e.log。

最終検証後はこの停止／リリース記録以外の実装変更を行わない。この記録をdevelopへCommit／Pushした後、元の明示的な指示に従いmainを最後に反映・Pushする。直ちにdevelopへ戻りmainへfast-forward・Pushし、local／originのmainとdevelopを同期する。codex/composition-entry-audit、codex/constraint-status-observation、codex/dimension-draw-queriesは取り込みを確認してローカル・リモートとも削除し、runtime-version.jsを再生成する。不合格のままリリースする例外判断は不要になった。

再開時はGitの現物、usage、worktree、origin/main／developと祖先関係を確認し、最新developから新しい作業branchを作成する。終了済みbranchを再使用しない。次の候補はSketch Projectionの生成・接続の境界。appのquery（早期）／command／source照会／editing（後段）は生成位置と共有先が異なる。queriesは他機能から使われ、commandはmodel、editingはworkspace.currentを参照する。初期化順とcallbackの参照時点、共有query／保存・編集からの利用先を先に分析し、単に全部を一つのFeatureへ移さない。すでにBasicDrawingToolsへ分離したCenterlineの再分離、巨大mutable context、別の巨大app、行数だけの薄いdelegate分割を避ける。

### この区切りの調査・検証履歴

以下はリリース前の各時点の記録である。「main保留」「未解決」「回答待ち」等は当時の状態であり、現在の最終結果は上記の一括全件成功を参照する。失敗と切り分けの経緯を調査可能にするため保持する。

local／originのmainとdevelopが4859400で同期・cleanであることを確認し、codex/composition-entry-auditで再開した。今回の16単位で旧入口／未使用alias、Selection／表示照会、Annotation、拘束確定、Toolbar、Tree hover、Canvas描画、Offset／Fillet／Trimの機能組立てを整理した。app.jsは3,949→3,652行（297行減、直近Trimは3,658→3,652で6行減）。全体の数百行への目標は未完了。

TrimはTrimFeatureへquery／editing／commandの組立てを集約し、テストfixtureの接続はTrimTestDriver.createFeatureへ分離した。現在scope／倍率と7／倍率のhit幅、Point／寸法拘束の転送、checkpointと失敗段階の復元、既存hookを維持する。構文552ファイル・単体1,587件・読込E2E1件・関連E2E143件成功（142件1.9分＋性能1件4.5秒）。ログはcad-trim-feature-{check,unit,loader-e2e,e2e,performance-e2e}.log。

#### 最新の寸法描画の修正（codex/dimension-draw-queries）

2fa864bの検証結果を110bd4aとしてdevelopへ保存した後、DimensionPresentation.createLayer.drawで同じconstraintのActive判定を何度も取得する箇所を整理した。ObjectをキーにしたMapをdraw内で作り、sort comparatorと色判定に必要な時だけ取得し共有する。draw終了後は保持しない。元のconstraints配列をそのままin-place sortし、非active→activeの安定順、非表示対象の短絡、PNG時flags、Canvas save／restoreと例外処理は変更しない。Sketch切替・Active変更・同一IDの別Objectは次の描画で新しく評価する。app.jsは3,652→3,652行（0行変化）。

構文552ファイル・単体1,591件・関連E2E129件成功（exit 0）。関連はunified-ui／dimension-prefix／png-export／drawing-order117件1.5分、adversarial-authoring-performance全12件48.1秒。パンは161msで元の175ms未満の基準内に入った。テストの期待値や基準を変更していない。ログはcad-dimension-draw-{check,unit,related-e2e,performance-e2e}.log。全E2Eはこの単位では未実行。作業branchをCommit／Push後developへ統合し、最新コードで全体検証を行う。全体検証が成功した場合は元のmain反映指示に従いmainへ最後に反映する。以前の失敗履歴を消さず、最新結果を区別する。

#### 最新developの全体検証結果（2fa864b）

コード最終d66a231をdevelopの2fa864bへ統合・Push済み。main／origin/mainは4859400のまま。最新developで構文552ファイル・単体1,590件成功（exit 0）。全E2E584件は583成功・1失敗（24.0分、exit 1）。航空機は全96経路・1,872previewを7.2分で成功（最大260ms、失敗0）。以前の航空機timeoutは最新全体実行で再現していない。失敗はadversarial-authoring-performance.spec.jsのmiddle-button-panが176ms（175ms未満が基準）だった1件。

コード・基準を変えず、同じ性能file全12件を一度再確認すると11成功・1失敗（49.5秒、exit 1）。同じmiddle-button-panが181msで失敗した。直前のd66a231で同file全12件が成功したことと混同せず、最新の全体実行と再確認は不合格として記録する。d66a231と2fa864bのapp／src／tests／index／tools／specに差分がないことも確認済み。ここから成功するまで同じテストを繰り返さない。全検証成功やmain反映完了とは扱わない。

ログはcad-release-membership-final-{check,unit,e2e}.logとcad-release-membership-performance-rerun.log。各runnerの終了を回収済み。週枠使用49%／残量51%。app.jsは3,652→3,652行（0行変化）。コードの未コミット変更なし。今回の追加変更はこの検証記録のみ。

短いパンのCPU診断5回は127／90／111／123／113msで、各回4回のpreview描画を観測した。2回目以降の描画合計は約43〜44ms。主なCPU処理は寸法外観の正規化とSketchHierarchy.ensure。元のE2Eの選択／削除／Undo／Redo／Tree展開後とは直前状態が異なるため、この診断の成功をE2Eの合格に代用しない。scriptは一時ディレクトリのcad-pan-cpu-profile.cjs、ログはcad-release-membership-pan-profile.log。

次はDimensionPresentation.createLayer.drawのsort comparatorが同じisActiveSketchConstraintを何度も呼び、その先でSketch全体の正規化を繰り返す箇所を分析する。候補は描画ごとに必要なActive判定を一度取得してsort／色判定で共有し、次のdrawで再評価する方法。まだ実装していない。既存constraints配列へのin-place sort、非active→activeの安定した描画順、非表示の短絡、export時のflags、Canvasのsave／restoreと例外時の挙動を維持し、描画中にSketchが切り替わらない前提も確認する。mainは失敗を残した反映への判断待ちとして保留する。

#### 最新の修正と検証（codex/constraint-status-observation）

所属照会の重複取得整理93124c8に続き、SketchContext.membershipQueryでscopeの正規化と要素ごとの所属読取りを分離した。元のelementSketchIdと共通resolverを使い、直接ID／端点／中心／Spline fitPoint／現在Sketchへのfallbackの優先順を維持する。Queryは現在Sketchのfallbackを同期照会単位で捕捉し、次の解析・状態照会では新しく取得する。ConstraintAnalysisは参照有効性の更新後、ConstraintTestDriverは解析更新後に取得し、appはreadSketchMembershipとして接続する。通常のelementSketchIdの正規化順やSolverの数値計算・保存形式は変更しない。app.jsは3,652→3,652行（0行変化）。

構文552ファイル・単体1,590件・関連E2E168件成功（すべてexit 0）。関連はunified-ui／blocks／head-symmetry144件2.2分、sketch-permissions11件11.2秒、航空機1件9.2分、adversarial-authoring-performance全12件55.2秒。航空機は96経路・1,872preview、最大295.3ms、失敗0で元の600000ms制限内に完了した。短い2経路でもelapsedMs以外の全resultが93124c8と一致。ログはcad-membership-query-{check,unit,related-e2e,permissions-e2e,aircraft-e2e,performance-e2e}.log、cad-analysis-membership-aircraft-sample.log。この単位では全E2E未実行。

Solverの内側ループ整理も試作したが、単独の行列ベンチ改善が約2〜3%に留まり採用しなかった。行列2,012件と独立性判定100件で旧結果と一致したが、Solver sourceは93124c8と同一へ戻した。数値アルゴリズムやテスト基準の変更で合格させていない。

以前の失敗は下記の履歴として保持する。現在は同じ2ケースの成功を最新コードで確認できたため、作業branchをCommit／Pushしてdevelopへ統合し、最新の全体検証へ進む。全検証が成功した場合は不合格のままリリースする例外判断を必要とせず、元の明示的なmain反映指示に従いmainを最後に反映する。全体の数百行への目標は未完了。

#### origin/main反映前の検証で保留（2026-10-16）

ユーザーのorigin/main反映指示により、コード最終commit80771ffをdevelopの77e4e19へ統合しPush済み。main／origin/mainは4859400のまま。作業branch codex/composition-entry-auditは80771ffで保持する。全体目標は未完了であり、mainへのリリースも未完了。

最新develop 77e4e19の構文552ファイル・単体1,587件は成功（exit 0）。全E2E584件は582成功・2失敗（31.2分、exit 1）。失敗はadversarial-authoring-performance.spec.jsの「selection, deletion, undo and redo stay responsive on the complete fixture」がselection/blank-rectangle 266ms（基準250ms未満）、constraint-drag-regressions.spec.jsの「aircraft A2 and A3 respond at multiple locations without freezing or losing constraint status」が600000ms timeout。後者はloadのconstraintStatusesForTestをpage.evaluateしている時点で時間切れとなった。

同じ最新コード・同じ基準で失敗2件を再実行して両方失敗（性能はselection/line-pointerdown-up 150ms、基準150ms未満。航空機は同じtimeout）。cleanな前回main 4859400へ一時checkoutし同じ2件を比較実行すると両方成功（9.9分、航空機9.8分、性能のblank-rectangle 249ms・line-pointerdown-up 147ms）。developへ戻しruntimeを再生成して同じ2件を再比較すると両方失敗（性能189ms、航空機10.0分timeout）。コードやテスト基準はこれらの検証中に変更していない。前回版も上限付近だが、最新側で失敗が続き、今回との差分が原因でないとは確認できていない。全成功や既存不具合と断定してはならない。

ログは一時ディレクトリのcad-origin-main-oct16-final-{check,unit,e2e}.log、cad-origin-main-oct16-failed-rerun.log、cad-origin-main-oct16-baseline-comparison.log、cad-origin-main-oct16-current-comparison.log。各runnerの終了結果を回収済み。検証後の変更はこの記録のみ。

追加の切り分け（週枠使用45%／残量55%）では、製品コードやテストを変更せず一時診断を実行した。選択の同じ既存E2Eを固定3回ずつ比較すると前回mainも3回失敗（line-pointerdown-up 219／222／215ms）、最新developも3回失敗（231／215／249ms、いずれも150ms未満が基準）。したがってこの性能失敗は最新差分だけで発生するものではない。CPU profilerを使う別の短い診断でも両版の主な処理は寸法外観の正規化、描画、拘束解析であり、計測自体の負荷もあるため通常E2Eの代替合格結果とは扱わない。

航空機はA2／A3のfraction 0.2、x方向0.5のslow反転経路（各30preview）を同じhookで比較した。elapsedMsのみを除いた全result（全previewの形状・求解結果・拘束状態と最終形状）がJSONで完全一致し、初期拘束状態も完全一致、両版とも失敗previewは0。短い2経路の一致を全96経路の検証に代用しない。最新側の各dragは9,824／9,909ms、前回版は7,978／7,693msで、今回側が遅い計測も得られた。一方、独立した初期拘束状態照会3回は最新436／340／324ms、前回388／408／367msであり、一つの処理の一律な回帰とは特定できていない。航空機全ケースのtimeout原因は未解決。閾値・コード・テスト期待値を変更していない。app.jsの行数は3,652→3,652（0行変化）。

追加ログはcad-{baseline,current}-selection-repeat.log、cad-{baseline,current}-refactor-profile.log、cad-{baseline,current}-aircraft-sample.log（いずれも一時ディレクトリ）。診断scriptも一時ディレクトリのcad-refactor-profile.cjsとcad-refactor-aircraft-sample.cjsで、repositoryには含めていない。全診断processは終了を回収済み、checkoutは最新developへ戻してruntimeを再生成済み。

追加調査から、codex/constraint-status-observationでConstraintTestDriver.createStatusObservationの現在Sketch取得を解析更新後の一度へ整理した。従来はstatus要素ごとのfilterでactiveSketchIdを呼び、SketchHierarchy.ensureによる全Sketch正規化を繰り返していた。同じ同期照会内では対象Sketchは変わらないため、照会ごとに取得し次の照会では更新し直す。通常UI／Solver／保存処理・全返却status・テストの期待値と10分制限は維持する。app.jsは3,652→3,652行（0行変化）。構文552ファイル・単体1,588件・同じ照会を使う対称拘束／短円弧再読込E2E3件成功（4.2秒、exit 0）。照会更新後のSketch取得、照会間の解析／Sketch交換、返却値の独立性を単体で追加確認した。

同じ航空機2経路は修正前の9,824／9,909msから7,194／6,746msとなり、計測時間を除いた全resultは完全一致した。ただし元の航空機全96経路を再実行すると、今回も600000ms timeout（10.1分、exit 1）。停止時点はgeometryDragPathForTestのpage.evaluate中。この変更はcodex/constraint-status-observationへ保存し、develop／mainへは未統合として保持する。局所的な重複取得整理だけでは全ケースの時間超過を解消できなかった。全成功や原因解決とは扱わない。ログはcad-status-observation-{check,unit,related-e2e,aircraft-e2e}.logとcad-status-observation-aircraft-sample.log。全runner終了を回収済み。前回までの比較結果と失敗記録も保持する。

当時、原因調査のためmainを保留するか、不合格結果を記録して反映するかを質問した。未回答のため、不合格のままmainへ反映する判断は行わない。最新コードの全検証が成功した場合は、元の明示的なmain反映指示に従う。今回のCommit／develop Pushとmain反映の成否を区別する。調査継続時は新たな責務分離を始めず、selection操作の描画／UI時間と航空機の拘束状態照会を現物比較して原因を絞る。閾値を上げるだけの対応や、繰り返し成功するまで実行して失敗を隠す対応をしない。必要な修正はdevelopから作業branchを作成し、既存の区切りの履歴を保持する。mainへリリースできた後はdevelopをmainへfast-forwardして両者をPush・同期し、統合済み作業branchを削除、runtimeを再生成する。

責務分離の次の候補は、状態所有と依存を明示できる機能単位から選ぶ。巨大mutable contextや別の巨大appへの移動、行数だけの薄いdelegate分割を避ける。

### 直前のリリース（4859400）

ユーザーのorigin/mainへの反映指示により、codex/reference-image-featureの20単位をdevelopの1bfffa2へ統合・Pushした。コード最終commitは16090aa。app.jsは4,143→3,949行（194行減）。Reference Image入力、Canvas表示操作、Keyboard入力、基本作図の生成・接続、drag補助状態、Sketch切替reset、拘束適用、端点生成などの責務を既存ownerへ整理した。UI／操作／保存形式の仕様は変更していない。全体の数百行への目標は未完了。

最新developの1bfffa2で構文546ファイル・単体1,542件が成功。全E2E584件を実行し、初回は583件成功・1件失敗（26.0分、exit 1）。失敗はadversarial-authoring-performanceのmiddle-button-panが175ms未満の基準に対して175msだった。コード・基準を変えず同file全12件を再実行し、すべて成功（1.2分、exit 0、当該操作160ms）。したがって全ケースの成功を確認したが、一括実行が初回から全成功だったとは扱わない。ログは一時ディレクトリのcad-origin-main-final-{check,unit,e2e}.logとcad-origin-main-performance-rerun.log。テスト本体／worker終了後に専用port8784サーバーだけの終了待ちが残ったため、親子processとcommandを確認してそのサーバーだけを終了し、各runnerの終了結果を回収した。最終検証後はこの記録以外の実装変更を行っていない。この記録をCommit／Push後、mainを最後に反映・Pushし、developをmainへfast-forward・Pushしてlocal／originの両branchを同期する。統合済み作業branchを削除しruntimeを再生成する。

次回は最新developから新しい作業branchを作成する。終了済みcodex/reference-image-featureは再使用しない。次は分離後に残った未参照の旧入口を監査する。node_modules/playwright/lib/transform/babelBundleのbabelParse(code,filename,false)とtraverseでapp IIFE scopeを調べ、未参照140binding中FunctionDeclaration候補16件を確認済み。変数initializerの副作用と区別し、自動一括削除せず関数／依存を現物で検証する。局所scopeと公開hook／コールバック、動的参照の有無を確認し、現役ownerを再分離するだけの変更を避ける。巨大contextや異なる操作の単一stateへの統合を避ける。

### 直前のリリース（2026-10-16）

ユーザーのmain／origin反映指示により、この区切りをリリースする。07024cbを基準にcodex/parameter-edit-guardで16個の責務単位を整理し、コード最終commitはdde227e、develop統合commitは91d532c。app.jsは4,459→4,143行（316行減）。Parameter削除guard、Document下書き／Canvas reset、採番状態、Parameter／外観／PNG／Documentファイルの機能組立て、Offset・Sketch投影・Annotation・Dimension・Blockのテスト支援生成と公開API対応を整理した。

最新developの91d532cで構文536ファイル・単体1,480件・全E2E583件が成功（すべてexit 0、全E2E24.6分）。拘束drag回帰fileは12.5分。ログは一時ディレクトリのcad-refactor-oct16-final-{check,unit,e2e}.log。全runnerが正常終了し、検証後はこのリリース／再開記録だけを変更した。この記録をCommit／Push後、mainへ最後に反映し、developをmainへfast-forwardして両者をPush・同期する。統合済み作業branchを削除してruntimeを再生成する。

全体の数百行への目標は未完了。次回はGitの現物・usage・worktree・origin/main／developの祖先関係を確認し、最新developから新しい作業branchを作成する。終了済みcodex/parameter-edit-guardは再使用しない。次の候補は残るBlock fixtureとUIイベント登録・mode／command接続。すでに一行のfactory接続をまとめるだけの分割を無理に増やさず、状態の所有・開始／更新／確定／取消の依存を整理できる機能単位を選ぶ。巨大mutable contextや別の巨大appへの移動を避ける。

### 前回の停止地点（2026-10-14）

週枠残量59%で停止条件に達したため新規分離を停止。2026-10-14の再開はdevelop 7a1983eを基準とし、63個の区切りのcommitを保持してcodex/interaction-observationで進めた。app.jsは7,734→4,840行（2,894行減）。コード最終commitは7dc83dc、develop統合commitは883e7ef。描画／PNG一時状態、Canvas表示更新のsnapshot、寸法／Annotation／Geometry表示、command対象／Sketch表示方針、Selection照会／identity更新、投影source／legacy fixture、Instance source、メニュー／toolbar／Document設定と入力、固定／拘束操作、テスト支援を責務ごとに整理した。各ownerと依存はimplementation-map.mdと正式なモジュール構成を参照し、区切りは本書とGit履歴に残す。

最新developの883e7efで構文506ファイル・単体1,391件・全E2E583件が成功（すべてexit 0、全E2E25.2分）。長時間のconstraint-drag-regressions全file（12.8分）を含み、過去の部分検証を最終結果として流用していない。ログは一時ディレクトリのcad-refactor-oct14-final-{check,unit,e2e}.log。全runnerの正常終了後、実体を確認した専用port8784サーバーだけを終了した。最終検証後の変更はこの停止記録のみとし、developへCommit／Pushした後、mainを最後に反映して直ちにdevelopをmainへfast-forward・Pushしてlocal／remoteを同期する。統合済み作業branchを削除してruntimeを再生成し、目標を一時停止する。

全体目標は未完了。app.jsを数百行（目安200〜500行）のcomposition rootへ収束させたとは扱わない。未分離の権限guard／hit方針・mode／command開始や操作調整、UI／描画の残る情報取得と、機能ごとの生成／接続・test hookの組立て整理が残る。再開は最新Gitの現物・usage・worktree・origin/main／developの祖先関係を確認し、最新developから新しい作業branchを作る。終了済みcodex/interaction-observationは再使用しない。次の候補はguardSketchEdit／guardSelectionEdit／canCreateInActiveSketch／rejectRootSketchCreationのguard／通知と、ordinarySelectionMode／hitSketchAllowed／hitElementAllowedの照会。SketchContextの権限規則を変えず、拒否時の無変更、default Sketch／operation、短絡／hintとUI順・callback登録とlate constの参照時点を維持する。巨大mutable contextや別の巨大appへの移動、ただの薄いdelegateの再分割は行わない。

### 前回の停止地点（2026-10-12）

2026-10-11に週枠残量97%で再開し、develop 8e7e7c7からcodex/clipboard-placementを作成した。開始時app.jsは11,058行。現在は7,630行（今回の合計3,428行減）で、全体目標は未完了。週枠残量69%を確認したため新規分離を停止。76個の区切りのcommitを保持し、コード最終commit 8e6fc2aをdevelopのcab7c6dへ統合・Pushして最新全体検証を完了した。この停止記録をCommit／Pushした後、mainへ反映し、直ちにdevelopをmainへfast-forwardして両者をPush・同期する。統合済み作業branchはローカル・リモートとも削除し、runtime再生成後に目標を一時停止する。停止条件と手順はsection 1／6に従う。

Hover表示の観測を既存PropertiesTestDriver.createHoverObservationへ分離。既存Geometry一覧／Block投影・外観・Tree強調／Sidebar／Canvas／Block Hoverと表示色／線幅へ接続し、対象なしのnull、検索・Block内Geometryの優先順／短絡、Pointの投影・線端点除外、同一参照照合・constructionと照会順を保持する。独自Geometry／Hover／表示ルールを追加せず、test query時だけ生成して既存API名へ接続。元の処理本体との一致を確認。app.jsは7,652→7,630行（22行減、今回の合計3,428行減）。構文469ファイル・単体1,261件・関連E2E103件成功（exit 0、2.0分）。新規テストはなく、全利用箇所のunified-ui既存E2EでTree／Canvas強調、Point／Block、色／線幅を確認。全テスト本体とworker終了後の専用サーバー終了待ちは当該processを確認して終了し、正常終了を回収。ログはcad-hover-observation-{check,unit,e2e}.log。全E2Eはこの単位では未実行。全体目標は未完了。

最終検証はdevelopのcab7c6dで構文469ファイル・単体1,261件・全E2E560件が成功（すべてexit 0、全E2E24.8分）。ログは一時ディレクトリのcad-refactor-oct12-final-{check,unit,e2e}.log。全テスト本体とworker終了後に専用サーバーだけの終了待ちが残ったため、processの実体を確認してそのサーバーを終了し、同じ実行の正常終了を回収した。0cf13d4の全E2E560件は以前の区切りの結果であり、今回の最終結果は以降のHover観測まで含む最新コードで再実行したもの。b494ab6時点のDXF保存再読込の失敗も保存完了待機の修正後に成功している。最終検証後は停止記録以外の実装変更を行わない。

Sketch Projectionのテスト支援は用途別に分離済み。Reference Imageの状態／import・Block下書きfixtureも分離済み。寸法Appearanceの状態／描画寸法観測も分離済み。円弧半径の描画plan／終端fit・矢印先端も分離済み。寸法色の描画観測も分離済み。Parameterのfixture／状態照会／編集支援も分離済み。外観／複数Properties／固定のテスト支援も分離済み。Document読込fixtureも分離・全体検証済み。Canvasメニュー選択fixture／候補・Hover観測も分離済み。拘束入力／Intent解決支援も分離済み。Geometry ID選択も分離済み。Sketch移動・表示倍率の観測も分離済み。hit観測／Geometry client位置も分離済み。Hover表示観測も分離済み。再開後の次候補はsnap・作図状態など残るテスト支援と診断、入力・mode変更・command開始の既存所有者の境界。生成／編集／観測の依存を巨大contextへまとめず、共有readTestHistory／readTestSelectedGeometryは用途境界を確認して扱う。独自scope／seq／cacheを追加しない。

既存のSpline／Hatch／描画順／Clipboard／派生Instance／Canvas表示支援・render probe・hit／描画／layout／取消の分離を再細分化するだけの変更は避ける。既存ConstraintIntentResolver／ConstraintSelectionQuery／ConstraintOperands／CanvasSelectionとPendingCommandSession／DrawOperationLifecycleの所有を維持する。旧handleConstraintTargetClickは撤去済み。Document初期化・Sketch切替・削除のreset、EscとCanvasメニュー取消は解除対象と順序が異なるため汎用resetへ統一しない。ParameterApplicationのcheckpoint／回復・安定化・Block伝播と成功callbackの表示例外復元範囲も維持する。reloadSharedVersion19のデータ加工は互換性fixtureに留め、製品migrationへ移さない。

共通mode／DOMへのadapterと、注入依存の多いcommandの生成／接続は残る。状態の所有と開始・更新・確定・取消の入口を揃え、巨大contextを渡した別ファイルへ移すだけにしない。再開時はusage、Git状態、worktree、remote main／developと祖先関係、runtime情報を確認する。終了済みcodex/clipboard-placementは再使用せず、最新developから新しい作業branchを作成して継続する。

### 前回の停止地点（2026-10-10）

週枠残量11%で再開し、残量5%で最終検証・統合の余力を確保するため新規分離を停止。develop 3fc42beを基準にcodex/clipboard-transferで2単位を実装した。ClipboardTransfer（c1dc30c）はID再帰置換・拘束座標移動・Block投影再接続、ClipboardPayload（05eecd3）は依存要素収集・拘束選別・コピー値生成を担当する。app.jsは10,977→10,940→10,834行、合計143行減。全体目標は未完了。

コード05eecd3をdevelopへ統合して最終検証済み。構文390ファイル・単体992件・全E2E441件が成功（exit 0、全E2E23.1分）。ログは一時ディレクトリのcad-refactor-oct10-final-{check,unit,e2e}.log。この停止記録をCommit／Pushし、develop先行・main最後で同期して一時停止する。統合後は作業branchをローカル・リモートとも削除しruntime-version.jsを再生成する。

再開時はusage、Git状態、worktree、remote main／developと祖先関係を確認し、最新developから新しい作業branchを作る。次はClipboard sessionと貼付けtransactionの状態所有を整理する。コピー内容・貼付け回数を単なるgetter/setterとして外へ出すだけでなく、コピー／切取り／貼付け成功・失敗の境界を定める。現在は切取り削除失敗でもコピー内容が残り、貼付け回数はsolveAndRefresh前に更新されcatchで巻き戻らない。診断hookによるpayload代入・クリア・照会も存在する。この既存動作を無断で変えず、保存形式やUIの変更と混ぜない。既に分離したClipboardTransfer／ClipboardPayloadは再抽出しない。最終検証後の新しい実装変更はない。

### 前回の停止地点（2026-10-08）

週枠残量49%を確認したため新規分離を停止。コードの最終commitはa936cc2。今回の再開はdevelop 71b139bを基準とし、15個の責務単位のcommitでapp.jsを11,403行から10,782行へ縮小した（621行減）。数百行のcomposition rootを目指す全体目標は未完了。

今回整理したのは、Sidebar、Centerline開始、円中心十字、拘束後の線の潰れ照会、寸法保存変換、履歴復元、Document適用、外観／Block正規化、寸法配置補正、拘束対象の値変換、求解結果表示、外観／可視性照会、注記Parameter編集、記号削除時の依存照会。責務の配置はimplementation-map.mdとspec/architecture/モジュール構成.mdを参照する。

最終検証は構文387ファイル・単体955件・全E2E413件が成功（exit 0）。全E2Eはdevelop上のa936cc2で21.2分、ログは一時ディレクトリのcad-refactor-oct8-final-e2e.log。今回の最新機能を含む現物を検証しており、以前の369件成功記録を流用していない。この記録をCommit／Pushし、developを先に、mainを最後に反映して両者を同期する停止手順を適用する。

再開時はusage tool、Git状態、worktree、remote main／developと祖先関係を確認し、最新developから新しい作業branchを作成する。旧codex/sidebar-lifecycleは統合完了後に削除する。runtime-version.jsを再生成する。次の候補はClipboardの参照付替え・貼付けtransaction、拘束意図の解決／確定・失敗復元、resetModelStateの操作session所有、描画・入力の組立て、installTestHooksの機能ごとのAPI境界。巨大contextを移すだけにせず、入力／出力と状態所有を先に決める。既に分離したDocumentApplication／BlockState／GeometryAppearanceQueryを再抽出しない。

### 前回の停止記録（2026-10-04）

停止条件を週枠残量50%未満へ変更して再開。現在はC:/dev/cadだけがworktreeで、最新main／developは166169a（Sketchをまたぐ閲覧選択の変更を含む）。これを基準にcodex/rendering-policyを作成した。CanvasThemeColorsへ表示色の純粋な補正計算を分離。開始時app.jsは11,271行、週枠残量42%。分離後は11,232行（39行減）。コードcommitはa66067d。週枠残量39%を確認したため新しい分離を停止し、構文368ファイル・単体882件・全E2E369件（19.7分、exit 0）が成功した。develop・mainへ反映して同期し、一時停止する。次回は最新developから新しい作業branchを作成し、残るDocument適用・描画調整・入力の組立て・診断APIを責務単位で整理する。以前の49%停止記録は前回の区切りとして読む。

### 前回の停止記録

週枠残量49%を確認したため、新しい分離を停止して今回の区切りをリリースする。構文367ファイル・単体876件・全E2E367件（19.8分、exit 0）が成功した。サブエージェントは使用しない。全体目標は未完了であり、数百行へ収束したとは扱わない。次回はGitの現物と最新developを確認し、developから新しい作業branchを作成する。

今回の再開では最新develop 4cc11d8を基準に、Canvas／キーボード入力受付、Esc取消の優先順位、作図開始・取消、Sketch投影draft、Spline編集、Construction切替、実行コミット表示、Documentファイル操作と保存状態表示、参照画像準備・配置を責務単位で整理した。app.jsは12,389行から11,252行へ縮小（1,137行減）。各単位のcommitはGit履歴、検証と行数はcomposition-root.md先頭を参照する。

次回の主な候補は以下。行数のために巨大contextへ移すことは避け、状態の所有者と操作APIを揃えてから選ぶ。

- Documentへの読込適用・求解・履歴・checkpoint・表示調整の進行。FileReaderと置換保護はDocumentFileCommandへ分離済み。
- 描画に渡す情報の構成と共通の表示方針。rendererへDocument更新責務を混ぜない。
- 分離済み入力moduleの生成・接続。各commandが所有するdraftと、appに残るpending sessionやmodeの境界を整理する。
- 共通編集・Document reset／restoreの状態更新。
- 約4,200行のinstallTestHooksと診断API。機能ごとの公開境界を定義し、巨大なclosure依存を別ファイルへ隠さない。

画像準備はReferenceImageImport、配置はReferenceImageCommandが担当する。準備完了時の現在scope・Sketch・viewportを使う既存動作を保持した。DocumentStatusViewは履歴snapshotから状態を表示し、終了・置換保護は実データを照会する。この区別を維持する。

mainは最後に反映し、developとlocal／remoteを同期する。現在のworktreeはC:/dev/cadのみ。統合前には毎回git worktree listで所在を確認する。過去の全E2E327件成功は4ead051時点の証拠であり、今回の検証結果とは区別する。
