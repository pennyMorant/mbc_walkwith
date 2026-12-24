import 'package:flutter/material.dart';

import '../../../../theme/app_colors.dart';

/// One chapter button of the chapter picker. The chapter being read is
/// filled with the primary colour and marked by a dot under its number, so
/// colour is not its only sign.
class ChapterNumberCell extends StatelessWidget {
  const ChapterNumberCell({
    super.key,
    required this.label,
    required this.semanticLabel,
    required this.current,
    required this.onTap,
  });

  final String label;
  final String semanticLabel;
  final bool current;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final foreground = current ? colorScheme.onPrimary : colorScheme.onSurface;

    return Semantics(
      container: true,
      button: true,
      selected: current,
      label: semanticLabel,
      onTap: onTap,
      excludeSemantics: true,
      child: Material(
        color: current ? colorScheme.primary : colorScheme.tintedCardColor,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    label,
                    maxLines: 1,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: foreground,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                if (current)
                  Container(
                    width: 5,
                    height: 5,
                    margin: const EdgeInsets.only(top: 2),
                    decoration: BoxDecoration(
                      color: foreground,
                      shape: BoxShape.circle,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
