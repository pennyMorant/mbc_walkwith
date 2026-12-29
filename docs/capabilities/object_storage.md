# Object Storage

状态：对象存储能力边界

## Purpose

封装音频、图片、PDF、附件等文件存储和签名访问。

## Owner

Backend storage gateway adapter。

生产环境的唯一文件存储实现是 Cloudflare R2。Postgres 只保存媒体元数据、业务关联与
R2 object key；开发和自动化测试可以使用本地 driver，但生产启动时不得回退到本地磁盘。

## Contract

输入：

- object key。
- content type。
- byte length。
- access scope。
- expiration。

输出：

- upload URL。
- download URL。
- object metadata。
- checksum。
- 删除结果或结构化删除错误。

## Rules

- 私有文件必须放入不绑定公开域名的独立 `S3_PRIVATE_BUCKET`，并通过后端签名 URL 访问。
- 公开图片通过 `MEDIA_PUBLIC_BASE_URL` 指向的 R2 自定义媒体域名访问；URL 不经过 VPS
  转发，避免把图片流量压到应用服务器。
- 统一媒体可能撤销授权，因此公开 R2 对象与本地公开媒体响应都使用 `no-store`，不得使用长期 `immutable`
  缓存；限制授权后删除公开对象，后续请求不能继续命中持久缓存。
- 生产必须配置 `MEDIA_STORAGE_DRIVER=s3`、R2 S3 endpoint、公开与私有 bucket、access key、secret
  与 `MEDIA_PUBLIC_BASE_URL`，缺少任一项时后端拒绝启动。
- 统一媒体元数据由 `media_assets` 管理；API 不暴露 `storageKey`。
- 公开资源 key 使用 `public/<kind>s/<uuid>.<ext>` 并写入公开 bucket；私有资源使用
  `private/<kind>s/<uuid>.<ext>` 并写入独立私有 bucket。两个 bucket 不得相同。
- 只有 `visibility=public` 且 `consentStatus=approved` 的统一媒体可以进入公开 bucket；
  `pending`、`restricted` 和 private 媒体始终留在私有 bucket。
- Object storage 只存文件本体，业务状态在后端数据库。
- App 和管理 Web 不直接访问私有 bucket。
- 文件缺失必须返回结构化错误。
- 删除或替换敏感文件要审计。
- 业务 feature 必须在 canonical 数据 mutation 中登记可恢复清理记录，不能把“数据库已更新、对象删除失败”返回成虚假的整体失败。
- 新上传对象的 key 在写入前确定，每次上传各用自己的 key（带随机 UUID，不用时间戳）；先登记清理候选，再写入对象，
  所以中断的上传也不会留下没有清理任务的对象。绑定成功时由同一数据库事务撤销候选；写入或绑定失败时重新登记候选并立即
  尝试删除，因为清理可能在对象写完之前就已执行过；正在进行的清理尝试也由新登记接管，它的结果不再记录。
- 公开图片的小图是第二个对象，与图片一起登记候选、写入，并在同一事务绑定；图片不再公开时，同一事务登记小图删除。
- 写入和复制最长等待 7.5 分钟（绑定宽限期的一半），超时按写入失败处理。
- bucket 迁移必须先登记目标候选并复制，再以单一数据库事务切换 canonical key、撤销目标候选并登记旧源对象清理；不得先删除数据库仍引用的源对象。
- 活跃绑定窗口内的 `pending` 候选禁止人工删除，只有失败任务或已到尝试时间的 `pending` 任务可重试。
- 对象删除应具备幂等语义：目标已经不存在视为成功；provider 或路径校验失败返回结构化错误。
- 清理记录可以保留内部 `storagePath`，但 API、SDK、Admin Web、App 和审计投影不得暴露它。
- 媒体使用位置由引用方 Feature 的 provider 从 canonical repository 实时解析；Object Storage
  和 Media surface 只消费安全 usage 投影，不维护第二份业务引用真相。
- 清理恢复由请求内 best-effort 尝试、进程内 retry scheduler（`ObjectCleanupRetryScheduler`，默认开启，
  `OBJECT_CLEANUP_RETRY_SCHEDULER_*` 见 `docs/operations.md`）和受权限保护的人工重试共同完成；这不等于
  引入媒体处理 worker。
- 每次删除前必须先原子领取（claim）任务，多个请求或多个 API 进程不会同时删除同一对象；未完成的领取 5 分钟后
  失效，可再次领取。失败后的等待时间从 1 分钟翻倍到最长 6 小时，此后一直按 6 小时重试直到成功。
- `unbound_upload` 候选登记后 15 分钟内不自动删除。候选一旦被领取，其对象就不能再绑定：绑定事务回滚，请求失败
  可重试。
- 领取时如果对象正在被业务数据引用，任务被移除，对象保留。
- 图片每次在公开和私有 bucket 之间移动都使用新的 key（`<uuid>-<随机 UUID>.<ext>`），同时进行的两次授权修改
  不会写入或删除同一个对象。
- Admin Web 的上传、授权修改和清理重试是显式命令意图。前端可以保留命令错误供重试，但不得据此改写对象或清理任务的 canonical 状态。
- Admin Web 刷新失败时可继续显示最近一次成功的媒体或清理投影；该缓存只用于呈现，不得成为对象存在性、授权或删除结果的事实来源。
- 本地存储 driver 必须把 `MEDIA_UPLOAD_DIR` 解析为明确 root；相对路径基于后端
  工作目录，绝对路径保持绝对路径。
- 本地 `storagePath` 必须使用 `local:` 前缀，并且回读/删除只能访问对应 feature
  的 media 子目录。
- S3 `storagePath` 中的 bucket 必须等于当前配置 bucket，不能根据数据库里的任意
  bucket 字段访问其它桶。

## Errors

- `object_not_found`: 404 `not_found`, only when the object is not there: an
  S3 `NoSuchKey`, `NotFound` or other HTTP 404 (not `NoSuchBucket`, a
  configuration fault), or a local `ENOENT`. Features read it as their own
  missing-media error (sermon audio: `media_missing`; media: a missing asset).
- `object_read_failed`: 503 `external_dependency_failed` (retryable,
  `nextAction: retry`) when the store cannot answer a read: a denied
  credential (403), throttling, a provider 5xx, a network failure, an answer
  without a body, or any local filesystem error other than `ENOENT`. It never
  means the object is gone, so clients keep their cached copy and retry.
  `evidence` carries `storageDriver` (`s3`, `local`) and `providerStatus`;
  the provider's error text goes to the error log only (`details`), and the
  storage path is never in the answer. Shared by the sermon audio and media
  drivers (`backend/src/modules/media/object_storage_read_errors.ts`).
- `object_upload_failed`: 503 `external_dependency_failed` (retryable) when the
  disk or object store fails to write or copy an accepted file, for sermon
  audio and media alike; 400 `validation_error`
  when the file itself is rejected (unsupported type, empty)
- `object_download_expired`
- `object_checksum_mismatch`
- `object_permission_denied`
- `object_delete_failed`: 503 `external_dependency_failed` (retryable) when the
  disk or object store fails to delete an object; cleanup tasks record it as
  their `lastError`

Feature-specific upload adapters may map object storage validation into
feature-owned errors such as `life_image_*`, but those errors belong in the
feature contract that owns the upload flow.

## Used By

- sermon publishing。
- annual statement。
- life content。
- event attachments。
