import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_chip.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/period_picker_button.dart';
import '../../care/application/care_requests_provider.dart';
import '../../courses/application/course_providers.dart';
import '../../groups/application/group_providers.dart';
import '../../prayer/application/prayer_request_providers.dart';
import '../../serving/application/serving_providers.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../application/life_post_providers.dart';
import '../application/member_participation_provider.dart';
import '../domain/life_post_list_request.dart';
import 'widgets/life_dashboard_tab_bar.dart';
import 'widgets/life_dashboard_view.dart';

class LifeTab extends ConsumerStatefulWidget {
  const LifeTab({super.key});

  @override
  ConsumerState<LifeTab> createState() => _LifeTabState();
}

class _LifeTabState extends ConsumerState<LifeTab> {
  DatePeriod _monthPeriod = DatePeriod.current(DatePeriodMode.month);
  LifeDashboardTab _selectedTab = LifeDashboardTab.week;

  LifePostListRequest get _monthRequest => _requestForPeriod(_monthPeriod);

  LifePostListRequest get _weekRequest {
    return _requestForPeriod(DatePeriod.current(DatePeriodMode.week));
  }

  LifePostListRequest _requestForPeriod(DatePeriod period) {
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
    final weekRequest = _weekRequest;
    final monthRequest = _monthRequest;
    // The member's own posts and bulletin (read and registration state):
    // kept through a refresh that fails, nothing of a previous member's
    // while they load again for another one. The week list leaves out the
    // bulletin the hero shows, so both read the same state.
    final account = ref.watch(localAccountKeyProvider);
    final weekPostsAsync = ref
        .watch(lifePostListProvider(weekRequest))
        .memberStateFor(account);
    final monthPostsAsync = ref
        .watch(lifePostListProvider(monthRequest))
        .memberStateFor(account);
    final heroPostAsync = ref
        .watch(latestLifeBulletinProvider(weekRequest))
        .memberStateFor(account);
    // Only chooses guest or member content; nothing here sends it. A
    // restoring session is neither guest nor member.
    final member = ref.watch(currentMemberProvider);
    final memberSession = member.value;
    final settings = ref
        .watch(appSettingsProvider)
        .maybeWhen(
          data: (settings) => settings,
          orElse: () => AppSettings.unavailable,
        );

    return Scaffold(
      appBar: ShellAppBar(
        title: l10n.lifeTitle,
        actions: [
          IconButton(
            tooltip: l10n.eventCheckInScanAction,
            onPressed: () => context.pushNamed(AppRouteNames.lifeCheckInScan),
            icon: const Icon(Icons.qr_code_scanner_outlined),
          ),
          _selectedTab == LifeDashboardTab.week
              ? AppChip(label: l10n.lifeTabWeek, variant: AppChipVariant.filled)
              : PeriodPickerButton(
                  period: _monthPeriod,
                  onChanged: _changeMonth,
                  labelBuilder: _lifeMonthLabel,
                ),
        ],
      ),
      body: AppRefreshIndicator(
        triggerMode: RefreshIndicatorTriggerMode.onEdge,
        onRefresh: () => _refreshLife(
          ref,
          weekRequest: weekRequest,
          monthRequest: monthRequest,
        ),
        // The bulletin, or the posts of the tab on screen (events are this
        // month's posts).
        showsContent:
            heroPostAsync.hasValue ||
            (_selectedTab == LifeDashboardTab.week
                    ? weekPostsAsync
                    : monthPostsAsync)
                .hasValue,
        notificationPredicate: _lifeRefreshNotificationPredicate,
        child: LifeDashboardView(
          weekPostsAsync: weekPostsAsync,
          monthPostsAsync: monthPostsAsync,
          heroPostAsync: heroPostAsync,
          selectedTab: _selectedTab,
          onTabChanged: _changeTab,
          onRetryWeekPosts: () =>
              retryAfterSessionError(ref, lifePostListProvider(weekRequest)),
          onRetryMonthPosts: () =>
              retryAfterSessionError(ref, lifePostListProvider(monthRequest)),
          onRetryHero: () => retryAfterSessionError(
            ref,
            latestLifeBulletinProvider(weekRequest),
          ),
          prayerEnabled: settings.prayerEnabled,
          publicPrayerRequestsAsync: const AsyncData([]),
          memberPrayerRequestsAsync: const AsyncData([]),
          memberSession: memberSession,
          // The member's own counts come from the same participation as
          // Mine. Open counts reuse the group and course catalogs only after
          // their subpage loaded them; the Life landing never fetches those
          // catalogs or care requests itself.
          participation: memberSession != null
              ? ref.watch(memberParticipationProvider(memberSession.member.id))
              : null,
          groupsAsync: _watchIfLoaded(ministryGroupsProvider, account),
          coursesAsync: _watchIfLoaded(coursesProvider, account),
          careRequestsAsync: memberSession != null
              ? _watchIfLoaded(careRequestsProvider, account)
              : const AsyncData([]),
          memberSessionResolved: member.hasValue,
        ),
      ),
    );
  }

