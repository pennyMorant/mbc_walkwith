import 'package:flutter/material.dart';

import '../../../theme/app_colors.dart';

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
