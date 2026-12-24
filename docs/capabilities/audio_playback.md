# Audio Playback

状态：移动端讲道与 Bible TTS 共享原生媒体播放能力

## Purpose

让 App 的讲道音频与 Bible TTS 接入 Android 和 iOS 的同一个原生媒体播放体系。

## Owner

- App bootstrap：`apps/mobile/lib/main.dart`
- Android media service：`apps/mobile/android/app/src/main/AndroidManifest.xml`
- Android activity：`apps/mobile/android/app/src/main/kotlin/com/example/mbc_walkwith/MainActivity.kt`
- iOS background mode：`apps/mobile/ios/Runner/Info.plist`
- Shared media session：`apps/mobile/lib/core/media/app_media_session.dart`
- Audio engine：`apps/mobile/lib/features/sermons/data/player/sermon_audio_engine.dart`
- Offline audio cache：`apps/mobile/lib/features/sermons/data/local/sermon_audio_cache_manager.dart`（`main.dart` 启动时创建并加载索引）
- Offline audio cache store：`apps/mobile/lib/features/sermons/data/local/sermon_audio_cache_store.dart`
- Offline audio downloads in progress：`apps/mobile/lib/features/sermons/data/local/sermon_audio_downloads.dart`
- Offline audio download：`apps/mobile/lib/features/sermons/data/local/sermon_audio_transfer.dart`
- Offline audio actions（播放面板和“我的 > 偏好设置”共用）：`apps/mobile/lib/features/sermons/application/sermon_offline_audio_actions.dart`
- Playback session：`apps/mobile/lib/features/sermons/application/player/sermon_player_session.dart`
- Playback state：`apps/mobile/lib/features/sermons/application/player/sermon_playback_state.dart`
- Engine binding：`apps/mobile/lib/features/sermons/application/player/sermon_audio_engine_binding.dart`
- Source loading：`apps/mobile/lib/features/sermons/application/player/sermon_audio_source_loader.dart`
- System media controls：`apps/mobile/lib/features/sermons/application/player/sermon_media_bridge.dart`
- Sleep timer：`apps/mobile/lib/features/sermons/application/player/sermon_sleep_timer.dart`
- Session lifecycle：`apps/mobile/lib/features/sermons/application/player/sermon_playback_lifecycle.dart`

## Provider Boundary

移动端使用：

- `just_audio`：实际音频播放。
- `audio_session`：iOS `AVAudioSession` 和 Android audio focus / noisy / interruption 行为。
- `audio_service`：唯一的 Android media notification、MediaSession、耳机按键、锁屏/控制中心、CarPlay/Android Auto 远程控制桥接；由讲道与 Bible TTS 共享。

后端只提供已发布讲道音频 URL 和 Range audio stream。Range stream 必须支持
`bytes=N-M`、`bytes=N-` 和 `bytes=-N`，无效 range 必须安全回退。App 不直接访问私有对象存储。

## Contract

输入：

- published sermon audio URL。
- sermon media metadata：title、speaker、series、duration、artwork。
- playback speed。
- saved local position。
- newer server progress for the current member or external installation。

输出：

- playback state：playing、buffering、completed。
- current position and duration。
- Android / iOS native media session metadata。
- local progress save。
- backend progress report。
- member/external progress restore with `updatedAt` conflict resolution。

平台要求：

Android 必须具备：

- `AudioServiceActivity` 或其子类。
- `AudioService` service。
- `MediaButtonReceiver`。
- `WAKE_LOCK`。
- `FOREGROUND_SERVICE`。
- `FOREGROUND_SERVICE_MEDIA_PLAYBACK`。
- foreground service type `mediaPlayback`。

iOS 必须具备：

- `UIBackgroundModes` 包含 `audio`。
- 播放时配置 `AudioSessionConfiguration.speech()`，即 `AVAudioSessionCategory.playback` 和 `AVAudioSessionMode.spokenAudio`。

## Rules

