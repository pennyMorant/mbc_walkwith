import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../theme/app_colors.dart';
import 'md3_expressive_tokens.dart';

class Md3ExpressiveBentoTabItem<T> {
  const Md3ExpressiveBentoTabItem({
    required this.value,
    required this.label,
    this.icon,
    this.trailing,
    this.semanticLabel,
    this.enabled = true,
  });

  final T value;
  final String label;
  final IconData? icon;
  final Widget? trailing;
  final String? semanticLabel;
  final bool enabled;
}

/// A segmented tab bar. The selected item has the quiet secondary container
/// fill, not the primary container, so the bar does not compete with the
/// screen's own emphasis; it also has a bolder label and reports `selected`
/// to assistive technology, so selection is never shown by colour alone.
class Md3ExpressiveBentoTabBar<T> extends StatelessWidget {
  const Md3ExpressiveBentoTabBar({
    super.key,
    required this.items,
    required this.selectedValue,
    required this.onChanged,
    this.outerRadius = 18,
    this.innerRadius = Md3ExpressiveTokens.innerRadius,
    this.minHeight = 46,
    this.padding,
    this.unselectedColor,
  });

  static const double _verticalPadding = 10;

  static double _horizontalPadding(int itemCount) => itemCount >= 3 ? 8 : 12;

  /// The bar's height at [width] with its default padding, for a parent that
  /// must know it before layout, such as a pinned header: the tallest label
  /// wrapped to its segment, measured bold as the selected label is drawn.
  /// Items with an icon or a trailing widget are not measured.
  static double heightFor(
    BuildContext context, {
    required List<String> labels,
    required double width,
    double minHeight = 46,
  }) {
    if (labels.isEmpty) return 0;
    final style = Theme.of(context).textTheme.labelLarge
        ?.copyWith(fontWeight: FontWeight.w800);
    final segmentWidth =
        (width - Md3ExpressiveTokens.seamGap * (labels.length - 1)) /
            labels.length -
        _horizontalPadding(labels.length) * 2;
    var tallest = 0.0;
    for (final label in labels) {
      final painter = TextPainter(
        text: TextSpan(text: label, style: style),
        textAlign: TextAlign.center,
        textDirection: Directionality.of(context),
        textScaler: MediaQuery.textScalerOf(context),
      )..layout(maxWidth: math.max(0, segmentWidth));
      tallest = math.max(tallest, painter.height);
      painter.dispose();
    }
    return math.max(minHeight, tallest + _verticalPadding * 2);
  }

  final List<Md3ExpressiveBentoTabItem<T>> items;
  final T selectedValue;
  final ValueChanged<T> onChanged;
  final double outerRadius;
  final double innerRadius;
  final double minHeight;
  final EdgeInsetsGeometry? padding;
  final Color? unselectedColor;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const SizedBox.shrink();
    }

    final colorScheme = Theme.of(context).colorScheme;
    final baseUnselectedColor = unselectedColor ?? colorScheme.tintedCardColor;
    final effectivePadding =
        padding ??
        EdgeInsets.symmetric(
          horizontal: _horizontalPadding(items.length),
          vertical: _verticalPadding,
        );

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const SizedBox(width: Md3ExpressiveTokens.seamGap),
            Expanded(
              child: _BentoTabSegment<T>(
                item: items[i],
                selected: items[i].value == selectedValue,
                borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                  isTop: true,
                  isBottom: true,
                  isLeft: i == 0,
                  isRight: i == items.length - 1,
                  outer: outerRadius,
                  inner: innerRadius,
                ),
                selectedColor: colorScheme.secondaryContainer,
                unselectedColor: baseUnselectedColor,
                selectedForeground: colorScheme.onSecondaryContainer,
                unselectedForeground: colorScheme.onSurfaceVariant,
                minHeight: minHeight,
                padding: effectivePadding,
                onTap: items[i].enabled
                    ? () => onChanged(items[i].value)
                    : null,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _BentoTabSegment<T> extends StatelessWidget {
  const _BentoTabSegment({
    required this.item,
    required this.selected,
    required this.borderRadius,
    required this.selectedColor,
    required this.unselectedColor,
    required this.selectedForeground,
    required this.unselectedForeground,
    required this.minHeight,
    required this.padding,
    required this.onTap,
  });

  final Md3ExpressiveBentoTabItem<T> item;
  final bool selected;
  final BorderRadius borderRadius;
  final Color selectedColor;
  final Color unselectedColor;
  final Color selectedForeground;
  final Color unselectedForeground;
  final double minHeight;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final foreground = selected ? selectedForeground : unselectedForeground;
    final content = Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (item.icon != null) ...[
          Icon(item.icon, size: 17, color: foreground),
          const SizedBox(width: 6),
        ],
        // A label is the only way to tell the segments apart, so it wraps
        // with large text or long words instead of being cut; the bar keeps
        // its segments one height.
        Flexible(
          child: Text(
            item.label,
            textAlign: TextAlign.center,
            style: theme.textTheme.labelLarge?.copyWith(
              color: foreground,
              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
            ),
          ),
        ),
        if (item.trailing != null) ...[
          const SizedBox(width: 6),
          item.trailing!,
        ],
      ],
    );

    return Semantics(
      selected: selected,
      button: true,
      enabled: item.enabled,
      label: item.semanticLabel,
      child: Material(
        color: selected ? selectedColor : unselectedColor,
        animationDuration: const Duration(milliseconds: 200),
        borderRadius: borderRadius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          borderRadius: borderRadius,
          onTap: onTap,
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: minHeight),
            child: Padding(
              padding: padding,
              child: Center(
                child: item.semanticLabel != null
                    ? ExcludeSemantics(child: content)
                    : content,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
