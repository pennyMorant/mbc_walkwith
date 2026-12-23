import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app_error_reporter.dart';
import 'unexpected_error_reporting.dart';

/// Reports a provider that fails to load because App code, a response
/// parser or local storage broke.
///
/// Screens show a provider's error with a retry and do not report it, so
/// without this a malformed backend response or a broken local read on a
/// screen would never be reported. The rules are those of
/// [UnexpectedErrorReporting.reportUnlessExpected]: backend answers, network
/// failures and sign-in required are expected, and an error reported once
/// (by its owner, or for a provider it failed first) is not reported again.
///
/// The report names the provider's type only: a family argument may hold a
/// member's data.
final class ProviderFailureReporter extends ProviderObserver {
  const ProviderFailureReporter(this._reporter);

  final AppErrorReporter _reporter;

  @override
  void providerDidFail(
    ProviderObserverContext context,
    Object error,
    StackTrace stackTrace,
  ) {
    _reporter.reportUnlessExpected(
      error,
      stackTrace,
      context:
          'loading ${context.provider.name ?? context.provider.runtimeType}',
    );
  }
}
