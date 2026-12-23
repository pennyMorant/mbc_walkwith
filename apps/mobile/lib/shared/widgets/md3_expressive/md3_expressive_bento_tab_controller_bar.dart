import 'package:flutter/material.dart';

import 'md3_expressive_bento_tab_bar.dart';
import 'md3_expressive_tokens.dart';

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
