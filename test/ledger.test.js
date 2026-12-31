/* eslint-env node */
const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const { Ledger, OUTSIDE } = require("../src/engine/ledger.ts");

const HOUR = 1000 * 60 * 60;
const prices = { gem: 100, sword: 7 };

let account, saved, counts, today;

beforeEach(() => {
  account = { meat: 1000, inventory: { gem: 1 }, storage: {}, turns: 0, time: 0 };
  saved = undefined;
  counts = 0;
  today = "20260101";
});

/** Start looper: only what was saved carries over from an earlier run. */
function startLooper() {
  return new Ledger({
    today,
    count: () => {
      counts++;
      const items = { ...account.inventory };
      for (const [name, quantity] of Object.entries(account.storage)) {
        items[name] = (items[name] ?? 0) + quantity;
      }
      return { meat: account.meat, items, turns: account.turns, time: account.time };
    },
    price: (name) => prices[name],
    load: () => saved && JSON.parse(saved),
    save: (state) => (saved = JSON.stringify(state)),
  });
}

function play({ meat = 0, gems = 0, turns = 0, hours = 0 }) {
  account.meat += meat;
  account.inventory.gem = (account.inventory.gem ?? 0) + gems;
  account.turns += turns;
  account.time += hours * HOUR;
}

function ascend() {
  account.storage = account.inventory;
  account.inventory = {};
}

function pullAll() {
  account.inventory = { ...account.storage };
  account.storage = {};
}

test("lines add up to the day's total", () => {
  const ledger = startLooper();
  ledger.switchTo("Aftercore@Garbo");
  play({ meat: 500, gems: 3, turns: 10, hours: 1 });
  ledger.switchTo("Aftercore@Other");
  play({ meat: -200, gems: -1, turns: 2, hours: 0.5 });
  ledger.switchTo("Aftercore@Garbo");
  play({ meat: 50, gems: 2, turns: 5, hours: 0.25 });
  ledger.close();

  assert.deepEqual(ledger.lines, {
    "Aftercore@Garbo": { meat: 550, items: 500, turns: 15, hours: 1.25 },
    "Aftercore@Other": { meat: -200, items: -100, turns: 2, hours: 0.5 },
  });
  assert.deepEqual(ledger.itemChanges(), { gem: 4 });
});

test("ascending and pulling everything come to zero", () => {
  account.inventory.sword = 2;
  const ledger = startLooper();
  ledger.switchTo("Ascend@Other");
  ascend();
  ledger.switchTo("Post@Other");
  pullAll();
  ledger.close();

  const zero = { meat: 0, items: 0, turns: 0, hours: 0 };
  assert.deepEqual(ledger.lines, { "Ascend@Other": zero, "Post@Other": zero });
  assert.deepEqual(ledger.itemChanges(), {});
});

test("items used up or found for the first time are booked", () => {
  const ledger = startLooper();
  ledger.switchTo("Aftercore@Other");
  account.inventory = { sword: 1 };
  ledger.close();

  assert.equal(ledger.lines["Aftercore@Other"].items, 7 - 100);
  assert.deepEqual(ledger.itemChanges(), { gem: -1, sword: 1 });
});

test("counts only when the label changes, and at exit", () => {
  const ledger = startLooper();
  for (const label of ["A", "A", "A", "B", "B", "A"]) ledger.switchTo(label);
  assert.equal(counts, 3);
  ledger.close();
  assert.equal(counts, 4);
});

test("after an exit, what you do by hand is booked outside looper", () => {
  const first = startLooper();
  first.switchTo("Aftercore@Garbo");
  play({ meat: 100 });
  first.close();
  play({ meat: 7 });

  const second = startLooper();
  second.switchTo("Aftercore@Garbo");
  play({ meat: 200 });
  second.close();

  assert.equal(second.lines["Aftercore@Garbo"].meat, 300);
  assert.equal(second.lines[OUTSIDE].meat, 7);
});

test("after a crash, the gap is booked to the label that was running", () => {
  const crashed = startLooper();
  crashed.switchTo("Aftercore@Garbo");
  play({ meat: 100 });

  const next = startLooper();
  next.switchTo("Post@Other");
  play({ meat: 20 });
  next.close();

  assert.equal(next.lines["Aftercore@Garbo"].meat, 100);
  assert.equal(next.lines["Post@Other"].meat, 20);
  assert.equal(next.lines[OUTSIDE], undefined);
});

test("after a crash, restarting on the same label loses nothing", () => {
  startLooper().switchTo("Aftercore@Garbo");
  play({ meat: 100 });

  const next = startLooper();
  next.switchTo("Aftercore@Garbo");
  play({ meat: 20 });
  next.close();

  assert.equal(next.lines["Aftercore@Garbo"].meat, 120);
});

test("exiting without running a task still books what you did by hand", () => {
  const first = startLooper();
  first.switchTo("Aftercore@Other");
  first.close();
  play({ meat: 7 });

  const second = startLooper();
  second.close();

  assert.equal(second.lines[OUTSIDE].meat, 7);
});

test("a new day starts fresh", () => {
  const yesterday = startLooper();
  yesterday.switchTo("Aftercore@Other");
  play({ meat: 100 });
  yesterday.close();
  play({ meat: 7 });

  today = "20260102";
  const ledger = startLooper();
  assert.deepEqual(ledger.lines, {});
  ledger.switchTo("Aftercore@Other");
  play({ meat: 5 });
  ledger.close();

  assert.deepEqual(Object.keys(ledger.lines), ["Aftercore@Other"]);
  assert.equal(ledger.lines["Aftercore@Other"].meat, 5);
});
