CREATE TABLE online_visitors (
  token TEXT PRIMARY KEY NOT NULL,
  last_seen INTEGER NOT NULL
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX last_seen_idx ON online_visitors (last_seen);
--> statement-breakpoint
CREATE TABLE pet_visitors (
  pet TEXT NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY (pet, token)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE pet_popularity (
  pet TEXT PRIMARY KEY NOT NULL,
  visitors INTEGER NOT NULL CHECK (visitors > 0)
) WITHOUT ROWID;
