import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

/// Under the recent sermons: opens the month sheet for older ones.
class SermonSeeEarlierButton extends StatelessWidget {
  const SermonSeeEarlierButton({super.key, required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: OutlinedButton.icon(
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
        onPressed: onPressed,
        icon: const Icon(Icons.calendar_month_outlined),
        label: Text(AppLocalizations.of(context)!.sermonSeeEarlierAction),
      ),
    );
  }
}
