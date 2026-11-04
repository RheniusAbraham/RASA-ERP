"use client";

import { Plus, Truck, UserRound, X } from "lucide-react";
import Combobox from "@/components/ui/Combobox";
import { useData } from "@/lib/store";
import { DOCUMENTS } from "@/lib/fleet-options";
import { daysUntil, todayISO } from "@/lib/dates";

/** One truck and its driver, as picked in the lists (by label). */
export type TripRow = { truck: string; driver: string };
export type TripChoice = { truckId: number; driverId: number };

export const emptyTrip = (): TripRow => ({ truck: "", driver: "" });

const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const SOON_DAYS = 15;

/** The compliance documents of a truck that have run out, or run out within two weeks. */
function documentIssues(documents: Record<string, { validity?: string }>) {
  const expired: string[] = [];
  const soon: string[] = [];
  for (const doc of DOCUMENTS) {
    const validity = documents[doc.key]?.validity;
    if (!validity) continue;
    const left = daysUntil(validity);
    const name = doc.title.replace(/ Details$/, "");
    if (left < 0) expired.push(name);
    else if (left <= SOON_DAYS) soon.push(name);
  }
  return { expired, soon };
}

/**
 * Trucks and drivers for a trip: one row per truck, each with the driver who takes it. A truck or driver that is already
 * out on a trip for another contract today is busy and can't be chosen again (the server refuses it too). Expired or
 * expiring truck documents only warn.
 */
export function useTrips(contractId: number, rows: TripRow[]) {
  const { contracts, trucks, drivers } = useData();
  const today = todayISO();

  const truckLabel = (t: (typeof trucks)[number]) => `${t.registrationNumber} · ${t.truckType}`;
  const driverLabel = (d: (typeof drivers)[number]) => `${d.name} · ${d.phone}`;
  const truckByLabel = new Map(trucks.map((t) => [truckLabel(t), t]));
  const driverByLabel = new Map(drivers.map((d) => [driverLabel(d), d]));

  // who is out today for another contract
  const busyTruck = new Map<number, string>();
  const busyDriver = new Map<number, string>();
  for (const c of contracts) {
    if (c.id === contractId) continue;
    for (const trip of c.trips ?? []) {
      if (trip.tripDate !== today) continue;
      busyTruck.set(trip.truckId, c.customerName);
      busyDriver.set(trip.driverId, c.customerName);
    }
  }

  const checked = rows.map((row, i) => {
    const truck = truckByLabel.get(row.truck);
    const driver = driverByLabel.get(row.driver);
    let problem = "";
    if (row.truck && !truck) problem = "Choose a truck from the list.";
    else if (row.driver && !driver) problem = "Choose a driver from the list.";
    else if (truck && busyTruck.has(truck.id)) problem = `Truck ${truck.registrationNumber} is already on a trip for ${busyTruck.get(truck.id)} today.`;
    else if (driver && busyDriver.has(driver.id)) problem = `${driver.name} is already on a trip for ${busyDriver.get(driver.id)} today.`;
    else if (truck && rows.some((r, j) => j !== i && r.truck === row.truck)) problem = "This truck is already in the list.";
    else if (driver && rows.some((r, j) => j !== i && r.driver === row.driver)) problem = "This driver is already in the list.";
    const issues = truck ? documentIssues(truck.documents) : { expired: [], soon: [] };
    return { row, truck, driver, problem, ...issues, complete: Boolean(truck && driver) };
  });

  return {
    checked,
    truckOptions: trucks.map(truckLabel),
    driverOptions: drivers.map(driverLabel),
    /** Everything is picked and nothing is busy or repeated */
    valid: checked.length > 0 && checked.every((c) => c.complete && !c.problem),
    /** Nothing is wrong with what has been picked so far (rows may still be empty) */
    noProblems: checked.every((c) => !c.problem && c.complete === Boolean(c.row.truck && c.row.driver)),
    choices: checked.filter((c) => c.truck && c.driver).map((c): TripChoice => ({ truckId: c.truck!.id, driverId: c.driver!.id })),
    hire: checked.reduce((sum, c) => sum + (c.driver?.fixedHireAmount ?? 0), 0),
  };
}

type Props = {
  contractId: number;
  rows: TripRow[];
  onChange: (rows: TripRow[]) => void;
  /** Allow an empty list (a return trip is optional) */
  optional?: boolean;
  addLabel?: string;
  /** Show what the chosen drivers' fixed hire adds up to, as a hint for the transport cost */
  showHire?: boolean;
};

export default function TripPicker({ contractId, rows, onChange, optional, addLabel = "Add another vehicle", showHire }: Props) {
  const trips = useTrips(contractId, rows);
  const set = (i: number, patch: Partial<TripRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="trip-picker">
      <ul className="trip-list">
        {trips.checked.map((c, i) => (
          <li key={i} className="trip-row" data-invalid={Boolean(c.problem)}>
            <div className="trip-fields">
              <div className="field">
                <span>
                  <Truck size={13} strokeWidth={1.75} /> Truck
                </span>
                <Combobox value={c.row.truck} onChange={(v) => set(i, { truck: v })} options={trips.truckOptions} placeholder="Search the fleet" emptyText="No trucks in the fleet" />
              </div>
              <div className="field">
                <span>
                  <UserRound size={13} strokeWidth={1.75} /> Driver
                </span>
                <Combobox value={c.row.driver} onChange={(v) => set(i, { driver: v })} options={trips.driverOptions} placeholder="Search the drivers" emptyText="No drivers yet" />
              </div>
              {(!optional || rows.length > 0) && (optional || rows.length > 1) && (
                <button type="button" className="header-icon trip-remove" aria-label={`Remove vehicle ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                  <X size={14} strokeWidth={1.75} />
                </button>
              )}
            </div>
            {c.problem && (
              <p className="file-error" role="alert">
                {c.problem}
              </p>
            )}
            {!c.problem && c.expired.length > 0 && <p className="trip-warn">Documents expired: {c.expired.join(", ")}. You can still send it.</p>}
            {!c.problem && c.expired.length === 0 && c.soon.length > 0 && <p className="trip-warn">Documents expire soon: {c.soon.join(", ")}.</p>}
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-secondary trip-add" onClick={() => onChange([...rows, emptyTrip()])}>
        <Plus size={14} strokeWidth={2} /> {rows.length === 0 ? addLabel : "Add another vehicle"}
      </button>
      {showHire && trips.hire > 0 && <small className="field-hint">Fixed hire of these drivers: ₹{money.format(trips.hire)}. The transport cost below is still yours to enter.</small>}
    </div>
  );
}
