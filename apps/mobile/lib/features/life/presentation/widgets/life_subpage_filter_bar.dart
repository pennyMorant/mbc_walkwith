import 'package:flutter/material.dart';

import '../../../../theme/app_colors.dart';

class LifeSubpageFilterOption<T> {
  const LifeSubpageFilterOption({
    required this.value,
    required this.label,
    this.count,
  });

  final T value;
  final String label;
  final int? count;
}

class LifeSubpageFilterBar<T> extends StatelessWidget {
  const LifeSubpageFilterBar({
    super.key,
    required this.options,
    required this.selected,
    required this.onSelected,
  });

  final List<LifeSubpageFilterOption<T>> options;
  final T selected;
  final ValueChanged<T> onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
      child: Row(
        children: [
          for (var i = 0; i < options.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            _buildChip(theme, colorScheme, options[i]),
          ],
        ],
      ),
    );
  }

  Widget _buildChip(
    ThemeData theme,
    ColorScheme colorScheme,
    LifeSubpageFilterOption<T> option,
  ) {
    final isSelected = option.value == selected;
    final labelText = option.count != null
        ? '${option.label} (${option.count})'
        : option.label;

    return ChoiceChip(
      label: Text(labelText),
      selected: isSelected,
      showCheckmark: false,
      onSelected: (_) => onSelected(option.value),
      shape: const StadiumBorder(),
      backgroundColor: colorScheme.tintedCardColor,
      selectedColor: colorScheme.secondaryContainer,
      side: BorderSide(
        color: isSelected ? Colors.transparent : colorScheme.subtleOutline,
      ),
      labelStyle: theme.textTheme.labelLarge?.copyWith(
        fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
        color: isSelected
            ? colorScheme.onSecondaryContainer
            : colorScheme.onSurfaceVariant,
      ),
    );
  }
}
