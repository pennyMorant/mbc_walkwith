import 'package:flutter/material.dart';

import '../../../../core/identity/member_profile_field.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../domain/member_profile_text_limits.dart';
import '../member_profile_form_controllers.dart';
import 'member_profile_year_fields.dart';

/// The self-service profile fields, in three grouped sections, with the
/// form's error under the last one.
class MemberProfileFormFields extends StatelessWidget {
  const MemberProfileFormFields({
    super.key,
    required this.form,
    required this.enabled,
    required this.error,
  });

  final MemberProfileFormControllers form;
  final bool enabled;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final error = this.error;
    return Column(
      children: [
        _section(
          index: 0,
          children: [
            AppFilledTextField(
              controller: form.displayName,
              enabled: enabled,
              maxLength: _maxLength(MemberProfileField.displayName),
              textInputAction: TextInputAction.next,
              hintText: l10n.memberNameLabel,
              prefixIcon: const Icon(Icons.person_outline),
            ),
            const SizedBox(height: 12),
            AppFilledTextField(
              controller: form.phone,
              enabled: enabled,
              maxLength: _maxLength(MemberProfileField.phone),
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              hintText: l10n.memberPhoneLabel,
              prefixIcon: const Icon(Icons.phone_outlined),
            ),
            const SizedBox(height: 12),
            AppFilledTextField(
              controller: form.address,
              enabled: enabled,
              maxLength: _maxLength(MemberProfileField.address),
              textInputAction: TextInputAction.next,
              hintText: l10n.memberAddressLabel,
              prefixIcon: const Icon(Icons.home_outlined),
            ),
          ],
        ),
        const SizedBox(height: Md3ExpressiveTokens.seamGap),
        _section(
          index: 1,
          children: [
            MemberProfileYearFields(
              faithYearController: form.faithStartYear,
              baptizedYearController: form.baptizedYear,
              enabled: enabled,
            ),
            const SizedBox(height: 12),
            AppFilledTextField(
              controller: form.joinedChurchAt,
              enabled: enabled,
              keyboardType: TextInputType.datetime,
              textInputAction: TextInputAction.next,
              hintText: l10n.memberJoinedChurchAtLabel,
              helperText: 'YYYY-MM-DD',
              prefixIcon: const Icon(Icons.event_outlined),
            ),
          ],
        ),
        const SizedBox(height: Md3ExpressiveTokens.seamGap),
        _section(
          index: 2,
          children: [
            AppFilledTextField(
              controller: form.emergencyContactName,
              enabled: enabled,
              maxLength: _maxLength(MemberProfileField.emergencyContactName),
              textInputAction: TextInputAction.next,
              hintText: l10n.memberEmergencyContactNameLabel,
              prefixIcon: const Icon(Icons.contact_emergency_outlined),
            ),
            const SizedBox(height: 12),
            AppFilledTextField(
              controller: form.emergencyContactPhone,
              enabled: enabled,
              maxLength: _maxLength(MemberProfileField.emergencyContactPhone),
              keyboardType: TextInputType.phone,
              hintText: l10n.memberEmergencyContactPhoneLabel,
              prefixIcon: const Icon(Icons.phone_in_talk_outlined),
            ),
            if (error != null) ...[
              const SizedBox(height: 12),
              Text(
                error,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.error,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ],
    );
  }

  /// The field's counter and cap, from the contract's limit.
  static int? _maxLength(MemberProfileField field) =>
      memberProfileTextLimit(field)?.max;

  Widget _section({required int index, required List<Widget> children}) {
    return Md3ExpressiveSegmentedRow(
      index: index,
      totalCount: 3,
      padding: const EdgeInsets.all(16),
      child: Column(children: children),
    );
  }
}
