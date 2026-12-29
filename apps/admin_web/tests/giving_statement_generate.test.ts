import { useListQueryHarness } from "./support/list_query_harness";

import { expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";
import { reactive, ref } from "vue";

import { useAdminAuthStore } from "../src/core/auth/auth_store";

const { mount, requestsTo, settle } = useListQueryHarness();

test("Generate sends the statement request", async () => {
  const { useGivingCommands } = await import(
    "../src/features/giving/composables/use_giving_commands"
  );
  setActivePinia(createPinia());
  useAdminAuthStore().$patch({ permissions: ["giving:export"] });
  const commands = mount((queryClient) =>
    useGivingCommands({
      appliedTransactionFilters: ref({}) as never,
      reloadStatements: async () => {},
      currentYear: 2026,
      queryClient,
      statementFilters: reactive({ year: 2026, status: "", query: "" })
    })
  );
  commands.generateStatement();
  await settle(30);
  expect(requestsTo("/admin/giving/statements/2026/generate")).toHaveLength(1);

  commands.statementForm.year = 1999;
  commands.generateStatement();
  await settle(30);
  expect(requestsTo("/generate")).toHaveLength(1);
});
