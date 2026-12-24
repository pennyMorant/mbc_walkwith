import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `note` in `eventRegistrationRequestSchema` and
/// `eventRegistrationMemberUpdateRequestSchema` (`packages/api_contracts`).
const eventRegistrationNoteLimit = RequestTextLimit(500);
