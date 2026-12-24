-- The church address, map link, phone and email live only in the church
-- profile settings; the landing response derives the site's map, phone
-- and email actions from them. Stored landing settings drop the service
-- actions and every action that is not a page-section or web link.
CREATE OR REPLACE FUNCTION pg_temp.mbc_landing_setting_action(action jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_typeof(action) = 'object' AND (
    (
      action->>'kind' = 'anchor'
      AND COALESCE(action->>'href', '') ~ '^#[A-Za-z][A-Za-z0-9_-]*$'
    )
    OR (
      action->>'kind' = 'external_link'
      AND COALESCE(action->>'href', '') ~* '^https?://[^[:space:]]+$'
    )
  )
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION pg_temp.mbc_landing_setting_actions(actions jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    jsonb_agg(entry.value ORDER BY entry.ordinality),
    '[]'::jsonb
  )
  FROM jsonb_array_elements(actions) WITH ORDINALITY AS entry(value, ordinality)
  WHERE pg_temp.mbc_landing_setting_action(entry.value)
$$;--> statement-breakpoint

UPDATE "app_settings"
SET "value" = "value" - 'actions'
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.service$'
  AND jsonb_typeof("value") = 'object';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = pg_temp.mbc_landing_setting_actions("value")
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.(navigation|headerActions|mobileActions|footerActions)$'
  AND jsonb_typeof("value") = 'array';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = jsonb_set(
  "value",
  '{primaryActions}',
  pg_temp.mbc_landing_setting_actions("value"->'primaryActions')
)
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.hero$'
  AND jsonb_typeof("value"->'primaryActions') = 'array';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = jsonb_set(
  "value",
  '{quickActions}',
  pg_temp.mbc_landing_setting_actions("value"->'quickActions')
)
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.hero$'
  AND jsonb_typeof("value"->'quickActions') = 'array';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = jsonb_set(
  "value",
  '{actions}',
  pg_temp.mbc_landing_setting_actions("value"->'actions')
)
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.(entrance|app)$'
  AND jsonb_typeof("value"->'actions') = 'array';--> statement-breakpoint

UPDATE "app_settings"
SET "value" = jsonb_set(
  "value",
  '{links}',
  pg_temp.mbc_landing_setting_actions("value"->'links')
)
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.contact$'
  AND jsonb_typeof("value"->'links') = 'array';--> statement-breakpoint

DELETE FROM "app_settings"
WHERE "key" ~ '^publicLanding(\.(en|es|zh-Hans|zh-Hant))?\.brandAction$'
  AND NOT pg_temp.mbc_landing_setting_action("value");
