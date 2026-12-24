import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

class MemberAuthPageLayout extends StatelessWidget {
  const MemberAuthPageLayout({
    super.key,
    required this.title,
    this.body,
    this.eyebrow,
    this.stepLabel,
    required this.children,
  });

  final String title;
  final String? body;
  final String? eyebrow;
  final String? stepLabel;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final viewInsets = MediaQuery.viewInsetsOf(context);

    return Scaffold(
      resizeToAvoidBottomInset: false,
      backgroundColor: colorScheme.scaffoldBg,
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        leadingWidth: 64,
        leading: Padding(
          padding: const EdgeInsets.only(left: 16),
          child: Center(
            child: Material(
              color: colorScheme.tintedCardColor,
              shape: CircleBorder(
                side: BorderSide(color: colorScheme.subtleOutline),
              ),
              clipBehavior: Clip.antiAlias,
              child: IconButton(
                tooltip: MaterialLocalizations.of(context).backButtonTooltip,
                icon: const Icon(Icons.arrow_back_rounded, size: 20),
                onPressed: () => _leave(context),
              ),
            ),
          ),
        ),
        actions: [
          if (stepLabel != null && stepLabel!.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(right: 20),
              child: Center(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: colorScheme.tintedCardColor,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: colorScheme.subtleOutline),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 11,
                      vertical: 5,
                    ),
                    child: Text(
                      stepLabel!,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
      body: Stack(
        children: [
          Positioned(
            top: -110,
            left: -80,
            child: IgnorePointer(
              child: Container(
                width: 300,
                height: 260,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      colorScheme.primaryContainer.withValues(alpha: 0.55),
                      colorScheme.primaryContainer.withValues(alpha: 0),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            top: -70,
            right: -90,
            child: IgnorePointer(
              child: Container(
                width: 260,
                height: 240,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      colorScheme.tertiaryContainer.withValues(alpha: 0.48),
                      colorScheme.tertiaryContainer.withValues(alpha: 0),
                    ],
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            child: LayoutBuilder(
              builder: (context, constraints) {
                final compact = constraints.maxHeight - viewInsets.bottom < 540;
                return SingleChildScrollView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: EdgeInsets.fromLTRB(
                    22,
                    compact ? 8 : 20,
                    22,
                    viewInsets.bottom + 28,
                  ),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 460),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (eyebrow != null && eyebrow!.isNotEmpty) ...[
                            Center(
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: colorScheme.primaryContainer,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 11,
                                    vertical: 4,
                                  ),
                                  child: Text(
                                    eyebrow!,
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      color: colorScheme.onPrimaryContainer,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: 0.2,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            SizedBox(height: compact ? 12 : 14),
                          ],
                          Text(
                            title,
                            textAlign: TextAlign.center,
                            style: theme.textTheme.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.3,
                            ),
                          ),
                          if (body != null && body!.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Text(
                              body!,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: colorScheme.onSurfaceVariant,
                                height: 1.45,
                              ),
                            ),
                          ],
                          SizedBox(height: compact ? 20 : 26),
                          ...children,
                        ],
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  /// Goes back. A sign-in screen with nothing below it (opened by a link)
  /// leaves for Mine instead, so a guest is never held on it. While a request
  /// runs, the page's own `PopScope` keeps it open.
  Future<void> _leave(BuildContext context) async {
    final handled = await Navigator.of(context).maybePop();
    if (!handled && context.mounted) {
      context.goNamed(AppRouteNames.mine);
    }
  }
}

class MemberAuthModeSwitcher extends StatelessWidget {
  const MemberAuthModeSwitcher({
    super.key,
    required this.isSignIn,
    required this.signInLabel,
    required this.registerLabel,
    required this.onSelectSignIn,
    required this.onSelectRegister,
  });

  final bool isSignIn;
  final String signInLabel;
  final String registerLabel;
  final VoidCallback onSelectSignIn;
  final VoidCallback onSelectRegister;

  @override
  Widget build(BuildContext context) {
    return Md3ExpressiveBentoTabBar<bool>(
      selectedValue: isSignIn,
      onChanged: (selectedSignIn) {
        if (selectedSignIn == isSignIn) return;
        if (selectedSignIn) {
          onSelectSignIn();
        } else {
          onSelectRegister();
        }
      },
      items: [
        Md3ExpressiveBentoTabItem(value: true, label: signInLabel),
        Md3ExpressiveBentoTabItem(value: false, label: registerLabel),
      ],
    );
  }
}
