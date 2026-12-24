import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';

class AppFilledTextField extends StatelessWidget {
  const AppFilledTextField({
    super.key,
    required this.controller,
    required this.hintText,
    this.prefixIcon,
    this.prefixText,
    this.suffixIcon,
    this.fillColor,
    this.helperText,
    this.keyboardType,
    this.textInputAction,
    this.obscureText = false,
    this.enabled,
    this.maxLines = 1,
    this.minLines,
    this.maxLength,
    this.showsCounter = true,
    this.onChanged,
    this.onSubmitted,
    this.autofillHints,
    this.autofocus = false,
  });

  final TextEditingController controller;
  final String hintText;
  final Widget? prefixIcon;
  final String? prefixText;
  final Widget? suffixIcon;
  final Color? fillColor;
  final String? helperText;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final bool obscureText;
  final bool? enabled;
  final int? maxLines;
  final int? minLines;
  final int? maxLength;

  /// Whether a field with [maxLength] shows its "n/max" counter. A field
  /// whose value has a set length of its own, such as a sign-in code, hides
  /// it: the counter would read as that length.
  final bool showsCounter;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String>? autofillHints;
  final bool autofocus;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      cursorColor: Theme.of(context).colorScheme.onSurfaceVariant,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      obscureText: obscureText,
      autofillHints: autofillHints,
      autofocus: autofocus,
      enabled: enabled,
      minLines: obscureText ? 1 : minLines,
      maxLines: obscureText ? 1 : maxLines,
      maxLength: maxLength,
      buildCounter: showsCounter ? null : _noCounter,
      decoration: appFilledInputDecoration(
        context,
        hintText: hintText,
        prefixIcon: prefixIcon,
        prefixText: prefixText,
        suffixIcon: suffixIcon,
        fillColor: fillColor,
        helperText: helperText,
      ),
      onChanged: onChanged,
      onSubmitted: onSubmitted,
    );
  }
}

Widget? _noCounter(
  BuildContext context, {
  required int currentLength,
  required int? maxLength,
  required bool isFocused,
}) => null;

InputDecoration appFilledInputDecoration(
  BuildContext context, {
  required String hintText,
  Widget? prefixIcon,
  String? prefixText,
  Widget? suffixIcon,
  Color? fillColor,
  String? helperText,
}) {
  final colorScheme = Theme.of(context).colorScheme;
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(16),
    borderSide: BorderSide.none,
  );
  return InputDecoration(
    hintText: hintText,
    helperText: helperText,
    prefixIcon: prefixIcon,
    prefixText: prefixText,
    suffixIcon: suffixIcon,
    floatingLabelBehavior: FloatingLabelBehavior.never,
    filled: true,
    fillColor: fillColor ?? colorScheme.tintedCardColor,
    border: border,
    enabledBorder: border,
    disabledBorder: border,
    focusedBorder: border,
    errorBorder: border.copyWith(
      borderSide: BorderSide(color: colorScheme.error, width: 1.2),
    ),
    focusedErrorBorder: border.copyWith(
      borderSide: BorderSide(color: colorScheme.error, width: 1.2),
    ),
  );
}
