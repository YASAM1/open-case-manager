// Icons copied from the Paper "Screens v2 · AI-native" sidebar and top bar (exact SVG paths).
type P = { stroke?: string };

const base = { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true } as const;

export const HomeIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M2.5 7L8 2.5 13.5 7v6.5h-11V7z" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const DashboardIcon = ({ stroke = "#1A1A19" }: P) => (
  <svg {...base}><path d="M3 13V8M6.5 13V4M10 13V6.5M13.5 13V9.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" /></svg>
);
export const InboxIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M2.5 9.5h3l1 2h3l1-2h3M2.5 9.5l1.5-6h8l1.5 6v4h-11v-4z" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const TasksIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><circle cx="8" cy="8" r="5.5" stroke={stroke} strokeWidth="1.4" /><path d="M5.8 8.2l1.5 1.5 3-3.2" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const ReviewIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M8 2.5l1.4 3.3 3.6.3-2.7 2.4.8 3.5L8 10.2 4.9 12l.8-3.5L3 6.1l3.6-.3L8 2.5z" stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" /></svg>
);
export const BoardIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}>
    <rect x="2.5" y="3" width="3" height="10" rx="1" stroke={stroke} strokeWidth="1.3" />
    <rect x="6.5" y="3" width="3" height="7" rx="1" stroke={stroke} strokeWidth="1.3" />
    <rect x="10.5" y="3" width="3" height="8.5" rx="1" stroke={stroke} strokeWidth="1.3" />
  </svg>
);
export const MattersIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M3 4h10M3 8h10M3 12h6" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" /></svg>
);
export const LeadsIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><circle cx="8" cy="6" r="2.6" stroke={stroke} strokeWidth="1.4" /><path d="M3.5 13c.6-2.3 2.4-3.5 4.5-3.5s3.9 1.2 4.5 3.5" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" /></svg>
);
export const CalendarIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><rect x="2.5" y="3.5" width="11" height="10" rx="2" stroke={stroke} strokeWidth="1.4" /><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" /></svg>
);
export const FormsIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><rect x="3" y="2.5" width="10" height="11" rx="2" stroke={stroke} strokeWidth="1.4" /><path d="M5.5 6h5M5.5 9h3" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" /></svg>
);
export const BillingIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><rect x="2.5" y="4" width="11" height="8" rx="2" stroke={stroke} strokeWidth="1.4" /><circle cx="8" cy="8" r="1.6" stroke={stroke} strokeWidth="1.3" /></svg>
);
export const MarketingIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M3 10.5V6l7-3v10l-7-2.5zM10 6h2.5v4H10" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const AdminIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><path d="M8 2.5l4.5 1.8v3.6c0 2.8-1.9 4.9-4.5 5.6-2.6-.7-4.5-2.8-4.5-5.6V4.3L8 2.5z" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" /></svg>
);
export const ArchiveIcon = ({ stroke = "#6F6E69" }: P) => (
  <svg {...base}><rect x="2.5" y="3" width="11" height="3" rx="1" stroke={stroke} strokeWidth="1.4" /><path d="M3.5 6v6.5h9V6M6.5 8.5h3" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="4.5" stroke="#6F6E69" strokeWidth="1.4" /><path d="M10.5 10.5L13 13" stroke="#6F6E69" strokeWidth="1.4" strokeLinecap="round" /></svg>
);
export const PencilIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M2.5 11.5h2.2l6.3-6.3-2.2-2.2-6.3 6.3v2.2z" stroke="#1A1A19" strokeWidth="1.3" strokeLinejoin="round" /></svg>
);
export const GearIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="8" cy="8" r="2" stroke="#6F6E69" strokeWidth="1.4" />
    <path d="M8 2.5v1.5M8 12v1.5M2.5 8H4M12 8h1.5M4.1 4.1l1.1 1.1M10.8 10.8l1.1 1.1M4.1 11.9l1.1-1.1M10.8 5.2l1.1-1.1" stroke="#6F6E69" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);
export const PlusIcon = ({ stroke = "#3A3A38" }: P) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M6 2v8M2 6h8" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" /></svg>
);
export const SendIcon = () => (
  <svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const ChevronDown = () => (
  <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M3 4.5l3 3 3-3" stroke="#6F6E69" strokeWidth="1.4" strokeLinecap="round" /></svg>
);

// Paper v2 "Nav · Agents and People" (F113).
export function AgentsIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0">
      <rect x="5.5" y="1.5" width="5" height="4" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="1.5" y="10.5" width="5" height="4" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="9.5" y="10.5" width="5" height="4" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 5.5v2.5M4 10.5V8h8v2.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
