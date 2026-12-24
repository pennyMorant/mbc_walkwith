import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../domain/event_registration_note.dart';
import '../../domain/life_post.dart';
import 'event_registration_action_buttons.dart';
import 'event_registration_pending_action.dart';

/// Shows a post's registration as the backend last returned it. Which
/// actions are available comes from the [LifePost] registration rules; this
/// card only renders them.
class EventRegistrationCard extends StatelessWidget {
  const EventRegistrationCard({
    super.key,
    required this.post,
    required this.pendingAction,
    required this.isSignedIn,
    required this.onSignIn,
    required this.onRegister,
    required this.onUpdate,
    required this.onCancel,
    required this.onCheckIn,
    required this.noteController,
    required this.partySize,
    required this.onPartySizeChanged,
  });

  final LifePost post;
  final EventRegistrationPendingAction? pendingAction;
  final bool isSignedIn;
  final VoidCallback onSignIn;
  final VoidCallback? onRegister;
  final VoidCallback? onUpdate;
  final VoidCallback? onCancel;
  final VoidCallback? onCheckIn;
  final TextEditingController noteController;

  /// The party size the member chose; null until they choose one, as when
  /// their party is more than the event now takes.
  final int? partySize;
  final ValueChanged<int> onPartySizeChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final isSubmitting = pendingAction != null;
    final now = DateTime.now();
    final summary = post.registrationSummary;
    final isClosed =
        !post.takesMemberRegistrations || post.registrationClosedAt(now);
    final canRegister = post.canRegisterAt(now);
    final canUpdate = post.canUpdateRegistrationAt(now);
    final partySizeLimit = post.registrationPartySizeLimit;
    final chosenPartySize = partySize;
    final myPartySize = summary?.myPartySize;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  Icons.event_available_outlined,
                  color: colorScheme.primary,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    l10n.eventRegistrationTitle,
                    style: Theme.of(context).textTheme.titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (summary != null)
                  AppChip(
                    label: summary.capacity == null
                        ? l10n.eventRegistrationUnlimitedSpots(
                            summary.registeredCount,
                          )
                        : l10n.eventRegistrationSpots(
                            summary.registeredCount,
                            summary.capacity!,
                          ),
                    icon: Icons.people_outline,
                  ),
                if (summary?.remainingCount != null && !summary!.isFull)
                  AppChip(
                    label: l10n.eventRegistrationRemaining(
                      summary.remainingCount!,
                    ),
                    icon: Icons.confirmation_number_outlined,
                  ),
                if (summary?.isFull ?? false)
                  AppChip(
                    label: l10n.eventRegistrationFull,
                    icon: Icons.block_outlined,
                  ),
                if (isClosed)
                  AppChip(
                    label: l10n.eventRegistrationClosed,
                    icon: Icons.lock_clock_outlined,
                  ),
                if (post.registrationDeadline != null)
                  AppChip(
                    label: formatDateTime(context, post.registrationDeadline!),
                    icon: Icons.event_busy_outlined,
                  ),
                if (summary?.isRegistered ?? false)
                  AppChip(
                    label: summary!.isCheckedIn
                        ? l10n.eventRegistrationCheckedIn
                        : l10n.eventRegistrationRegistered,
                    icon: summary.isCheckedIn
                        ? Icons.fact_check_outlined
                        : Icons.check_circle_outline,
                    selected: true,
                  ),
              ],
            ),
            if (summary?.myCheckedInAt != null) ...[
              const SizedBox(height: 10),
              Text(
                l10n.eventRegistrationCheckedInAt(
                  formatDateTime(context, summary!.myCheckedInAt!),
                ),
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
            if (summary == null) ...[
              // An offline copy from the content cache: the spots and the
              // member's registration are only known online.
              const SizedBox(height: 12),
              Text(
                l10n.eventRegistrationOfflineUnavailable,
                style: Theme.of(context).textTheme.bodyMedium
                    ?.copyWith(color: colorScheme.onSurfaceVariant),
              ),
            ] else ...[
              if (!isSignedIn) ...[
                const SizedBox(height: 12),
                Text(
                  l10n.eventRegistrationSignInBody,
                  style: Theme.of(context).textTheme.bodyMedium
                      ?.copyWith(color: colorScheme.onSurfaceVariant),
                ),
              ],
              if (isSignedIn && (canRegister || canUpdate)) ...[
                const SizedBox(height: 14),
                DropdownButtonFormField<int>(
                  isExpanded: true,
                  initialValue:
                      chosenPartySize != null &&
                          post.registrationAcceptsPartySize(chosenPartySize)
                      ? chosenPartySize
                      : null,
                  decoration: appFilledInputDecoration(
                    context,
                    hintText: l10n.eventRegistrationPartySizeLabel,
                    prefixIcon: const Icon(Icons.people_outline),
                  ),
                  items: [
                    for (var size = 1; size <= partySizeLimit; size++)
                      DropdownMenuItem<int>(
                        value: size,
                        child: Text(l10n.eventRegistrationPartySize(size)),
                      ),
                  ],
                  onChanged: isSubmitting
                      ? null
                      : (value) {
                          if (value != null) {
                            onPartySizeChanged(value);
                          }
                        },
                ),
                if (chosenPartySize == null &&
                    canUpdate &&
                    myPartySize != null &&
                    post.registrationPartyOverLimit) ...[
                  const SizedBox(height: 8),
                  Text(
                    l10n.eventRegistrationPartyOverLimit(myPartySize),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: colorScheme.error,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                AppFilledTextField(
                  controller: noteController,
                  maxLines: 2,
                  maxLength: eventRegistrationNoteLimit.max,
                  enabled: !isSubmitting,
                  hintText: l10n.eventRegistrationNoteHint,
                  prefixIcon: const Icon(Icons.notes_outlined),
                ),
              ],
              const SizedBox(height: 14),
              Align(
                alignment: Alignment.centerLeft,
                child: EventRegistrationActionButtons(
                  isSignedIn: isSignedIn,
                  isRegistered: summary.isRegistered,
                  pendingAction: pendingAction,
                  canRegister: canRegister,
                  canUpdate: canUpdate,
                  canCancel: post.canCancelRegistration,
                  canCheckIn: post.canCheckInRegistration,
                  onSignIn: onSignIn,
                  onRegister: onRegister,
                  onUpdate: onUpdate,
                  onCancel: onCancel,
                  onCheckIn: onCheckIn,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
