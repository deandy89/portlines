"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { DocumentType, SampleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { createSession, destroySession, generateApiKey, getSession, requireSession, sessionToolContext } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/constants";
import { apiKeyInput, createProformaInvoiceInput, loginInput, orderDeliveryReviewInput, productInput, sampleRequestInput, sampleReviewInput } from "@/lib/schemas";
import { ServiceError } from "@/lib/services/scope";
import { createProduct } from "@/lib/services/catalog";
import { approveOrder, cancelOrder, createOrderWithProforma } from "@/lib/services/orders";
import { advanceMilestone, confirmOrderDelivery } from "@/lib/services/shipments";
import { confirmSampleReceipt, requestSample, updateDocument, updateSampleStatus } from "@/lib/services/documents-samples";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T; fieldErrors?: undefined; error?: undefined }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; message?: undefined; data?: undefined };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof ServiceError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

function zodFail(err: { issues: { path: (string | number)[]; message: string }[] }): { ok: false; error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const i of err.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
  return { ok: false, error: Object.values(fieldErrors)[0] ?? "Invalid input", fieldErrors };
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
};

/* ------------------------------ Auth ------------------------------ */

export async function loginAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = loginInput.safeParse({ email: str(fd, "email") ?? "", password: str(fd, "password") ?? "" });
  if (!parsed.success) return zodFail(parsed.error);
  let user = null;
  try {
    user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
  } catch (e) {
    console.error("[loginAction] database error:", e);
    return { ok: false, error: "Database is unreachable. Start local Postgres (`npm run db:local`) or check DATABASE_URL." };
  }
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) return { ok: false, error: "Invalid email or password." };
  await createSession(user.id);
  redirect("/overview");
}

export async function demoLoginAction(role: "exporter" | "buyer") {
  let user = null;
  try {
    user = await prisma.user.findUnique({ where: { email: DEMO_ACCOUNTS[role].email } });
  } catch (e) {
    console.error("[demoLoginAction] database error:", e);
    redirect("/login?error=db");
  }
  if (!user) redirect("/login?error=seed");
  await createSession(user.id);
  redirect("/overview");
}

export async function switchDemoRoleAction() {
  const me = await getSession();
  await demoLoginAction(me?.role === "EXPORTER_ADMIN" ? "buyer" : "exporter");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/* ------------------------------ Orders ------------------------------ */

export async function createOrderAction(_prev: ActionResult<{ id: string }> | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  const user = await requireSession();
  const parsed = createProformaInvoiceInput.safeParse({
    buyerOrganization: str(fd, "buyerOrganization"),
    items: [{ sku: str(fd, "sku") ?? "", quantityMt: Number(str(fd, "quantityMt") ?? 0) }],
    incoterm: str(fd, "incoterm") ?? "FOB",
    portOfDischarge: str(fd, "portOfDischarge") ?? "",
    paymentTerms: str(fd, "paymentTerms"),
    notes: str(fd, "notes"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  let id: string;
  try {
    const order = await createOrderWithProforma(sessionToolContext(user), parsed.data);
    id = order.id;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/orders/${id}`);
}

export async function approveOrderAction(orderId: string): Promise<ActionResult> {
  const user = await requireSession();
  try {
    await approveOrder(sessionToolContext(user), orderId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Order approved and shipment booked." };
}

export async function cancelOrderAction(orderId: string): Promise<ActionResult> {
  const user = await requireSession();
  try {
    await cancelOrder(sessionToolContext(user), orderId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Order cancelled." };
}

/* ------------------------------ Shipments & documents ------------------------------ */

export async function advanceMilestoneAction(shipmentId: string): Promise<ActionResult> {
  const user = await requireSession();
  try {
    await advanceMilestone(sessionToolContext(user), shipmentId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function confirmOrderDeliveryAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireSession();
  const parsed = orderDeliveryReviewInput.safeParse({
    orderId: str(fd, "orderId"),
    deliveryCondition: str(fd, "deliveryCondition"),
    reviewRating: str(fd, "reviewRating"),
    reviewNotes: str(fd, "reviewNotes"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    await confirmOrderDelivery(sessionToolContext(user), parsed.data);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Delivery confirmed and review recorded. Order marked completed." };
}

export async function documentAction(documentId: string, action: "upload" | "approve"): Promise<ActionResult> {
  const user = await requireSession();
  try {
    await updateDocument(sessionToolContext(user), documentId, action);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ------------------------------ Samples ------------------------------ */

export async function requestSampleAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireSession();
  const parsed = sampleRequestInput.safeParse({
    productId: str(fd, "productId"),
    quantityKg: str(fd, "quantityKg"),
    destinationCountry: str(fd, "destinationCountry"),
    destinationAddress: str(fd, "destinationAddress"),
    notes: str(fd, "notes"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const s = await requestSample(sessionToolContext(user), parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, message: `Sample request ${s.code} sent to the exporter.` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateSampleAction(sampleId: string, status: "APPROVED" | "REJECTED" | "SHIPPED"): Promise<ActionResult> {
  const user = await requireSession();
  try {
    await updateSampleStatus(sessionToolContext(user), sampleId, status);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function confirmSampleReceiptAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireSession();
  const parsed = sampleReviewInput.safeParse({
    sampleId: str(fd, "sampleId"),
    reviewRating: str(fd, "reviewRating"),
    reviewOutcome: str(fd, "reviewOutcome"),
    reviewNotes: str(fd, "reviewNotes"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  try {
    await confirmSampleReceipt(sessionToolContext(user), parsed.data);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Sample receipt confirmed and evaluation saved." };
}

/* ------------------------------ Catalog ------------------------------ */

export async function createProductAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await requireSession();
  const parsed = productInput.safeParse(Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? undefined : v])));
  if (!parsed.success) return zodFail(parsed.error);
  try {
    const p = await createProduct(sessionToolContext(user), parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, message: `${p.name} added to the catalog (${p.sku}).` };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleProductAction(productId: string): Promise<ActionResult> {
  const user = await requireSession();
  if (user.role !== "EXPORTER_ADMIN") return { ok: false, error: "Not allowed." };
  const p = await prisma.product.findFirst({ where: { id: productId, exporterId: user.organizationId } });
  if (!p) return { ok: false, error: "Product not found." };
  await prisma.product.update({ where: { id: p.id }, data: { active: !p.active } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ------------------------------ API keys ------------------------------ */

export async function createApiKeyAction(_prev: ActionResult<{ key: string; name: string; scope: string }> | null, fd: FormData): Promise<ActionResult<{ key: string; name: string; scope: string }>> {
  const user = await requireSession();
  const parsed = apiKeyInput.safeParse({ name: str(fd, "name") ?? "", scope: str(fd, "scope") ?? "READ_ONLY" });
  if (!parsed.success) return zodFail(parsed.error);
  const { key, prefix, keyHash } = generateApiKey();
  await prisma.apiKey.create({
    data: { name: parsed.data.name, scope: parsed.data.scope, prefix, keyHash, userId: user.id, organizationId: user.organizationId },
  });
  revalidatePath("/integrations");
  return { ok: true, data: { key, name: parsed.data.name, scope: parsed.data.scope } };
}

export async function revokeApiKeyAction(keyId: string): Promise<ActionResult> {
  const user = await requireSession();
  const res = await prisma.apiKey.updateMany({
    where: { id: keyId, organizationId: user.organizationId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (!res.count) return { ok: false, error: "Key not found or already revoked." };
  revalidatePath("/integrations");
  return { ok: true };
}
