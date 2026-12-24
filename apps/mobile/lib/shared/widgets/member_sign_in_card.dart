import 'package:flutter/material.dart';

import '../../l10n/app_localizations.dart';
import 'app_state_card.dart';

/// Asks a guest to sign in for a member-only screen or section. Its copy
/// names no screen, so it fits every screen that shows it. The caller
/// decides where signing in happens: [onSignIn] runs when the guest taps the
/// button.
class MemberSignInCard extends StatelessWidget {
  const MemberSignInCard({super.key, required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppStateCard(
      title: l10n.memberSignInToViewTitle,
      body: l10n.memberSignInToViewBody,
      icon: Icons.person_outline_rounded,
      action: FilledButton.tonal(
        onPressed: onSignIn,
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, 36),
          padding: const EdgeInsets.symmetric(horizontal: 14),
        ),
        child: Text(l10n.memberSignInAction),
      ),
    );
  }
}
