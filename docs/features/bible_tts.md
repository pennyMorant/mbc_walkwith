# Bible TTS

状态：App 本地圣经文字朗读、后台延续与原生媒体控制已接入

## Feature Goal

让会友在 App 内听本地圣经文字朗读。这里的 TTS 是读文字圣经，不是播放音频圣经资源。

## Non-Goals

- 不是音频圣经播放。
- 不需要后端参与普通朗读。
- 不上传用户朗读内容。
- 不把 TTS 状态同步成后端最终状态。

## Owners

- Feature owner：App bible feature（`apps/mobile/lib/features/bible/`）。
- Lifecycle owner：App TTS service/controller。
- Text owner：Bible content domain and local Bible data source。
- Surface owner：Study reader screen。

## Source Of Truth

App 本地拥有：

- 当前经文文本。
- 阅读位置。
- TTS 播放状态。
- 朗读语言和语速设置。

后端未来可以拥有授权版本目录或同步设置，但普通朗读状态不属于后端。

## State Model

TTS 状态：

- `idle`
- `loading`
- `speaking`
- `paused`
- `stopped`
- `interrupted`
- `error`

## Capability Contracts

使用：

- tts playback：系统 TTS engine。
- local storage：阅读设置和最近位置。
- bible content：本地圣经文本和版本元数据。

## App Surface Boundary

App reader 可以：

- 选择章节或经文。
- 触发朗读。
- 暂停、继续、停止。
- 调整语速。
- 展示当前朗读状态和错误。
- 在 Android 通知栏和 iOS 锁屏/控制中心显示当前书卷、章节、经节与版本。
- 通过系统媒体按钮播放、暂停、停止、上一节和下一节。

Reader UI 不直接拥有 TTS engine。它只调用 TTS controller/service。

阅读页的朗读入口和控制：

- 没有朗读进行时，阅读页不显示朗读面板；顶部栏有“朗读圣经”按钮（图标加
  tooltip），从当前可见的第一节开始朗读。章节没有经文或是只供参考的译本时不显示。
- 朗读进行中（`BibleTtsState.isUnderway`：loading、speaking、paused，或停在
  interrupted/error 等会友继续或关闭的状态），顶部栏的朗读按钮隐藏，阅读页底部
  停靠一条控制条：在章节下方、系统底部安全区之上，不遮住最后一节和章节导航。
  控制条显示正在读的经节或错误，以及语速、上一节、播放/暂停、下一节、停止。
- 停止或读完本章后控制条收起，朗读按钮回来。控制条滑入滑出；系统开启减弱动态
  效果时直接出现和消失。
- 语速从 0.75x、1x、1.25x、1.5x 中选（`bibleTtsSpeedChoices`，以
  `bibleTtsDefaultRate` 为 1x），仍由 reader settings 保存。
- 本章人物和地名移到顶部栏末尾的菜单，顶部栏最多四个操作，章节标题不被挤掉。

## Admin Web Surface Boundary

普通 Bible TTS 没有管理 Web 操作。

未来如果管理圣经版本授权或文本包，属于 Bible content domain 和 backend/admin content workflow，不属于 TTS playback 本身。

## Backend Service Boundary

普通 TTS 不需要后端。

后端只在未来场景参与：

- 圣经版本授权目录。
- 文本包发布。
- 学习辅助或同步阅读进度。

## Side Effects

- 系统 TTS 播放。
- 本地设置写入。
- 可能的音频焦点或系统中断处理。

## Lifecycle And Recovery

TTS service 必须处理：

- start。
- pause。
- resume。
- stop。
- interruption。
- dispose。
- 阅读页面退出和 App 切入后台时继续当前朗读；阅读页只在同一译本、同一章节且同一
  阅读来源（`BibleReadingSource`）时绑定全局状态，恢复播放状态、经节高亮和自动
  滚动。译本或来源不同的阅读页（例如个人阅读页开始朗读后返回同一章的计划当天，
  或 App 语言在阅读页打开时改变、阅读页换成另一译本；各译本的经节 id 相同）不把
  这次朗读当作自己的：显示未开始朗读，上一节/下一节不移动它，原来的朗读在后台
  继续；它的播放从自己可见的经节开始新的朗读，并停止原来的朗读。新打开的阅读页
  在译本确定后检查：不是正在朗读的经文就停止朗读。
