import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../app/app_routes.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/app_formatters.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/widgets/filled_text_field.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/period_picker_button.dart';
import '../../shell/widgets/shell_app_bar.dart';
import '../application/player/sermon_player_session_provider.dart';
import '../data/local/sermon_audio_cache_manager.dart';
import '../data/sermon_progress_models.dart';
import '../data/sermon_progress_repository.dart';
import '../data/sermons_repository.dart';
import '../domain/sermon.dart';
import '../domain/sermon_list_request.dart';
import 'sermon_filter_sheet.dart';
import 'widgets/sermon_card.dart';
import 'widgets/sermon_empty_view.dart';
import 'widgets/sermon_error_view.dart';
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
            child: sermonsAsync.when(
              loading: () => const SermonListLoadingView(),
              error: (error, stackTrace) => SermonErrorView(
                onRetry: () => ref.invalidate(sermonsProvider(request)),
              ),
              data: (sermons) {
                return ListenableBuilder(
                  listenable: playerSession,
                  builder: (context, _) {
                    final isPlaying = playerSession.isPlaying;
                    final selectedSermonId = isPlaying
                        ? (playerSession.currentSermonId ??
                              recentPlayedSermonId)
                        : recentPlayedSermonId;
                    return _SermonsContent(
                      sermons: sermons,
                      selectedSermonId: selectedSermonId,
                      isPlayingSelected: isPlaying,
                      livePositionListenable:
                          isPlaying && playerSession.currentSermonId != null
                          ? playerSession.positionNotifier
                          : null,
                      onRefresh: () => _refreshSermons(request),
                      onSermonSelected: _openSermonDetail,
                      emptyActionLabel: canJumpPrevMonth
                          ? _sermonMonthLabel(context, prevMonth)
                          : null,
                      onEmptyAction: canJumpPrevMonth
                          ? () => _changeMonth(prevMonth)
                          : null,
                    );
                  },
                );
              },
            ),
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
    } catch (_) {
      if (mounted) {
        ref.invalidate(sermonDiscoveryFacetsProvider);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(l10n.sermonFilterLoadError)));
      }
    }
  }

  Future<void> _refreshSermons(SermonListRequest request) async {
    try {
      await ref.read(sermonsRepositoryProvider).getSermons(request: request);
    } finally {
      if (mounted) {
        ref.invalidate(sermonsProvider(request));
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

class _SermonsContent extends ConsumerWidget {
  const _SermonsContent({
    required this.sermons,
    required this.selectedSermonId,
    required this.isPlayingSelected,
    required this.onRefresh,
    required this.onSermonSelected,
    this.livePositionListenable,
    this.emptyActionLabel,
    this.onEmptyAction,
  });

  final List<Sermon> sermons;
  final String? selectedSermonId;
  final bool isPlayingSelected;
  final ValueListenable<Duration>? livePositionListenable;
  final Future<void> Function() onRefresh;
  final ValueChanged<Sermon> onSermonSelected;
  final String? emptyActionLabel;
  final VoidCallback? onEmptyAction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Sermon? activeSermon;
    if (selectedSermonId != null) {
      for (final item in sermons) {
        if (item.id == selectedSermonId) {
          activeSermon = item;
          break;
        }
      }
      activeSermon ??= ref.watch(sermonByIdProvider(selectedSermonId!)).value;
    }
    final savedPosition = activeSermon != null
        ? ref.watch(sermonSavedPositionProvider(activeSermon.id))
        : Duration.zero;
    final showResumeBanner =
        activeSermon != null &&
        (isPlayingSelected ||
            SermonProgressThresholds.hasResumableProgress(
              duration: activeSermon.duration,
              position: savedPosition,
            ));

    return RefreshIndicator.adaptive(
      onRefresh: onRefresh,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (showResumeBanner)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
                child: _SermonResumeBanner(
                  sermon: activeSermon,
                  savedPosition: savedPosition,
                  livePositionListenable: livePositionListenable,
                  isPlaying: isPlayingSelected,
                  onTap: () => onSermonSelected(activeSermon!),
                ),
              ),
            ),
          if (sermons.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: SermonEmptyView(
                actionLabel: emptyActionLabel,
                onAction: onEmptyAction,
              ),
            )
          else
            _SermonList(
              sermons: sermons,
              selectedSermonId: selectedSermonId,
              onSermonSelected: onSermonSelected,
            ),
          const SliverToBoxAdapter(child: SizedBox(height: 24)),
        ],
      ),
    );
  }
}

class _SermonResumeBanner extends StatelessWidget {
  const _SermonResumeBanner({
    required this.sermon,
    required this.savedPosition,
    required this.isPlaying,
    required this.onTap,
    this.livePositionListenable,
  });

  final Sermon sermon;
  final Duration savedPosition;
  final ValueListenable<Duration>? livePositionListenable;
  final bool isPlaying;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final listenable = livePositionListenable;
    if (listenable != null) {
      return ValueListenableBuilder<Duration>(
        valueListenable: listenable,
        builder: (context, livePosition, _) =>
            _buildBanner(context, livePosition),
      );
    }
    return _buildBanner(context, savedPosition);
  }

  Widget _buildBanner(BuildContext context, Duration position) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final progress = sermon.duration.inMilliseconds > 0
        ? (position.inMilliseconds / sermon.duration.inMilliseconds)
              .clamp(0.0, 1.0)
        : 0.0;

    return Material(
      color: colorScheme.primaryContainer,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Md3ExpressiveIconBadge(
                    icon: isPlaying
                        ? Icons.graphic_eq_rounded
                        : Icons.play_arrow_rounded,
                    backgroundColor: colorScheme.primary,
                    foregroundColor: colorScheme.onPrimary,
                    shape: Md3ExpressiveBadgeShape.pill,
                    size: 36,
                    iconSize: 20,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          sermon.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: colorScheme.onPrimaryContainer,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${sermon.speaker} · ${formatDurationClock(position)} / ${formatDurationClock(sermon.duration)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onPrimaryContainer.withValues(
                              alpha: 0.8,
                            ),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Icon(
                    Icons.chevron_right_rounded,
                    color: colorScheme.onPrimaryContainer,
                  ),
                ],
              ),
              if (progress > 0) ...[
                const SizedBox(height: 10),
                Md3ExpressiveProgressBar(
                  value: progress,
                  height: 5,
                  fillColor: colorScheme.primary,
                  trackColor: colorScheme.onPrimaryContainer.withValues(
                    alpha: 0.14,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SermonList extends ConsumerWidget {
  const _SermonList({
    required this.sermons,
    required this.selectedSermonId,
    required this.onSermonSelected,
  });

  final List<Sermon> sermons;
  final String? selectedSermonId;
  final ValueChanged<Sermon> onSermonSelected;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return SliverList.separated(
      itemCount: sermons.length,
      separatorBuilder: (context, index) =>
          const SizedBox(height: Md3ExpressiveTokens.seamGap),
      itemBuilder: (context, index) {
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: SermonCard(
            sermon: sermons[index],
            selected: sermons[index].id == selectedSermonId,
            borderRadius: Md3ExpressiveTokens.segmentedRadius(
              index,
              sermons.length,
            ),
            onTap: () => onSermonSelected(sermons[index]),
            savedPosition: ref.watch(
              sermonSavedPositionProvider(sermons[index].id),
            ),
            isDownloaded:
                ref
                    .watch(
                      sermonAudioDownloadProvider((
                        sermonId: sermons[index].id,
                        audioUrl: sermons[index].audioUrl,
                      )),
                    )
                    .value
                    ?.isDownloaded ??
                false,
          ),
        );
      },
    );
  }
}
