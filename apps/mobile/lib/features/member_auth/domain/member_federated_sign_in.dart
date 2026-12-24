/// The providers a member can sign in with besides email and password.
enum MemberFederatedProvider { google, apple }

class MemberFederatedAuthException implements Exception {
  const MemberFederatedAuthException(this.code, {this.cause});

  final String code;
  final Object? cause;

  /// Names the code and the provider SDK's error for an error report.
  @override
  String toString() {
    final cause = this.cause;
    return cause == null
        ? 'MemberFederatedAuthException($code)'
        : 'MemberFederatedAuthException($code): $cause';
  }
}

class MemberFederatedAuthCanceled extends MemberFederatedAuthException {
  const MemberFederatedAuthCanceled() : super('canceled');
}
