# Media SDK Contract

状态：已实现统一图片上传与媒体元数据读取

## Ownership

媒体 API 管理文件元数据、上传验证和 object storage 访问。Feature 只保存媒体 ID，或消费
后端返回的安全媒体投影；不得保存 R2 object key、bucket 名称或 provider credential。

## Admin Routes

```text
GET   /v1/admin/media
GET   /v1/admin/media/:mediaId/usages
POST  /v1/admin/media/images
PATCH /v1/admin/media/:mediaId
GET   /v1/admin/media/cleanup-tasks
POST  /v1/admin/media/cleanup-tasks/:cleanupTaskId/retry
```

图片上传使用原始 binary body：

```text
Content-Type: image/jpeg | image/png | image/webp | image/gif
X-File-Name: encodeURIComponent(originalFileName)
```

query 必须带 `clientRequestId`（UUID，一次选择文件的上传一个）：同一 id 同一文件（按字节的
SHA-256、文件名、类型和元数据比较）返回第一次创建的资产，不再存储对象、不再写入或审计；同一 id
不同文件或元数据返回 `409 idempotency_conflict`（`evidence.mediaId`）。Life 图片上传
（`POST /v1/admin/life-posts/images`）规则相同。Admin Web 用 `retryableUpload`
（`core/api/retryable_upload.ts`）包装上传：上传失败后再次选择同一文件沿用同一 id，成功、换文件
或 id 被拒绝后用新 id。

Admin Web 先在浏览器里处理图片（`core/media/prepare_image.ts`）：最长边缩到 2048，另做一份最长边 640 的
小图，两者接在同一个 body 里（图片在前），`previewBytes` 说明末尾多少字节是小图。GIF 原样上传，没有小图。
后端在存储前去掉 JPEG、PNG、WebP 图片里的拍摄地点、设备、备注和图片结束后的附加数据（`image_metadata.ts`，JPEG 只保留方向），
不管是谁上传的。

元数据通过 query 传入：`visibility`、`consentStatus`、`altText`、`caption`、
`copyrightSource`。上传接口校验 MIME 和文件签名，媒体库限制为 12 MB；
Life 与活动回顾的图片连同小图一共 8 MB。

## Public Route

```text
GET /v1/media/:mediaId/content?size=full|preview
```

本地开发 driver 通过该路由读取公开资源。生产返回的媒体 URL 指向
`MEDIA_PUBLIC_BASE_URL`，浏览器直接从 Cloudflare R2 自定义媒体域名获取文件。
私有、待授权和受限媒体写入独立的私有 bucket，公开域名不得绑定该 bucket。
只有 `visibility=public` 且 `consentStatus=approved` 的媒体具有公开 URL。

## Projection

`MediaAsset` 包含：

- 稳定 UUID、kind、visibility、consent status。
- 安全 URL、小图 URL（`previewUrl`，可为空；列表和照片墙用它，没有时用 `url`）、MIME、大小、可选尺寸。
- focal point、替代文字、说明、版权来源。
- 创建和更新时间。

`storageKey` 只存在于后端 repository，不能出现在 API、SDK、Admin Web 状态或审计投影中。

后端先持久化 `unbound_upload` 清理候选，再存储上传对象。生产 Postgres 在同一事务中
创建媒体元数据并撤销候选；绑定失败时立即尝试删除，删除失败则保留不含内部 object key
的任务投影。同一上传的多个副本同时到达时，各自用自己的 key
存储对象；只有第一个绑定，其余在事务中找到它的资产后只删除自己存储的对象。
仍处于正常绑定窗口内的 `pending` 任务不可重试，超过恢复窗口后才由
后端标记 `retryable=true`。后端 retry scheduler 自动重试失败和到期的任务，人工重试用于立即处理。

小图只属于公开图片：图片不再公开时，同一事务清空小图并登记删除；恢复公开后不会重新生成，列表改用图片本身。

公开/私有状态切换使用双候选流程：先登记目标副本候选并复制对象，再在同一数据库事务中
切换 canonical `storageKey`、撤销目标候选并登记旧源对象清理。事务前失败时删除目标副本；
事务后删除旧源对象失败时保留 `relocated_source` 任务。后台 `/media` 页面按
`media:read` 展示图片库与恢复证据，`media:manage` 上传图片、维护替代文字/说明/版权来源/
焦点、撤销或恢复发布授权并执行清理重试。授权变化仍由后端完成对象迁移，Admin Web
不直接访问 bucket 或 object key。该恢复链路只有 API 进程内的
retry scheduler，不引入常驻媒体 worker。图片库与清理任务列表按 `nextCursor` 分页，
页面用“加载更多”读取后续记录；图片选择器读完所有页，因此能选到图片库中的每张图片。
同一页面的选择器共用一次读取（`listMediaImages`）；上传或修改图片（包括 Life 图片上传）后由
`forgetMediaImages` 作废，打开选择器的图片库时也重新读取。

媒体物理删除暂不开放。生活内容使用数据库外键引用媒体，而官网结构化设置当前保留媒体
ID；在所有引用方接入统一查询目录并具备原子删除保护前，管理端只能撤销发布授权，不能
通过前端判断执行硬删除。

媒体使用位置不保存在第二张引用表。`GET /v1/admin/media/:mediaId/usages` 通过
Feature-owned provider 实时读取 canonical Life repository 与 Public Landing Settings，返回
安全的 source、sourceId、sourceLabel 和 slot。Media service 只聚合 provider，不直接读取
其他 Feature 的表或 JSON。

## Reference Validation

Feature 通过 `MediaReferenceValidator.assertPublicImageReference(mediaId)` 写入新的图片引用，
不自行查询 bucket、URL 或媒体表。校验只接受存在、`kind=image`、`visibility=public`、
`consentStatus=approved` 且具有公开 URL 的资源；失败返回 `media_reference_invalid`（409）。

该契约保护新写入，不阻止隐私撤销。管理员把已被引用的图片改为 pending/restricted 时，
后台必须提示受影响位置，但后端仍执行撤销；业务记录保留媒体 ID，公开投影立即隐藏 URL。
与另一次修改同时发生、读取后授权状态或对象位置已变化的修改返回
`media_asset_state_changed`（409），不改动任何数据，刷新后可重试。
恢复授权后现有引用可重新解析，无需复制或重写业务内容。
