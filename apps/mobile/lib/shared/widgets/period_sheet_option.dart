import 'package:flutter/material.dart';

/// A choice listed above the periods for a view no single period stands
/// for, such as a screen's most recent items. While it is [selected] no
/// period shows as chosen. Picking it closes the sheet and calls
/// [onSelected].
class PeriodSheetOption {
  const PeriodSheetOption({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onSelected,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onSelected;
}

/// The sheet's button for a [PeriodSheetOption].
class PeriodSheetOptionButton extends StatelessWidget {
  const PeriodSheetOptionButton({
    super.key,
    required this.option,
    required this.onPressed,
  });

  final PeriodSheetOption option;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Semantics(
      selected: option.selected,
      child: FilledButton.tonalIcon(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(48),
          backgroundColor: option.selected
              ? colorScheme.primary
              : colorScheme.surfaceContainerHighest.withValues(alpha: 0.55),
          foregroundColor: option.selected
              ? colorScheme.onPrimary
              : colorScheme.onSurface,
          shape: const StadiumBorder(),
        ),
        onPressed: onPressed,
        icon: Icon(option.icon, size: 20),
        label: Text(option.label),
      ),
    );
  }
}
