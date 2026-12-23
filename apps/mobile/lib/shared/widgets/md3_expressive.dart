import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';

/// Shared geometry and shape helpers for Material 3 Expressive grouped Bento
/// grids, segmented lists, and semantic empty/state cards.
class Md3ExpressiveTokens {
  const Md3ExpressiveTokens._();

  static const double outerRadius = 24;
  static const double heroRadius = 28;
  static const double innerRadius = 4;
  static const double seamGap = 3;
  static const double compactRadius = 16;

  static BorderRadius segmentedRadius(
    int index,
    int count, {
    double outer = outerRadius,
    double inner = innerRadius,
  }) {
    if (count <= 1) {
      return BorderRadius.circular(outer);
    }
    if (index == 0) {
      return BorderRadius.vertical(
        top: Radius.circular(outer),
        bottom: Radius.circular(inner),
      );
    }
    if (index == count - 1) {
      return BorderRadius.vertical(
        top: Radius.circular(inner),
        bottom: Radius.circular(outer),
      );
    }
    return BorderRadius.circular(inner);
  }

  static BorderRadius bentoCellRadius({
    required bool isTop,
    required bool isBottom,
    required bool isLeft,
    required bool isRight,
    double outer = outerRadius,
    double inner = innerRadius,
  }) {
    return BorderRadius.only(
      topLeft: Radius.circular(isTop && isLeft ? outer : inner),
      topRight: Radius.circular(isTop && isRight ? outer : inner),
      bottomLeft: Radius.circular(isBottom && isLeft ? outer : inner),
      bottomRight: Radius.circular(isBottom && isRight ? outer : inner),
    );
  }
}

enum Md3ExpressiveBadgeShape { pill, squircle, leaf, arch }

class Md3ExpressiveIconBadge extends StatelessWidget {
  const Md3ExpressiveIconBadge({
    super.key,
    required this.icon,
    required this.backgroundColor,
    required this.foregroundColor,
    this.shape = Md3ExpressiveBadgeShape.squircle,
    this.size = 40,
    this.iconSize = 20,
  });

  final IconData icon;
  final Color backgroundColor;
  final Color foregroundColor;
  final Md3ExpressiveBadgeShape shape;
  final double size;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    final borderRadius = switch (shape) {
      Md3ExpressiveBadgeShape.pill => BorderRadius.circular(999),
      Md3ExpressiveBadgeShape.squircle => BorderRadius.circular(size * 0.34),
      Md3ExpressiveBadgeShape.leaf => BorderRadius.only(
        topLeft: Radius.circular(size * 0.45),
        topRight: Radius.circular(size * 0.16),
        bottomLeft: Radius.circular(size * 0.16),
        bottomRight: Radius.circular(size * 0.45),
      ),
      Md3ExpressiveBadgeShape.arch => BorderRadius.only(
        topLeft: Radius.circular(size * 0.5),
        topRight: Radius.circular(size * 0.5),
        bottomLeft: Radius.circular(size * 0.2),
        bottomRight: Radius.circular(size * 0.2),
      ),
    };

    return ExcludeSemantics(
      child: SizedBox(
        width: size,
        height: size,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: backgroundColor,
            borderRadius: borderRadius,
          ),
          child: Center(
            child: Icon(icon, size: iconSize, color: foregroundColor),
          ),
        ),
      ),
    );
  }
}

class Md3ExpressiveProgressBar extends StatelessWidget {
  const Md3ExpressiveProgressBar({
    super.key,
    required this.value,
    this.height = 7,
    this.fillColor,
    this.trackColor,
  });

  final double value;
  final double height;
  final Color? fillColor;
  final Color? trackColor;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final clamped = value.clamp(0.0, 1.0);

    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: LinearProgressIndicator(
        value: clamped,
        minHeight: height,
        backgroundColor:
            trackColor ??
            colorScheme.surfaceContainerHighest.withValues(alpha: 0.7),
        valueColor: AlwaysStoppedAnimation<Color>(
          fillColor ?? colorScheme.primary,
        ),
      ),
    );
  }
}

class Md3ExpressiveSegmentedRow extends StatelessWidget {
  const Md3ExpressiveSegmentedRow({
    super.key,
    required this.index,
    required this.totalCount,
    required this.child,
    this.onTap,
    this.backgroundColor,
    this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
  });

  final int index;
  final int totalCount;
  final Widget child;
  final VoidCallback? onTap;
  final Color? backgroundColor;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final radius = Md3ExpressiveTokens.segmentedRadius(index, totalCount);

