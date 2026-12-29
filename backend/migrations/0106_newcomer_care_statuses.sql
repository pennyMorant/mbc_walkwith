-- Newcomers have four statuses and care requests three. Each earlier status
-- becomes the one it now belongs to; the program before this one reads them too.
UPDATE "newcomer_profiles" SET "status" = 'contacted'
WHERE "status" IN ('assigned', 'visited', 'invited_to_group', 'invited_to_course', 'in_discipleship', 'paused');--> statement-breakpoint
UPDATE "care_requests" SET "status" = 'in_progress' WHERE "status" = 'assigned';--> statement-breakpoint
UPDATE "care_requests" SET "status" = 'resolved' WHERE "status" = 'archived';
