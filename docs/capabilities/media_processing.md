# Media Processing

状态：本地媒体处理能力边界

## Purpose

把教会已有视频或音频转换为可人工审核的讲道音频和转录文件，不让 VPS
承担 FFmpeg、Whisper 或其他媒体计算任务。

## Owner

Local sermon workstation / `apps/sermon_studio`。

## Contract

输入：教会拥有或获准处理的本地视频或音频、可选的开始/结束位置、输出
目录、音频编码配置和 faster-whisper 配置。

输出：

- `sermon_audio.m4a`；
- `transcript.txt`；
- `transcript.md`；
- `transcript.srt`；
- `processing_info.json`。

## Rules

- 音频处理和转录完全在本地运行。只有工作人员点发送时才连接后端，并且只走 admin API。
- 不保存后台密码、API key 或对象存储凭据；发送讲道时以同工账号登录，会话只存在系统钥匙串，
  权限、发布和审计由后端决定。
- 标题、讲员、日期只从封面预填，由工作人员核对；讲义、经文引用、审核和发布状态归后端。
- 不生成 AI 摘要；工作人员在 Admin Web 中维护最终文案。
- 输出只是待审核素材，不是发布事实来源。
- 开始/结束位置必须统一作用于音频提取和转录；输出字幕以截取后音频的
  `00:00:00` 为起点，metadata 保留原始素材的起止位置。
- 临时 Whisper WAV 在转录结束或失败后删除。
- 音频、文稿、字幕和 metadata 必须先在临时目录完整生成，再作为一组替换
  最终输出；失败重跑不能留下新旧混合文件。

## Errors

本地错误包括 source missing、no audio stream、invalid media range、
FFprobe/FFmpeg 失败、模型不可用、转录失败和输出写入失败。这些错误不映射成
VPS API 错误码。

## Used By

- [../features/sermon_publishing.md](../features/sermon_publishing.md)
- [../local_sermon_processing.md](../local_sermon_processing.md)
