# Canvasのapplication組立て

このフォルダはCanvasの表示・照会・入力・選択を既存ownerへ接続する。既存namespaceを維持し、CanvasFeatureを段階生成の入口にする。

| モジュール | 責務 |
| --- | --- |
| `canvas_feature.js` | 同じBrowser／モデル／interaction／sessionをmenu・描画・表示の各生成段階で共有 |
| `canvas_display.js` | Viewport、surface、描画、寸法表示、scene各層の段階的な生成・接続 |
| `canvas_hit_interaction.js` | 共通sceneのhit照会、作図向け照会の準備・公開、press／hoverの接続 |
| `canvas_interaction_feature.js` | Selectionと操作session、Pointer／Keyboard入力の生成・公開・bind |
| `canvas_command_inputs.js` | 各command入力の組立て、pointerとkeyboardへの接続 |
| `canvas_context_interaction.js` | Canvas context menuの候補・選択・操作との接続 |
| `canvas_selection_feature.js` | Selectionの照会・権限・表示・resetの接続 |
| `rectangle_selection_feature.js` | 矩形照会と通常選択・投影／Instance選択の経路の接続 |

Geometry・Document・Selection・command・drag等の状態と計算は各層の既存ownerが持つ。DOM部品は`src/ui/`、描画器は`src/rendering/`、モデルの編集やsessionは`src/editing/`へ置く。全体の可変contextや各状態のコピーをここに作らない。

Sketch／Block／Document等の機能組立ては親のapplication層に残す。アプリ共通shortcutを含むKeyboardInputも親に残し、Canvasだけの機能として扱わない。

classic scriptのnamespace方式を使い、読込順はrepository直下の`index.html`が明示する。ファイル配置を変える際は構文検証の一覧と、ソースを直接読む既存テストも同時に更新する。相対パスに依存する実行時importや新しいloaderは導入しない。

CanvasFeature.prepare → createForBrowser → createForWorkspace → createOperationSessionsの順に必要な役割をそろえる。menuはWorkspace段階、描画準備と表示はsession段階が返す入口で生成する。各段階の開始はapp.jsに残し、途中で他ownerを準備する既存の順を変えない。各入口は実actorとreadonlyな接続だけを持ち、状態の所有は既存ownerへ委譲する。

CanvasFeatureのprepareRenderingForSceneはRenderProbeと描画準備を元の順に生成する。返すprepareViewで同じsessionのpointer schedulerと表示を生成し、createViewportで同じschedulerのflushをViewportへ接続する。createWorkspaceは同じprobeの寸法計測と同じdrawCanvasを入力・表示へ渡す。各段階の開始はrootに残し、入力callbackは実行せず保持する。rawのprepareRendering／createDisplayと既存各ownerの生成・公開・guardは維持する。

操作session段階のcreateSelectionForEditingはSelection表示／クリアの準備→固定拘束照会→Offset元形状Selectionの順に既存ownerを接続する。固定照会はDocumentWorkspace.readEditingScope、Offsetは渡したeditingScope.currentを操作時に読み、混同しない。返すhighlight・documentReset・fixedState・offsetは実actorで、通常SelectionのクリアとOffsetのresetは独立したまま。

Viewport段階のcreateSceneWorkspaceは実WorkspaceとcreateSceneを返す。createSceneは作図・drag・拘束operand・Selection・Instance・投影・navigationの機能参照から既存sceneの照会を接続し、実sceneと、そのsceneに結び付くcreateLayersを返す。layer段階は同じprepareHatchFrameとInstanceを使い、注記・画像・previewを既存ownerへ委譲する。他機能の生成を挟む開始位置はrootに残す。raw Workspace／scene／layer APIと各actorの同一性は維持する。

scene段階のstartContextInteraction／bindInputは、そのsceneのViewport・固定拘束・operand・Instanceと、同じBrowser Canvas・navigation・scheduler・flush・PNG command query・寸法入力を既存start／bind factoryへ接続する。機能固有のcommandとcallbackはrootが選ぶ。gesture factoryはそのまま渡し、keyboard ownerは既存factoryが必要とする時点で一度呼び、同じ寸法controllerを加える。既存のstart／bind順・返値・原例外と実actorを保持する。Browser用接続recordは同じCanvasの表示・入力に関する参照に限定する。

scene段階のstartContextScene／bindSceneInputは、同じ実context sceneを受け取り、startと最上位owner照会を接続する。描画ownerの正規化には既存DrawingOrder.drawingOrderOwnerの実関数を渡す。rootはscene内部の関数を個別に取り出して接続せず、同じcohortを両入口へ渡す。既存startContextInteraction／bindInputも明示関数を受けるAPIとして維持する。

scene段階のcreateOffsetForAuthoring／createCenterlineWithPreview／createStartup／createAnnotationEditorは、同じviewのctx・surface・寸法表示／入力・geometry・Canvas hostを既存ownerへ接続する。生成とstateは作図・presentation・注記ownerが保持し、rootが元の位置で各段階を開始する。hostはeditor生成時、versionは既存startupが必要な時点で読む。private browserViewは同じCanvasの表示・入力用参照に限定し、全体app contextは持たない。

CanvasFeatureのscene段階createHitScene／createSelectionFrameは、同じ注記bounds・寸法traversal・Instance・投影・Canvas・Selection clear・presentation・scheduler・PNG queryを既存hit／Selection frame factoryへ接続する。rootが元の生成位置でfactoryとhit scene・drag query・作図／Offset previewを渡す。factoryのbare receiver・引数数・実返値・原例外を保持し、recordDrawは描画時に同じ実schedulerの現在のmemberをゼロ引数で呼ぶ。実Workspaceのreadonlyなtraversalを保持し、各state・先行公開・raw APIとUI・保存v26を維持する。Canvasのprivate view参照は増やさず、拘束編集・Properties等の他機能組立ては親のapplication層に残す。
