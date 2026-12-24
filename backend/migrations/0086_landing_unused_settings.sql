-- The public site has no persistent navigation bar and no hero tile row:
-- the brand action, the desktop/header/mobile navigation settings and the
-- hero quick actions configured links nobody saw or repeated other ways in.
DELETE FROM "app_settings"
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.(brandAction|navigation|headerActions|mobileActions)$';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = "value" - 'quickActions'
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.hero$'
  AND jsonb_typeof("value") = 'object';
