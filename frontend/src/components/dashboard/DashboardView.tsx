"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { AlertTriangle, ArrowUpRight, CalendarClock, FileSignature, IndianRupee, Warehouse } from "lucide-react";
import { useData } from "@/lib/store";
import { api } from "@/lib/api";
import { availableInYard } from "@/lib/stock";
import { CURRENT_USER } from "@/lib/company";
import { daysUntil, formatDate } from "@/lib/dates";
import type { Contract } from "@/components/contracts/AddContractDialog";

const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-IN");
const rupees = (n: number) => `₹${money.format(n)}`;
const spring = { type: "spring", stiffness: 140, damping: 24 } as const;

const STAGES = ["Estimated", "Dispatched", "Deployed", "Concluded", "Closed"] as const;
const STAGE_COLOR: Record<(typeof STAGES)[number], string> = {
  Estimated: "var(--line-strong)",
  Dispatched: "var(--accent)",
  Deployed: "var(--ink)",
  Concluded: "var(--green)",
  Closed: "var(--text-faint)",
};

/** A number that counts up to its value when the page opens. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const motionValue = useMotionValue(0);
  const text = useTransform(motionValue, (v) => format(Math.round(v)));
  useEffect(() => {
    const controls = animate(motionValue, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, motionValue]);
  return <motion.span>{text}</motion.span>;
}

/** A thin bar that grows to `part` of `whole`. */
function Bar({ part, whole, color = "var(--primary)", delay = 0 }: { part: number; whole: number; color?: string; delay?: number }) {
  const pct = whole > 0 ? Math.min(Math.max(part / whole, 0), 1) * 100 : 0;
  return (
    <div className="dash-bar">
      <motion.span style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ ...spring, delay }} />
    </div>
  );
}

function Card({ i, className = "", children }: { i: number; className?: string; children: React.ReactNode }) {
  return (
    <section className={`bento-card dash-card ${className}`} style={{ "--i": i } as React.CSSProperties}>
      {children}
    </section>
  );
}

function Head({ title, href }: { title: string; href?: string }) {
  return (
    <div className="dash-head">
      <h2>{title}</h2>
      {href && (
        <Link href={href} className="dash-more" aria-label={`Open ${title}`}>
          <ArrowUpRight size={16} strokeWidth={1.75} />
        </Link>
      )}
    </div>
  );
}

