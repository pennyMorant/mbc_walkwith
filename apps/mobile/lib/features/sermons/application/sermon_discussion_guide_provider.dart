import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/localization/app_content_locale.dart';
import '../data/sermon_discussion_guide_repository.dart';
import '../domain/sermon_discussion_guide.dart';

/// Guides come in the App's language and refresh in a new one.
final sermonDiscussionGuideProvider = FutureProvider.autoDispose
    .family<SermonDiscussionGuide?, String>((ref, sermonId) {
      ref.refreshOnContentLocaleChange();
      return ref
          .watch(sermonDiscussionGuideRepositoryProvider)
          .getGuideForSermon(sermonId);
    });