    return Material(
      color: backgroundColor ?? colorScheme.tintedCardColor,
      borderRadius: radius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: radius,
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

class Md3ExpressiveEmptyCard extends StatelessWidget {
  const Md3ExpressiveEmptyCard({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
    this.actionLabel,
    this.actionIcon,
    this.onAction,
    this.compact = false,
    this.badgeShape = Md3ExpressiveBadgeShape.squircle,
  });

  final IconData icon;
  final String title;
  final String body;
  final String? actionLabel;
  final IconData? actionIcon;
  final VoidCallback? onAction;
  final bool compact;
  final Md3ExpressiveBadgeShape badgeShape;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    if (compact) {
      return DecoratedBox(
        decoration: BoxDecoration(
          color: colorScheme.tintedCardColor,
          borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Row(
            children: [
              Md3ExpressiveIconBadge(
                icon: icon,
                backgroundColor: colorScheme.secondaryContainer,
                foregroundColor: colorScheme.onSecondaryContainer,
                shape: badgeShape,
                size: 42,
                iconSize: 20,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if (body.trim().isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        body,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: colorScheme.onSurfaceVariant,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (actionLabel != null && onAction != null) ...[
                const SizedBox(width: 10),
                FilledButton.tonal(
                  onPressed: onAction,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(0, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                  ),
                  child: Text(actionLabel!),
                ),
              ],
            ],
          ),
        ),
      );
    }

    return DecoratedBox(
      decoration: BoxDecoration(
        color: colorScheme.tintedCardColor,
        borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 26),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Md3ExpressiveIconBadge(
              icon: icon,
              backgroundColor: colorScheme.primaryContainer,
              foregroundColor: colorScheme.onPrimaryContainer,
              shape: badgeShape,
              size: 56,
              iconSize: 26,
            ),
            const SizedBox(height: 14),
            Text(
              title,
              textAlign: TextAlign.center,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
            if (body.trim().isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                body,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  height: 1.4,
                ),
              ),
            ],
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 16),
              FilledButton.tonalIcon(
                onPressed: onAction,
                icon: Icon(actionIcon ?? Icons.arrow_forward_rounded, size: 18),
                label: Text(actionLabel!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class Md3ExpressiveStickyHeaderDelegate extends SliverPersistentHeaderDelegate {
  const Md3ExpressiveStickyHeaderDelegate({
    required this.height,
    required this.child,
  });

  final double height;
  final Widget child;

  @override
  double get minExtent => height;

  @override
  double get maxExtent => height;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final colorScheme = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colorScheme.scaffoldBg,
        border: Border(
          bottom: BorderSide(
            color: overlapsContent
                ? colorScheme.subtleOutline
                : Colors.transparent,
          ),
        ),
      ),
      child: child,
    );
  }

  @override
  bool shouldRebuild(covariant Md3ExpressiveStickyHeaderDelegate oldDelegate) {
    return height != oldDelegate.height || child != oldDelegate.child;
  }
}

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
          horizontal: items.length >= 3 ? 8 : 12,
          vertical: 10,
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
                selectedColor: colorScheme.primaryContainer,
                unselectedColor: baseUnselectedColor,
                selectedForeground: colorScheme.onPrimaryContainer,
                unselectedForeground: colorScheme.onSurfaceVariant,
                minHeight: minHeight,
                padding: effectivePadding,
                onTap: items[i].enabled ? () => onChanged(items[i].value) : null,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class Md3ExpressiveBentoTabControllerBar extends StatelessWidget {
  const Md3ExpressiveBentoTabControllerBar({
    super.key,
    this.controller,
    required this.items,
    this.outerRadius = 18,
    this.innerRadius = Md3ExpressiveTokens.innerRadius,
    this.minHeight = 46,
    this.padding,
    this.unselectedColor,
  });

  final TabController? controller;
  final List<Md3ExpressiveBentoTabItem<int>> items;
  final double outerRadius;
  final double innerRadius;
  final double minHeight;
  final EdgeInsetsGeometry? padding;
  final Color? unselectedColor;

  @override
  Widget build(BuildContext context) {
    final tabController = controller ?? DefaultTabController.maybeOf(context);
    if (tabController == null || items.isEmpty) {
      return const SizedBox.shrink();
    }

    return AnimatedBuilder(
      animation: tabController,
      builder: (context, _) {
        final currentIndex = tabController.index.clamp(0, items.length - 1);
        return Md3ExpressiveBentoTabBar<int>(
          items: items,
          selectedValue: currentIndex,
          outerRadius: outerRadius,
          innerRadius: innerRadius,
          minHeight: minHeight,
          padding: padding,
          unselectedColor: unselectedColor,
          onChanged: (index) {
            if (tabController.index != index) {
              tabController.animateTo(index);
            }
          },
        );
      },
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
        Flexible(
          child: Text(
            item.label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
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
