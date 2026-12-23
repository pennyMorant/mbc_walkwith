import '../../../../core/api/wire_enum.dart';
import '../../domain/visibility_level.dart';

/// Wire values of `visibilityLevels` in `packages/shared_types`.
const visibilityLevelWire = WireEnum(
  VisibilityLevel.values,
  _visibilityLevelWireName,
);

String _visibilityLevelWireName(VisibilityLevel visibility) =>
    switch (visibility) {
      VisibilityLevel.public => 'public',
      VisibilityLevel.members => 'members',
      VisibilityLevel.group => 'group',
      VisibilityLevel.private => 'private',
    };
