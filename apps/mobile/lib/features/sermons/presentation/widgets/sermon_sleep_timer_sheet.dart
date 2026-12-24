import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../application/player/sermon_player_session.dart';
import '../../application/player/sermon_sleep_timer.dart';

/// Lets the member turn off the sleep timer or set one for [session].
Future<void> showSermonSleepTimerSheet(
  BuildContext context,
  SermonPlayerSession session,
) async {
  final l10n = AppLocalizations.of(context)!;
  final current = session.sleepTimerState;
  await showAppBottomSheet<void>(
    context: context,
    builder: (sheetContext) {
      return SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: Text(
                l10n.sermonSleepTimerTitle,
                style: Theme.of(sheetContext).textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w800),
              ),
            ),
            ListTile(
              leading: const Icon(Icons.timer_off_outlined),
              title: Text(l10n.sermonSleepTimerOff),
              trailing: !current.isActive ? const Icon(Icons.check) : null,
              onTap: () {
                session.cancelSleepTimer();
                Navigator.of(sheetContext).pop();
              },
            ),
            for (final minutes in SermonSleepTimerState.presetMinutesList)
              ListTile(
                leading: const Icon(Icons.bedtime_outlined),
                title: Text(l10n.sermonSleepTimerMinutes(minutes)),
                trailing:
                    current.mode == SermonSleepTimerMode.countdown &&
                        current.presetMinutes == minutes
                    ? const Icon(Icons.check)
                    : null,
                onTap: () {
                  session.setSleepTimer(
                    Duration(minutes: minutes),
                    presetMinutes: minutes,
                  );
                  Navigator.of(sheetContext).pop();
                },
              ),
            ListTile(
              leading: const Icon(Icons.flag_outlined),
              title: Text(l10n.sermonSleepTimerEndOfSermon),
              trailing: current.mode == SermonSleepTimerMode.endOfSermon
                  ? const Icon(Icons.check)
                  : null,
              onTap: () {
                session.setSleepTimerEndOfSermon();
                Navigator.of(sheetContext).pop();
              },
            ),
            const SizedBox(height: 8),
          ],
        ),
      );
    },
  );
}
