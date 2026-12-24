import 'package:flutter/material.dart';

import '../../../../shared/widgets/app_chip.dart';

/// A book category's title and its neutral book count chip, stacked when
/// the view is narrow or the text large.
class BibleBookCategoryHeaderMeta extends StatelessWidget {
  const BibleBookCategoryHeaderMeta({
    super.key,
    required this.title,
    required this.countLabel,
  });

  final String title;
  final String countLabel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final textScale = MediaQuery.textScalerOf(context).scale(1);

    return LayoutBuilder(
      builder: (context, constraints) {
        final stack = constraints.maxWidth < 220 || textScale > 1.15;
        final titleText = Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            color: theme.colorScheme.onSurface,
            fontWeight: FontWeight.w800,
          ),
        );
        final countChip = AppChip(label: countLabel);

        if (stack) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [titleText, const SizedBox(height: 8), countChip],
          );
        }

        return Row(
          children: [
            Expanded(child: titleText),
            const SizedBox(width: 10),
            countChip,
          ],
        );
      },
    );
  }
}