function Tile({
  i,
  href,
  icon,
  label,
  value,
  format = (n) => count.format(n),
  note,
  tone,
}: {
  i: number;
  href: string;
  icon: React.ReactNode;
  label: string;
  value: number;
  format?: (n: number) => string;
  note: string;
  tone?: "warn";
}) {
  return (
    <Link href={href} className="bento-card dash-card dash-tile" data-tone={tone} style={{ "--i": i } as React.CSSProperties}>
      <span className="dash-tile-icon">{icon}</span>
      <span className="bento-label">{label}</span>
      <strong className="dash-number">
        <CountUp value={value} format={format} />
      </strong>
      <small>{note}</small>
    </Link>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

type WaitingLot = { daysWaiting: number };

export default function DashboardView() {
  const { contracts, materials } = useData();
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let current = true;
    api
      .get<WaitingLot[]>("/materials/lots/waiting")
      .then((rows) => current && setWaiting(rows.filter((r) => r.daysWaiting >= 7).length))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [contracts, materials]);

  const by = (s: Contract["status"]) => contracts.filter((c) => c.status === s);
  const running = [...by("Dispatched"), ...by("Deployed")];
  const live = contracts.filter((c) => c.status === "Deployed" || c.status === "Concluded");
  const outstanding = live.reduce((s, c) => s + c.totalOutstanding, 0);
  const received = live.reduce((s, c) => s + c.totalReceived, 0);
  const billed = live.reduce((s, c) => s + c.totalBilled, 0);
  const overdue = by("Deployed").filter((c) => (c.extensionElapsedDays ?? 0) > 0);
  const attention = overdue.length + waiting;

  const stock = materials.map((m) => {
    const available = availableInYard(m, contracts);
    const owned = m.totalQuantityOwned - m.lost;
    return { m, owned, available, inUse: Math.max(owned - m.damaged - m.elsewhere - available, 0) };
  });
  const yard = stock.reduce((s, x) => s + x.available, 0);
  const damaged = materials.reduce((s, m) => s + m.damaged, 0);
  const lost = materials.reduce((s, m) => s + m.lost, 0);

  const recent = contracts
    .flatMap((c) => c.payments.filter((p) => !p.voided).map((p) => ({ ...p, customer: c.customerName })))
    .sort((a, b) => (b.paidOn + b.createdAt).localeCompare(a.paidOn + a.createdAt))
    .slice(0, 5);
  const starting = by("Dispatched").filter((c) => daysUntil(c.startDate) >= 0 && daysUntil(c.startDate) <= 7);
  const ending = by("Deployed").filter((c) => daysUntil(c.endDate) >= 0 && daysUntil(c.endDate) <= 7);
  const toClose = by("Concluded");
  const soon = [
    ...starting.map((c) => ({ c, kind: "Starts", iso: c.startDate })),
    ...ending.map((c) => ({ c, kind: "Ends", iso: c.endDate })),
  ];

  const when = (iso: string) => {
    const d = daysUntil(iso);
    return d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;
  };

  return (
    <div className="dash">
      <Card i={1} className="dash-hello">
        <h2>{greeting()}, {CURRENT_USER.name}</h2>
        <p>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </Card>

      <div className="dash-tiles">
        <Tile i={2} href="/manage-contracts" icon={<FileSignature size={18} strokeWidth={1.75} />} label="Running contracts" value={running.length} note={`${by("Estimated").length} estimated`} />
        <Tile i={3} href="/manage-contracts" icon={<IndianRupee size={18} strokeWidth={1.75} />} label="Money outstanding" value={outstanding} format={(n) => rupees(n)} note={`${rupees(received)} received`} />
        <Tile
          i={4}
          href="/manage-contracts"
          icon={<AlertTriangle size={18} strokeWidth={1.75} />}
          label="Needs attention"
          value={attention}
          tone={attention > 0 ? "warn" : undefined}
          note={attention === 0 ? "All clear" : `${overdue.length} overdue · ${waiting} lots waiting`}
        />
        <Tile i={5} href="/materials" icon={<Warehouse size={18} strokeWidth={1.75} />} label="Yard stock" value={yard} note={`${count.format(damaged)} damaged · ${count.format(lost)} lost`} />
      </div>

      <div className="dash-row">
        <Card i={6}>
          <Head title="Contracts by stage" href="/manage-contracts" />
          {contracts.length === 0 ? (
            <p className="dash-empty">No contracts yet.</p>
          ) : (
            <>
              <div className="dash-stages" role="img" aria-label="Contracts by stage">
                {STAGES.map((s, i) => {
                  const n = by(s).length;
                  return (
                    n > 0 && (
                      <motion.span key={s} style={{ background: STAGE_COLOR[s] }} initial={{ flexGrow: 0 }} animate={{ flexGrow: n }} transition={{ ...spring, delay: 0.3 + i * 0.07 }} />
                    )
                  );
                })}
              </div>
              <ul className="dash-legend">
                {STAGES.map((s) => (
                  <li key={s}>
                    <i style={{ background: STAGE_COLOR[s] }} />
                    <span>{s}</span>
                    <strong>{by(s).length}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card i={7}>
          <Head title="Payments" href="/manage-contracts" />
          <div className="dash-pay">
            <strong>{rupees(received)}</strong>
            <span>received of {rupees(billed)} billed</span>
          </div>
          <Bar part={received} whole={billed} color="var(--success)" delay={0.4} />
          {recent.length === 0 ? (
            <p className="dash-empty">No payments recorded yet.</p>
          ) : (
            <ul className="dash-list">
              {recent.map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.5 + i * 0.06 }}>
                  <span>
                    {p.customer}
                    <small>{formatDate(p.paidOn)}</small>
                  </span>
                  <strong>{rupees(p.amount)}</strong>
                </motion.li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="dash-row dash-row-3">
        <Card i={8}>
          <Head title="Starting and ending soon" href="/manage-contracts" />
          {soon.length === 0 ? (
            <p className="dash-empty">Nothing starts or ends in the next 7 days.</p>
          ) : (
            <ul className="dash-list">
              {soon.map(({ c, kind, iso }) => (
                <li key={`${kind}-${c.id}`}>
                  <span>
                    {c.customerName}
                    <small>
                      <CalendarClock size={11} /> {kind} {formatDate(iso)}
                    </small>
                  </span>
                  <em className="dash-chip">{when(iso)}</em>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card i={9}>
          <Head title="Materials" href="/materials" />
          {stock.length === 0 ? (
            <p className="dash-empty">No materials yet.</p>
          ) : (
            <ul className="dash-mats">
              {stock.map(({ m, owned, available, inUse }, i) => (
                <li key={m.id}>
                  <div>
                    <strong>{m.name}</strong>
                    <small>
                      {count.format(available)} of {count.format(owned)} {m.quantityUnit} in the yard
                    </small>
                  </div>
                  <Bar part={inUse} whole={owned} delay={0.4 + i * 0.08} />
                  <small>
                    {count.format(inUse)} in use · {count.format(m.elsewhere)} elsewhere
                  </small>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card i={10}>
          <Head title="Waiting to be closed" href="/manage-contracts" />
          {toClose.length === 0 ? (
            <p className="dash-empty">No concluded contracts are waiting.</p>
          ) : (
            <ul className="dash-list">
              {toClose.map((c) => (
                <li key={c.id}>
                  <span>
                    {c.customerName}
                    <small>{c.totalOutstanding > 0.01 ? "Payment due before closing" : "Paid: ready to close"}</small>
                  </span>
                  <strong data-owing={c.totalOutstanding > 0.01}>{c.totalOutstanding > 0.01 ? rupees(c.totalOutstanding) : "Ready"}</strong>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
