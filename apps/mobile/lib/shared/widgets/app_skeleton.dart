import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import 'md3_expressive.dart';

class AppSkeletonGroup extends StatefulWidget {
  const AppSkeletonGroup({super.key, required this.child});

  final Widget child;

  @override
  State<AppSkeletonGroup> createState() => _AppSkeletonGroupState();
}

class _AppSkeletonGroupState extends State<AppSkeletonGroup>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return _AppSkeletonScope(animation: _controller, child: widget.child);
  }
}

class AppSkeletonBox extends StatelessWidget {
  const AppSkeletonBox({
    super.key,
    required this.height,
    this.width,
    this.borderRadius = 12,
    this.borderRadiusGeometry,
  });

  final double? width;
  final double height;
  final double borderRadius;
  final BorderRadiusGeometry? borderRadiusGeometry;

  @override
  Widget build(BuildContext context) {
    final effectiveRadius =
        borderRadiusGeometry ?? BorderRadius.circular(borderRadius);
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final animation = _AppSkeletonScope.maybeOf(context)?.animation;
    if (animation == null || reduceMotion) {
      return _SkeletonPaint(
        width: width,
        height: height,
        borderRadius: effectiveRadius,
        progress: 0.35,
      );
    }

    return AnimatedBuilder(
      animation: animation,
      builder: (context, child) {
        final eased = Curves.easeInOutSine.transform(animation.value);
        return _SkeletonPaint(
          width: width,
          height: height,
          borderRadius: effectiveRadius,
          progress: eased,
        );
      },
    );
  }
}

/// Segmented Material 3 Expressive card skeleton list with realistic inner
/// text/badge placeholders instead of solid full-height shimmer slabs.
class AppSkeletonCardList extends StatelessWidget {
  const AppSkeletonCardList({
    super.key,
    this.itemCount = 2,
    this.showBadgeRow = true,
    this.padding = const EdgeInsets.fromLTRB(20, 8, 20, 16),
  });

  final int itemCount;
  final bool showBadgeRow;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: padding,
      child: AppSkeletonGroup(
        child: Column(
          children: [
            for (var i = 0; i < itemCount; i++) ...[
              Material(
                color: colorScheme.tintedCardColor,
                borderRadius: Md3ExpressiveTokens.segmentedRadius(i, itemCount),
                clipBehavior: Clip.antiAlias,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 15, 16, 15),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (showBadgeRow) ...[
                        const Row(
                          children: [
                            AppSkeletonBox(
                              width: 72,
                              height: 18,
                              borderRadius: 999,
                            ),
                            Spacer(),
                            AppSkeletonBox(
                              width: 52,
                              height: 14,
                              borderRadius: 6,
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                      ],
                      const AppSkeletonBox(
                        width: double.infinity,
                        height: 18,
                        borderRadius: 8,
                      ),
                      const SizedBox(height: 8),
                      AppSkeletonBox(
                        width: i.isEven ? 196 : 164,
                        height: 14,
                        borderRadius: 6,
                      ),
                    ],
                  ),
                ),
              ),
              if (i < itemCount - 1)
                const SizedBox(height: Md3ExpressiveTokens.seamGap),
            ],
          ],
        ),
      ),
    );
  }
}

class _SkeletonPaint extends StatelessWidget {
  const _SkeletonPaint({
    required this.height,
    required this.borderRadius,
    required this.progress,
    this.width,
  });

  final double? width;
  final double height;
  final BorderRadiusGeometry borderRadius;
  final double progress;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final baseColor = colorScheme.isLight
        ? colorScheme.surfaceContainerHighest.withValues(alpha: 0.52)
        : colorScheme.surfaceContainerHighest.withValues(alpha: 0.42);
    final pulseColor = colorScheme.isLight
        ? colorScheme.surfaceContainerHighest.withValues(alpha: 0.88)
        : colorScheme.surfaceContainerHighest.withValues(alpha: 0.78);
    final color = Color.lerp(baseColor, pulseColor, progress) ?? baseColor;

    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(color: color, borderRadius: borderRadius),
      ),
    );
  }
}

class _AppSkeletonScope extends InheritedWidget {
  const _AppSkeletonScope({required this.animation, required super.child});

  final Animation<double> animation;

  static _AppSkeletonScope? maybeOf(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<_AppSkeletonScope>();
  }

  @override
  bool updateShouldNotify(_AppSkeletonScope oldWidget) {
    return animation != oldWidget.animation;
  }
}
