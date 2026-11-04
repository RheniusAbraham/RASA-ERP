/**
 * RASA's own details, printed at the top of every invoice. Anything left empty is simply not printed.
 * (These move into a Company settings page later.)
 */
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