  AsyncValue<List<T>> _watchIfLoaded<T>(
    FutureProvider<MemberScoped<List<T>>> provider,
    AsyncValue<String> account,
  ) {
    return ref.exists(provider)
        ? ref.watch(provider).memberStateFor(account)
        : AsyncData(<T>[]);
  }

  void _changeMonth(DatePeriod period) {
    setState(() {
      _monthPeriod = period.mode == DatePeriodMode.month
          ? period
          : DatePeriod.fromDate(
              mode: DatePeriodMode.month,
              date: period.anchor,
            );
    });
  }

  void _changeTab(LifeDashboardTab tab) {
    if (tab == _selectedTab) {
      return;
    }
    setState(() {
      _selectedTab = tab;
    });
  }
}

Future<void> _refreshLife(
  WidgetRef ref, {
  required LifePostListRequest weekRequest,
  required LifePostListRequest monthRequest,
}) async {
  final restore = restoreSessionForRefresh(ref);
  if (restore != null) {
    return restore;
  }
  // Everything that touches `ref` happens before the await: the tab can close
  // (for example on sign-out) before the posts arrive.
  _refreshLifeSupportData(ref);
  final refreshedWeekPosts = ref.refresh(
    lifePostListProvider(weekRequest).future,
  );
  final refreshedMonthPosts = ref.refresh(
    lifePostListProvider(monthRequest).future,
  );
  final refreshedHero = ref.refresh(
    latestLifeBulletinProvider(weekRequest).future,
  );
  await Future.wait([refreshedWeekPosts, refreshedMonthPosts, refreshedHero]);
}

void _refreshLifeSupportData(WidgetRef ref) {
  ref.invalidate(publicPrayerRequestsProvider);
  ref.invalidate(memberPrayerRequestsProvider);
  ref.invalidate(ministryGroupsProvider);
  ref.invalidate(coursesProvider);
  ref.invalidate(myMinistryGroupsProvider);
  ref.invalidate(myCoursesProvider);
  ref.invalidate(servingAssignmentsProvider);
  ref.invalidate(careRequestsProvider);
}

bool _lifeRefreshNotificationPredicate(ScrollNotification notification) {
  final metrics = notification.metrics;
  if (metrics.axis != Axis.vertical) {
    return false;
  }
  return metrics.extentBefore <= _refreshTopEdgeTolerance ||
      metrics.pixels <= metrics.minScrollExtent + _refreshTopEdgeTolerance;
}

const _refreshTopEdgeTolerance = 24.0;
String _lifeMonthLabel(BuildContext context, DatePeriod period) {
  final locale = Localizations.localeOf(context).toLanguageTag();
  return DateFormat.MMM(locale).format(period.start);
}
