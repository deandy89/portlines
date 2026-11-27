import Link from "next/link";
import { Upload } from "lucide-react";
import { ActionButton } from "@/components/dashboard/action-button";
import { ConfirmOrderDeliveryDialog } from "@/components/dashboard/confirm-delivery-dialog";
import { advanceMilestoneAction, documentAction } from "@/app/actions";
import { bolReadyState, docsReadyState } from "@/lib/services/shipments";
import { MILESTONE_STEPS } from "@/lib/constants";

interface DocRef {
  id: string;
  type: string;
  status: string;
}

interface Props {
  shipmentId: string;
  orderId: string;
  orderCode: string;
  isExporter: boolean;
  nextStep: string | null;
  documents: DocRef[];
  linkToOrder?: boolean;
}

/** Shared step-action renderer for both Shipment cards and Order detail. */
export function ShipmentNextAction({ shipmentId, orderId, orderCode, isExporter, nextStep, documents, linkToOrder = false }: Props) {
  if (!nextStep) return null;

  if (nextStep === "DOCS_READY") {
    const state = docsReadyState(documents);
    if (!isExporter) {
      return state === "AWAITING_BUYER" ? (
        linkToOrder ? (
          <Link href={`/orders/${orderId}`} className="text-xs font-medium text-primary hover:underline">
            Review &amp; approve documents →
          </Link>
        ) : (
          <span className="text-xs font-medium text-primary">Review PDFs in Generated documents &amp; approve in Document status →</span>
        )
      ) : (
        <span className="text-xs text-ink-muted">Waiting for exporter to upload compliance documents</span>
      );
    }

    const missing = documents.filter(
      (d) => (d.type === "PHYTOSANITARY" || d.type === "CERTIFICATE_OF_ORIGIN") && d.status === "MISSING",
    );
    if (missing.length > 0) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          {missing.map((d) => (
            <ActionButton key={d.id} size="sm" variant="outline" pendingLabel="Uploading…" action={documentAction.bind(null, d.id, "upload")}>
              <Upload /> {d.type === "PHYTOSANITARY" ? "Upload Phytosanitary" : "Upload Certificate of Origin"}
            </ActionButton>
          ))}
        </div>
      );
    }
    return <span className="text-xs font-medium text-primary">Waiting for buyer to approve documents (advances automatically)</span>;
  }

  if (nextStep === "BILL_OF_LADING_ISSUED") {
    const state = bolReadyState(documents);
    if (!isExporter) {
      return state === "AWAITING_BUYER" ? (
        linkToOrder ? (
          <Link href={`/orders/${orderId}`} className="text-xs font-medium text-primary hover:underline">
            Review &amp; approve Bill of Lading →
          </Link>
        ) : (
          <span className="text-xs font-medium text-primary">Review Bill of Lading PDF &amp; approve in Document status →</span>
        )
      ) : (
        <span className="text-xs text-ink-muted">Waiting for exporter to upload Bill of Lading</span>
      );
    }
    const bol = documents.find((d) => d.type === "BILL_OF_LADING");
    if (bol && bol.status === "MISSING") {
      return (
        <ActionButton size="sm" variant="outline" pendingLabel="Uploading…" action={documentAction.bind(null, bol.id, "upload")}>
          <Upload /> Upload Bill of Lading
        </ActionButton>
      );
    }
    return <span className="text-xs font-medium text-primary">Waiting for buyer to approve Bill of Lading (moves to In Transit automatically)</span>;
  }

  if (nextStep === "GOODS_RECEIVED") {
    if (!isExporter) {
      return <ConfirmOrderDeliveryDialog orderId={orderId} orderCode={orderCode} />;
    }
    return <span className="text-xs text-ink-muted">In transit — waiting for buyer to confirm receipt &amp; review</span>;
  }

  // Remaining operational milestone handled by exporter (e.g. CUSTOMS_CLEARANCE)
  if (!isExporter) {
    return <span className="text-xs text-ink-muted">In progress with exporter</span>;
  }
  const label = MILESTONE_STEPS.find((m) => m.key === nextStep)?.label ?? nextStep;
  return (
    <ActionButton size="sm" variant={linkToOrder ? "soft" : "default"} action={advanceMilestoneAction.bind(null, shipmentId)}>
      Mark “{label}” complete
    </ActionButton>
  );
}
