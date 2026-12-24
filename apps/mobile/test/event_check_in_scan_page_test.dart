import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/event_check_in_scan_page.dart';
import 'package:mbc_walkwith/shared/widgets/app_loading_state.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  late MobileScannerPlatform originalScanner;
  late _FakeScannerPlatform scanner;
  late LocalAppErrorReporter reporter;

  setUp(() {
    originalScanner = MobileScannerPlatform.instance;
    scanner = _FakeScannerPlatform();
    MobileScannerPlatform.instance = scanner;
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  tearDown(() async {
    MobileScannerPlatform.instance = originalScanner;
    await scanner.barcodes.close();
  });

  Future<void> pumpScanPage(
    WidgetTester tester, {
    required List<Override> overrides,
    ValueNotifier<bool>? pageOpen,
  }) {
    return tester.pumpWidget(
      lifeTestApp(
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          ...overrides,
        ],
        home: ValueListenableBuilder(
          valueListenable: pageOpen ?? ValueNotifier(true),
          builder: (context, open, _) =>
              open ? const EventCheckInScanPage() : const SizedBox(),
        ),
      ),
    );
  }

  for (final (restored, shows) in [
    (null, 'the sign-in prompt'),
    (lifeTestMember, 'the scanner'),
  ]) {
    testWidgets('a restoring session shows loading, then $shows', (
      tester,
    ) async {
      final restore = Completer<MemberSession?>();
      await pumpScanPage(
        tester,
        overrides: [
          memberSessionProvider.overrideWith(
            () => ControlledMemberSessionNotifier(restore.future),
          ),
        ],
      );
      await tester.pump();

      expect(find.byType(AppLoadingState), findsOneWidget);
      expect(find.text(_signInPrompt), findsNothing);
      expect(find.byType(MobileScanner), findsNothing);

      restore.complete(restored);
      await tester.pumpAndSettle();

      expect(find.byType(AppLoadingState), findsNothing);
      expect(find.text(_signInPrompt), findsNWidgets(restored == null ? 1 : 0));
      expect(
        find.byType(MobileScanner),
        findsNWidgets(restored == null ? 0 : 1),
      );
    });
  }

  testWidgets('a failed restore offers a retry that restores it again', (
    tester,
  ) async {
    final session = FlakySessionRestore();
    await pumpScanPage(tester, overrides: [session.override]);
    await tester.pumpAndSettle();

    expect(find.text(_signInPrompt), findsNothing);
    session.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(session.restores, 2);
    expect(find.text(_signInPrompt), findsOneWidget);
  });

  testWidgets('an unexpected check-in failure is shown and reported', (
    tester,
  ) async {
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(
          FakeLifeRepository(writeError: StateError('scan state broke')),
        ),
      ],
    );
    await tester.pumpAndSettle();

    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();

    expect(find.text(_checkInFailed), findsOneWidget);
    expect(
      [for (final report in reporter.recentReports) report.context],
      ['checking in to an event with a code'],
    );
  });

  testWidgets('a refused code still in view is not sent again until the '
      'member scans again', (tester) async {
    final repository = _RefusingLifeRepository();
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(repository),
      ],
    );
    await tester.pumpAndSettle();

    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();
    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();

    expect(repository.checkInCodes, ['CHECK-IN-CODE']);
    expect(find.text(_checkInFailed), findsOneWidget);
    expect(scanner.starts, 1);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text(_checkInFailed), findsNothing);
    expect(scanner.starts, 2);
    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();
    expect(repository.checkInCodes, hasLength(2));
  });

  testWidgets('the next member does not see the last member checked in', (
    tester,
  ) async {
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(_CheckInLifeRepository()),
      ],
    );
    await tester.pumpAndSettle();
    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();
    expect(find.text('Checked in'), findsOneWidget);

    final container = ProviderScope.containerOf(
      tester.element(find.byType(EventCheckInScanPage)),
    );
    final notifier = container.read(memberSessionProvider.notifier);
    notifier.state = const AsyncData(null);
    await tester.pumpAndSettle();
    expect(find.text(_signInPrompt), findsOneWidget);
    notifier.state = AsyncData(lifeTestMember);
    await tester.pumpAndSettle();

    expect(find.text('Checked in'), findsNothing);
    expect(find.byType(MobileScanner), findsOneWidget);
  });

  testWidgets('a check-in whose answer the App cannot read sends the member '
      'to the event, not to scan again, and is reported once', (tester) async {
    // The default fake write error: a response that fails to parse.
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
      ],
    );
    await tester.pumpAndSettle();

    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();

    expect(
      find.text(
        'Your check-in could not be confirmed. Open the event to see '
        'whether you are checked in.',
      ),
      findsOneWidget,
    );
    expect(find.text(_checkInFailed), findsNothing);
    expect(
      [for (final report in reporter.recentReports) report.errorType],
      ['FormatException'],
    );
  });

  testWidgets('a scan still checks in when the page closes as the camera '
      'stops', (tester) async {
    final repository = FakeLifeRepository();
    final pageOpen = ValueNotifier(true);
    await pumpScanPage(
      tester,
      pageOpen: pageOpen,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(repository),
      ],
    );
    await tester.pumpAndSettle();

    final stopping = scanner.pendingStop = Completer<void>();
    scanner.scan('CHECK-IN-CODE');
    await tester.pump();
    pageOpen.value = false;
    await tester.pump();
    stopping.complete();
    await tester.pumpAndSettle();

    expect(repository.checkInCodes, ['CHECK-IN-CODE']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('scan another lets the scanner view start the camera', (
    tester,
  ) async {
    final repository = _CheckInLifeRepository();
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(repository),
      ],
    );
    await tester.pumpAndSettle();
    scanner.scan('FIRST-CODE');
    await tester.pumpAndSettle();
    expect(find.text('Checked in'), findsOneWidget);

    // A real camera takes a while to start.
    final starting = scanner.pendingStart = Completer<void>();
    await tester.tap(find.text('Scan another'));
    await tester.pump();
    final uncaught = tester.takeException();
    starting.complete();
    await tester.pumpAndSettle();
    scanner.scan('SECOND-CODE');
    await tester.pumpAndSettle();

    expect(uncaught, isNull);
    expect(scanner.starts, 2);
    expect(repository.checkInCodes, ['FIRST-CODE', 'SECOND-CODE']);
    expect(find.text('Checked in'), findsOneWidget);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a camera that fails to stop still sends the scan', (
    tester,
  ) async {
    final repository = _CheckInLifeRepository();
    await pumpScanPage(
      tester,
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(repository),
      ],
    );
    await tester.pumpAndSettle();

    scanner.stopError = StateError('camera did not stop');
    scanner.scan('CHECK-IN-CODE');
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(repository.checkInCodes, ['CHECK-IN-CODE']);
    expect(find.text('Checked in'), findsOneWidget);
    expect(
      [for (final report in reporter.recentReports) report.context],
      ['stopping the check-in camera'],
    );
  });

  group('camera failures', () {
    Future<void> pumpMemberScanPage(WidgetTester tester) async {
      await pumpScanPage(
        tester,
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(_CheckInLifeRepository()),
        ],
      );
      await tester.pumpAndSettle();
    }

    testWidgets('denied camera access offers system settings and a retry, '
        'and is not reported', (tester) async {
      final settingsCalls = <String>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        _appSettingsChannel,
        (call) async {
          settingsCalls.add(call.method);
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          _appSettingsChannel,
          null,
        ),
      );
      scanner.startError = const MobileScannerException(
        errorCode: MobileScannerErrorCode.permissionDenied,
      );
      await pumpMemberScanPage(tester);

      expect(find.text('Camera access is off'), findsOneWidget);
      expect(find.text(_scanPrompt), findsNothing);
      await tester.tap(find.text('Open system settings'));
      await tester.pumpAndSettle();
      expect(settingsCalls, ['openSettings']);

      // Access granted in settings takes effect when the camera starts again.
      scanner.startError = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(find.text('Camera access is off'), findsNothing);
      expect(find.text(_scanPrompt), findsOneWidget);
      expect(reporter.recentReports, isEmpty);
    });

    testWidgets('a camera that cannot start is reported and retried', (
      tester,
    ) async {
      scanner.startError = const MobileScannerException(
        errorCode: MobileScannerErrorCode.genericError,
      );
      await pumpMemberScanPage(tester);

      expect(find.text('The camera could not start'), findsOneWidget);
      expect(find.text('Open system settings'), findsNothing);
      expect(
        [for (final report in reporter.recentReports) report.context],
        ['starting the check-in camera'],
      );

      scanner.startError = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      scanner.scan('CHECK-IN-CODE');
      await tester.pumpAndSettle();

      expect(scanner.starts, 2);
      expect(find.text('Checked in'), findsOneWidget);
      expect(reporter.recentReports, hasLength(1));
    });

    testWidgets('frames the scanner cannot read are reported once and '
        'scanning goes on', (tester) async {
      await pumpMemberScanPage(tester);

      // Two different errors: the page reports only the first frame, not
      // the reporter's report-once rule for one error object.
      scanner.barcodes.addError(const MobileScannerBarcodeException('frame 1'));
      scanner.barcodes.addError(const MobileScannerBarcodeException('frame 2'));
      await tester.pumpAndSettle();
      scanner.scan('CHECK-IN-CODE');
      await tester.pumpAndSettle();

      expect(
        [for (final report in reporter.recentReports) report.context],
        ['reading check-in codes from the camera'],
      );
      expect(find.text('Checked in'), findsOneWidget);
    });
  });
}

