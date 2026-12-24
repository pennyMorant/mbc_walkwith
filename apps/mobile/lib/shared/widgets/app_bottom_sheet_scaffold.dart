import 'package:flutter/material.dart';

/// Opens a modal bottom sheet on the root navigator, the one way the App
/// opens a sheet. From a tab or from a pushed page alike, the sheet covers
/// the navigation bar and its barrier blocks the bar until the sheet closes.
/// The sheet is as tall as its content, up to the screen.
///
/// The sheet reaches the bottom edge of the screen: its content keeps clear
/// of the home indicator and the keyboard itself, with
/// [AppBottomSheetScaffold] or a `SafeArea`. [useSafeArea] keeps a tall sheet
/// below the status bar. [showDragHandle] is false for a sheet that draws its
/// own header.
Future<T?> showAppBottomSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool showDragHandle = true,
  bool useSafeArea = false,
  Color? backgroundColor,
}) {
  return showModalBottomSheet<T>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    showDragHandle: showDragHandle,
    useSafeArea: useSafeArea,
    backgroundColor: backgroundColor,
    builder: builder,
  );
}

class AppBottomSheetScaffold extends StatelessWidget {
  const AppBottomSheetScaffold({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.fromLTRB(20, 0, 20, 20),
    this.safeAreaTop = true,
    this.controller,
    this.physics,
  });

  final Widget child;
  final EdgeInsets padding;
  final bool safeAreaTop;
  final ScrollController? controller;
  final ScrollPhysics? physics;

  @override
  Widget build(BuildContext context) {
    final keyboardInset = MediaQuery.viewInsetsOf(context).bottom;
    return SafeArea(
      top: safeAreaTop,
      child: SingleChildScrollView(
        controller: controller,
        physics: physics,
        padding: padding.copyWith(bottom: padding.bottom + keyboardInset),
        child: child,
      ),
    );
  }
}
