import type { AppLocale } from "./i18n";

/**
 * Copy for a failed request the backend did not explain (offline, a
 * gateway's HTML page, an empty 5xx, the generic HTTP-layer codes), chosen
 * by `apiErrorMessageKey` in `core/api/api_errors.ts`. Merged into the
 * admin messages by `messages.ts`; kept apart so the API error layer and its
 * tests can read it without the browser-only i18n state.
 */
export type ApiErrorMessageKey =
  | "apiError.network"
  | "apiError.sessionExpired"
  | "apiError.permissionDenied"
  | "apiError.notFound"
  | "apiError.conflict"
  | "apiError.alreadySubmitted"
  | "apiError.adminEmailTaken"
  | "apiError.androidAppNameInvalid"
  | "apiError.androidAppNotNewer"
  | "apiError.androidAppFileInvalid"
  | "apiError.androidAppNotStored"
  | "apiError.androidAppStorageMissing"
  | "apiError.adminCredentialsInvalid"
  | "apiError.adminRegistrationClosed"
  | "apiError.adminRegistrationFull"
  | "apiError.adminUserNotPending"
  | "apiError.lastActiveOwner"
  | "apiError.bibleKnowledgeExists"
  | "apiError.translationSavedMeanwhile"
  | "apiError.givingReviewOutdated"
  | "apiError.directoryAccountTaken"
  | "apiError.directoryPhotoInvalid"
  | "apiError.directoryImportInvalid"
  | "apiError.memberNotPending"
  | "apiError.worshipVideoUsed"
  | "apiError.imageChanged"
  | "apiError.audioCleanupNotReady"
  | "apiError.sessionRefreshing"
  | "apiError.tooLarge"
  | "apiError.rateLimited"
  | "apiError.invalidRequest"
  | "apiError.configurationMissing"
  | "apiError.serverUnavailable"
  | "apiError.unexpectedResponse";

export const apiErrorMessages: Record<
  AppLocale,
  Record<ApiErrorMessageKey, string>
