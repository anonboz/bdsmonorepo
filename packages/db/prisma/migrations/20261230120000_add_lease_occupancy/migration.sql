-- Lease occupancy terms: rent covers `standardOccupants` people, each occupant
-- beyond that is billed `extraOccupantFee` per month as an `extra_occupant`
-- invoice line, and `occupantCount` can never exceed `maxOccupants`.
-- Additive only: one new enum value, four new columns (existing leases get
-- 1 occupant / 1 included / no cap / no fee, i.e. no extra charge), plus checks.

-- AlterEnum
ALTER TYPE "InvoiceLineKind" ADD VALUE 'extra_occupant';

-- AlterTable
ALTER TABLE "Lease"
  ADD COLUMN "occupantCount" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "standardOccupants" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "maxOccupants" INTEGER,
  ADD COLUMN "extraOccupantFee" INTEGER NOT NULL DEFAULT 0;

-- Counts are at least one person; money is integer cents and never negative;
-- the cap, when set, bounds both the included and the actual occupant count.
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_occupantCount_positive" CHECK ("occupantCount" >= 1);
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_standardOccupants_positive" CHECK ("standardOccupants" >= 1);
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_extraOccupantFee_nonnegative" CHECK ("extraOccupantFee" >= 0);
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_occupants_within_max" CHECK (
  "maxOccupants" IS NULL
  OR ("standardOccupants" <= "maxOccupants" AND "occupantCount" <= "maxOccupants")
);
