import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_scoped_value.dart';
import '../../../core/localization/app_content_locale.dart';
import '../data/my_event_registrations_repository.dart';
import '../domain/life_post.dart';

/// The member's event registrations; none for a guest. Tagged with the
/// account it was loaded for, so screens read it with `memberStateFor` and
/// never show a previous member's list. Life registration actions refresh
/// it (`LifePostActions.refreshProjections`).
final myEventRegistrationsProvider =
    FutureProvider.autoDispose<MemberScoped<List<LifePost>>>((ref) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(myEventRegistrationsRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async => session == null
            ? const <LifePost>[]
            : repository.getMyEventRegistrations(session),
      );
    });
