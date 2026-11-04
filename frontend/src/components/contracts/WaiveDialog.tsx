"use client";

import { useEffect, useRef, useState } from "react";
import { HandCoins, RotateCcw, X } from "lucide-react";
import type { Contract } from "./AddContractDialog";
import SlideToConfirm from "@/components/ui/SlideToConfirm";
import { formatDate } from "@/lib/dates";
import { useData } from "@/lib/store";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** What the window is doing: writing off a line's balance, or undoing an earlier waiver. */
export type WaiveTarget = { kind: "waive"; line: string } | { kind: "void"; waiverId: number };

type Props = { contract: Contract; target: WaiveTarget | null; onClose: () => void };

/** Writes off what is left on a billing line (always the whole balance), or voids a waiver. Both need a reason. */
export default function WaiveDialog({ contract, target, onClose }: Props) {
  const { waiveBalance, voidWaiver } = useData();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (target && !dialog.open) dialog.showModal();
    if (!target && dialog.open) dialog.close();
  }, [target]);

  const line = target?.kind === "waive" ? contract.billingLines.find((l) => l.key === target.line) : undefined;
  const waiver = target?.kind === "void" ? contract.waivers.find((w) => w.id === target.waiverId) : undefined;
  const waiverLine = waiver ? contract.billingLines.find((l) => l.key === waiver.line) : undefined;
  const label = (line ?? waiverLine)?.label ?? "";
  const amount = line ? line.balance : (waiver?.amount ?? 0);

  const close = () => {
    setReason("");
    setError("");
    onClose();
  };

  const confirm = async () => {
    if (!target) return;
    if (!reason.trim()) {
      setError(target.kind === "waive" ? "Say why this balance is being waived." : "Say why this waiver is being undone.");
      throw new Error("reason");
    }
    try {
      if (target.kind === "waive") await waiveBalance(contract.id, target.line, reason.trim());
      else await voidWaiver(contract.id, target.waiverId, reason.trim());
      close();
    } catch (e) {
      if (!(e instanceof Error && e.message === "reason")) setError(e instanceof Error ? e.message : "Could not save this");
      throw e;
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog waive-dialog"
      onClose={close}
      onClick={(e) => {
        if (e.target === dialogRef.current) close();
      }}
    >
      <div className="dialog-body">
        <div className="dialog-header">
          <h2 className="dialog-title">{target?.kind === "void" ? "Undo Waiver" : "Waive Balance"}</h2>
          <button type="button" className="header-icon dialog-close" aria-label="Close" onClick={close}>
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="waive-body">
          <div className="waive-summary">
            <span>{label}</span>
            <strong>₹{money.format(amount)}</strong>
            <small>
              {target?.kind === "void" && waiver
                ? `Waived on ${formatDate(waiver.waivedOn)}: ${waiver.reason}`
                : "The whole balance is written off. The customer no longer owes it, and the invoice shows it as waived."}
            </small>
          </div>
          <label className="field full">
            <span>{target?.kind === "void" ? "Why is this waiver being undone?" : "Reason for waiving"}</span>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError("");
              }}
              placeholder={target?.kind === "void" ? "For example: the customer agreed to pay it" : "For example: customer disputes the last bit, goodwill discount"}
            />
          </label>
          {error && <p className="file-error" role="alert">{error}</p>}
          <SlideToConfirm
            key={target ? `${target.kind}-${target.kind === "waive" ? target.line : target.waiverId}` : "none"}
            label={target?.kind === "void" ? "Slide to undo the waiver" : `Slide to waive ₹${money.format(amount)}`}
            icon={target?.kind === "void" ? <RotateCcw size={18} strokeWidth={2} /> : <HandCoins size={18} strokeWidth={2} />}
            tone={target?.kind === "void" ? "dark" : "primary"}
            onConfirm={confirm}
          />
        </div>
      </div>
    </dialog>
  );
}
