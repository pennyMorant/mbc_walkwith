import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import 'life_empty_tab_card.dart';

/// Asks a guest to sign in for a member-only list. The caller decides where
/// signing in happens: [onSignIn] runs when the guest taps the button.
class LifeMemberSignInCard extends StatelessWidget {
  const LifeMemberSignInCard({super.key, required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return LifeEmptyTabCard(
      title: l10n.memberOptionalSignInTitle,
      body: l10n.lifeTabMemberSignInBody,
      icon: Icons.person_outline_rounded,
      action: FilledButton.tonal(
        onPressed: onSignIn,
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 36),
          padding: const EdgeInsets.symmetric(horizontal: 14),
        ),
        child: Text(l10n.tabMine),
      ),
    );
  }
}
