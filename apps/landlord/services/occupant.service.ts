// FAT service: occupant profiles on a lease — people who live in the unit but
// have no login (a tenant with an account is a Tenancy). Every function scopes
// by session.organizationId ONLY.
//
// `Lease.occupantCount` is derived: tenancies + occupant profiles. Adding or
// removing a profile re-syncs it in the same transaction, which is what moves
// the extra-occupant charge on the next invoice (see extraOccupantCharge).
//
// `idNumber` / `dateOfBirth` are sensitive: they stay landlord-side and never
// go into a notification.

import { db } from "@repo/db";
import type { LeaseStatus, Prisma } from "@repo/db";
import { ConflictError, extraOccupantCharge, formatMoney, NotFoundError } from "@repo/shared";
import { z } from "zod";

import type { SessionContext } from "@/lib/session";
import { notifyLeaseTenants } from "./notification.service";

const EDITABLE: readonly LeaseStatus[] = ["draft", "active"];

/** "" / whitespace → null, so a cleared form field clears the column. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const occupantSchema = z.object({
  fullName: z.string().trim().min(1, "Enter the occupant's name").max(120),
  phone: optionalText(30),
  relationship: optionalText(60),
  // A calendar date, "YYYY-MM-DD" — stored as a DATE, no time or zone.
  dateOfBirth: z
    .union([z.iso.date(), z.literal("")])
    .nullish()
    .transform((v) => (v ? new Date(`${v}T00:00:00.000Z`) : null))
    .refine((d) => d == null || d.getTime() <= Date.now(), "Date of birth can't be in the future"),
  idNumber: optionalText(40),
  note: optionalText(500),
});

const occupantSelect = {
  id: true,
  fullName: true,
  phone: true,
  relationship: true,
  dateOfBirth: true,
  idNumber: true,
  note: true,
} satisfies Prisma.LeaseOccupantSelect;

type OccupantRow = Prisma.LeaseOccupantGetPayload<{ select: typeof occupantSelect }>;

export type LeaseOccupantView = Omit<OccupantRow, "dateOfBirth"> & {
  /** "YYYY-MM-DD" or null — a plain date, safe to hand to a client component. */
  dateOfBirth: string | null;
};

function toView(row: OccupantRow): LeaseOccupantView {
  return {
    ...row,
    dateOfBirth: row.dateOfBirth ? row.dateOfBirth.toISOString().slice(0, 10) : null,
  };
}

/** Only owner/landlord see ID number and date of birth; other staff get names. */
function canSeeIdDetails(session: SessionContext): boolean {
  return session.role === "owner" || session.role === "landlord";
}

/** Load a lease and assert it belongs to the caller's org. */
async function getOwnedLease(session: SessionContext, leaseId: string) {
  const lease = await db.lease.findUnique({
    where: { id: leaseId },
    select: {
      id: true,
      organizationId: true,
      status: true,
      occupantCount: true,
      standardOccupants: true,
      maxOccupants: true,
      extraOccupantFee: true,
      unit: { select: { label: true, property: { select: { name: true } } } },
    },
  });
  // Assert ownership AFTER findUnique — the load-bearing multi-tenant check.
  if (!lease || lease.organizationId !== session.organizationId) {
    throw new NotFoundError("Lease not found");
  }
  return lease;
}

type OwnedLease = Awaited<ReturnType<typeof getOwnedLease>>;

function assertEditable(lease: OwnedLease) {
  if (!EDITABLE.includes(lease.status)) {
    throw new ConflictError(`Occupants can't be changed on a ${lease.status} lease`);
  }
}

/** Re-derive the stored count from the rows. Returns the new count. */
async function syncOccupantCount(tx: Prisma.TransactionClient, leaseId: string): Promise<number> {
  const [tenants, profiles] = await Promise.all([
    tx.tenancy.count({ where: { leaseId } }),
    tx.leaseOccupant.count({ where: { leaseId } }),
  ]);
  const occupantCount = Math.max(tenants + profiles, 1);
  await tx.lease.update({ where: { id: leaseId }, data: { occupantCount } });
  return occupantCount;
}

