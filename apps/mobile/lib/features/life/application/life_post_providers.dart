import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/localization/app_content_locale.dart';
import '../data/life_repository.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';

// Life posts come in the App's language: each provider below refreshes in a
// new one (see refreshOnContentLocaleChange).

/// Posts with the member's own read and registration state.
final lifePostListProvider = FutureProvider.autoDispose
    .family<MemberScoped<List<LifePost>>, LifePostListRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) =>
            repository.getLifePosts(session: session, request: request),
      );
    });

/// The Sunday hero: this week's bulletin with the member's own read state.
final latestLifeBulletinProvider = FutureProvider.autoDispose
    .family<MemberScoped<LifePost?>, LifePostListRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) =>
            repository.getLatestBulletin(session: session, request: request),
      );
    });

final lifePostByIdProvider = FutureProvider.autoDispose
    .family<LifePost?, String>((ref, postId) async {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      final session = await ref.watch(currentMemberProvider.future);
      return repository.getLifePostById(postId, session: session);
    });
