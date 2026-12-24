import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../domain/bible_book.dart';

class TestamentSegmentedControl extends StatelessWidget {
  const TestamentSegmentedControl({
    super.key,
    required this.selected,
    required this.onChanged,
  });

  final BibleTestament selected;
  final ValueChanged<BibleTestament> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Md3ExpressiveBentoTabBar<BibleTestament>(
      selectedValue: selected,
      onChanged: onChanged,
      items: [
        Md3ExpressiveBentoTabItem(
          value: BibleTestament.old,
          label: l10n.oldTestamentLabel,
        ),
        Md3ExpressiveBentoTabItem(
          value: BibleTestament.newTestament,
          label: l10n.newTestamentLabel,
        ),
      ],
    );
  }
}
