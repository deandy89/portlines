import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, db: "connected" }, { status: 200 });
  } catch (e) {
    console.error("[health] database check failed:", e);
    return Response.json({ ok: false, db: "disconnected" }, { status: 503 });
  }
}
