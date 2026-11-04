import type { BillingLine, Contract } from "@/components/contracts/AddContractDialog";
import type { Customer } from "@/components/customers/AddCustomerDialog";
import { COMPANY } from "@/lib/company";
import { todayISO } from "@/lib/dates";

const round2 = (n: number) => Math.round(n * 100) / 100;

export type InvoiceLine = {
  description: string;
  detail?: string;
  /** e.g. "30 days" */
  quantity: string;
  rate: number | null;
  amount: number;
};

export type Invoice = {
  number: string;
  date: string;
  status: "UNPAID" | "PART PAID" | "PAID";
  customer: { name: string; contactPerson: string; phone: string; address: string; gst: string };
  contractNo: string;
  site: string;
  period: { from: string; to: string } | null;
  lines: InvoiceLine[];
  materials: string;
  subtotal: number;
  cgst: number;
  sgst: number;
  total: number;
  paid: number;
  /** Written off by waivers (shown under the payments) */
  waived: number;
  balance: number;
  payments: { date: string; method: string; amount: number; voided: boolean }[];
  waivers: { date: string; amount: number; reason: string; voided: boolean }[];
};

/** What an invoice shows apart from its number, date and payments: kept with the invoice when it is first viewed. */
export type InvoiceSnapshot = Pick<Invoice, "customer" | "contractNo" | "site" | "period" | "lines" | "materials" | "subtotal" | "cgst" | "sgst" | "total">;

/** An invoice as issued and stored by the backend: its number and date never change. */
export type StoredInvoice = { id: number; lineKey: string; number: string; invoiceDate: string; snapshot: InvoiceSnapshot };

export function invoiceSnapshot(i: Invoice): InvoiceSnapshot {
  const { customer, contractNo, site, period, lines, materials, subtotal, cgst, sgst, total } = i;
  return { customer, contractNo, site, period, lines, materials, subtotal, cgst, sgst, total };
}

/** "2026-27" for a date: the financial year runs April to March. */
function financialYear(iso: string) {
  const [y, m] = iso.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;

/**
 * What one invoice shows: one billing line of a contract (a month, the extended period, or the
 * loading/unloading charges), each on its own invoice. Built from the contract as it is now.
 */
export function buildInvoice(contract: Contract, customer: Customer | undefined, lineKey: string, stored?: StoredInvoice): Invoice | null {
  const periods = contract.finalBreakdown.length ? contract.finalBreakdown : contract.breakdown;
  const keys = [lineKey];
  const billing = keys.map((k) => contract.billingLines.find((l) => l.key === k)).filter((l): l is BillingLine => Boolean(l));
  if (billing.length === 0) return null;

  const lines: InvoiceLine[] = [];
  let period: Invoice["period"] = null;
  for (const l of billing) {
    if (l.key === "loading") {
      lines.push({ description: "Loading / unloading charges", detail: "Charged once for the contract", quantity: "1", rate: l.amount, amount: l.amount });
    } else if (l.key === "extension") {
      const days = contract.extendedDays;
      period = contract.extensionStart && contract.extensionEnd ? { from: contract.extensionStart, to: contract.extensionEnd } : null;
      lines.push({ description: "Hire of materials: extended period", quantity: `${days} day${days === 1 ? "" : "s"}`, rate: days ? round2(l.amount / days) : null, amount: l.amount });
    } else {
      const p = periods[Number(l.key) - 1];
      if (!p) continue;
      period = { from: p.from, to: p.to };
      // a month cut short by the end of the work is billed for the days worked
      const worked = p.cost > 0 && Math.abs(l.amount - p.cost) > 0.01 ? Math.round((l.amount / p.cost) * p.days) : p.days;
      const rate = worked ? round2(l.amount / worked) : null;
      const label = periods.length > 1 ? `${ordinal(Number(l.key))} month` : p.label;
      lines.push({
        description: `Hire of materials: ${label}`,
        detail: worked < p.days ? `Billed for ${worked} of ${p.days} days worked` : undefined,
        quantity: `${worked} days`,
        rate,
        amount: l.amount,
      });
    }
  }
  if (lines.length === 0) return null;

  const subtotal = round2(billing.reduce((s, l) => s + l.amount, 0));
  const tax = round2((subtotal * COMPANY.gstRate) / 100 / 2);
  const total = round2(subtotal + tax * 2);
  const paid = round2(billing.reduce((s, l) => s + l.paid + l.creditIn, 0));
  const waived = round2(billing.reduce((s, l) => s + l.waived, 0));
  const balance = round2(Math.max(total - paid - waived, 0));
  const date = todayISO();
  const mark = lineKey === "extension" ? "EXT" : lineKey === "loading" ? "LD" : `M${lineKey}`;

  const live: Invoice = {
    number: `RC/${financialYear(date)}/${String(contract.id).padStart(3, "0")}-${mark}`,
    date,
    status: balance <= 0.005 ? "PAID" : paid > 0.005 ? "PART PAID" : "UNPAID",
    customer: {
      name: customer?.name ?? contract.customerName,
      contactPerson: customer?.contactPerson ?? "",
      phone: customer?.phone ?? "",
      address: customer?.address ?? "",
      gst: customer?.gst ?? "",
    },
    contractNo: `Contract #${contract.id}`,
    site: contract.siteAddress,
    period,
    lines,
    materials: lineKey === "loading" ? "" : contract.materials.map((m) => `${m.name} ${m.dispatchedQuantity ?? m.quantity}`).join(" · "),
    subtotal,
    cgst: tax,
    sgst: tax,
    total,
    paid,
    waived,
    balance,
    payments: contract.payments
      .filter((p) => keys.includes(p.line))
      .map((p) => ({ date: p.paidOn, method: p.method ?? "", amount: p.amount, voided: p.voided })),
    waivers: contract.waivers
      .filter((w) => keys.includes(w.line))
      .map((w) => ({ date: w.waivedOn, amount: w.amount, reason: w.reason, voided: w.voided })),
  };
  if (!stored) return live;
  // an issued invoice keeps its number, date and what it billed; only what has been paid is read live
  const left = round2(Math.max(stored.snapshot.total - live.paid - live.waived, 0));
  return {
    ...live,
    ...stored.snapshot,
    number: stored.number,
    date: stored.invoiceDate,
    balance: left,
    status: left <= 0.005 ? "PAID" : live.paid + live.waived > 0.005 ? "PART PAID" : "UNPAID",
  };
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ""));
  else if (n > 0) parts.push(ONES[n]);
  return parts.join(" ");
}

/** An amount in words the Indian way (lakh, crore): 55285.71 -> "Fifty-five thousand two hundred eighty-five rupees and seventy-one paise". */
export function amountInWords(amount: number): string {
  const rupees = Math.floor(amount + 1e-9);
  const paise = Math.round((amount - rupees) * 100);
  const units: [number, string][] = [[10_000_000, "crore"], [100_000, "lakh"], [1000, "thousand"]];
  let rest = rupees;
  const words: string[] = [];
  for (const [size, name] of units) {
    if (rest >= size) {
      words.push(`${below1000(Math.floor(rest / size))} ${name}`);
      rest %= size;
    }
  }
  if (rest > 0) words.push(below1000(rest));
  const rupeeText = words.length ? words.join(" ") : "zero";
  const text = `${rupeeText} rupees${paise ? ` and ${below1000(paise)} paise` : ""}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
