// Shared vocabulary for the app: case types, stages, statuses, roles and referral sources.

export const CASE_TYPES = { pi: "Personal Injury", family: "Family Law" } as const;
export type CaseType = keyof typeof CASE_TYPES;
export const CASE_TYPE_KEYS = Object.keys(CASE_TYPES) as CaseType[];

// Stages per case type (feature F024). M3 moves these into editable settings.
// Closing a matter records how it ended (F123).
export const CLOSED_STAGE = "Closed";
export const OUTCOMES = { settled: "Settled", verdict: "Verdict", judgment: "Judgment", dismissed: "Dismissed", withdrawn: "Withdrawn" } as const;
export type Outcome = keyof typeof OUTCOMES;
export const isStatuteDate = (label: string) => /statute of limitations/i.test(label);

export const STAGES: Record<CaseType, readonly string[]> = {
  pi: ["Intake", "Investigation", "Treatment", "Demand", "Negotiation", "Litigation", "Closed"],
  family: ["Consultation", "Retained", "Petition Filed", "Disclosures", "Mediation", "Hearing", "Judgment", "Closed"],
};

// Matter-number prefixes (feature F117): PI-26-035, FL-26-118.
export const NUMBER_PREFIX: Record<CaseType, string> = { pi: "PI", family: "FL" };

export const LEAD_STATUSES = ["New", "Contacted", "Qualified", "Engaged", "Declined"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

// One shared list for lead source, matter referral source and the intake form (spec §6, F122).
export const REFERRAL_SOURCES = [
  "Google search", "Google Ads", "Meta ad", "Instagram", "Facebook", "Local search",
  "Website intake", "Walk-in", "Past client", "Attorney referral", "Referral partner", "Other",
] as const;
export type ReferralSource = (typeof REFERRAL_SOURCES)[number];

// Related-people roles (feature F016).
export const PERSON_ROLES = {
  opposing_party: "Opposing party",
  opposing_counsel: "Opposing counsel",
  witness: "Witness",
  referring_attorney: "Referring attorney",
  insurance_adjuster: "Insurance adjuster",
  other: "Other",
} as const;
export type PersonRole = keyof typeof PERSON_ROLES;
export const PERSON_ROLE_KEYS = Object.keys(PERSON_ROLES) as PersonRole[];

export const USER_ROLES = ["admin", "attorney", "paralegal"] as const;
export type UserRole = (typeof USER_ROLES)[number];
