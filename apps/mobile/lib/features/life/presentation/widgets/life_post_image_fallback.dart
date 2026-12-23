import 'package:flutter/material.dart';

import '../../domain/life_post.dart';

class LifePostImageFallback extends StatelessWidget {
  const LifePostImageFallback({super.key, required this.post});

  final LifePost post;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    return DecoratedBox(
      decoration: BoxDecoration(color: colorScheme.surfaceContainerHighest),
      child: Center(
        child: Icon(
          lifePostFallbackIconFor(post),
          size: 42,
          color: colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

IconData lifePostFallbackIconFor(LifePost post) {
  return switch (post.type) {
    LifePostType.event => Icons.event_outlined,
    LifePostType.fellowship || LifePostType.group => Icons.groups_outlined,
    LifePostType.course => Icons.school_outlined,
    LifePostType.serving => Icons.volunteer_activism_outlined,
    LifePostType.prayer || LifePostType.care => Icons.favorite_outline,
    LifePostType.giving => Icons.volunteer_activism_outlined,
    LifePostType.weeklyBulletin ||
    LifePostType.sunday ||
    LifePostType.announcement => switch (post.iconName) {
      'meal' => Icons.restaurant_outlined,
      'event' => Icons.event_outlined,
      _ => Icons.church_outlined,
    },
  };
}
