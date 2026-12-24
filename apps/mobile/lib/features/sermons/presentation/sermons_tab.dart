import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/providers/shown_content.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/widgets/period_picker_button.dart';
import '../../../shared/widgets/period_selector_sheet.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../application/player/sermon_player_session_provider.dart';
import '../application/recent_played_sermon_provider.dart';
import '../application/sermon_list_actions.dart';
import '../application/sermon_providers.dart';
import '../domain/sermon.dart';
import '../domain/sermon_list_request.dart';
import 'sermon_filter_sheet.dart';
import 'widgets/sermon_error_view.dart';
import 'widgets/sermon_list_content.dart';
import 'widgets/sermon_loading_view.dart';
import 'widgets/sermon_search_field.dart';

// Discovery remains implemented but is intentionally not exposed in the App yet.
const _showSermonDiscoveryControls = bool.fromEnvironment(
  'SHOW_SERMON_DISCOVERY_CONTROLS',
  defaultValue: false,
);

class SermonsTab extends ConsumerStatefulWidget {
  const SermonsTab({
    super.key,
    this.showDiscoveryControls = _showSermonDiscoveryControls,
  });

  final bool showDiscoveryControls;

  @override
  ConsumerState<SermonsTab> createState() => _SermonsTabState();
}

class _SermonsTabState extends ConsumerState<SermonsTab> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  bool _showSearch = false;
  String _searchQuery = '';

  /// The chosen month, or null for the newest sermons.
  DatePeriod? _month;
  SermonFilterSelection _filters = const SermonFilterSelection();

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  SermonListRequest get _request => SermonListRequest.forTab(
    query: _searchQuery,
    speaker: _filters.speaker,
    series: _filters.series,
    topic: _filters.topic,
    monthFrom: _month?.queryFrom,
    monthTo: _month?.queryTo,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final request = _request;
    final sermonsAsync = ref.watch(sermonsProvider(request));
    final isDiscoveryFacetsLoading =
        widget.showDiscoveryControls &&
        ref.watch(sermonDiscoveryFacetsProvider).isLoading;
    final recentPlayedSermonId = ref.watch(recentPlayedSermonIdProvider);
    final playerSession = ref.read(sermonPlayerSessionProvider);

    return Scaffold(
      appBar: ShellAppBar(
        title: l10n.sermonsTitle,
        actions: [
          if (widget.showDiscoveryControls) ...[
            IconButton(
              tooltip: l10n.sermonFilterTooltip,
              onPressed: isDiscoveryFacetsLoading ? null : _showFilters,
              icon: Badge.count(
                count: _filters.activeCount,
                isLabelVisible: !_filters.isEmpty,
                child: const Icon(Icons.tune),
              ),
            ),
            IconButton(
              tooltip: l10n.searchSermonsTooltip,
              onPressed: _toggleSearch,
              icon: Icon(_showSearch ? Icons.close : Icons.search),
            ),
          ],
          PeriodPickerButton(
            period: _month ?? DatePeriod.current(DatePeriodMode.month),
            onChanged: _changeMonth,
            labelBuilder: (context, period) => _month == null
                ? l10n.sermonRecentLabel
                : _sermonMonthLabel(context, period),
            leadingOption: _recentOption(l10n),
          ),
          if (_month != null)
            IconButton(
              tooltip: l10n.sermonBackToRecentAction,
              visualDensity: VisualDensity.compact,
              onPressed: _showRecent,
              icon: const Icon(Icons.close_rounded, size: 20),
            ),
        ],
      ),
      body: Column(
        children: [
          if (widget.showDiscoveryControls && _showSearch)
            SermonSearchField(
              controller: _searchController,
              label: l10n.searchSermonsTooltip,
              onChanged: _scheduleSearch,
              onSubmitted: _applySearch,
              onClear: _clearSearch,
            ),
          if (widget.showDiscoveryControls && !_filters.isEmpty)
            SermonActiveFiltersBar(
              selection: _filters,
              onChanged: (filters) => setState(() => _filters = filters),
            ),
          Expanded(
            // Sermons on screen stay while they load again and when that
            // fails (a new App language while offline, with no cached copy
            // of a search).
            child: sermonsAsync.shown.when(
              data: (sermons) => ListenableBuilder(
                listenable: playerSession,
                builder: (context, _) {
                  final isPlaying = playerSession.isPlaying;
                  final selectedSermonId = isPlaying
                      ? (playerSession.currentSermonId ?? recentPlayedSermonId)
                      : recentPlayedSermonId;
                  return SermonListContent(
                    sermons: sermons,
                    selectedSermonId: selectedSermonId,
                    isPlayingSelected: isPlaying,
                    livePositionListenable:
                        isPlaying && playerSession.currentSermonId != null
                        ? playerSession.positionNotifier
                        : null,
                    onRefresh: () =>
                        ref.read(sermonListActionsProvider).refresh(request),
                    onSermonSelected: _openSermonDetail,
                    onSeeEarlier: request.isRecent ? _seeEarlier : null,
                    // Only a month the list is bounded by: a search or
                    // filter looks across all dates.
                    onBackToRecent: request.from != null ? _showRecent : null,
                  );
                },
              ),
              error: (_, _) => SermonErrorView(
                onRetry: () => ref.invalidate(sermonsProvider(request)),
              ),
              loading: () => const SermonListLoadingView(),
            ),
          ),
        ],
      ),
    );
  }

  void _changeMonth(DatePeriod period) {
    setState(() {
      _month = period;
    });
  }

  void _showRecent() {
    setState(() {
      _month = null;
    });
  }

  PeriodSheetOption _recentOption(AppLocalizations l10n) {
    return PeriodSheetOption(
      label: l10n.sermonRecentSermonsOption,
      icon: Icons.history_rounded,
      selected: _month == null,
      onSelected: _showRecent,
    );
  }

  Future<void> _seeEarlier() async {
    final l10n = AppLocalizations.of(context)!;
    final selected = await showPeriodSelectorSheet(
      context,
      DatePeriod.current(DatePeriodMode.month),
      leadingOption: _recentOption(l10n),
    );
    if (selected != null && mounted) {
      _changeMonth(selected);
    }
  }

  void _toggleSearch() {
    setState(() {
      _showSearch = !_showSearch;
      if (!_showSearch) {
        _searchDebounce?.cancel();
        _searchController.clear();
        _searchQuery = '';
      }
    });
  }

  void _scheduleSearch(String value) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) {
        _applySearch(value);
      }
    });
  }

  void _applySearch(String value) {
    final cleanQuery = value.trim();
    if (cleanQuery == _searchQuery) {
      return;
    }
    setState(() {
      _searchQuery = cleanQuery;
    });
  }

  void _clearSearch() {
    _searchDebounce?.cancel();
    _searchController.clear();
    _applySearch('');
  }

  Future<void> _showFilters() async {
    final l10n = AppLocalizations.of(context)!;
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final facets = await ref.read(sermonDiscoveryFacetsProvider.future);
      if (!mounted) {
        return;
      }
      final selection = await showSermonFilterSheet(
        context,
        facets: facets,
        initialSelection: _filters,
      );
      if (selection != null && mounted) {
        setState(() => _filters = selection);
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading sermon filters',
      );
      if (mounted) {
        ref.invalidate(sermonDiscoveryFacetsProvider);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(l10n.sermonFilterLoadError)));
      }
    }
  }

  void _openSermonDetail(Sermon sermon) {
    context.pushNamed(
      AppRouteNames.sermonDetail,
      pathParameters: {'sermonId': sermon.id},
    );
  }
}

String _sermonMonthLabel(BuildContext context, DatePeriod period) {
  final locale = Localizations.localeOf(context).toLanguageTag();
  return DateFormat.MMM(locale).format(period.start);
}
