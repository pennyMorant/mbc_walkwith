import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../study/domain/reading_plan.dart';
import '../../study/domain/reading_plan_session.dart';
import '../../study/presentation/widgets/reading_plan_detail_sheet.dart';
import 'widgets/reading_plan_catalog_sheet.dart';

Future<void> showReadingPlanCatalog(BuildContext context) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: false,
    builder: (sheetContext) => ReadingPlanCatalogSheet(
      onOpenPlan: (plan) {
        Navigator.of(sheetContext).pop();
        _showReadingPlan(context, plan);
      },
    ),
  );
}

void openReadingPlanSessionInReader(
  BuildContext context,
  ReadingPlanSessionContext session,
) {
  final reference = session.currentReference;
  if (reference == null) {
    return;
  }
  context.pushNamed(
    AppRouteNames.studyReader,
    pathParameters: {
      'bookId': reference.bookId,
      'chapter': '${reference.chapter}',
    },
    queryParameters: {
      'verse': '${reference.startVerse}',
      'source': 'plan',
      if (session.planTitle.isNotEmpty) 'planTitle': session.planTitle,
    },
    extra: session,
  );
}

Future<void> _showReadingPlan(BuildContext context, ReadingPlan plan) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: false,
    builder: (sheetContext) => ReadingPlanDetailSheet(
      plan: plan,
      onOpenSession: (session) {
        Navigator.of(sheetContext).pop();
        openReadingPlanSessionInReader(context, session);
      },
      onOpenReference: (reference) {
        Navigator.of(sheetContext).pop();
        context.pushNamed(
          AppRouteNames.studyReader,
          pathParameters: {
            'bookId': reference.bookId,
            'chapter': '${reference.chapter}',
          },
          queryParameters: {
            'verse': '${reference.startVerse}',
            'source': 'plan',
            if (plan.title.isNotEmpty) 'planTitle': plan.title,
          },
        );
      },
    ),
  );
}
