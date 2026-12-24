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

/// The focus of the recent [sermons]: [pickSermonFocus] with the player, the
/// account's recently played sermon and the saved positions it needs.
SermonFocus? watchSermonFocus(
  WidgetRef ref, {
  required List<Sermon> sermons,
  required SermonPlayerSnapshot player,
  required String? recentPlayedSermonId,
}) {
  final recentPlayed = _recentPlayed(ref, sermons, recentPlayedSermonId);
  final latest = sermons.isEmpty ? null : sermons.first;
  return pickSermonFocus(
    recent: sermons,
    player: player,
    recentPlayed: recentPlayed,
    recentPlayedPosition: _savedPosition(ref, recentPlayed),
    latestPosition: _savedPosition(ref, latest),
  );
}

Sermon? _recentPlayed(WidgetRef ref, List<Sermon> sermons, String? sermonId) {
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

/// The focus card above the recent sermons, for the [focus] that
/// [watchSermonFocus] picked; the card plays through [SermonListActions].
class SermonFocusSection extends ConsumerWidget {
  const SermonFocusSection({
    super.key,
    required this.focus,
    required this.player,
    required this.livePosition,
    required this.onOpen,
  });

  final SermonFocus focus;
  final SermonPlayerSnapshot player;
  final ValueListenable<Duration> livePosition;
  final ValueChanged<Sermon> onOpen;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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

  /// A load also fails while the member session cannot be restored; the
  /// retry restores it first, as the detail page's player does.
  Future<void> _retry(WidgetRef ref, Sermon sermon) async {
    final actions = ref.read(sermonListActionsProvider);
    await restoreSessionForRefresh(ref);
    await actions.retryPlayback(sermon);
  }
}
