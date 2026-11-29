# app.jsの現在の責務境界の再監査

追記（2026-11-30、Toolbar履歴接続）: 実履歴featureからToolbarが三操作を選ぶ接続に変え、app.jsは633行／非空白585行・root301束縛となった。以下の表は元の634行時点のsnapshotであり、現物の最新検証は[再開手順](refactoring-policy-and-resume.md)を参照する。

追記（2026-11-30、Document操作接続）: 以下の数値と全E2E証跡は6679a0d時点の監査snapshotである。その後、既存Documentテスト支援から保存・履歴操作のreadonly参照を返し、Hatch／描画順支援が必要分だけ受ける接続を追加した。この単位時点のapp.jsは634行／非空白586行であり、最新単位の検証範囲は[再開手順](refactoring-policy-and-resume.md)に記録する。以前の全E2E結果を今回の変更後の全体検証とは扱わない。

基準コードはdevelop 6679a0d6915c05d18405413ae70308f453602346（コードcommit 5e639212c4362618baaa126a9d6bc827d8d0cd19）。2026-11-30に現物を確認した。この文書は完了を宣言せず、残る接続と200〜500行の目安の扱いを判断する根拠をまとめる。

## 現物の構成

| 対象 | 物理行 | 非空白行 | 責務 |
| --- | ---: | ---: | --- |
| app.js全体 | 634 | 586 | 機能の生成・接続・起動と条件付きテスト組立て |
| createTestApi本体（488〜614行） | 127 | 127 | 各driverの選択・依存接続・公開recordの組合せ |
| 上記factory本体を除く部分 | 507 | 459 | 起動段階、共有参照、遅延接続、bindと開始 |

507行にもtest factoryの登録呼出しと段階コメント・空行を含む。この内訳へ集計範囲を変えることで「app.jsが500行以下になった」とは扱わない。全体の物理行は634行であり、目安200〜500行には届いていない。

rootは164文・304束縛。構築339非空白行、別名と設定66行、bind8行、その他の呼出し21行、開始12行、test factory127行。通常起動側のarrow callbackは42個、別にcreateTestApiというnamed factoryが一つある。未使用のroot bindingはゼロ。通常起動側に直接の代入・update式・if文・三項分岐は見つからない。

ASTは構文の監査であり、calleeやcallbackが何を実行するかまで証明しない。下の所有者と、実行時の引数・操作・保存・失敗境界の検証を組み合わせて判断する。

## 所有者と操作入口

| 責務 | 実体・状態の所有と生成集約 | rootが接続する入口 |
| --- | --- | --- |
| Documentと現在のWorkspace | DocumentState・EditingWorkspaceをDocumentWorkspaceが生成。ParameterとSketchも同じWorkspaceを参照 | createDocumentWorkspace、createReadContext、createEditingScope |
| 編集scope・Solver・拘束挿入 | DocumentWorkspaceのediting recordがbinding・初期Solver・dimensionQueries・insertionを保持 | scopeのclose/reset callbackと各featureへの実actorの受渡し |
| 作図・pending・preview・mode | BasicDrawingToolsとCanvasInteractionFeatureがDrawingPreview・pending・lifecycle等を組み立てる | 作図featureの生成、遅れて完成するcommandへの接続 |
| Canvas表示・入力・scheduler | CanvasFeature／CanvasDisplayと既存rendering・UI・入力actor | Browser→Workspace→session→sceneの段階生成、入力bind |
| Selection・削除・Clipboard | CanvasSelection、SelectionEditingFeatureと各操作command | 選択actor、履歴・求解・通知capabilityの受渡し |
| 求解・参照妥当性・拘束の確定 | SketchSolvingFeature、ReferenceConstraintState、ConstraintEditingとcommand | 初期Solverとbound editingの区別を保った共有サービスの受渡し |
| Sketchの編集・投影・移動・Tree | SketchEditingFeature／SketchProjectionFeatureと操作・表示actor | 各段階の生成、相互commandとViewの遅延接続 |
| Block編集・draft・layout | BlockEditorSession、BlockEditingFeature、BlockLayout | 生成、Properties panel接続、外部consumerへの同じlayoutの共有 |
| Parameter編集・適用 | ParameterNamespace／ParameterApplication／ParameterEditorをParameterEditingFeatureが接続 | 遅延picker、履歴、Block propagationと求解の接続 |
| 注記・Properties・UI更新 | AnnotationFeature／PropertiesDisplay／PresentationFeatureと既存UI actor | 選択・照会・操作commandとDOM環境の受渡し |
| 保存候補・復元・ファイル状態 | DocumentSnapshot／DocumentLoading／DocumentApplicationとDocumentFiles／DocumentFileFeature | persistenceとHistory、fit、Browser環境、起動の接続 |
| Undo／Redo | EditHistory・HistoryController・HistoryRestoration。DocumentとBlockの履歴を区別 | 共有record入口、Block編集履歴生成、各UI入口の接続 |
| 新規Documentのreset | DocumentEditingResetが各actorの既存resetを順序立てる | 最終actor生成後のbind。test公開と起動resetより前に完成させる |
| 計測と診断 | InteractionProfiler／CanvasRenderProbeと各diagnostics | 時計・カテゴリ等の環境と診断支援の接続 |
| Browserテスト | 各TestDriverがfixture・観測・操作支援を所有。BrowserTestApiが公開recordを構成 | testモード時のdriver選択と固有capabilityの接続 |

