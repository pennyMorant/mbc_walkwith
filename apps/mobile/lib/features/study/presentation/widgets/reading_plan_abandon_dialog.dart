import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

/// Asks the member to confirm abandoning a reading plan.
Future<bool?> showReadingPlanAbandonDialog(BuildContext context) {
  final l10n = AppLocalizations.of(context)!;
  return showDialog<bool>(
    context: context,
    builder: (dialogContext) => AlertDialog(
      title: Text(l10n.readingPlanAbandonAction),
      content: Text(l10n.readingPlanAbandonConfirmBody),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(false),
          child: Text(MaterialLocalizations.of(context).cancelButtonLabel),
        ),
        FilledButton(
          onPressed: () => Navigator.of(dialogContext).pop(true),
          child: Text(l10n.readingPlanAbandonAction),
        ),
      ],
    ),
  );
}
