import 'package:flutter/material.dart';

import '../../../theme/app_colors.dart';
import 'md3_expressive_tokens.dart';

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