該当する生成入口は既存のsrc/application、状態と操作はsrc/document・editing・commands・parameters、計算／照会はgeometry・constraints・solver、表示はui・rendering、保存はpersistence、計測はdiagnostics、テスト支援はtestingへ置く。Canvasの複数段階の組立ては既存application/canvasへまとまっている。責務が明確になる変更がない単なるフォルダ移動は行わない。

## 残るcallbackと初期化順

42個のarrowは、storage／時計／runtime versionなどの環境、viewport・current scopeなどの実行時照会、未完成commandやViewへの遅延接続、既存操作の委譲、後から完成するcapability recordの生成に分類できる。rootがGeometryを計算したり、Document配列やSelectionを直接書き換えたりする処理はない。

例えばpickDimensionは後で作るExpressionInputControllerへ、描画観測は後で作るGeometryとDimension layerへ委譲する。readKeyboardOwnersやPropertiesのread-optionsは、対応する入力やcommandが完成した時点で実actorを渡す。constructor列を一括で別fileへ移すと、これらの時機とguardが見えにくくなる。

共有serviceは実actorへの参照であり、model・Selection・scopeのsnapshotではない。Workspace.currentとbound editing、初期Solverと後のbinding.solverを同一視しない。Documentのread contextとload application、resetの準備と最終bind、Blockの編集生成とView公開はそれぞれの段階を維持する。

## 追加分離の評価

- Canvas入力とToolbarのコマンド表を共通の大きなrecordにまとめるだけでは、rootの対応付けが別の表へ移り、利用する機能の所有者は変わらない。現状では採用しない。
- DocumentWorkspaceのediting recordはすでに四つの実actorをまとめている。これをさらにSolving側へ重ねて公開するだけの案は、初期Solverとbound scopeの区別を複雑にし、同じ依存の別表現と追加APIを増やすため、実consumer側の責務上の利点が明らかになるまでは採用しない。
- createTestApiを全driver registryと巨大contextへ置き換えるだけでは、127行が移るだけで依存が不明確になる。既存方針のままでは採用しない。
- 名前の短縮、複数行の詰込み、空行削除を責務分離の成果として扱わない。

500行以下へ進めるなら、これらの制約を保った新しい機能境界の設計が必要である。現在の公開APIを包むだけの小分けを重ねることを、進捗のための既定路線にはしない。

## 作図コマンド参照を共有する案の一時試作

基準develop e929b54b8eea3e45cc5efdde957c4044cacceaf2に対し、実コードを変更せず、起動時のscriptを一時ファイルの内容へ差し替えて比較した。既存BasicDrawingToolsが保持するcenterline・fillet・trim・splineの四actorをreadonly recordへまとめ、Canvas入力とToolbarへ渡す案である。外部のBlock・投影・寸法・Offset等はこのrecordへ混ぜていない。

| 指標 | 現行 | 試作 |
| --- | ---: | ---: |
| app.js物理行 | 634 | 635 |
| app.js非空白行 | 586 | 587 |
| rootの束縛 | 304 | 305 |

構文compileと実browserの比較では、CanvasCommandInputs・DrawingCommandInput・ToolbarViewを含むfactory43回の引数・参照関係と、公開test API204項目が一致し、起動時のerrorはなかった。これは起動と接続の比較であり、この未採用案に対する全単体・全E2Eの成功を示すものではない。

試作ではproducer側へactor参照の新APIを一つ、consumer二箇所へ追加の受取りとfallback対応を置く必要があった。所有するmodel状態や操作の実装は変わらず、外部featureとの接続も残る。さらに四actorの一括取得は、Toolbarが利用しないTrimの準備まで要求する。consumerごとにrecordを分けるなら、この不要な依存は除けるが、さらにAPI面と対応付けが増える。

この案は追加の間接化に対して責務上の利点が小さく、目安500行にも近づかないため採用しない。空行や改行を詰めて行数を減らすこともしない。試作の実装はTEMP内だけに置き、Gitの実コードへは含めていない。検討後も実アプリは634行で、既存の711 tracked入力と二つのローカルfixtureは全E2E成功時から不変である。

## 現在までの検証

コードcommit 5e639212に対して、構文641ファイル・全単体2,766件・全E2E589件（全50file、25.4分）が成功。713入力と開始HEADを固定し、全spec一覧一致、filter三つ未設定、CLI exit 0、server listener 0、last-run passed／failedTests空を確認した。GeometryReadModelとproduct／test factory40回の引数・参照関係、公開test API204項目の順序・descriptor・関数名・引数数も旧／新で一致した。

713入力のうち追跡中の711入力は検証済みコードcommitのblobと、Git管理外の既存fixture二件は全E2E時のraw SHA-256と照合する。Git管理外fixtureを新しくGitへ含めたり、変更したりしない。

develop 6679a0d6の全treeはコードcommit 5e639212と一致し、local／tracking／実際のorigin/developが同じcommitを指す。mainはbb01203のままdevelopの祖先である。両worktreeの実行versionは各HEADを示し、未コミット変更はない状態を確認した。この再監査はコードを変更せず、同じコードへの既存検証を根拠とする。

## 未完了の判断

機能別の責務分離と既存動作の検証に対しては上記の根拠がある。一方、app.js全体の200〜500行という目安は未達であり、これを達成済みとはしない。634行を過不足のない最終境界として採用するか、500行以下へ新たな機能境界を設計して進めるかは、完了方針として区別する。

方針が決まるまでは全体目標をactive・未完了のまま保持する。mainの追加反映はテスト失敗が理由ではなく、合意した「最後に反映」の段階に達していないため保留する。週枠残量2%未満時の停止・検証・Commit・Push・main最後・develop同期の手順は変更しない。
