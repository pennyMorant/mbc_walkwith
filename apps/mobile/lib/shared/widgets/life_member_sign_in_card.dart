import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../app/app_routes.dart';
import '../../l10n/app_localizations.dart';
import 'life_empty_tab_card.dart';

class LifeMemberSignInCard extends StatelessWidget {
  const LifeMemberSignInCard({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return LifeEmptyTabCard(
      title: l10n.memberOptionalSignInTitle,
      body: l10n.lifeTabMemberSignInBody,
      icon: Icons.person_outline_rounded,
      action: FilledButton.tonal(
        onPressed: () => context.goNamed(AppRouteNames.mine),
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 36),
          padding: const EdgeInsets.symmetric(horizontal: 14),
        ),
        child: Text(l10n.tabMine),
      ),
    );
  }
}
