/** Everything you own at one moment, wherever it is. */
export type Count = {
  meat: number;
  items: { [name: string]: number };
  turns: number;
  time: number; // Milliseconds
};

/** What profit is booked to: a quest, and a tag within it. Only time outside the script has no tag. */
export type Label = { quest: string; tag?: string };

/** An amount of profit, with the turns and time it took. */
export type Line = {
  meat: number;
  items: number;
  turns: number;
  hours: number;
};

/** One day of one character, as saved. */
export type LedgerState = {
  version: 1; // Increase when the format changes, so old days can still be told apart
  day: string;
  label: Label; // What the time since the last count belongs to
  first: Count;
  last: Count;
  lines: (Label & Line)[];
};

export type Report = {
  quests: { quest: string; total: Line; tags: ({ tag: string } & Line)[] }[];
  total: Line;
  /** Each item gained or lost since the day's first count, from most gained to most lost. */
  items: { name: string; quantity: number; value: number }[];
};

export type LedgerSource = {
  script: string;
  day: string;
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
    this.state = source.load();
  }

  /** Call before each task. Only counts when the label changes. */
  switchTo(quest: string, tag = "Other"): void {
    const label = { quest, tag };
    if (!this.state || !isSameLabel(label, this.state.label)) this.count(label);
  }

  /** Call whenever the script exits. After a crash, the saved label is still the one that was running. */
  close(): void {
    this.count({ quest: this.outside });
  }

  /** The day's profit up to the last count. */
  report(): Report {
    // Leave out the time between runs, when the script wasn't running
    const lines = (this.state?.lines ?? []).map((line) =>
      line.quest === this.outside ? { ...line, hours: 0 } : line
    );
    const quests = [...new Set(lines.map((line) => line.quest))].map((quest) => {
      const questLines = lines.filter((line) => line.quest === quest);
      const tags = questLines.flatMap(({ tag, meat, items, turns, hours }) =>
        tag === undefined ? [] : [{ tag, meat, items, turns, hours }]
      );
      return { quest, total: sumLines(questLines), tags };
    });
    const changes = this.state ? itemDifference(this.state.first, this.state.last) : {};
    const items = Object.entries(changes)
      .map(([name, quantity]) => ({ name, quantity, value: quantity * this.source.price(name) }))
      .sort((a, b) => b.value - a.value);
    return { quests, total: sumLines(lines), items };
  }

  /** What anything between runs is booked to. */
  private get outside(): string {
    return `Outside ${this.source.script}`;
  }

  /** Book everything since the last count to the current label, then start the next one. */
  private count(nextLabel: Label): void {
    const now = this.source.count();
    const next: LedgerState = this.state
      ? { ...this.state, label: nextLabel, last: now, lines: this.book(this.state, now) }
      : {
          version: 1,
          day: this.source.day,
          label: nextLabel,
          first: now,
          last: now,
          lines: [],
        };
    this.source.save(next);
    this.state = next;
  }

  private book({ label, last, lines }: LedgerState, now: Count): (Label & Line)[] {
    const itemValue = Object.entries(itemDifference(last, now)).reduce(
      (total, [name, quantity]) => total + quantity * this.source.price(name),
      0
    );
    const profit = {
      meat: now.meat - last.meat,
      items: itemValue,
      turns: now.turns - last.turns,
      hours: (now.time - last.time) / (1000 * 60 * 60),
    };
    if (!lines.some((line) => isSameLabel(line, label))) return [...lines, { ...label, ...profit }];
    return lines.map((line) =>
      isSameLabel(line, label) ? { ...label, ...sumLines([line, profit]) } : line
    );
  }
}

function isSameLabel(a: Label, b: Label): boolean {
  return a.quest === b.quest && a.tag === b.tag;
}

function sumLines(lines: Line[]): Line {
  return lines.reduce(
    (total, line) => ({
      meat: total.meat + line.meat,
      items: total.items + line.items,
      turns: total.turns + line.turns,
      hours: total.hours + line.hours,
    }),
    { meat: 0, items: 0, turns: 0, hours: 0 }
  );
}

function itemDifference(before: Count, after: Count): { [name: string]: number } {
  const names = Object.keys({ ...before.items, ...after.items });
  return Object.fromEntries(
    names
      .map((name): [string, number] => [name, (after.items[name] ?? 0) - (before.items[name] ?? 0)])
      .filter(([, quantity]) => quantity !== 0)
  );
}
