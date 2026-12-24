import { afterEach, describe, expect, test } from "bun:test";

import { checkMobileImportGraph } from "../check_mobile_import_graph.mjs";
import { removeTemporaryTrees, temporaryTree } from "./fixture_tree.mjs";

afterEach(removeTemporaryTrees);

// A small apps/mobile/lib that follows every rule: layers import down,
// bible imports sermons along a listed edge, and any layer names a route.
const cleanLib = {
  "app/app_routes.dart": "class AppRoutePaths {}\n",
  "app/app_router.dart": "import 'app_routes.dart';\n",
  "core/api/api_client.dart": "class ApiClient {}\n",
  "shared/widgets/app_button.dart": "import 'package:mbc_walkwith/app/app_routes.dart';\n",
  "features/sermons/domain/sermon.dart": "class Sermon {}\n",
  "features/sermons/data/sermon_repository.dart":
    "import '../domain/sermon.dart';\nimport 'package:mbc_walkwith/core/api/api_client.dart';\n",
  "features/bible/presentation/bible_reader.dart":
    "import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';\n"
};

function check(changes = {}, dataReads = []) {
  return checkMobileImportGraph(
    temporaryTree("mobile-import-graph", { ...cleanLib, ...changes }),
    dataReads
  );
}

const unusedDataReads = (warnings) =>
  warnings.filter((warning) => warning.startsWith("presentation data read"));

describe("check_mobile_import_graph", () => {
  test("passes on the App", () => {
    const { errors, warnings } = checkMobileImportGraph();
    expect(errors).toEqual([]);
    expect(unusedDataReads(warnings)).toEqual([]);
  });

  test("lets a listed screen import its data file and warns about a read no screen uses", () => {
    const aiSheet = {
      file: "features/sermons/presentation/sermon_ai_sheet.dart",
      data: "features/sermons/data/sermon_repository.dart"
    };
    const gone = {
      file: "features/sermons/presentation/sermon_gone_sheet.dart",
      data: "features/sermons/data/sermon_repository.dart"
    };
    const { errors, warnings } = check(
      { [aiSheet.file]: "import '../data/sermon_repository.dart';\n" },
      [aiSheet, gone]
    );
    expect(errors).toEqual([]);
    expect(unusedDataReads(warnings)).toHaveLength(1);
    expect(unusedDataReads(warnings)[0]).toContain(gone.file);
  });

  test("passes on a tree that follows the rules", () => {
    const result = check();
    expect(result.errors).toEqual([]);
    expect(result.fileCount).toBe(Object.keys(cleanLib).length);
  });

  test.each([
    [
      "core/ importing a feature",
      { "core/api/api_client.dart": "import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';\n" },
      "core/ imports no feature folder"
    ],
    [
      "a domain file importing its data layer",
      { "features/sermons/domain/sermon.dart": "import '../data/sermon_repository.dart';\n" },
      "domain/ does not import data/"
    ],
    [
      "a screen importing its feature's data layer",
      { "features/sermons/presentation/sermon_page.dart": "import '../data/sermon_repository.dart';\n" },
      "presentation/ does not import data/"
    ],
    [
      "a screen importing another feature's data layer along a listed edge",
      {
        "features/bible/presentation/bible_reader.dart":
          "import 'package:mbc_walkwith/features/sermons/data/sermon_repository.dart';\n"
      },
      "presentation/ does not import data/"
    ],
    [
      "a feature importing another along no listed edge",
      { "features/sermons/presentation/sermon_page.dart": "import '../../bible/presentation/bible_reader.dart';\n" },
      "features/sermons does not import features/bible"
    ],
    [
      "shared/ importing an app/ file other than the route table",
      { "shared/widgets/app_button.dart": "import 'package:mbc_walkwith/app/app_router.dart';\n" },
      "only app/ and main.dart import app/ files"
    ],
    [
      "the route table importing a file",
      { "app/app_routes.dart": "import 'package:mbc_walkwith/core/api/api_client.dart';\n" },
      "the route table imports nothing"
    ]
  ])("fails on %s", (_, changes, message) => {
    const { errors } = check(changes);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(message);
  });
});
