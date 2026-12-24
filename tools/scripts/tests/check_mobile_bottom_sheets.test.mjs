import { cpSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "bun:test";

import { checkMobileBottomSheets } from "../check_mobile_bottom_sheets.mjs";
import { removeTemporaryTrees, temporaryTree } from "./fixture_tree.mjs";

afterEach(removeTemporaryTrees);

const repositoryRoot = path.resolve(import.meta.dirname, "../../..");
const helper = "apps/mobile/lib/shared/widgets/app_bottom_sheet_scaffold.dart";
const sheet = "apps/mobile/lib/features/sermons/presentation/sermon_sheet.dart";

// A tree with one Dart file, sheet, holding body.
function check(body, allowed = []) {
  return checkMobileBottomSheets({ root: temporaryTree("mobile-bottom-sheets", { [sheet]: body }), allowed });
}

describe("check_mobile_bottom_sheets", () => {
  test("passes on the App", () => {
    const { errors, callCount } = checkMobileBottomSheets();
    expect(errors).toEqual([]);
    expect(callCount).toBeGreaterThan(0);
  });

  test("fails when the shared helper stops opening on the root navigator", () => {
    const root = temporaryTree("mobile-bottom-sheets");
    cpSync(path.join(repositoryRoot, "apps/mobile/lib"), path.join(root, "apps/mobile/lib"), { recursive: true });
    const file = path.join(root, helper);
    const source = readFileSync(file, "utf8");
    expect(source).toContain("    useRootNavigator: true,\n");
    writeFileSync(file, source.replace("    useRootNavigator: true,\n", ""));

    const { errors } = checkMobileBottomSheets({ root });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toStartWith(`${helper}:`);
    expect(errors[0]).toContain("showModalBottomSheet without useRootNavigator: true");
  });

  test("fails on a sheet opened on the nearest navigator, with its line", () => {
    const { errors, callCount } = check(
      [
        "void open(BuildContext context) {",
        "  showModalBottomSheet<Map<String, int>>(",
        "    context: context,",
        "    builder: (context) => const Text('Sheet'),",
        "  );",
        "}",
        ""
      ].join("\n")
    );
    expect(callCount).toBe(1);
    expect(errors).toEqual([
      `${sheet}:2: showModalBottomSheet without useRootNavigator: true; open the sheet with showAppBottomSheet (lib/shared/widgets/app_bottom_sheet_scaffold.dart) so it covers the navigation bar`
    ]);
  });

  test("passes a sheet on the root navigator, and only the call's own argument counts", () => {
    expect(
      check("void open(c) => showModalBottomSheet(context: c, useRootNavigator: true, builder: (c) => b);\n").errors
    ).toEqual([]);
    expect(
      check("void open(c) => material.showModalBottomSheet<void>(\n  useRootNavigator : true\n);\n").errors
    ).toEqual([]);
    expect(check("void open(c) => showModalBottomSheet(context: c, useRootNavigator: false);\n").errors).toHaveLength(1);
    expect(check("void open(c) => showModalBottomSheet(context: c, useRootNavigator: root);\n").errors).toHaveLength(1);
    // Passed to a dialog inside the sheet, not to the sheet.
    expect(
      check(
        "void open(c) => showModalBottomSheet(context: c, builder: (c) => showDialog(context: c, useRootNavigator: true));\n"
      ).errors
    ).toHaveLength(1);
  });

  test("does not count a name in a comment or a string", () => {
    const { errors, callCount } = check(
      [
        "/// Opens [showModalBottomSheet] on the root navigator.",
        "// showModalBottomSheet(context: context);",
        "/* showBottomSheet( /* nested */ showModalBottomSheet( */",
        "const label = 'showModalBottomSheet(';",
        'const raw = r"showBottomSheet(\\";',
        "const block = '''",
        "showModalBottomSheet(",
        "''';",
        "Future<T?> showAppBottomSheet<T>() async => null;",
        ""
      ].join("\n")
    );
    expect(callCount).toBe(0);
    expect(errors).toEqual([]);
  });

  test("fails on a persistent sheet unless its file is listed with a reason", () => {
    const body = "void open(c) {\n  Scaffold.of(c).showBottomSheet((c) => const Text('Sheet'));\n}\n";
    const { errors } = check(body);
    expect(errors).toEqual([
      `${sheet}:2: showBottomSheet opens a persistent sheet that leaves the navigation bar tappable; use showAppBottomSheet, or list the file with its reason in tools/scripts/check_mobile_bottom_sheets.mjs`
    ]);

    expect(check(body, [{ file: sheet, reason: "the player's queue stays open while the list scrolls" }]).errors).toEqual(
      []
    );
    expect(check(body, [{ file: sheet, reason: " " }]).errors).toEqual([
      `${sheet}: listed for showBottomSheet in tools/scripts/check_mobile_bottom_sheets.mjs without a reason`
    ]);
  });

  test("fails on a listed file that shows no persistent sheet", () => {
    const { errors } = check("void open() {}\n", [{ file: sheet, reason: "gone" }]);
    expect(errors).toEqual([
      `${sheet}: listed for showBottomSheet in tools/scripts/check_mobile_bottom_sheets.mjs but calls none; remove the entry`
    ]);
  });
});
