/**
 * RASA's own details, printed at the top of every invoice. Anything left empty is simply not printed.
 * (These move into a Company settings page later.)
 */
/**
 * The person using the app, shown in the user menu and the dashboard greeting.
 * There is no login yet, so this is fixed; it comes from the signed-in staff member once login exists.
 */
export const CURRENT_USER = {
  name: "Rhenius",
  role: "Owner",
};

/** Up to two initials for an avatar, e.g. "Rhenius Abraham" → "RA". */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

export const COMPANY = {
  name: "RASA",
  tagline: "CONSTRUCTIONS",
  address: "",
  phone: "",
  email: "",
  gstin: "",
  bank: { name: "", branch: "", accountNumber: "", ifsc: "", accountHolder: "" },
  /** GST on the rental, in percent. 0 means no tax rows are printed. Split into CGST and SGST. */
  gstRate: 0,
  terms: ["Payment is due on receipt of this invoice.", "Materials remain the property of RASA Constructions until returned."],
};
