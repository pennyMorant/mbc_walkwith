import 'package:flutter/widgets.dart';

import '../../../core/identity/member_session_repository.dart';
import '../application/member_profile_actions.dart';

/// The profile form's text fields, and the values they were last filled
/// with.
class MemberProfileFormControllers {
  final displayName = TextEditingController();
  final phone = TextEditingController();
  final address = TextEditingController();
  final faithStartYear = TextEditingController();
  final baptizedYear = TextEditingController();
  final joinedChurchAt = TextEditingController();
  final emergencyContactName = TextEditingController();
  final emergencyContactPhone = TextEditingController();

  /// The values the form was last filled with; null before the first fill.
  MemberProfileFormValues? loaded;

  List<TextEditingController> get _all => [
    displayName,
    phone,
    address,
    faithStartYear,
    baptizedYear,
    joinedChurchAt,
    emergencyContactName,
    emergencyContactPhone,
  ];

  /// What the form holds now, for the member it was filled for.
  MemberProfileFormValues get values => MemberProfileFormValues(
    memberId: loaded?.memberId ?? '',
    displayName: displayName.text,
    phone: phone.text,
    address: address.text,
    faithStartYear: faithStartYear.text,
    baptizedYear: baptizedYear.text,
    joinedChurchAt: joinedChurchAt.text,
    emergencyContactName: emergencyContactName.text,
    emergencyContactPhone: emergencyContactPhone.text,
  );

  /// Whether the member edited a field since the form was last filled.
  bool get hasUnsavedEdits => loaded != null && values != loaded;

  /// Fills the form from [member]'s profile when it is another member's, or
  /// when it changed and the form has no unsaved edits. Unsaved edits are
  /// kept; saving then sends only the fields the member edited.
  void sync(MemberProfile member) {
    final canonical = MemberProfileFormValues.fromProfile(member);
    final current = loaded;
    if (canonical == current) {
      return;
    }
    if (current == null ||
        current.memberId != canonical.memberId ||
        !hasUnsavedEdits) {
      fill(canonical);
    }
  }

  void fill(MemberProfileFormValues values) {
    loaded = values;
    displayName.text = values.displayName;
    phone.text = values.phone;
    address.text = values.address;
    faithStartYear.text = values.faithStartYear;
    baptizedYear.text = values.baptizedYear;
    joinedChurchAt.text = values.joinedChurchAt;
    emergencyContactName.text = values.emergencyContactName;
    emergencyContactPhone.text = values.emergencyContactPhone;
  }

  void dispose() {
    for (final controller in _all) {
      controller.dispose();
    }
  }
}
