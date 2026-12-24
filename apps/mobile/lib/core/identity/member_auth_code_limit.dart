import '../../shared/domain/request_text_limit.dart';

export '../../shared/domain/request_text_limit.dart';

/// `code` in `memberAuthVerifyCodeRequestSchema` and
/// `memberPasswordResetConfirmRequestSchema` (`packages/api_contracts`): the
/// emailed verification or password reset code. The member session
/// repository checks it before sending and throws [RequestTextTooLong].
const memberAuthCodeLimit = RequestTextLimit(12);
