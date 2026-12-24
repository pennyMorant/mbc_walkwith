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
///
/// A sheet covers the page's Scaffold, so a SnackBar shown there stays behind
/// it. A sheet that shows SnackBars while it is open passes [heightFactor]:
/// it is then that share of the screen high, and `ScaffoldMessenger.of` its
/// content's context shows them on the sheet itself. A sheet without one
/// closes before it shows a message, which then shows on the page.
Future<T?> showAppBottomSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool showDragHandle = true,
  bool useSafeArea = false,
  double? heightFactor,
  Color? backgroundColor,
}) {
  return showModalBottomSheet<T>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    showDragHandle: showDragHandle,
    useSafeArea: useSafeArea,
    backgroundColor: backgroundColor,
    builder: heightFactor == null
        ? builder
        : (context) => _SheetWithMessages(
            height: MediaQuery.sizeOf(context).height * heightFactor,
            builder: builder,
          ),
  );
}

/// A sheet's content over a Scaffold of its own, which SnackBars need. The
/// Scaffold takes all the room it is given, so [height] sizes the sheet.
class _SheetWithMessages extends StatelessWidget {
  const _SheetWithMessages({required this.height, required this.builder});

  final double height;
  final WidgetBuilder builder;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      child: ScaffoldMessenger(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          resizeToAvoidBottomInset: false,
          body: Builder(builder: builder),
        ),
      ),
    );
  }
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
