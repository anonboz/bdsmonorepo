// FAT service: this org's tenants. `User` is global (the same person can rent
// from several orgs), so a "tenant of this org" is a user with a Tenancy on one
// of the org's leases — and everything returned here is limited to rows that
// belong to session.organizationId: their leases with us, the invoices and
// payments on those leases, and the maintenance requests they raised with us.
// Nothing from another org is ever read. Money is integer cents.

import { db } from "@repo/db";
import { NotFoundError } from "@repo/shared";

import type { SessionContext } from "@/lib/session";

/** Invoice statuses that still carry a balance. */
const OWING_STATUSES = ["open", "partially_paid", "overdue"] as const;

type InvoiceWithSettled = { amount: number; payments: { amount: number }[] };

function outstandingOf(inv: InvoiceWithSettled): number {
  const paid = inv.payments.reduce((sum, p) => sum + p.amount, 0);
  return Math.max(inv.amount - paid, 0);
}

// ── List ─────────────────────────────────────────────────────────────────────

export type OrgTenantRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  /** The unit they live in now (active lease), else their most recent one. */
  unit: string | null;
  activeLeases: number;
  totalLeases: number;
  /** Open balance on the leases they are on (shared with any co-tenants). */
  outstanding: number;
};

export async function listOrgTenants(session: SessionContext): Promise<OrgTenantRow[]> {
  const inOrg = { lease: { organizationId: session.organizationId } }; // tenant scope
  const users = await db.user.findMany({
    where: { tenancies: { some: inOrg } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      tenancies: {
        where: inOrg,
        orderBy: { lease: { startDate: "desc" } },
        select: {
          lease: {
            select: {
              status: true,
              unit: { select: { label: true, property: { select: { name: true } } } },
              invoices: {
                where: { status: { in: [...OWING_STATUSES] } },
                select: {
                  amount: true,
                  payments: { where: { status: "succeeded" }, select: { amount: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  return users.map((u) => {
    const leases = u.tenancies.map((t) => t.lease);
    const current = leases.find((l) => l.status === "active") ?? leases[0];
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      unit: current ? `${current.unit.property.name} · ${current.unit.label}` : null,
      activeLeases: leases.filter((l) => l.status === "active").length,
      totalLeases: leases.length,
      outstanding: leases.reduce(
        (sum, l) => sum + l.invoices.reduce((s, inv) => s + outstandingOf(inv), 0),
        0,
      ),
    };
  });
}

// ── Read one (must be a tenant of this org) ──────────────────────────────────

export async function getOrgTenant(session: SessionContext, userId: string) {
  const organizationId = session.organizationId;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      active: true,
      tenancies: {
        where: { lease: { organizationId } },
        orderBy: { lease: { startDate: "desc" } },
        select: {
          isPrimary: true,
          lease: {
            select: {
              id: true,
              status: true,
              startDate: true,
              endDate: true,
              rentAmount: true,
              depositAmount: true,
              occupantCount: true,
              unit: { select: { label: true, property: { select: { name: true } } } },
              tenancies: {
                orderBy: { isPrimary: "desc" },
                select: { userId: true, user: { select: { name: true } } },
              },
            },
          },
        },
      },
    },
  });
  // The ownership assertion: a user with no tenancy on one of THIS org's
  // leases is reported as not found, so staff can't probe global accounts.
  if (!user || user.tenancies.length === 0) {
    throw new NotFoundError("Tenant not found");
  }

  const leaseIds = user.tenancies.map((t) => t.lease.id);

  const [invoices, payments, tickets] = await Promise.all([
    db.rentInvoice.findMany({
      where: { organizationId, leaseId: { in: leaseIds } },
      orderBy: { dueDate: "desc" },
      take: 24,
      select: {
        id: true,
        leaseId: true,
        periodStart: true,
        periodEnd: true,
        dueDate: true,
        amount: true,
        status: true,
        payments: { where: { status: "succeeded" }, select: { amount: true } },
      },
    }),
    db.payment.findMany({
      where: { invoice: { organizationId, leaseId: { in: leaseIds } } },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        id: true,
        amount: true,
        method: true,
        status: true,
        createdAt: true,
        paidAt: true,
        invoice: { select: { periodStart: true, periodEnd: true } },
      },
    }),
    db.maintenanceRequest.findMany({
      where: { organizationId, reportedByUserId: user.id },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        id: true,
        title: true,
        priority: true,
        status: true,
        createdAt: true,
        unit: { select: { label: true, property: { select: { name: true } } } },
      },
    }),
  ]);

  // The balance comes from every owing invoice, not just the 24 listed above.
  const owing = await db.rentInvoice.findMany({
    where: { organizationId, leaseId: { in: leaseIds }, status: { in: [...OWING_STATUSES] } },
    select: {
      amount: true,
      payments: { where: { status: "succeeded" }, select: { amount: true } },
    },
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    active: user.active,
    outstanding: owing.reduce((sum, inv) => sum + outstandingOf(inv), 0),
    leases: user.tenancies.map((t) => ({
      id: t.lease.id,
      status: t.lease.status,
      startDate: t.lease.startDate,
      endDate: t.lease.endDate,
      rentAmount: t.lease.rentAmount,
      depositAmount: t.lease.depositAmount,
      occupantCount: t.lease.occupantCount,
      unit: `${t.lease.unit.property.name} · ${t.lease.unit.label}`,
      isPrimary: t.isPrimary,
      coTenants: t.lease.tenancies
        .filter((c) => c.userId !== user.id)
        .map((c) => ({ id: c.userId, name: c.user.name })),
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      leaseId: inv.leaseId,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      dueDate: inv.dueDate,
      amount: inv.amount,
      status: inv.status,
      outstanding: OWING_STATUSES.some((s) => s === inv.status) ? outstandingOf(inv) : 0,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      method: p.method,
      status: p.status,
      createdAt: p.createdAt,
      paidAt: p.paidAt,
      periodStart: p.invoice.periodStart,
      periodEnd: p.invoice.periodEnd,
    })),
    tickets: tickets.map((r) => ({
      id: r.id,
      title: r.title,
      priority: r.priority,
      status: r.status,
      createdAt: r.createdAt,
      unit: `${r.unit.property.name} · ${r.unit.label}`,
    })),
  };
}
