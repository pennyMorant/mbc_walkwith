import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../domain/event_registration_party_choice.dart';
import '../../domain/life_post.dart';

/// The party size on a registration form, up to what the event takes now
/// ([LifePost.registrationPartySizeLimit]), and why there is none to send
/// when the member must pick one.
class EventRegistrationPartySizeField extends StatelessWidget {
  const EventRegistrationPartySizeField({
    super.key,
    required this.post,
    required this.partyChoice,
    required this.enabled,
    required this.onChanged,
  });

  final LifePost post;
  final EventRegistrationPartyChoice partyChoice;
  final bool enabled;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final chosen = partyChoice.size;
    final message = _missingPartySizeMessage(l10n);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<int>(
          isExpanded: true,
          initialValue:
              chosen != null && post.registrationAcceptsPartySize(chosen)
              ? chosen
              : null,
          decoration: appFilledInputDecoration(
            context,
            hintText: l10n.eventRegistrationPartySizeLabel,
            prefixIcon: const Icon(Icons.people_outline),
          ),
          items: [
            for (var size = 1; size <= post.registrationPartySizeLimit; size++)
              DropdownMenuItem<int>(
                value: size,
                child: Text(l10n.eventRegistrationPartySize(size)),
              ),
          ],
          onChanged: enabled
              ? (value) {
                  if (value != null) {
                    onChanged(value);
                  }
                }
              : null,
        ),
        if (message != null) ...[
          const SizedBox(height: 8),
          Text(
            message,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: Theme.of(context).colorScheme.error,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ],
    );
  }

  /// The member's registration is more than the event takes now, or the
  /// party they picked no longer fits; null while there is a party to send.
  String? _missingPartySizeMessage(AppLocalizations l10n) {
    if (partyChoice.size != null) {
      return null;
    }
    final myPartySize = post.registrationSummary?.myPartySize;
    if (post.registrationPartyOverLimit && myPartySize != null) {
      return l10n.eventRegistrationPartyOverLimit(myPartySize);
    }
    return partyChoice.mustPickAgain
        ? l10n.eventRegistrationPartySizeInvalid
        : null;
  }
}
