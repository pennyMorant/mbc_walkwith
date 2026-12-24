import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../shared/widgets/content_load_error_view.dart';
import '../application/life_post_providers.dart';
import 'life_post_detail_page.dart';
import 'widgets/life_loading_view.dart';
import 'widgets/life_post_unavailable_view.dart';

class LifePostDetailSheet extends ConsumerWidget {
  const LifePostDetailSheet({super.key, required this.postId});

  static Future<void> show(BuildContext context, {required String postId}) {
    return showAppBottomSheet<void>(
      context: context,
      useSafeArea: true,
      // The keyboard as it is now: the registration note opens it with the
      // sheet already showing.
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: LifePostDetailSheet(postId: postId),
      ),
    );
  }

  final String postId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.5,
      minChildSize: 0.5,
      maxChildSize: 0.85,
      builder: (context, scrollController) {
        // Kept through a refresh that fails, never another account's.
        final postAsync = ref
            .watch(lifePostByIdProvider(postId))
            .memberStateFor(ref.watch(localAccountKeyProvider));
        void retry() =>
            retryAfterSessionError(ref, lifePostByIdProvider(postId));
        // The sheet covers the page's Scaffold, so the messages of actions
        // started in the sheet (a registration result, a link that did not
        // open) show on the sheet's own Scaffold, where the member sees them.
        return ScaffoldMessenger(
          child: Scaffold(
            backgroundColor: Colors.transparent,
            resizeToAvoidBottomInset: false,
            body: postAsync.when(
              loading: () =>
                  const _SheetStateContainer(child: LifeLoadingView()),
              error: (error, stackTrace) => _SheetStateContainer(
                child: ContentLoadErrorView(onRetry: retry),
              ),
              data: (post) {
                if (post == null) {
                  return _SheetStateContainer(
                    child: LifePostUnavailableView(
                      onBack: () => Navigator.of(context).pop(),
                    ),
                  );
                }
                // The sheet reaches the bottom of the screen: the end of
                // the post scrolls clear of the home indicator.
                return LifePostDetailContent(
                  post: post,
                  scrollController: scrollController,
                  bottomPadding: 24 + MediaQuery.paddingOf(context).bottom,
                );
              },
            ),
          ),
        );
      },
    );
  }
}

class _SheetStateContainer extends StatelessWidget {
  const _SheetStateContainer({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.5,
      child: child,
    );
  }
}
