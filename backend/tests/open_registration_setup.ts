import { seedSettingByKey } from "../src/modules/settings/settings_seed_data.js";

// New members wait for a co-worker by default (church_directory.routes.test.ts
// checks it). Every other test signs its members up and goes on at once.
seedSettingByKey.get("member.requireAdminApproval")!.value = false;