async function notifyCountChanged(
  tx: Prisma.TransactionClient,
  lease: OwnedLease,
  occupantCount: number,
) {
  const { extra, amount } = extraOccupantCharge({ ...lease, occupantCount });
  await notifyLeaseTenants(tx, lease.id, {
    type: "lease_status_changed", // the tenant inbox labels this "Lease update"
    title: "The occupants on your lease changed",
    body:
      `${lease.unit.property.name} · ${lease.unit.label} — now ${occupantCount} occupant(s), ` +
      `${lease.standardOccupants} included in the rent` +
      (extra > 0 && amount > 0 ? `; extra-occupant charge ${formatMoney(amount)}/month.` : "."),
    deepLink: `/my-leases/${lease.id}`,
  });
}

// ── List ─────────────────────────────────────────────────────────────────────

export async function listLeaseOccupants(
  session: SessionContext,
  leaseId: string,
): Promise<LeaseOccupantView[]> {
  const lease = await getOwnedLease(session, leaseId);
  const rows = await db.leaseOccupant.findMany({
    where: { organizationId: session.organizationId, leaseId: lease.id },
    orderBy: { createdAt: "asc" },
    select: occupantSelect,
  });
  const views = rows.map(toView);
  return canSeeIdDetails(session)
    ? views
    : views.map((v) => ({ ...v, idNumber: null, dateOfBirth: null }));
}

// ── Add ──────────────────────────────────────────────────────────────────────

export async function addLeaseOccupant(session: SessionContext, leaseId: string, raw: unknown) {
  const input = occupantSchema.parse(raw);
  const lease = await getOwnedLease(session, leaseId);
  assertEditable(lease);

  return db.$transaction(async (tx) => {
    const row = await tx.leaseOccupant.create({
      data: { ...input, organizationId: session.organizationId, leaseId: lease.id },
      select: occupantSelect,
    });
    // Checked on the real post-insert count, inside the transaction, so two
    // simultaneous adds can't slip past the cap together; throwing rolls back.
    const [tenants, profiles] = await Promise.all([
      tx.tenancy.count({ where: { leaseId: lease.id } }),
      tx.leaseOccupant.count({ where: { leaseId: lease.id } }),
    ]);
    if (lease.maxOccupants != null && tenants + profiles > lease.maxOccupants) {
      throw new ConflictError(
        `This lease allows at most ${lease.maxOccupants} occupants — raise the maximum first`,
      );
    }
    const occupantCount = await syncOccupantCount(tx, lease.id);
    await notifyCountChanged(tx, lease, occupantCount);
    return toView(row);
  });
}

// ── Edit / remove one (ownership-checked) ────────────────────────────────────

async function getOwnedOccupant(session: SessionContext, occupantId: string) {
  const occupant = await db.leaseOccupant.findUnique({
    where: { id: occupantId },
    select: { id: true, organizationId: true, leaseId: true },
  });
  // Assert ownership AFTER findUnique.
  if (!occupant || occupant.organizationId !== session.organizationId) {
    throw new NotFoundError("Occupant not found");
  }
  return occupant;
}

/** Edit a profile's details. The count doesn't move, so nobody is notified. */
export async function updateLeaseOccupant(
  session: SessionContext,
  occupantId: string,
  raw: unknown,
) {
  const input = occupantSchema.parse(raw);
  const occupant = await getOwnedOccupant(session, occupantId);
  assertEditable(await getOwnedLease(session, occupant.leaseId));

  const row = await db.leaseOccupant.update({
    where: { id: occupant.id },
    data: input,
    select: occupantSelect,
  });
  return toView(row);
}

export async function removeLeaseOccupant(session: SessionContext, occupantId: string) {
  const occupant = await getOwnedOccupant(session, occupantId);
  const lease = await getOwnedLease(session, occupant.leaseId);
  assertEditable(lease);

  return db.$transaction(async (tx) => {
    await tx.leaseOccupant.delete({ where: { id: occupant.id } });
    const occupantCount = await syncOccupantCount(tx, lease.id);
    await notifyCountChanged(tx, lease, occupantCount);
    return { id: occupant.id };
  });
}
