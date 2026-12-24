import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/providers/shown_content.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/player/sermon_player_session_provider.dart';
import '../application/sermon_providers.dart';
import '../domain/sermon.dart';
import '../domain/sermon_progress_thresholds.dart';
import 'widgets/sermon_detail_cards.dart';
import 'widgets/sermon_discussion_guide_section.dart';
import 'widgets/sermon_error_view.dart';
import 'widgets/sermon_loading_view.dart';
import 'widgets/sermon_outline_list.dart';
import 'widgets/sermon_player_panel.dart';
import 'widgets/sermon_reference_list.dart';
import 'widgets/sermon_transcript_card.dart';

class SermonDetailPage extends ConsumerStatefulWidget {
  const SermonDetailPage({super.key, required this.sermonId});

  final String sermonId;

  @override
  ConsumerState<SermonDetailPage> createState() => _SermonDetailPageState();
}

class _SermonDetailPageState extends ConsumerState<SermonDetailPage> {
  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final sermonAsync = ref.watch(sermonByIdProvider(widget.sermonId));

    return Scaffold(
      appBar: SecondaryAppBar(title: l10n.sermonDetailTitle, onBack: _goBack),
      // The sermon on screen stays while it loads again and when that fails
      // (a new App language while offline): the member keeps their place in
      // the notes or transcript, and the player under it stays in reach.
      body: sermonAsync.shown.when(
        loading: () => const SermonLoadingView(),
        error: (error, stackTrace) => SermonErrorView(
          onRetry: () => ref.invalidate(sermonByIdProvider(widget.sermonId)),
        ),
        data: (sermon) {
          if (sermon == null) {
            return SermonErrorView(
              onRetry: () =>
                  ref.invalidate(sermonByIdProvider(widget.sermonId)),
            );
          }
          return _SermonDetailContent(
            sermon: sermon,
            onSpeedPressed: () => _showSpeedSheet(context),
            onReferenceSelected: _openReference,
          );
        },
      ),
    );
  }

  void _setSpeed(double nextSpeed) {
    unawaited(ref.read(sermonPlayerSessionProvider).setSpeed(nextSpeed));
  }

  void _openReference(SermonReference reference) {
    context.pushNamed(
      AppRouteNames.studyReader,
      pathParameters: {
        'bookId': reference.bookId,
        'chapter': '${reference.chapter}',
      },
      queryParameters: {'verseId': reference.verseId},
    );
  }

  void _showSpeedSheet(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final currentSpeed = ref.read(sermonPlayerSessionProvider).speed;
    showAppBottomSheet<void>(
      context: context,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l10n.sermonPlaybackSpeedTitle,
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  for (final speed in SermonProgressThresholds.allowedSpeeds)
                    ChoiceChip(
                      label: Text(_speedLabel(speed)),
                      selected: currentSpeed == speed,
                      onSelected: (_) {
                        _setSpeed(speed);
                        Navigator.of(context).pop();
                      },
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _goBack() {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.sermons);
  }
}

class _SermonDetailContent extends StatefulWidget {
  const _SermonDetailContent({
    required this.sermon,
    required this.onSpeedPressed,
    required this.onReferenceSelected,
  });

  final Sermon sermon;
  final VoidCallback onSpeedPressed;
  final ValueChanged<SermonReference> onReferenceSelected;

  @override
  State<_SermonDetailContent> createState() => _SermonDetailContentState();
}

class _SermonDetailContentState extends State<_SermonDetailContent> {
  _SermonDetailSection _selectedSection = _SermonDetailSection.notes;

  @override
  Widget build(BuildContext context) {
    final sections = _availableSections(widget.sermon);
    final effectiveSection = sections.isEmpty
        ? null
        : sections.contains(_selectedSection)
        ? _selectedSection
        : sections.first;

    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SermonHeaderCard(
                  sermon: widget.sermon,
                  borderRadius: Md3ExpressiveTokens.segmentedRadius(0, 2),
                ),
                const SizedBox(height: Md3ExpressiveTokens.seamGap),
                SermonPlayerPanel(
                  sermon: widget.sermon,
                  onSpeedPressed: widget.onSpeedPressed,
                  borderRadius: Md3ExpressiveTokens.segmentedRadius(1, 2),
                ),
              ],
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: SermonDiscussionGuideSection(sermonId: widget.sermon.id),
        ),
        if (sections.length > 1 && effectiveSection != null)
          SliverPersistentHeader(
            pinned: true,
            delegate: Md3ExpressiveStickyHeaderDelegate(
              height:
                  62 +
                  (MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.4) -
                          1.0) *
                      18,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 10),
                child: _SermonSectionSelector(
                  sections: sections,
                  selectedSection: effectiveSection,
                  onChanged: (section) =>
                      setState(() => _selectedSection = section),
                ),
              ),
            ),
          ),
        if (effectiveSection != null)
          ..._sectionSlivers(context, effectiveSection),
        const SliverToBoxAdapter(child: SizedBox(height: 24)),
      ],
    );
  }

  List<_SermonDetailSection> _availableSections(Sermon sermon) {
    return [
      if (sermon.summary.trim().isNotEmpty || sermon.outline.isNotEmpty)
        _SermonDetailSection.notes,
      if (sermon.references.isNotEmpty) _SermonDetailSection.references,
      if (sermon.transcript?.isNotEmpty ?? false)
        _SermonDetailSection.transcript,
    ];
  }

  List<Widget> _sectionSlivers(
    BuildContext context,
    _SermonDetailSection selectedSection,
  ) {
    switch (selectedSection) {
      case _SermonDetailSection.notes:
        return [
          if (widget.sermon.summary.trim().isNotEmpty)
            SliverToBoxAdapter(child: SermonSummaryCard(sermon: widget.sermon)),
          if (widget.sermon.outline.isNotEmpty)
            SliverToBoxAdapter(child: SermonOutlineList(sermon: widget.sermon)),
        ];
      case _SermonDetailSection.references:
        return [
          SliverToBoxAdapter(
            child: SermonReferenceList(
              sermon: widget.sermon,
              onReferenceSelected: widget.onReferenceSelected,
            ),
          ),
        ];
      case _SermonDetailSection.transcript:
        return [
          SliverToBoxAdapter(
            child: SermonTranscriptCard(sermon: widget.sermon),
          ),
        ];
    }
  }
}

