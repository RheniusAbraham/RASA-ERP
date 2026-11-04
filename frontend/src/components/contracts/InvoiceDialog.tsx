"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import type { Contract } from "./AddContractDialog";
import { COMPANY } from "@/lib/company";
import { formatDate } from "@/lib/dates";
import { amountInWords, buildInvoice, invoiceSnapshot, type Invoice } from "@/lib/invoice";
import { useData } from "@/lib/store";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rupees = (n: number) => `₹${money.format(n)}`;

/** The invoice page itself: always ivory paper and dark ink, in both themes, so it prints the same everywhere. */
export function InvoicePaper({ invoice }: { invoice: Invoice }) {
  const bank = COMPANY.bank;
  const hasBank = Object.values(bank).some(Boolean);
  const contact = [COMPANY.address, COMPANY.phone, COMPANY.email].filter(Boolean);
  return (
    <article className="invoice-paper" aria-label={`Invoice ${invoice.number}`}>
      <span className="invoice-tick tl" aria-hidden />
      <span className="invoice-tick tr" aria-hidden />
      <span className="invoice-tick bl" aria-hidden />
      <span className="invoice-tick br" aria-hidden />

      <header className="invoice-head">
        <div>
          <h1 className="invoice-brand">{COMPANY.name}</h1>
          <p className="invoice-tagline">{COMPANY.tagline}</p>
          {contact.map((c) => (
            <p key={c} className="invoice-small">{c}</p>
          ))}
          {COMPANY.gstin && <p className="invoice-small">GSTIN {COMPANY.gstin}</p>}
        </div>
        <div className="invoice-title-block">
          <div className="invoice-title-row">
            <h2 className="invoice-title">{COMPANY.gstRate > 0 ? "TAX INVOICE" : "INVOICE"}</h2>
            <span className="invoice-stamp" data-status={invoice.status}>{invoice.status}</span>
          </div>
          <span className="invoice-gold-rule" aria-hidden />
          <dl className="invoice-meta">
            <dt>Invoice No</dt>
            <dd>{invoice.number}</dd>
            <dt>Date</dt>
            <dd>{formatDate(invoice.date)}</dd>
            <dt>Due</dt>
            <dd>On receipt</dd>
          </dl>
        </div>
      </header>

      <section className="invoice-parties">
        <div>
          <h3 className="invoice-label">Bill To</h3>
          <p className="invoice-strong">{invoice.customer.name}</p>
          {invoice.customer.contactPerson && <p>{invoice.customer.contactPerson}</p>}
          {invoice.customer.phone && <p>{invoice.customer.phone}</p>}
          {invoice.customer.address && <p className="invoice-wrap">{invoice.customer.address}</p>}
          {invoice.customer.gst && <p>GSTIN {invoice.customer.gst}</p>}
        </div>
        <div>
          <h3 className="invoice-label">Contract</h3>
          <p className="invoice-strong">{invoice.contractNo}</p>
          {invoice.period && (
            <p>
              {formatDate(invoice.period.from)} to {formatDate(invoice.period.to)}
            </p>
          )}
          {invoice.site && <p className="invoice-wrap">Site: {invoice.site}</p>}
        </div>
      </section>

      <table className="invoice-lines">
        <thead>
          <tr>
            <th className="num">#</th>
            <th>Description</th>
            <th className="right">Qty</th>
            <th className="right">Rate</th>
            <th className="right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((l, i) => (
            <tr key={i}>
              <td className="num">{i + 1}</td>
              <td>
                {l.description}
                {l.detail && <span className="invoice-sub">{l.detail}</span>}
                {i === 0 && invoice.materials && <span className="invoice-sub">Materials on hire: {invoice.materials}</span>}
              </td>
              <td className="right">{l.quantity}</td>
              <td className="right">{l.rate === null ? "" : rupees(l.rate)}</td>
              <td className="right">{rupees(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="invoice-totals">
        <dl>
          <dt>Subtotal</dt>
          <dd>{rupees(invoice.subtotal)}</dd>
          {COMPANY.gstRate > 0 && (
            <>
              <dt>CGST {COMPANY.gstRate / 2}%</dt>
              <dd>{rupees(invoice.cgst)}</dd>
              <dt>SGST {COMPANY.gstRate / 2}%</dt>
              <dd>{rupees(invoice.sgst)}</dd>
            </>
          )}
          <dt className="strong">Total</dt>
          <dd className="strong">{rupees(invoice.total)}</dd>
          <dt>Paid</dt>
          <dd>{rupees(invoice.paid)}</dd>
          {invoice.waived > 0 && (
            <>
              <dt>Waived</dt>
              <dd>{rupees(invoice.waived)}</dd>
            </>
          )}
        </dl>
        <div className="invoice-balance">
          <span>Balance Due</span>
          <strong>{rupees(invoice.balance)}</strong>
        </div>
      </section>

      <p className="invoice-words">
        <span className="invoice-label">Amount in words</span> {amountInWords(invoice.total)}
      </p>

      {(hasBank || invoice.payments.length > 0 || invoice.waivers.length > 0) && (
        <section className="invoice-foot-grid">
          {hasBank && (
            <div>
              <h3 className="invoice-label">Bank Details</h3>
              {bank.accountHolder && <p>{bank.accountHolder}</p>}
              {(bank.name || bank.branch) && <p>{[bank.name, bank.branch].filter(Boolean).join(", ")}</p>}
              {bank.accountNumber && <p>A/c {bank.accountNumber}</p>}
              {bank.ifsc && <p>IFSC {bank.ifsc}</p>}
            </div>
          )}
          {(invoice.payments.length > 0 || invoice.waivers.length > 0) && (
            <div>
              <h3 className="invoice-label">Payments Received</h3>
              {invoice.payments.map((p, i) => (
                <p key={i} className={p.voided ? "invoice-voided" : undefined}>
                  {formatDate(p.date)}
                  {p.method && ` · ${p.method}`} · {rupees(p.amount)}
                  {p.voided && " (voided)"}
                </p>
              ))}
              {invoice.waivers.map((w, i) => (
                <p key={`w${i}`} className={w.voided ? "invoice-voided" : undefined}>
                  {formatDate(w.date)} · Balance waived · {rupees(w.amount)}
                  {w.voided && " (voided)"}
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      <footer className="invoice-footer">
        <ul className="invoice-terms">
          {COMPANY.terms.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <div className="invoice-sign">
          <span aria-hidden />
          Authorised signatory
        </div>
      </footer>
    </article>
  );
}

type Props = { contract: Contract; lineKey: string | null; onClose: () => void };

/** Renders the invoice on a fixed A4 sheet off-screen and saves it as a PDF file. */
async function downloadPdf(paper: HTMLElement, fileName: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const host = document.createElement("div");
  host.className = "invoice-capture-host";
  const clone = paper.cloneNode(true) as HTMLElement;
  clone.classList.add("invoice-capture");
  clone.style.fontFamily = getComputedStyle(paper).fontFamily;
  await document.fonts.ready;
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    const canvas = await html2canvas(clone, { scale: 2.5, backgroundColor: null, useCORS: true });
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 210, 297, undefined, "FAST");
    pdf.save(fileName);
  } finally {
    host.remove();
  }
}

/** Opens one month's invoice in a window inside the software, ready to print or save as a PDF. */
export default function InvoiceDialog({ contract, lineKey, onClose }: Props) {
  const { customers, saveInvoice } = useData();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const customer = customers.find((c) => c.id === contract.customerId);
  // what the bill says now, and the invoice already issued for it (if any)
  const live = lineKey ? buildInvoice(contract, customer, lineKey) : null;
  const stored = lineKey ? contract.invoices.find((i) => i.lineKey === lineKey) : undefined;
  const invoice = lineKey && stored ? buildInvoice(contract, customer, lineKey, stored) : null;
  const [failed, setFailed] = useState(false);
  const wanted = live && (!stored || Math.abs(stored.snapshot.subtotal - live.subtotal) > 0.005) ? `${lineKey}:${live.subtotal}` : null;

  // The first view issues the invoice (its number and date are fixed from then on); a changed bill refreshes what it shows
  useEffect(() => {
    if (!wanted || !live || !lineKey) return;
    saveInvoice(contract.id, lineKey, invoiceSnapshot(live)).then(() => setFailed(false), () => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lineKey && !dialog.open) dialog.showModal();
    if (!lineKey && dialog.open) dialog.close();
  }, [lineKey]);

  return (
    <dialog
      ref={dialogRef}
      className="dialog invoice-dialog"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-header">
          <h2 className="dialog-title">{invoice ? `Invoice ${invoice.number}` : "Invoice"}</h2>
          <div className="file-viewer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving || !invoice}
              onClick={async () => {
                const paper = dialogRef.current?.querySelector<HTMLElement>(".invoice-paper");
                if (!paper || !invoice) return;
                setSaving(true);
                try {
                  await downloadPdf(paper, `Invoice ${invoice.number.replaceAll("/", "-")}.pdf`);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <Download size={14} strokeWidth={1.75} /> {saving ? "Preparing…" : "Download PDF"}
            </button>
            <button type="button" className="header-icon dialog-close" aria-label="Close" onClick={onClose}>
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="invoice-stage">
          {invoice && <InvoicePaper invoice={invoice} />}
          {!invoice && lineKey && <p className="breakdown-hint">{failed ? "The invoice could not be created. Try again." : "Preparing the invoice…"}</p>}
        </div>
      </div>
    </dialog>
  );
}
