const slug = (s: string) => s.toLowerCase().replace(/\s+/g, "-");

// Chips always carry the value as text. Colour is only a hint, never the only signal.
export const StatusChip = ({ value }: { value: string }) => (
  <span className={`chip chip-status-${slug(value)}`}>{value}</span>
);

export const PriorityChip = ({ value }: { value: string }) => (
  <span className={`chip chip-priority-${slug(value)}`}>{value} priority</span>
);
