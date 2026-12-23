import 'package:flutter/material.dart';

import '../../../../theme/app_colors.dart';

class MemberAuthAccountRow extends StatelessWidget {
  const MemberAuthAccountRow({
    super.key,
    required this.email,
    required this.actionLabel,
    required this.onPressed,
  });

  final String email;
  final String actionLabel;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final radius = BorderRadius.circular(999);

    return Center(
      child: Semantics(
        button: true,
        label: '$email, $actionLabel',
        child: Material(
          key: const ValueKey('member_auth_account_row'),
          color: colorScheme.tintedCardColor,
          shape: RoundedRectangleBorder(
            borderRadius: radius,
            side: BorderSide(color: colorScheme.subtleOutline),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            borderRadius: radius,
            onTap: onPressed,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.alternate_email_rounded,
                    size: 16,
                    color: colorScheme.onSurfaceVariant,
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (onPressed != null) ...[
                    const SizedBox(width: 8),
                    Icon(
                      Icons.edit_outlined,
                      size: 16,
                      color: colorScheme.primary,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
