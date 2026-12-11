import { PrismaClient, type Prisma } from "@prisma/client";
export const db = new PrismaClient();
export async function event(
  tx: Prisma.TransactionClient,
  taskId: string,
  kind: string,
  payload: Prisma.InputJsonObject = {},
) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(81926411)`;
  await tx.event.create({ data: { taskId, kind, payload } });
}
