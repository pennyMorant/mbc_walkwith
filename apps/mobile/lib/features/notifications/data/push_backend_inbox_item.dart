import '../../../core/identity/local_account_key.dart';
import 'push_notification_inbox_repository.dart';

/// A member's backend inbox item a push names: the item's id
/// (`memberNotificationItemSchema.id`) and the account the push was sent to
/// (`member:<id>`).
typedef BackendInboxItemRef = ({String accountKey, String itemId});

/// The FCM data key naming the recipient member's backend inbox item; the
/// backend's `pushInboxItemIdDataKey`.
const pushInboxItemIdDataKey = 'inboxItemId';

/// The backend inbox item a push's FCM [data] names, or null: a guest's
/// push, a member's push without an inbox item, or one naming no account.
BackendInboxItemRef? backendInboxItemOfPush(Map<String, String> data) {
  final accountKey =
      data[PushNotificationInboxRepository.recipientAccountDataKey];
  final itemId = data[pushInboxItemIdDataKey];
  if (accountKey == null ||
      accountKey.isEmpty ||
      accountKey == localAccountKeyFor(null) ||
      itemId == null ||
      itemId.isEmpty) {
    return null;
  }
  return (accountKey: accountKey, itemId: itemId);
}
