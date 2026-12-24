import 'package:flutter/material.dart';

import '../../../../shared/widgets/filled_text_field.dart';

/// The sermon search box under the app bar while search is open.
class SermonSearchField extends StatelessWidget {
  const SermonSearchField({
    super.key,
    required this.controller,
    required this.label,
    required this.onChanged,
    required this.onSubmitted,
    required this.onClear,
  });

  final TextEditingController controller;
  final String label;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmitted;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
      child: TextField(
        controller: controller,
        autofocus: true,
        textInputAction: TextInputAction.search,
        decoration: appFilledInputDecoration(
          context,
          hintText: label,
          prefixIcon: const Icon(Icons.search),
          suffixIcon: IconButton(
            tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
            onPressed: onClear,
            icon: const Icon(Icons.close),
          ),
        ),
        onChanged: onChanged,
        onSubmitted: onSubmitted,
      ),
    );
  }
}
