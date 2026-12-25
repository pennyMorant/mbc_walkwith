import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/providers/shown_content.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/app_state_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../care/application/care_requests_provider.dart';
import '../../care/domain/care_request.dart';
import '../../care/presentation/widgets/care_request_section.dart';
import '../../care/presentation/widgets/care_request_sheet.dart';
import '../../prayer/application/prayer_request_providers.dart';
import '../../prayer/domain/prayer_feed.dart';
import '../../prayer/domain/prayer_request.dart';
import '../../prayer/presentation/widgets/prayer_request_section.dart';
import '../../prayer/presentation/widgets/prayer_request_sheet.dart';
import '../application/life_post_providers.dart';
import '../domain/life_post_classification.dart';
import '../domain/life_post_list_request.dart';
import 'widgets/life_post_feed_sliver.dart';
import 'widgets/life_subpage_filter_bar.dart';

enum _LifePrayerSegment { wall, mine, care }

class LifePrayerPage extends ConsumerStatefulWidget {
  const LifePrayerPage({super.key});

  @override
  ConsumerState<LifePrayerPage> createState() => _LifePrayerPageState();
}

class _LifePrayerPageState extends ConsumerState<LifePrayerPage> {
  _LifePrayerSegment _segment = _LifePrayerSegment.wall;

  LifePostListRequest get _monthRequest {
    final period = DatePeriod.current(DatePeriodMode.month);
    return LifePostListRequest(
      limit: 80,
      loadAll: true,
      from: period.queryFrom,
      to: period.queryTo,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final monthRequest = _monthRequest;
    // Only chooses guest or member views; prayer and care actions resolve
    // the member themselves.
    final memberSession = ref.watch(currentMemberProvider).value;
    final settings = ref
        .watch(appSettingsProvider)
        .maybeWhen(
          data: (settings) => settings,
          orElse: () => AppSettings.unavailable,
        );
    final prayerEnabled = settings.prayerEnabled;
    // The member's own requests and posts: kept through a refresh that
    // fails, never a previous member's while they load again.
    final account = ref.watch(localAccountKeyProvider);
    final memberPrayerAsync = prayerEnabled && memberSession != null
        ? ref.watch(memberPrayerRequestsProvider).memberStateFor(account)
        : const AsyncData<List<PrayerRequest>>([]);
    // What others shared: public requests, which do not wait on the session,
    // or everything this member may read.
    final prayerFeedAsync = !prayerEnabled
        ? const AsyncData(PrayerFeed.empty())
        : memberSession == null
        ? ref.watch(publicPrayerFeedProvider).shown
        : ref.watch(sharedPrayerFeedProvider).memberStateFor(account);
    final careRequestsAsync = memberSession != null
        ? ref.watch(careRequestsProvider).memberStateFor(account)
        : const AsyncData<List<CareRequest>>([]);
    final prayerPostsAsync = ref
        .watch(lifePostListProvider(monthRequest))
        .memberStateFor(account)
        .whenData((posts) => posts.where(lifePostIsPrayerLike).toList());

    final activeSegment = memberSession == null
        ? _LifePrayerSegment.wall
        : _segment;

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.lifeTabPrayer,
        onBack: () => _goBack(context),
      ),
      body: AppRefreshIndicator(
        onRefresh: () async {
          final restore = restoreSessionForRefresh(ref);
          if (restore != null) {
            return restore;
          }
          final futures = <Future<Object?>>[
            ref.refresh(lifePostListProvider(monthRequest).future),
          ];
          if (prayerEnabled) {
            if (memberSession == null) {
              futures.add(ref.refresh(publicPrayerFeedProvider.future));
            } else {
              futures.add(ref.refresh(sharedPrayerFeedProvider.future));
              futures.add(ref.refresh(memberPrayerRequestsProvider.future));
            }
          }
          if (memberSession != null) {
            futures.add(ref.refresh(careRequestsProvider.future));
          }
          await Future.wait(futures);
        },
        // What the segment on screen loaded: care requests, or the posts,
        // the feed and the member's own requests. A guest's own requests are
        // a placeholder.
        showsContent: activeSegment == _LifePrayerSegment.care
            ? careRequestsAsync.hasValue
            : prayerEnabled &&
                  (prayerPostsAsync.hasValue ||
                      (activeSegment == _LifePrayerSegment.wall &&
                          prayerFeedAsync.hasValue) ||
                      (memberSession != null && memberPrayerAsync.hasValue)),
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            const SliverToBoxAdapter(child: SizedBox(height: 4)),
            if (prayerEnabled || memberSession != null)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 10),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          if (prayerEnabled)
                            AppButton(
                              label: l10n.prayerSubmitAction,
                              icon: Icons.add,
                              variant: AppButtonVariant.filled,
                              onPressed: () => PrayerRequestSheet.show(context),
                            ),
                          if (memberSession != null)
                            AppButton(
                              label: l10n.careSubmitAction,
                              icon: Icons.volunteer_activism_outlined,
                              variant: AppButtonVariant.tonal,
                              onPressed: () => CareRequestSheet.show(context),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            if (memberSession != null)
              SliverToBoxAdapter(
                child: LifeSubpageFilterBar<_LifePrayerSegment>(
                  selected: activeSegment,
                  onSelected: (value) => setState(() => _segment = value),
                  options: [
                    LifeSubpageFilterOption(
                      value: _LifePrayerSegment.wall,
                      label: l10n.prayerTitle,
                    ),
                    LifeSubpageFilterOption(
                      value: _LifePrayerSegment.mine,
                      label: l10n.prayerMineLabel,
                      count: memberPrayerAsync.value?.length,
                    ),
                    LifeSubpageFilterOption(
                      value: _LifePrayerSegment.care,
                      label: l10n.careTitle,
                      count: careRequestsAsync.value?.length,
                    ),
                  ],
                ),
              ),
            if (activeSegment != _LifePrayerSegment.care && prayerEnabled)
              LifePostFeedSliver(
                postsAsync: prayerPostsAsync,
                onRetry: () => retryAfterSessionError(
                  ref,
                  lifePostListProvider(monthRequest),
                ),
                emptyBody: '',
                showEmpty: false,
                compactBody: true,
                showUnreadBadge: memberSession != null,
              ),
            if (activeSegment == _LifePrayerSegment.care &&
                memberSession != null)
              SliverToBoxAdapter(
                child: CareRequestSection(requestsAsync: careRequestsAsync),
              )
            else if (!prayerEnabled)
              SliverToBoxAdapter(
                child: AppStateCard(body: l10n.lifeTabPrayerDisabled),
              )
            else if (activeSegment == _LifePrayerSegment.mine)
              SliverToBoxAdapter(
                child: PrayerRequestSection(
                  feedAsync: const AsyncData(PrayerFeed.empty()),
                  ownRequestsAsync: memberPrayerAsync,
                  memberSession: memberSession,
                ),
              )
            else
              SliverToBoxAdapter(
                child: PrayerRequestSection(
                  feedAsync: prayerFeedAsync,
                  ownRequestsAsync: memberPrayerAsync,
                  memberSession: memberSession,
                ),
              ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),
          ],
        ),
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}
