// @repo/shared/fees — flat monthly fees (internet, trash, …) on properties and
// leases. Mirrors the Prisma `FeeKind` enum; every value also exists in
// `InvoiceLineKind`, so a fee bills as a line item of the same kind.

export const FEE_KINDS = ["internet", "trash", "parking", "cleaning", "other"] as const;
export type FeeKindKey = (typeof FEE_KINDS)[number];

export function isFeeKind(value: string): value is FeeKindKey {
  return (FEE_KINDS as readonly string[]).includes(value);
}

/** A lease's occupancy terms (see `Lease` in schema.prisma). Money in cents. */
export type LeaseOccupancy = {
  occupantCount: number;
  standardOccupants: number;
  extraOccupantFee: number;
};

/**
 * The monthly extra-occupant charge: rent covers `standardOccupants` people,
 * each one beyond that costs `extraOccupantFee`. The single source of the
 * math — billing and both apps' displays call this.
 */
export function extraOccupantCharge(lease: LeaseOccupancy): { extra: number; amount: number } {
  const extra = Math.max(lease.occupantCount - lease.standardOccupants, 0);
  return { extra, amount: extra * lease.extraOccupantFee };
}
