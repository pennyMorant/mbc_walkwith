import 'package:flutter/material.dart';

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
