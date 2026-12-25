import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `content` in `bibleVerseNoteCreateRequestSchema` and
/// `bibleVerseNoteUpdateRequestSchema` (`packages/api_contracts`).
const bibleVerseNoteContentLimit = RequestTextLimit(2000);

/// `externalDisplayName` in `bibleVerseNoteCreateRequestSchema` and
/// `bibleVerseNoteUpdateRequestSchema`: the name a guest publishes a church
/// note under.
const bibleVerseNoteDisplayNameLimit = RequestTextLimit(80);