- App 内播放按钮、Android 通知栏、iOS 控制中心、锁屏和耳机按钮都必须作用到同一个播放器 session。
  系统命令经 `SermonMediaBridge` 进入 `SermonPlayerSession`，不直达音频引擎；
  账户切换时 session 先撤下锁屏条目，登出后锁屏按钮不能恢复上一位会友的讲道。
- 讲道与 Bible TTS 不得分别初始化媒体 service；切换 owner 时，共享 session 必须先停止前一个 owner，再发布新 owner 的元数据和控制动作。
- 播放器 session 属于讲道 feature 层，不属于详情页 widget 生命周期；从详情页返回列表不能自动停止播放。
- 底层原生播放器状态是播放、暂停、缓冲和完成态的来源。
- 讲道详情页的进度滑块只读取 `SermonPlayerSession` 的 position/duration，并把
  seek intent 交回同一 session；页面不得维护第二份播放进度或单独写进度缓存。
- 系统暂停、耳机拔出、来电或 audio focus 被抢占时，session 必须保存当前进度。
- 播放完成时必须清理本地进度，并向后端上报完成状态。
- 本地进度先写入；服务器同步失败不能阻断暂停、切换或退出。
- 恢复时只接受比本地记录更新的服务器进度，避免旧服务器状态覆盖离线播放。
- 后端按 canonical duration 限制位置并推导完成态，App 不能单独决定完成状态。
- 完成后再次点击播放应从头开始。
- 播放速度和恢复进度属于 App 本地偏好；发布状态和音频 URL 属于后端 sermon source of truth。
- 切换讲道 source 前先以旧讲道快照保存本地进度，远端上报在后台继续；原生
  source replacement 产生的 pause 事件不能把旧位置写入新讲道。
- 系统媒体 artwork 优先使用后端发布的 `thumbnailUrl`；缺失时使用 App 内置讲道默认封面。
- `SermonPlayerSession` 是唯一状态机 owner；内部 lifecycle helper 只管理 engine stream
  subscription、进度上报计时器和位置保存防抖，不持有讲道或播放状态。

## Errors

- 无音频：App 显示 `sermonAudioMissing`。
- 音频未准备好：App 显示 `sermonAudioPreparing`。
- 加载中：App 显示 `sermonAudioLoading`。
- 加载失败或对象缺失：App 显示 `sermonAudioUnavailable` 并允许重试。
- 离线缓存索引读不出（设备拒绝读取）：上报一次，索引留在磁盘上；直到 App 下次启动，
  离线缓存按空处理，讲道在线播放，下载、移除和清空提示失败，不删除已下载文件。
- 离线缓存索引损坏（不是条目列表）：上报一次，换成空索引，并删除缓存文件夹里的音频
  文件（只有索引能把讲道对应到文件）；之后缓存照常可用。
- 离线文件已丢失而索引保存失败：上报一次，讲道改为在线播放，可重新下载。
- 讲道音频地址已改变：下次播放或下载时删除旧条目和旧文件（不再计入数量和占用空间），
  讲道在线播放；此时索引保存失败则上报一次。

## Used By

- [../features/sermon_publishing.md](../features/sermon_publishing.md)
- [../surfaces/mobile_app.md](../surfaces/mobile_app.md)
- [../sdk/sermon_playback.md](../sdk/sermon_playback.md)

## Verification

- `flutter analyze`
- `flutter test test/sermon_player_session_test.dart`
- `flutter test test/sermon_player_source_loading_test.dart`
- `flutter test test/sermon_audio_cache_manager_test.dart`
- `flutter test test/sermon_audio_cache_writes_test.dart`
- `flutter test test/sermon_offline_audio_actions_test.dart`
- `flutter test test/widget_test.dart`
- 真机/模拟器人工验证：后台播放、锁屏控制、系统暂停/继续、耳机拔出、完成后重播。

## Related Docs

- [../features/sermon_publishing.md](../features/sermon_publishing.md)
- [../surfaces/mobile_app.md](../surfaces/mobile_app.md)
- [../sdk/sermon_playback.md](../sdk/sermon_playback.md)