> = {
  en: {
    "apiError.network":
      "Can't reach the server. Check your connection and try again.",
    "apiError.sessionExpired": "Your session has expired. Sign in again.",
    "apiError.permissionDenied": "You don't have permission to do this.",
    "apiError.notFound":
      "It was not found and may have been deleted. Refresh and try again.",
    "apiError.conflict":
      "This changed after you opened it. Refresh and try again.",
    "apiError.alreadySubmitted":
      "This form was already submitted with other details, and that record was saved. Look for it in the reloaded list (check the filters). If you still need this one too, submit it again.",
    "apiError.bibleKnowledgeExists":
      "An entry with this ID already exists for this language and translation. Edit that entry or use another ID.",
    "apiError.translationSavedMeanwhile":
      "Someone saved this translation while the automatic one was being made. Theirs was kept.",
    "apiError.adminEmailTaken": "Another admin account already uses this email.",
    "apiError.adminCredentialsInvalid":
      "The email or password is not right.",
    "apiError.adminRegistrationClosed":
      "Registration is closed. Please ask the person who manages the admin console.",
    "apiError.adminRegistrationFull":
      "Too many registrations are waiting. Please ask the person who manages the admin console.",
    "apiError.adminUserNotPending":
      "This account was already answered. Refresh the list.",
    "apiError.androidAppNameInvalid": "The file name must look like walkwith-1.0.0-1.apk. Choose the file as it was built, without renaming it.",
    "apiError.androidAppNotNewer": "This file is not newer than the version on the website. Build one with a higher build number.",
    "apiError.androidAppFileInvalid": "This is not an Android app file.",
    "apiError.androidAppNotStored": "The file could not be stored. The website still offers the version before. Try again.",
    "apiError.androidAppStorageMissing": "The file storage is not set up on this server.",
    "apiError.lastActiveOwner":
      "This is the last active owner. Make another active account an owner first.",
    "apiError.directoryAccountTaken": "This account is already linked to another person in the directory.",
    "apiError.directoryPhotoInvalid": "Choose a JPEG, PNG or WebP photo.",
    "apiError.directoryImportInvalid": "Some lines still need correcting. Choose the file again.",
    "apiError.memberNotPending": "Another co-worker already answered this sign-up.",
    "apiError.worshipVideoUsed": "This video is already the one of another week. Paste this week's link.",
    "apiError.givingReviewOutdated":
      "This gift's refund, dispute or payout has changed since you opened it. Check it again before marking it reviewed.",
    "apiError.imageChanged":
      "The image changed while this was being saved. Refresh and try again.",
    "apiError.audioCleanupNotReady":
      "This cleanup task can't be retried yet. Try again later.",
    "apiError.sessionRefreshing":
      "Your session was just renewed in another tab. Try again.",
    "apiError.tooLarge": "The file or request is too large.",
    "apiError.rateLimited": "Too many requests. Wait a moment and try again.",
    "apiError.invalidRequest":
      "The server did not accept the request. Check the entries and try again.",
    "apiError.configurationMissing":
      "A service this needs is not set up on the server. Ask the system administrator.",
    "apiError.serverUnavailable":
      "The server is unavailable or could not finish. Try again in a moment.",
    "apiError.unexpectedResponse":
      "The server sent an unexpected response. Refresh and try again."
  },
  es: {
    "apiError.network":
      "No se puede conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
    "apiError.sessionExpired": "Tu sesión ha caducado. Inicia sesión de nuevo.",
    "apiError.permissionDenied": "No tienes permiso para hacer esto.",
    "apiError.notFound":
      "No se encontró; puede que se haya eliminado. Actualiza e inténtalo de nuevo.",
    "apiError.conflict":
      "Esto cambió después de que lo abriste. Actualiza e inténtalo de nuevo.",
    "apiError.alreadySubmitted":
      "Este formulario ya se envió con otros datos y ese registro se guardó. Búscalo en la lista actualizada (revisa los filtros). Si también necesitas este, envíalo de nuevo.",
    "apiError.bibleKnowledgeExists":
      "Ya existe una entrada con este ID para este idioma y esta traducción. Edita esa entrada o usa otro ID.",
    "apiError.translationSavedMeanwhile":
      "Alguien guardó esta traducción mientras se generaba la automática. Se conservó la suya.",
    "apiError.adminEmailTaken": "Otra cuenta de administración ya usa este correo.",
    "apiError.adminCredentialsInvalid":
      "El correo o la contraseña no son correctos.",
    "apiError.adminRegistrationClosed":
      "El registro está cerrado. Consulta a quien administra la consola.",
    "apiError.adminRegistrationFull":
      "Hay demasiados registros en espera. Consulta a quien administra la consola.",
    "apiError.adminUserNotPending":
      "Esta cuenta ya fue atendida. Actualiza la lista.",
    "apiError.androidAppNameInvalid": "El nombre del archivo debe ser como walkwith-1.0.0-1.apk. Elige el archivo tal como se generó, sin cambiarle el nombre.",
    "apiError.androidAppNotNewer": "Este archivo no es más nuevo que la versión del sitio. Genera uno con un número de compilación mayor.",
    "apiError.androidAppFileInvalid": "No es un archivo de App para Android.",
    "apiError.androidAppNotStored": "No se pudo guardar el archivo. El sitio sigue ofreciendo la versión anterior. Inténtalo de nuevo.",
    "apiError.androidAppStorageMissing": "El almacenamiento de archivos no está configurado en este servidor.",
    "apiError.lastActiveOwner":
      "Es el último propietario activo. Primero convierte otra cuenta activa en propietaria.",
    "apiError.directoryAccountTaken": "Esta cuenta ya está vinculada a otra persona del directorio.",
    "apiError.directoryPhotoInvalid": "Elige una foto JPEG, PNG o WebP.",
    "apiError.directoryImportInvalid": "Algunas líneas aún necesitan corrección. Elige el archivo de nuevo.",
    "apiError.memberNotPending": "Otra persona del equipo ya respondió a este registro.",
    "apiError.worshipVideoUsed": "Este video ya es el de otra semana. Pega el enlace de esta semana.",
    "apiError.givingReviewOutdated":
      "El reembolso, la disputa o el pago de esta donación cambió desde que la abriste. Compruébalo de nuevo antes de marcarla.",
    "apiError.imageChanged":
      "La imagen cambió mientras se guardaba. Actualiza e inténtalo de nuevo.",
    "apiError.audioCleanupNotReady":
      "Esta tarea de limpieza todavía no se puede reintentar. Inténtalo de nuevo más tarde.",
    "apiError.sessionRefreshing":
      "Tu sesión se acaba de renovar en otra pestaña. Inténtalo de nuevo.",
    "apiError.tooLarge": "El archivo o la solicitud es demasiado grande.",
    "apiError.rateLimited":
      "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
    "apiError.invalidRequest":
      "El servidor no aceptó la solicitud. Revisa los datos e inténtalo de nuevo.",
    "apiError.configurationMissing":
      "Falta configurar en el servidor un servicio necesario. Consulta al administrador del sistema.",
    "apiError.serverUnavailable":
      "El servidor no está disponible o no pudo terminar. Inténtalo de nuevo en un momento.",
    "apiError.unexpectedResponse":
      "El servidor envió una respuesta inesperada. Actualiza e inténtalo de nuevo."
  },
  "zh-Hans": {
    "apiError.network": "无法连接服务器。请检查网络后重试。",
    "apiError.sessionExpired": "登录已过期，请重新登录。",
    "apiError.permissionDenied": "你没有执行此操作的权限。",
    "apiError.notFound": "未找到该内容，可能已被删除。请刷新后重试。",
    "apiError.conflict": "内容在你打开后已被更改。请刷新后重试。",
    "apiError.alreadySubmitted":
      "这份表单已用其他内容提交过，那条记录已保存。请在已刷新的列表中查看（留意筛选条件）。如果仍需要当前这条，请再次提交。",
    "apiError.bibleKnowledgeExists":
      "该语言和译本下已有使用此 ID 的条目。请编辑该条目，或换一个 ID。",
    "apiError.translationSavedMeanwhile":
      "自动翻译进行时，有人保存了这份译文。已保留对方保存的内容。",
    "apiError.adminEmailTaken": "已有其他后台账号使用这个邮箱。",
    "apiError.adminCredentialsInvalid":
      "邮箱或密码不对。",
    "apiError.adminRegistrationClosed":
      "目前没有开放注册，请联系后台负责人。",
    "apiError.adminRegistrationFull":
      "等待审核的注册太多了，请联系后台负责人。",
    "apiError.adminUserNotPending":
      "这个账号已经处理过了，请刷新列表。",
    "apiError.androidAppNameInvalid": "文件名要像 walkwith-1.0.0-1.apk 这样。请选择打包好的原文件，不要改名。",
    "apiError.androidAppNotNewer": "这个安装包不比官网上的新。请用更大的编号重新打包。",
    "apiError.androidAppFileInvalid": "这不是安卓安装包。",
    "apiError.androidAppNotStored": "文件没有存成功，官网仍然提供原来的版本。请再试一次。",
    "apiError.androidAppStorageMissing": "这台服务器还没有设置文件存储。",
    "apiError.lastActiveOwner":
      "这是最后一个启用的所有者。请先将另一个启用的账号设为所有者。",
    "apiError.directoryAccountTaken": "这个账号已经关联了通讯录里的另一个人。",
    "apiError.directoryPhotoInvalid": "请选择 JPEG、PNG 或 WebP 格式的照片。",
    "apiError.directoryImportInvalid": "还有几行需要修改，请重新选择文件。",
    "apiError.memberNotPending": "其他同工已经处理了这个注册。",
    "apiError.worshipVideoUsed": "这个视频已经用在另一周，请贴这一周的链接。",
    "apiError.givingReviewOutdated":
      "打开后，这笔奉献的退款、争议或入账情况有变化。请重新核对后再标记。",
    "apiError.imageChanged":
      "保存时图片已被更改。请刷新后重试。",
    "apiError.audioCleanupNotReady":
      "这项清理任务暂时还不能重试，请稍后再试。",
    "apiError.sessionRefreshing":
      "登录状态刚在另一个标签页更新，请重试。",
    "apiError.tooLarge": "文件或请求内容过大。",
    "apiError.rateLimited": "请求过于频繁，请稍后再试。",
    "apiError.invalidRequest": "服务器未接受该请求，请检查填写内容后重试。",
    "apiError.configurationMissing": "服务器尚未配置所需的服务，请联系系统管理员。",
    "apiError.serverUnavailable": "服务器暂时不可用或未能完成操作，请稍后重试。",
    "apiError.unexpectedResponse": "服务器返回了无法识别的响应，请刷新后重试。"
  },
  "zh-Hant": {
    "apiError.network": "無法連線伺服器。請檢查網路後重試。",
    "apiError.sessionExpired": "登入已過期，請重新登入。",
    "apiError.permissionDenied": "你沒有執行此操作的權限。",
    "apiError.notFound": "找不到該內容，可能已被刪除。請重新整理後重試。",
    "apiError.conflict": "內容在你開啟後已被變更。請重新整理後重試。",
    "apiError.alreadySubmitted":
      "這份表單已用其他內容提交過，那筆記錄已儲存。請在已重新整理的列表中查看（留意篩選條件）。如果仍需要目前這筆，請再次提交。",
    "apiError.bibleKnowledgeExists":
      "該語言和譯本下已有使用此 ID 的條目。請編輯該條目，或換一個 ID。",
    "apiError.translationSavedMeanwhile":
      "自動翻譯進行時，有人儲存了這份譯文。已保留對方儲存的內容。",
    "apiError.adminEmailTaken": "已有其他後台帳號使用這個電子郵件。",
    "apiError.adminCredentialsInvalid":
      "電子郵件或密碼不對。",
    "apiError.adminRegistrationClosed":
      "目前沒有開放註冊，請聯絡後台負責人。",
    "apiError.adminRegistrationFull":
      "等待審核的註冊太多了，請聯絡後台負責人。",
    "apiError.adminUserNotPending":
      "這個帳號已經處理過了，請重新整理列表。",
    "apiError.androidAppNameInvalid": "檔名要像 walkwith-1.0.0-1.apk 這樣。請選擇打包好的原檔，不要改名。",
    "apiError.androidAppNotNewer": "這個安裝檔不比官網上的新。請用更大的編號重新打包。",
    "apiError.androidAppFileInvalid": "這不是 Android 安裝檔。",
    "apiError.androidAppNotStored": "檔案沒有存成功，官網仍然提供原來的版本。請再試一次。",
    "apiError.androidAppStorageMissing": "這台伺服器還沒有設定檔案儲存。",
    "apiError.lastActiveOwner":
      "這是最後一個啟用的擁有者。請先將另一個啟用的帳號設為擁有者。",
    "apiError.directoryAccountTaken": "這個帳號已經關聯了通訊錄裡的另一個人。",
    "apiError.directoryPhotoInvalid": "請選擇 JPEG、PNG 或 WebP 格式的照片。",
    "apiError.directoryImportInvalid": "還有幾行需要修改，請重新選擇檔案。",
    "apiError.memberNotPending": "其他同工已經處理了這個註冊。",
    "apiError.worshipVideoUsed": "這個影片已經用在另一週，請貼這一週的連結。",
    "apiError.givingReviewOutdated":
      "開啟後，這筆奉獻的退款、爭議或入帳情況有變化。請重新核對後再標記。",
    "apiError.imageChanged":
      "儲存時圖片已被變更。請重新整理後重試。",
    "apiError.audioCleanupNotReady":
      "這項清理任務暫時還不能重試，請稍後再試。",
    "apiError.sessionRefreshing":
      "登入狀態剛在另一個分頁更新，請重試。",
    "apiError.tooLarge": "檔案或請求內容過大。",
    "apiError.rateLimited": "請求過於頻繁，請稍後再試。",
    "apiError.invalidRequest": "伺服器未接受該請求，請檢查填寫內容後重試。",
    "apiError.configurationMissing": "伺服器尚未設定所需的服務，請聯絡系統管理員。",
    "apiError.serverUnavailable": "伺服器暫時無法使用或未能完成操作，請稍後重試。",
    "apiError.unexpectedResponse": "伺服器回傳了無法辨識的回應，請重新整理後重試。"
  }
};
