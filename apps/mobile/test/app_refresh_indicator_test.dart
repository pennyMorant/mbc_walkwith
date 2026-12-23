import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/shared/widgets/app_refresh_indicator.dart';

void main() {
  for (final adaptive in [false, true]) {
    testWidgets(
      'a failed pull to refresh stops the indicator without an uncaught '
      'error (adaptive: $adaptive)',
      (tester) async {
        var refreshes = 0;
        await tester.pumpWidget(
          MaterialApp(
            home: AppRefreshIndicator(
              adaptive: adaptive,
              onRefresh: () async {
                refreshes += 1;
                throw const ApiError(message: 'The backend is offline.');
              },
              child: ListView(children: const [Text('content')]),
            ),
          ),
        );

        // show() completes with the refresh, which needs frames.
        unawaited(
          tester
              .state<RefreshIndicatorState>(find.byType(RefreshIndicator))
              .show(),
        );
        await tester.pumpAndSettle();

        expect(refreshes, 1);
        expect(tester.takeException(), isNull);
        expect(find.byType(RefreshProgressIndicator), findsNothing);
      },
    );
  }
}
