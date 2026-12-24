import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/shown_content.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../application/sermon_list_actions.dart';
import '../../application/sermon_progress_providers.dart';
import '../../application/sermon_providers.dart';
import '../../domain/sermon.dart';
import '../../domain/sermon_focus.dart';
import 'sermon_focus_card.dart';

/// The focus card above the recent sermons: [pickSermonFocus] chooses the
/// sermon from the player, the account's recently played sermon and the
/// newest of [sermons]; the card plays through [SermonListActions].
class SermonFocusSection extends ConsumerWidget {
  const SermonFocusSection({
    super.key,
    required this.sermons,
    required this.player,
    required this.recentPlayedSermonId,
    required this.livePosition,
    required this.onOpen,
  });

  final List<Sermon> sermons;
  final SermonPlayerSnapshot player;
  final String? recentPlayedSermonId;
  final ValueListenable<Duration> livePosition;
  final ValueChanged<Sermon> onOpen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final recentPlayed = _recentPlayed(ref);
    final latest = sermons.isEmpty ? null : sermons.first;
    final focus = pickSermonFocus(
      recent: sermons,
      player: player,
      recentPlayed: recentPlayed,
      recentPlayedPosition: _savedPosition(ref, recentPlayed),
      latestPosition: _savedPosition(ref, latest),
    );
    if (focus == null) {
      return const SizedBox.shrink();
    }
    final sermon = focus.sermon;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
      child: SermonFocusCard(
        focus: focus,
        player: player,
        savedPosition: _savedPosition(ref, sermon),
        livePosition: livePosition,
        onOpen: () => onOpen(sermon),
        onTogglePlayback: () => unawaited(
          ref.read(sermonListActionsProvider).togglePlayback(sermon),
        ),
        onRetry: () => unawaited(_retry(ref, sermon)),
      ),
    );
  }

  Sermon? _recentPlayed(WidgetRef ref) {
    final sermonId = recentPlayedSermonId;
    if (sermonId == null) {
      return null;
    }
    for (final sermon in sermons) {
      if (sermon.id == sermonId) {
        return sermon;
      }
    }
    return ref.watch(sermonByIdProvider(sermonId)).shown.value;
  }

  Duration _savedPosition(WidgetRef ref, Sermon? sermon) {
    return sermon == null
        ? Duration.zero
        : ref.watch(sermonSavedPositionProvider(sermon.id));
  }

  /// A load also fails while the member session cannot be restored; the
  /// retry restores it first, as the detail page's player does.
  Future<void> _retry(WidgetRef ref, Sermon sermon) async {
    final actions = ref.read(sermonListActionsProvider);
    await restoreSessionForRefresh(ref);
    await actions.retryPlayback(sermon);
  }
}
