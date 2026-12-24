import 'package:flutter/material.dart';

import '../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../domain/reading_plan.dart';
import 'reading_plan_reader_route.dart';
import 'widgets/reading_plan_catalog_sheet.dart';
import 'widgets/reading_plan_detail_sheet.dart';

Future<void> showReadingPlanCatalog(BuildContext context) async {
  await showAppBottomSheet<void>(
    context: context,
    showDragHandle: false,
    heightFactor: 0.85,
    builder: (sheetContext) => ReadingPlanCatalogSheet(
      onOpenPlan: (plan) {
        Navigator.of(sheetContext).pop();
        _showReadingPlan(context, plan);
      },
    ),
  );
}

Future<void> _showReadingPlan(BuildContext context, ReadingPlan plan) async {
  await showAppBottomSheet<void>(
    context: context,
    showDragHandle: false,
    heightFactor: 0.85,
    builder: (sheetContext) => ReadingPlanDetailSheet(
      plan: plan,
      onOpenSession: (session) {
        Navigator.of(sheetContext).pop();
        openReadingPlanDayInReader(context, session);
      },
    ),
  );
}
