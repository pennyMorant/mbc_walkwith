import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';

/// The card's main button: full width under the sermon in every state, one
/// line high. It reads its action and the sermon's title to screen readers.
class SermonFocusButton extends StatelessWidget {
  const SermonFocusButton({
    super.key,
    required this.icon,
    required this.label,
    required this.title,
    required this.busy,
    required this.onPressed,
  });

  final IconData icon;
  final String label;
  final String title;

  /// The audio is loading or buffering.
  final bool busy;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final Widget iconWidget = busy
        ? reduceMotion
              ? const Icon(Icons.hourglass_top_rounded, key: ValueKey('busy'))
              : const SizedBox.square(
                  key: ValueKey('busy'),
                  dimension: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
        : Icon(icon, key: ValueKey(icon));
    return FilledButton.icon(
      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
      onPressed: onPressed,
      icon: AnimatedSwitcher(
        duration: reduceMotion
            ? Duration.zero
            : const Duration(milliseconds: 150),
        child: iconWidget,
      ),
      // One line in every language and text size, so the button keeps its
      // height when the label changes.
      label: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          label,
          maxLines: 1,
          semanticsLabel: l10n.sermonFocusActionSemantics(label, title),
        ),
      ),
    );
  }
}
