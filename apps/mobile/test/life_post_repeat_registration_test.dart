import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/application/event_registration_already_exists.dart';
import 'package:mbc_walkwith/features/life/application/life_post_actions.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/event_registration_error_message.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// A repeat registration the backend refuses carries the post as the action
/// reloaded it, so its copy follows the backend's registration whoever calls
/// the action: no screen has to watch or reload the post first.
void main() {
  final l10n = AppLocalizationsEn();

  /// Registers through [LifePostActions] with no screen open; the backend
  /// refuses it and then holds [held].
  Future<EventRegistrationAlreadyExists> refusedRegistration(
    LifePost held,
  ) async {
    final repository = _RepeatRegistrationRepository(held);
    final container = ProviderContainer(
      overrides: [
        lifeRepositoryProvider.overrideWithValue(repository),
        memberSessionOverride(lifeTestMember),
      ],
    );
    addTearDown(container.dispose);
    final actions = container.read(lifePostActionsProvider);
    try {
      await actions.registerForEvent(held.id, partySize: 2);
    } on EventRegistrationAlreadyExists catch (error) {
      expect(repository.reads, 1);
      return error;
    }
    fail('the repeat registration was not refused');
  }

  test('a registration the member can still change points to Save '
      'changes', () async {
    final refusal = await refusedRegistration(
      _event(EventRegistrationStatus.confirmed),
    );

    expect(refusal.current?.registrationSummary?.myNote, 'Arriving late');
    expect(refusal.code, 'registration_already_exists');
    expect(refusal.nextAction, 'refresh');
    expect(
      eventRegistrationErrorMessage(l10n, refusal),
      l10n.eventRegistrationAlreadyRegistered,
    );
  });

  test('a checked-in registration does not point to Save changes', () async {
    final refusal = await refusedRegistration(
      _event(EventRegistrationStatus.checkedIn),
    );

    expect(
      eventRegistrationErrorMessage(l10n, refusal),
      l10n.eventRegistrationAlreadyRegisteredUnchanged,
    );
  });
}

LifePost _event(EventRegistrationStatus status) => LifePost(
  id: 'event-1',
  type: LifePostType.event,
  title: 'Church picnic',
  body: 'Bring a friend.',
  meta: '',
  iconName: 'event',
  startsAt: DateTime.utc(2027, 8, 1, 16),
  isRead: true,
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationMaxPartySize: 4,
  registrationSummary: EventRegistrationSummary(
    enabled: true,
    capacity: 40,
    registeredCount: 1,
    remainingCount: 39,
    myRegistrationStatus: status,
    myPartySize: 1,
    myNote: 'Arriving late',
  ),
);

/// The member registered from another device with another note: the
/// backend refuses the repeat registration and answers reads with [_held].
class _RepeatRegistrationRepository extends FakeLifeRepository {
  _RepeatRegistrationRepository(this._held);

  final LifePost _held;
  int reads = 0;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    reads += 1;
    return _held;
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async => throw const ApiError(
    message: 'You are already registered for this event.',
    statusCode: 409,
    code: 'registration_already_exists',
    category: ApiErrorCategory.stateConflict,
    retryable: false,
    nextAction: 'refresh',
  );
}