- TTS 与讲道共享唯一 `audio_service` media session；开始其中一个时必须停止另一个，
  系统媒体按钮始终路由到当前 owner。
- 通知栏显式终止会释放当前系统 TTS engine；页面再次播放时重新创建 engine 并重新
  激活 Android 媒体按钮路由，使同一 App 会话内可以可靠地重新朗读。
- language unavailable。朗读语言取自正在读的内容包的语言（manifest 的 `locale`），
  不按 App 语言或译本 id 推断。
- text missing：整章没有经文才报错。译本缺的单节（例如 WEB 的使徒行传 8:37，内容包里
  文本为空）跳过不读，上一节/下一节也越过它。
- 暂停、停止、切换章节或新朗读 intent 必须使旧 run 失效；旧 engine completion
  不能覆盖新状态，也不能在异步配置完成后继续开口。等待共享 media session（正在停止
  讲道）的朗读同样取消：期间停止就不再开口，期间另起朗读只读最后一次。
- `loading` 期间播放、经节切换和语速入口保持禁用，只保留停止动作，避免并发配置
  系统 engine。
- controller 已发布为 `error`/`interrupted` 的预期异常由 reader session 消化，
  UI 显示本地化恢复提示，不能形成未处理 Future。
- 每节开始朗读时按当时已确定的账户记录本地阅读进度；账户加载中或会话恢复失败时
  不记录。朗读阅读计划当天的经文不记录（不移动“继续阅读”），与阅读页同一规则：
  阅读来源 `BibleReadingSource` 由路由决定，页面和朗读都经
  `BibleReadingProgressRecorder` 记录。写入失败由 `StudyAnnotationActions` 报告一次，朗读继续，不形成未处理
  Future。
- 朗读归属开始朗读的账户：另一个账户确定后（登出、换人登录、令牌失效）朗读停止，
  旧会话不再为新账户记录进度。见 `docs/sdk/bible.md`。

系统中断后，状态必须回到 `paused`、`interrupted` 或 `error`，UI 给出恢复动作。

系统 engine 朗读某节失败时（Android 只回调 `speak.onError`，flutter_tts 4.2.5 不会
完成等待中的 `speak`），`FlutterTtsPlaybackEngine` 用注册的 error handler 让这次
`speak` 以 `TtsSpeakFailed` 失败；controller 停在该节，状态为 `interrupted`
（`tts_interrupted`），会友点播放从该节继续。这是系统 engine 的普通失败，不上报。

## Error Model

稳定错误：

- `bible_text_missing`
- `tts_engine_unavailable`
- `tts_language_unavailable`
- `tts_interrupted`
- `tts_start_failed`
- `tts_disposed`

## Main Logic Chain

```text
reader selects chapter or verse
-> App creates speak intent
-> Bible local data source returns text
-> TTS controller validates language and text
-> TTS capability starts system speech
-> controller updates speaking state and current verse metadata
-> shared media session publishes native notification/lock-screen state
-> UI shows controls and progress
```

## Failure Chains

必须验证：

- 章节文本缺失。
- 系统没有对应语言。
- Android/iOS `setLanguage` 返回 `0` 或 `false`，而不是只抛异常。
- 播放中被系统中断。
- Android 系统 engine 朗读失败（`speak.onError`）。
- 用户离开阅读页面后继续朗读，App 级 service dispose 时才停止。
- 重复点击播放。
- 暂停后恢复。
- 通知栏播放、暂停、停止、上一节和下一节。
- TTS 与讲道互相切换时旧 owner 被停止，且系统按钮不会路由到旧 owner。

## Verification Checklist

- TTS 不是音频圣经播放。
- UI 不直接调用底层 TTS engine。
- 本地文本来源清楚。
- lifecycle owner 唯一。
- 只存在一个共享 media session，没有第二套 Android media service。
- 错误有恢复动作。
- 阅读页空闲时没有朗读面板，只在朗读进行中显示底部控制条，且不遮住最后一节。

## Related Docs

- [../domains/bible_content.md](../domains/bible_content.md)
- [../capabilities/tts_playback.md](../capabilities/tts_playback.md)
- [../surfaces/mobile_app.md](../surfaces/mobile_app.md)
- [../core/lifecycle.md](../core/lifecycle.md)
