"""What the customer owes and has paid, line by line.

A contract is billed in lines: the loading/unloading charges ("loading", first, when they are billed), each month of the plan ("1", "2", ...) and, when the work ran past its end
date, the extended period ("extension"). Each payment is recorded against one line. A line is settled when
the money paid against it reaches its amount; anything less leaves a balance on that same line (it is never
moved to the next one). Money paid above a line's amount is carried forward as credit to the next line.

A line's leftover balance can be waived (written off) with a reason. A waiver lowers what the line has to collect, so the
line counts as settled without any money; a mistaken one is voided and stops counting.
"""

from dataclasses import dataclass

EXTENSION_KEY = "extension"
LOADING_KEY = "loading"
_PAISA = 0.005  # amounts are in rupees and paise: anything under half a paisa is rounding


def round_money(value: float) -> float:
    return round(value + 1e-9, 2)


@dataclass(frozen=True)
class BillingLine:
    key: str
    label: str
    amount: float
    #: Paid against this line directly
    paid: float
    #: Credit carried in from an overpaid earlier line
    credit_in: float
    #: Overpayment on this line carried forward to the next one (or left over, on the last line)
    credit_out: float
    balance: float
    #: Written off on this line (waived balance)
    waived: float
    #: "Unpaid", "Part paid", "Paid" or "Overpaid" (money left over after the last line)
    status: str


def billing_lines(
    lines: list[tuple[str, str, float]], payments: list[tuple[str, float]], waivers: list[tuple[str, float]] | None = None
) -> list[BillingLine]:
    """`lines` is [(key, label, amount)] in order; `payments` is [(line key, amount)] of the payments that count;
    `waivers` is [(line key, amount)] of the waivers that count."""
    waived_by_line: dict[str, float] = {}
    for key, amount in waivers or []:
        waived_by_line[key] = waived_by_line.get(key, 0.0) + amount
    paid_by_line: dict[str, float] = {}
    for key, amount in payments:
        paid_by_line[key] = paid_by_line.get(key, 0.0) + amount

    result: list[BillingLine] = []
    credit = 0.0
    for index, (key, label, amount) in enumerate(lines):
        paid = round_money(paid_by_line.get(key, 0.0))
        credit_in = credit
        waived = round_money(waived_by_line.get(key, 0.0))
        covered = round_money(paid + credit_in)
        to_collect = max(amount - waived, 0.0)  # what is left to collect once the waived part is written off
        balance = round_money(max(to_collect - covered, 0.0))
        credit_out = round_money(max(covered - to_collect, 0.0))
        if covered <= _PAISA and waived <= _PAISA:
            status = "Unpaid"
        elif balance > _PAISA:
            status = "Part paid"
        elif credit_out > _PAISA and index == len(lines) - 1:
            status = "Overpaid"
        else:
            status = "Paid"
        result.append(BillingLine(key, label, amount, paid, credit_in, credit_out, balance, waived, status))
        credit = credit_out

    # a payment against a line that no longer exists (for example the extended period after the end date moved)
    # still counts: it is carried as credit on the last line, so no money disappears
    known = {key for key, _, _ in lines}
    stray = round_money(sum(amount for key, amount in paid_by_line.items() if key not in known))
    if stray > _PAISA and result:
        last = result[-1]
        covered = round_money(last.paid + last.credit_in + stray)
        to_collect = max(last.amount - last.waived, 0.0)
        balance = round_money(max(to_collect - covered, 0.0))
        credit_out = round_money(max(covered - to_collect, 0.0))
        status = "Overpaid" if credit_out > _PAISA else ("Part paid" if balance > _PAISA else "Paid")
        result[-1] = BillingLine(last.key, last.label, last.amount, last.paid, last.credit_in + stray, credit_out, balance, last.waived, status)
    return result