/// Checks in every scanned code.
class _CheckInLifeRepository extends FakeLifeRepository {
  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async {
    checkInCodes.add(code);
    return lifeEventPost(myStatus: EventRegistrationStatus.confirmed);
  }
}

/// Refuses every scanned code.
class _RefusingLifeRepository extends FakeLifeRepository {
  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async {
    checkInCodes.add(code);
    throw StateError('refused');
  }
}

const _signInPrompt = 'Sign in before scanning an onsite check-in QR.';
const _scanPrompt = 'Scan the event check-in QR printed by a leader.';
const _appSettingsChannel = MethodChannel(
  'com.spencerccf.app_settings/methods',
);
const _checkInFailed =
    'Check-in could not be completed. Please try again or ask a leader.';

/// A camera that reports the codes a test scans.
class _FakeScannerPlatform extends MobileScannerPlatform {
  final barcodes = StreamController<BarcodeCapture?>.broadcast();

  /// When set, starting the camera waits for it.
  Completer<void>? pendingStart;
  int starts = 0;

  /// When set, starting the camera fails with it.
  MobileScannerException? startError;

  /// When set, stopping the camera waits for it.
  Completer<void>? pendingStop;

  /// When set, stopping the camera fails with it.
  Object? stopError;

  void scan(String code) {
    barcodes.add(BarcodeCapture(barcodes: [Barcode(rawValue: code)]));
  }

  @override
  Stream<BarcodeCapture?> get barcodesStream => barcodes.stream;

  @override
  Stream<TorchState> get torchStateStream => const Stream.empty();

  @override
  Stream<double> get zoomScaleStateStream => const Stream.empty();

  @override
  Widget buildCameraView() => const SizedBox.expand();

  @override
  Future<MobileScannerViewAttributes> start(StartOptions startOptions) async {
    starts += 1;
    await pendingStart?.future;
    if (startError case final error?) {
      throw error;
    }
    return const MobileScannerViewAttributes(
      cameraDirection: CameraFacing.back,
      currentTorchMode: TorchState.unavailable,
      size: Size(640, 480),
    );
  }

  @override
  Future<void> stop() async {
    await pendingStop?.future;
    if (stopError case final error?) {
      throw error;
    }
  }

  @override
  Future<void> pause() async {}

  @override
  Future<void> resetZoomScale() async {}

  @override
  Future<void> updateScanWindow(Rect? window) async {}

  @override
  Future<void> dispose() async {}
}
