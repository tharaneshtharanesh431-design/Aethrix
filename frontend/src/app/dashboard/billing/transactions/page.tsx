"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";
import {
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useBillingOverview, useCurrentOrganization } from "@/lib/api/use-platform-data";

type InvoiceItem = {
  id: string;
  invoice_number: string;
  status: string;
  currency: string;
  amount_usd: number;
  period_start?: string;
  period_end?: string;
  line_items?: Array<Record<string, unknown>>;
  issued_at: string;
};

export default function BillingTransactionsPage() {
  const router = useRouter();
  const billingQuery = useBillingOverview();
  const orgQuery = useCurrentOrganization();
  const [searchText, setSearchText] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceItem | null>(
    null
  );

  const data = billingQuery.data;
  const invoices = React.useMemo(() => {
    const raw = (data?.invoices ?? []) as InvoiceItem[];
    const needle = searchText.trim().toLowerCase();
    return raw.filter((inv) => {
      if (statusFilter && inv.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        inv.invoice_number.toLowerCase().includes(needle) ||
        inv.id.toLowerCase().includes(needle) ||
        inv.status.toLowerCase().includes(needle)
      );
    });
  }, [data?.invoices, searchText, statusFilter]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <ModulePageHeader
          eyebrow="Administration · Billing Transactions"
          title="Transaction & Invoice History"
          description={`Organization-scoped invoice ledger for ${
            orgQuery.data?.organization.name || "Active Organization"
          } (${orgQuery.data?.role || "VIEWER"} scope).`}
        />
        <Link href="/dashboard/billing">
          <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Billing</span>
          </Button>
        </Link>
      </div>

      <div
        className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs ${
          data?.payment_provider_configured
            ? "border-[#34d399]/30 bg-[#05231b]/70 text-[#6ee7b7]"
            : "border-[#fbbf24]/28 bg-[#181207]/75 text-[#fde68a]"
        }`}
      >
        {data?.payment_provider_configured ? (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-white">
            Gateway Status:{" "}
            {data?.payment_provider_configured
              ? data.payment_provider.toUpperCase()
              : "NOT CONFIGURED"}
          </div>
          <p className="mt-1 leading-relaxed">
            {data?.payment_provider_configured
              ? `Payment gateway active (${data.payment_provider}).`
              : "No external payment gateway is configured. Settled gateway charge logs require backend /api/v1/billing/transactions and provider webhook integration; tracked database invoices appear below."}
          </p>
        </div>
      </div>

      <DashboardPanel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#84b3ff]/14 pb-3">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Organization Invoices ({invoices.length})
            </h2>
          </div>
          <Link href="/pricing" className="text-xs text-[#9ec5ff] hover:text-white">
            Compare Plans →
          </Link>
        </div>

        <DataTable<InvoiceItem>
          rows={invoices}
          rowKey={(i) => i.id}
          pageSize={10}
          loading={billingQuery.isLoading}
          searchValue={searchText}
          onSearchChange={setSearchText}
          searchPlaceholder="Search invoice number or transaction ID..."
          onRowClick={(inv) => setSelectedInvoice(inv)}
          emptyState="No billing invoices or transaction records generated for this organization yet."
          filterSlot={
            <select
              aria-label="Filter transaction status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
            >
              <option value="">All Statuses</option>
              <option value="PROVIDER_NOT_CONFIGURED">PROVIDER_NOT_CONFIGURED</option>
              <option value="DRAFT_ESTIMATE">DRAFT_ESTIMATE</option>
              <option value="PAID">PAID</option>
            </select>
          }
          columns={[
            {
              key: "number",
              header: "Invoice / Reference ID",
              sortValue: (i) => i.invoice_number,
              render: (i) => (
                <div>
                  <div className="font-mono font-semibold text-white">{i.invoice_number}</div>
                  <div className="font-mono text-[10px] text-[#7e98c4]">{i.id}</div>
                </div>
              ),
            },
            {
              key: "issued",
              header: "Date Issued",
              sortValue: (i) => i.issued_at,
              render: (i) => (
                <span className="font-mono text-[#a9cbff]">
                  {new Date(i.issued_at).toLocaleString()}
                </span>
              ),
            },
            {
              key: "amount",
              header: "Amount",
              sortValue: (i) => i.amount_usd,
              render: (i) => (
                <span className="font-mono text-white">
                  ${i.amount_usd.toFixed(2)} {i.currency}
                </span>
              ),
            },
            {
              key: "status",
              header: "Status & Action",
              sortValue: (i) => i.status,
              render: (i) => (
                <div
                  className="flex items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="rounded-full border border-[#fbbf24]/25 bg-[#1b1407] px-2 py-0.5 font-mono text-[10px] text-[#fde68a]">
                    {i.status}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      router.push(
                        `/checkout/payment-method?invoice_id=${encodeURIComponent(
                          i.id
                        )}&plan=${encodeURIComponent(data?.plan.code ?? "starter")}`
                      )
                    }
                    className="h-7 rounded-lg px-2 text-[10px]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Inspect / Pay</span>
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </DashboardPanel>

      <ModalDialog
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        title={selectedInvoice?.invoice_number ?? "Transaction Details"}
        description={selectedInvoice ? `Record ID: ${selectedInvoice.id}` : undefined}
        className="max-w-lg"
      >
        {selectedInvoice ? (
          <div className="space-y-3 text-xs text-[#a6bad9]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Amount</span>
                <span className="font-mono text-white">
                  ${selectedInvoice.amount_usd.toFixed(2)} {selectedInvoice.currency}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Status</span>
                <span className="font-mono text-[#00D9FF]">{selectedInvoice.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Plan Context</span>
                <span className="font-mono text-[#a9cbff]">
                  {data?.plan.name ?? "Workspace Plan"}
                </span>
              </div>
            </div>
            {selectedInvoice.line_items ? (
              <pre className="max-h-44 overflow-auto rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3 font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(selectedInvoice.line_items, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
