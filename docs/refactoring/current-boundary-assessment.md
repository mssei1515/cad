# app.jsの現在の責務境界の再監査

基準コードはdevelop 636c8d954f17b214b579ac8d5c97a5892434700e（実装commit 5d08f548364fbfdb5f784a0971472f38e68ee3bc）。2026-11-30の全体検証と並行して現物を再監査した。Documentテスト支援の操作接続とToolbar履歴接続を含む。2026-11-30にユーザーが633行の構成を今回の区切りとして採用し、mainへのマージ・Pushを承認した。本書はその責務境界と検証の根拠をまとめる。

## 現物の構成

| 対象 | 物理行 | 非空白行 | 責務 |
| --- | ---: | ---: | --- |
| app.js全体 | 633 | 585 | 機能の生成・接続・起動と条件付きテスト組立て |
| createTestApi本体（487〜613行） | 127 | 127 | 各driverの選択・依存接続・公開recordの組合せ |
| 上記factory本体を除く部分 | 506 | 458 | 起動段階、共有参照、遅延接続、bindと開始 |

506行にもtest factoryの登録呼出しと段階コメント・空行を含む。全体の物理行は633行であり、集計範囲を変えて500行以下になったとは扱わない。当初の目安200〜500行には届かないが、ユーザーの最新判断により633行を今回の最終構成として採用する。

rootは164文・301束縛。構築339非空白行、別名と設定65行、bind8行、その他の呼出し21行、開始12行、test factory127行。通常起動側のarrow callbackは42個、別にcreateTestApiというnamed factoryが一つある。未使用のroot bindingはゼロ。通常起動側に直接の代入・update式・if文・三項分岐はない。ASTは構文の監査であり、calleeやcallbackが何を実行するかまでは証明しない。所有者、実行時の引数、操作・保存・失敗境界の検証と組み合わせて判断する。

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

構文上の即時参照だけでは循環componentはゼロで、遅延参照を含めると82文からなるcomponentが一つある。これは静的な参照graphの結果であり、82文を一つのownerへ移す指示でも、constructorがcallbackを即時実行しないことの証明でもない。段階ごとの公開・bind・startと実行時queryを確認して境界を切る。

## 追加分離の評価

| 候補 | 利点 | 増える依存・失う見通し | 今回の扱い |
| --- | --- | --- | --- |
| 全TestDriverへDocument操作を一括配布 | rootの個別接続をまとめられる | loadや履歴観測を使わない支援にも渡し、消費するcapabilityが不明確になる | 採用しない。既存operationsからHatchは三操作、描画順は四操作だけを選ぶ |
| 作図actorの共有record | Canvas入力とToolbarの対応表を共有できる | Toolbarが使わないTrimの準備に依存し、追加APIが必要 | 過去の試作では634→635行となり未採用 |
| Document編集recordとSolving recordの重ね合わせ | constructorに渡す表記を短縮できる | 初期Solverとbinding.solver、Workspace.currentとbound editingの区別が見えにくくなる | 実consumer側の責務上の利点が明らかになるまで追加しない |
| rootの各段階をそのまま別fileへ移す | app.jsだけの行数は減る | 後段constを読むcallbackと公開→bind／start順、循環した依存を隠す | 単純移動として採用しない |
| Browser bridgeの組立てを独立させる | テスト起動を通常起動から切り離して検証できる | 現127行を全driver registryと巨大contextへ移すだけでは所有境界が改善しない | 全ownerを詰めない具体的な境界の設計が必要。未採用 |

現在rootに残るのは、環境・実actorの構築、後段への遅延接続、公開と起動の順序である。わずかな行数のために中継APIや全体contextを増やすことを既定路線にしない。500行以下へ進める場合も、実consumerが必要な責務をまとめられ、状態・例外・初期化時機の所有が明確になる単位を先に示す。

## 過去の未採用試作（基準634行）

基準develop e929b54b8eea3e45cc5efdde957c4044cacceaf2に対し、実コードを変更せず、起動時のscriptを一時ファイルの内容へ差し替えて比較した。既存BasicDrawingToolsが保持するcenterline・fillet・trim・splineの四actorをreadonly recordへまとめ、Canvas入力とToolbarへ渡す案である。外部のBlock・投影・寸法・Offset等はこのrecordへ混ぜていない。

| 指標 | 現行 | 試作 |
| --- | ---: | ---: |
| app.js物理行 | 634 | 635 |
| app.js非空白行 | 586 | 587 |
| rootの束縛 | 304 | 305 |

構文compileと実browserの比較では、CanvasCommandInputs・DrawingCommandInput・ToolbarViewを含むfactory43回の引数・参照関係と、公開test API204項目が一致し、起動時のerrorはなかった。これは起動と接続の比較であり、この未採用案に対する全単体・全E2Eの成功を示すものではない。

試作ではproducer側へactor参照の新APIを一つ、consumer二箇所へ追加の受取りとfallback対応を置く必要があった。所有するmodel状態や操作の実装は変わらず、外部featureとの接続も残る。さらに四actorの一括取得は、Toolbarが利用しないTrimの準備まで要求する。consumerごとにrecordを分けるなら、この不要な依存は除けるが、さらにAPI面と対応付けが増える。

この案は追加の間接化に対して責務上の利点が小さく、目安500行にも近づかないため採用しない。空行や改行を詰めて行数を減らすこともしない。試作の実装はTEMP内だけに置き、Gitの実コードへは含めていない。この試作の検討時点では実アプリは634行で、既存の711 tracked入力と二つのローカルfixtureは当時の全E2E成功時から不変だった。現在の633行とは区別する。

## 最新の検証

単体・構文・起動確認は、5d08f548で成功したコードと基準636c8d95の全tree一致、Git管理外の二fixtureのSHA-256一致を確認して再利用した。全E2Eはこの最新コードで改めて実行した。製品・test・loader・設定・検証toolの713入力と開始HEAD、全50fileのCLI一覧、filter三つ、終了receiptとlast-runを照合した。Git管理外fixtureを新しく追跡したり変更したりしない。

最新コード636c8d95に対する性能回帰を含む全E2E589件（全50file、23.2m、exit 0）が成功。713入力と開始HEAD不変、全spec一覧一致、filter三つ未設定、receipt exitCode 0／listeners 0、last-run passed／failedTests空を確認した。構文641ファイル・全単体2,769件・関連単体53件、起動5条件とnative factory42回／公開API204項目の比較は、直前の実装5d08f548と636c8d95の全tree一致および二つのローカルfixture不変を確認して再利用した。この単位では製品・testの変更と単体の再実行は行っていない。ユーザーはこの検証済みの633行の構成を採用し、mainへの正式反映を承認した。

## 今回の完了境界と今後の開発

ユーザーは633行の構成で今回のリファクタリングを一区切りとした。200〜500行は当初の規模の目安として残し、500行以下への削減は今回の完了条件としない。通常起動の生成・接続と条件付きtest bridgeは、現状の各ownerの境界で保持する。

mainへ正式反映した後はdevelopを同じrelease merge commitへ同期し、local／tracking／実際のoriginの一致と実行versionを確認する。将来の機能追加では、上表の利点と依存上の負担を評価し、実際に必要な範囲から整理する。今回の完了後に、行数削減だけを目的とする分離を自動継続しない。
