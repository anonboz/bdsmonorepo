// THIN route handler: resolve session → gate role → call service → shape
// response. No business logic, no Prisma here.

import { apiSuccess, handleRouteError } from "@/lib/api";
import { getSession, requireRole } from "@/lib/session";
import { removeLeaseOccupant, updateLeaseOccupant } from "@/services/occupant.service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/lease-occupants/:id — edit an occupant profile (owner/landlord). */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    requireRole(session, "owner", "landlord");
    const { id } = await params;
    const body = await req.json();
    return apiSuccess(await updateLeaseOccupant(session, id, body));
  } catch (err) {
    return handleRouteError(err, "Failed to update occupant");
  }
}

/** DELETE /api/lease-occupants/:id — remove an occupant profile (owner/landlord). */
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    requireRole(session, "owner", "landlord");
    const { id } = await params;
    return apiSuccess(await removeLeaseOccupant(session, id));
  } catch (err) {
    return handleRouteError(err, "Failed to remove occupant");
  }
}
