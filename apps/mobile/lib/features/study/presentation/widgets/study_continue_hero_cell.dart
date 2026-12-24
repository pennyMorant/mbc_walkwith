import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

class StudyContinueHeroCell extends StatelessWidget {
  const StudyContinueHeroCell({
    super.key,
    required this.borderRadius,
    required this.title,
    this.subtitle,
    required this.actionLabel,
    required this.onTap,
  });

  final BorderRadius borderRadius;
  final String title;

  /// What the title does not already say; none when it would repeat it.
  final String? subtitle;
  final String actionLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Material(
      color: colorScheme.primaryContainer,
      borderRadius: borderRadius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: borderRadius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 15, 14, 15),
          child: Builder(
            builder: (context) {
              final summary = _Summary(
                eyebrow: l10n.continueReadingTitle,
                title: title,
                subtitle: subtitle,
              );
              final button = FilledButton(
                onPressed: onTap,
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 40),
                  padding: const EdgeInsets.symmetric(
                    horizontal: _buttonPadding,
                  ),
                ),
                child: Text(actionLabel, textAlign: TextAlign.center),
              );
              // The action keeps its whole label: beside the passage while
              // it fits there, below it with large text or a long language.
              if (!_actionFitsBeside(context)) {
                // Full width, as beside the action the summary would be.
                return SizedBox(
                  width: double.infinity,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [summary, const SizedBox(height: 12), button],
                  ),
                );
              }
              return Row(
                children: [
                  Expanded(child: summary),
                  const SizedBox(width: 10),
                  ConstrainedBox(
                    constraints: const BoxConstraints(
                      maxWidth: _buttonMaxWidth,
                    ),
                    child: button,
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  // Beside the passage the action may take at most this width, so a long
  // label does not squeeze the passage on a narrow phone.
  static const double _buttonMaxWidth = 132;
  static const double _buttonPadding = 14;

  bool _actionFitsBeside(BuildContext context) {
    final painter = TextPainter(
      text: TextSpan(
        text: actionLabel,
        style: Theme.of(context).textTheme.labelLarge,
      ),
      maxLines: 1,
      textDirection: Directionality.of(context),
      textScaler: MediaQuery.textScalerOf(context),
    )..layout();
    final fits = painter.width + _buttonPadding * 2 <= _buttonMaxWidth;
    painter.dispose();
    return fits;
  }
}

class _Summary extends StatelessWidget {
  const _Summary({required this.eyebrow, required this.title, this.subtitle});

  final String eyebrow;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final muted = colorScheme.onPrimaryContainer.withValues(alpha: 0.82);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.only(top: 1),
              child: Icon(Icons.menu_book_rounded, size: 14, color: muted),
            ),
            const SizedBox(width: 5),
            Flexible(
              child: Text(
                eyebrow,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: muted,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        // The passage is the card's key information: it wraps with large
        // text instead of being cut.
        Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            color: colorScheme.onPrimaryContainer,
            fontWeight: FontWeight.w800,
          ),
        ),
        if (subtitle case final subtitle?) ...[
          const SizedBox(height: 2),
          Text(
            subtitle,
            style: theme.textTheme.bodySmall?.copyWith(
              color: colorScheme.onPrimaryContainer.withValues(alpha: 0.78),
            ),
          ),
        ],
      ],
    );
  }
}
