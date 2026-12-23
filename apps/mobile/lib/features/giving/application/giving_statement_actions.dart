import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/giving_repository.dart';
import '../domain/giving_record.dart';

final givingStatementActionsProvider = Provider<GivingStatementActions>(
  (ref) => GivingStatementActions(ref),
);

/// Annual giving statement exports for the signed-in member. The export is
/// shown only in the sheet that asked for it and is never cached.
class GivingStatementActions {
  const GivingStatementActions(this._ref);

  final Ref _ref;

  /// Throws [MemberSignInRequired] when nobody is signed in.
  Future<GivingStatementExport> fetchExport(int year) async {
    final session = await requireCurrentMember(_ref);
    return _ref
        .read(givingRepositoryProvider)
        .fetchStatementExport(session: session, year: year);
  }
}
