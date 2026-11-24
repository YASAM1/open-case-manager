// "$11,200.50" / "11200" → cents, or null when it isn't a plain dollar amount (F089/F090).
export const amountToCents = (raw: string): number | null => {
  const v = raw.trim().replace(/[$,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(v)) return null;
  return Math.round(Number(v) * 100);
};
