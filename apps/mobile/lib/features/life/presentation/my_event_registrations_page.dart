import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/life_error_view.dart';
import '../../../shared/widgets/life_member_sign_in_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../data/life_repository.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';
import 'life_post_detail_presentation.dart';
import 'widgets/life_loading_view.dart';
import 'widgets/life_post_card.dart';

const _myRegistrationRequest = LifePostListRequest(
  limit: 100,
  loadAll: true,
  memberStateRequired: true,
);

class MyEventRegistrationsPage extends ConsumerWidget {
  const MyEventRegistrationsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final appBar = SecondaryAppBar(title: l10n.myEventRegistrationsTitle);
    // A guest has no registrations to load and is asked to sign in. A
    // restoring session is neither guest nor member, so nothing loads until
    // it settles; a failed restore shows the list's error, whose retry
    // restores the session again.
    final member = ref.watch(currentMemberProvider);
    if (member.hasValue && member.value == null) {
      return Scaffold(
        appBar: appBar,
        body: LifeMemberSignInCard(
          onSignIn: () => context.goNamed(AppRouteNames.mine),
        ),
      );
    }
    if (!member.hasValue && !member.hasError) {
      return Scaffold(appBar: appBar, body: const LifeLoadingView());
    }
    final postsAsync = ref
        .watch(lifePostListProvider(_myRegistrationRequest))
        .memberStateFor(ref.watch(localAccountKeyProvider));
    return Scaffold(
      appBar: appBar,
      body: postsAsync.when(
        loading: () => const LifeLoadingView(),
        error: (error, stackTrace) => LifeErrorView(
          onRetry: () => retryAfterSessionError(
            ref,
            lifePostListProvider(_myRegistrationRequest),
          ),
        ),
        data: (posts) {
          final registrations = posts.where(_isRegistered).toList()
            ..sort(_registrationOrder);
          if (registrations.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  l10n.myEventRegistrationsEmpty,
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
            itemCount: registrations.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final post = registrations[index];
              return LifePostCard(
                post: post,
                compactBody: true,
                showRegistrationDetails: true,
                onTap: () => openLifePostDetail(context, ref, post),
              );
            },
          );
        },
      ),
    );
  }
}

bool _isRegistered(LifePost post) =>
    post.registrationSummary?.isRegistered ?? false;

int _registrationOrder(LifePost left, LifePost right) {
  final leftTime = left.startsAt ?? left.updatedAt;
  final rightTime = right.startsAt ?? right.updatedAt;
  if (leftTime == null && rightTime == null) return 0;
  if (leftTime == null) return 1;
  if (rightTime == null) return -1;
  return rightTime.compareTo(leftTime);
}
