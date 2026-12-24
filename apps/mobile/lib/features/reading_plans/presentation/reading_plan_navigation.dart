import 'package:flutter/material.dart';

import '../domain/reading_plan.dart';
import 'reading_plan_reader_route.dart';
import 'widgets/reading_plan_catalog_sheet.dart';
import 'widgets/reading_plan_detail_sheet.dart';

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

Future<void> _showReadingPlan(BuildContext context, ReadingPlan plan) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: false,
    builder: (sheetContext) => ReadingPlanDetailSheet(
      plan: plan,
      onOpenSession: (session) {
        Navigator.of(sheetContext).pop();
        openReadingPlanDayInReader(context, session);
      },
    ),
  );
}
