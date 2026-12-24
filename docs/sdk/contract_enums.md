# Mobile Contract Enums SDK

How the mobile App types the closed values of `packages/api_contracts` and
reads, writes and stores them. Transport and error handling stay in the
[Errors and Transport SDK](errors.md).

Closed contract values that the App reads are Dart enums in the feature
`domain/`:

- Life: post type, status and visibility (`VisibilityLevel` in
  `lib/shared/domain/`, shared with courses and groups), event registration
  status and check-in method.
- Prayer status and visibility; care status and privacy level.
- Course, lesson and enrollment statuses; group, application, membership,
  material type and task statuses; newcomer status; serving and discipleship
  statuses.
- Reading plan status, visibility, assignment status and source type, day
  progress status and user type; Bible verse note author type.
- Giving fund, transaction and annual statement statuses.
- Sermon discussion guide status and audience, question type, response status
  and user type.
- Push device platform, provider and permission status; notification type
  (`NotificationType`). A push whose type the App does not know is not kept
  in the local inbox, but it still opens a screen (see
  [Notification Opening SDK](notifications_opening.md)).

Each enum's doc comment names its schema in `packages/api_contracts`.

- The feature DTO declares a `WireEnum` (`apps/mobile/lib/core/api/wire_enum.dart`)
  whose wire names are an exhaustive `switch`, so the App values stay identical
  to `packages/api_contracts` and `packages/shared_types`.
- An unknown, empty, or non-string value throws `FormatException` at the DTO
  boundary. The request fails visibly; it never becomes a fallback status.
  `WireEnum.readNullable` reads an optional field: `null` stays `null`, and any
  other value must be a contract value.
- Writes serialize from the enum through the same `WireEnum`.
- Local storage keeps the wire name and reads it back through the same
  `WireEnum`: the reading plan check-in queue drops a damaged entry on its
  own, and a damaged Life cache row throws `FormatException`. Neither becomes
  a default value.
- Rules such as "awaiting response" or "can pause" are domain getters. Widgets
  map enums to labels and colors with exhaustive `switch`es and no default.
- Values stay strings when the contract leaves them open (`z.string()`:
  giving `category`, Bible knowledge person `role`, place
  `category` and section `type`, sermon `source`, reading plan `locale`), for
  MIME types, and for query parameters such as the reading plan `scope`.
  Member status and roles, member registration mode, and the AI provider are
  checked against the contract in `lib/core` but are not typed yet.
