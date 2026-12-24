import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/church_life_load_error_view.dart';
import '../../../shared/widgets/member_sign_in_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/my_event_registrations_provider.dart';
import 'life_post_detail_presentation.dart';
import 'widgets/life_loading_view.dart';
import 'widgets/life_post_card.dart';

/// The member's event registrations as the backend lists them: only their
/// active ones, newest event first. Nothing is kept offline: without an
/// answer the page shows the error and a retry, never "no registrations";
/// a reload that fails keeps the member's own list on screen.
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
        body: MemberSignInCard(
          onSignIn: () => context.goNamed(AppRouteNames.mine),
        ),
      );
    }
    if (!member.hasValue && !member.hasError) {
      return Scaffold(appBar: appBar, body: const LifeLoadingView());
    }
    final postsAsync = ref
        .watch(myEventRegistrationsProvider)
        .memberStateFor(ref.watch(localAccountKeyProvider));
    return Scaffold(
      appBar: appBar,
      body: postsAsync.when(
        loading: () => const LifeLoadingView(),
        error: (error, stackTrace) => ChurchLifeLoadErrorView(
          onRetry: () =>
              retryAfterSessionError(ref, myEventRegistrationsProvider),
        ),
        data: (registrations) {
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
