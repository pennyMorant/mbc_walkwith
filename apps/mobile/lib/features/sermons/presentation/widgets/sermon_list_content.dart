import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../shared/widgets/app_refresh_indicator.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../application/sermon_offline_audio_providers.dart';
import '../../application/sermon_progress_providers.dart';
import '../../application/sermon_providers.dart';
import '../../domain/sermon.dart';
import '../../domain/sermon_progress_thresholds.dart';
import 'sermon_card.dart';
import 'sermon_empty_view.dart';
import 'sermon_resume_banner.dart';
import 'sermon_see_earlier_button.dart';

/// The loaded sermon list: an optional resume banner for the active sermon,
/// then the sermon cards or the empty state. With [onSeeEarlier] (the recent
/// sermons) an entry under the cards opens the month sheet; with
/// [onBackToRecent] (a chosen month) the empty state leads back.
class SermonListContent extends ConsumerWidget {
  const SermonListContent({
    super.key,
    required this.sermons,
    required this.selectedSermonId,
    required this.isPlayingSelected,
    required this.onRefresh,
    required this.onSermonSelected,
    this.livePositionListenable,
    this.onSeeEarlier,
    this.onBackToRecent,
  });

  final List<Sermon> sermons;
  final String? selectedSermonId;
  final bool isPlayingSelected;
  final ValueListenable<Duration>? livePositionListenable;
  final Future<void> Function() onRefresh;
  final ValueChanged<Sermon> onSermonSelected;
  final VoidCallback? onSeeEarlier;
  final VoidCallback? onBackToRecent;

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

    return AppRefreshIndicator(
      showsContent: true,
      adaptive: true,
      onRefresh: onRefresh,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          if (showResumeBanner)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
                child: SermonResumeBanner(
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
              child: SermonEmptyView(onBackToRecent: onBackToRecent),
            )
          else ...[
            SermonCardSliverList(
              sermons: sermons,
              selectedSermonId: selectedSermonId,
              onSermonSelected: onSermonSelected,
            ),
            if (onSeeEarlier != null)
              SliverToBoxAdapter(
                child: SermonSeeEarlierButton(onPressed: onSeeEarlier!),
              ),
          ],
          const SliverToBoxAdapter(child: SizedBox(height: 24)),
        ],
      ),
    );
  }
}

/// One [SermonCard] per sermon with its saved position and offline badge.
class SermonCardSliverList extends ConsumerWidget {
  const SermonCardSliverList({
    super.key,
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
