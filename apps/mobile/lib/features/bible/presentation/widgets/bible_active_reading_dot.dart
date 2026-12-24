import 'package:flutter/material.dart';

class BibleActiveReadingDot extends StatelessWidget {
  const BibleActiveReadingDot({super.key, required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 9,
      height: 9,
      child: DecoratedBox(
        decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      ),
    );
  }
}
