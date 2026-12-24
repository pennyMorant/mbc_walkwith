import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../../shared/widgets/md3_expressive.dart';
import '../../../bible/domain/bible_book.dart';
import '../../../bible/presentation/widgets/testament_segmented_control.dart';

/// The testament switch pinned above the book list. A pinned header has one
/// fixed height, so it is measured from the switch's labels: in a long
/// language or at a large text size they wrap, and the header grows to hold
/// every line instead of clipping the second.
class StudyTestamentHeader extends StatelessWidget {
  const StudyTestamentHeader({
    super.key,
    required this.selected,
    required this.onChanged,
  });

  final BibleTestament selected;
  final ValueChanged<BibleTestament> onChanged;

  static const _padding = EdgeInsets.fromLTRB(20, 6, 20, 8);

  // The header's height at the default text size.
  static const double _minHeight = 64;

  @override
  Widget build(BuildContext context) {
    return SliverLayoutBuilder(
      builder: (context, constraints) {
        final control = TestamentSegmentedControl.heightFor(
          context,
          constraints.crossAxisExtent - _padding.horizontal,
        );
        return SliverPersistentHeader(
          pinned: true,
          delegate: Md3ExpressiveStickyHeaderDelegate(
            height: math.max(_minHeight, control + _padding.vertical + 4),
            child: Padding(
              padding: _padding,
              child: Center(
                child: SizedBox(
                  width: double.infinity,
                  child: TestamentSegmentedControl(
                    selected: selected,
                    onChanged: onChanged,
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
