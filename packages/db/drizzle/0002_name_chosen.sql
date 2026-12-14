ALTER TABLE "user" ADD COLUMN "name_chosen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Names that differ from the start of the email were picked by the person.
UPDATE "user" SET "name_chosen" = true WHERE lower(trim("name")) <> lower(split_part("email", '@', 1));
