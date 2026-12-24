import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/widgets/filled_text_field.dart';
import '../../../shared/widgets/period_picker_button.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../application/player/sermon_player_session_provider.dart';
import '../application/recent_played_sermon_provider.dart';
import '../application/sermon_list_actions.dart';
import '../data/sermons_repository.dart';
import '../domain/sermon.dart';
import '../domain/sermon_list_request.dart';
import 'sermon_filter_sheet.dart';
import 'widgets/sermon_error_view.dart';
import 'widgets/sermon_list_content.dart';
import 'widgets/sermon_loading_view.dart';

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
  DatePeriod _monthPeriod = DatePeriod.current(DatePeriodMode.month);
  SermonFilterSelection _filters = const SermonFilterSelection();

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  SermonListRequest get _request {
    final hasSearchOrFilter = _searchQuery.isNotEmpty || !_filters.isEmpty;
    return SermonListRequest(
      query: _searchQuery,
      speaker: _filters.speaker,
      series: _filters.series,
      topic: _filters.topic,
      from: hasSearchOrFilter ? null : _monthPeriod.queryFrom,
      to: hasSearchOrFilter ? null : _monthPeriod.queryTo,
    );
  }

  DatePeriod get _previousMonthPeriod {
    return DatePeriod.fromDate(
      mode: DatePeriodMode.month,
      date: DateTime(_monthPeriod.start.year, _monthPeriod.start.month - 1, 1),
    );
  }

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
    final prevMonth = _previousMonthPeriod;
    final canJumpPrevMonth = _searchQuery.isEmpty && _filters.isEmpty;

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
            period: _monthPeriod,
            onChanged: _changeMonth,
            labelBuilder: _sermonMonthLabel,
          ),
        ],
      ),
      body: Column(
        children: [
          if (widget.showDiscoveryControls && _showSearch)
            _SermonSearchField(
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
            // fails (a new App language while offline, and its automatic
            // retries, with no cached copy of a search); the error shows only
            // without them.
            child: switch (sermonsAsync) {
              AsyncValue(value: final sermons?) => ListenableBuilder(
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
                    emptyActionLabel: canJumpPrevMonth
                        ? _sermonMonthLabel(context, prevMonth)
                        : null,
                    onEmptyAction: canJumpPrevMonth
                        ? () => _changeMonth(prevMonth)
                        : null,
                  );
                },
              ),
              AsyncError() => SermonErrorView(
                onRetry: () => ref.invalidate(sermonsProvider(request)),
              ),
              _ => const SermonListLoadingView(),
            },
          ),
        ],
      ),
    );
  }

  void _changeMonth(DatePeriod period) {
    setState(() {
      _monthPeriod = period;
    });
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

class _SermonSearchField extends StatelessWidget {
  const _SermonSearchField({
    required this.controller,
    required this.label,
    required this.onChanged,
    required this.onSubmitted,
    required this.onClear,
  });

  final TextEditingController controller;
  final String label;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmitted;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
      child: TextField(
        controller: controller,
        autofocus: true,
        textInputAction: TextInputAction.search,
        decoration: appFilledInputDecoration(
          context,
          hintText: label,
          prefixIcon: const Icon(Icons.search),
          suffixIcon: IconButton(
            tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
            onPressed: onClear,
            icon: const Icon(Icons.close),
          ),
        ),
        onChanged: onChanged,
        onSubmitted: onSubmitted,
      ),
    );
  }
}
