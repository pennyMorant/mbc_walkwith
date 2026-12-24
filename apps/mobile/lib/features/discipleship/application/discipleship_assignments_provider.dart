import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/discipleship_repository.dart';
import '../domain/discipleship_assignment.dart';

final myDiscipleshipAssignmentsProvider =
    FutureProvider<List<DiscipleshipAssignment>>((ref) async {
      final session = await ref.watch(currentMemberProvider.future);
      if (session == null) {
        return const [];
      }
      return ref
          .watch(discipleshipRepositoryProvider)
          .listMyAssignments(session);
    });