enum _SermonDetailSection { notes, references, transcript }

class _SermonSectionSelector extends StatelessWidget {
  const _SermonSectionSelector({
    required this.sections,
    required this.selectedSection,
    required this.onChanged,
  });

  final List<_SermonDetailSection> sections;
  final _SermonDetailSection selectedSection;
  final ValueChanged<_SermonDetailSection> onChanged;

  @override
  Widget build(BuildContext context) {
    return Md3ExpressiveBentoTabBar<_SermonDetailSection>(
      selectedValue: selectedSection,
      onChanged: onChanged,
      items: [
        for (final section in sections)
          Md3ExpressiveBentoTabItem<_SermonDetailSection>(
            value: section,
            label: _sectionLabel(context, section),
            icon: _sectionIcon(section),
          ),
      ],
    );
  }

  String _sectionLabel(BuildContext context, _SermonDetailSection section) {
    final l10n = AppLocalizations.of(context)!;
    return switch (section) {
      _SermonDetailSection.notes => l10n.sermonSectionNotesLabel,
      _SermonDetailSection.references => l10n.sermonSectionReferencesLabel,
      _SermonDetailSection.transcript => l10n.sermonSectionTranscriptLabel,
    };
  }

  IconData _sectionIcon(_SermonDetailSection section) {
    return switch (section) {
      _SermonDetailSection.notes => Icons.notes_outlined,
      _SermonDetailSection.references => Icons.menu_book_outlined,
      _SermonDetailSection.transcript => Icons.article_outlined,
    };
  }
}

String _speedLabel(double speed) {
  return '${speed.toStringAsFixed(speed == 1 ? 0 : 2)}x';
}
