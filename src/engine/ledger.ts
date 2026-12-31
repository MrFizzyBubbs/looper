export const OUTSIDE = "Outside looper";

/** Everything you own at one moment, wherever it is. */
export type Count = {
  meat: number;
  items: { [name: string]: number };
  turns: number;
  time: number; // Milliseconds
};

/** The profit booked to one label. */
export type Line = {
  meat: number;
  items: number;
  turns: number;
  hours: number;
};

export type LedgerState = {
  day: string;
  label: string; // What the time since the last count belongs to
  first: Count;
  last: Count;
  lines: { [label: string]: Line };
};

export type LedgerSource = {
  today: string;
  count: () => Count;
  price: (itemName: string) => number;
  load: () => LedgerState | undefined;
  save: (state: LedgerState) => void;
};

/**
 * Tracks the day's profit by comparing counts of what you own. Each count ends one line and starts
 * the next, so the lines always add up to the day's total.
 */
export class Ledger {
  private source: LedgerSource;
  private state: LedgerState | undefined;

  constructor(source: LedgerSource) {
    this.source = source;
    const saved = source.load();
    this.state = saved?.day === source.today ? saved : undefined;
  }

  get lines(): { [label: string]: Line } {
    return this.state?.lines ?? {};
  }

  /** Call before each task. Only counts when the label changes. */
  switchTo(label: string): void {
    if (label !== this.state?.label) this.count(label);
  }

  /** Call whenever looper exits. After a crash, the saved label is still the one that was running. */
  close(): void {
    this.count(OUTSIDE);
  }

  /** The quantity gained or lost of each item since the day's first count. */
  itemChanges(): { [name: string]: number } {
    return this.state ? itemDifference(this.state.first, this.state.last) : {};
  }

  /** Book everything since the last count to the current label, then start the next one. */
  private count(nextLabel: string): void {
    const now = this.source.count();
    const { today: day } = this.source;
    const next = this.state
      ? { ...this.state, label: nextLabel, last: now, lines: this.book(this.state, now) }
      : { day, label: nextLabel, first: now, last: now, lines: {} };
    this.source.save(next);
    this.state = next;
  }

  private book({ label, last, lines }: LedgerState, now: Count): { [label: string]: Line } {
    const line = lines[label] ?? { meat: 0, items: 0, turns: 0, hours: 0 };
    const itemValue = Object.entries(itemDifference(last, now)).reduce(
      (total, [name, quantity]) => total + quantity * this.source.price(name),
      0
    );
    return {
      ...lines,
      [label]: {
        meat: line.meat + now.meat - last.meat,
        items: line.items + itemValue,
        turns: line.turns + now.turns - last.turns,
        hours: line.hours + (now.time - last.time) / (1000 * 60 * 60),
      },
    };
  }
}

function itemDifference(before: Count, after: Count): { [name: string]: number } {
  const names = Object.keys({ ...before.items, ...after.items });
  return Object.fromEntries(
    names
      .map((name): [string, number] => [name, (after.items[name] ?? 0) - (before.items[name] ?? 0)])
      .filter(([, quantity]) => quantity !== 0)
  );
}
