-- Occupant profiles: people living in a unit under a lease who have no login
-- (a tenant with an account is a `Tenancy`). `Lease.occupantCount` stops being
-- typed in and becomes derived: tenancies + LeaseOccupant rows.

-- CreateTable
CREATE TABLE "LeaseOccupant" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "leaseId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "relationship" TEXT,
    "dateOfBirth" DATE,
    "idNumber" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaseOccupant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaseOccupant_organizationId_idx" ON "LeaseOccupant"("organizationId");
CREATE INDEX "LeaseOccupant_leaseId_idx" ON "LeaseOccupant"("leaseId");

-- AddForeignKey
ALTER TABLE "LeaseOccupant" ADD CONSTRAINT "LeaseOccupant_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaseOccupant" ADD CONSTRAINT "LeaseOccupant_leaseId_fkey"
  FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bring the stored count in line with the new rule. No profiles exist yet, so
-- the count is the number of tenants on the lease (at least 1, per the check).
-- Where a cap is set below that, lift the cap first so the check still holds.
WITH counted AS (
  SELECT l."id", GREATEST(COUNT(t."id"), 1)::INTEGER AS n
  FROM "Lease" l
  LEFT JOIN "Tenancy" t ON t."leaseId" = l."id"
  GROUP BY l."id"
)
UPDATE "Lease" l
SET "maxOccupants" = CASE
      WHEN l."maxOccupants" IS NOT NULL AND l."maxOccupants" < c.n THEN c.n
      ELSE l."maxOccupants"
    END,
    "occupantCount" = c.n
FROM counted c
WHERE c."id" = l."id" AND l."occupantCount" <> c.n;
