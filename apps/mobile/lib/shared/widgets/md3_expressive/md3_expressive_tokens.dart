import 'package:flutter/material.dart';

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
