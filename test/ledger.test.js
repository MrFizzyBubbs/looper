/* eslint-env node */
const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const { Ledger } = require("../src/ledger/ledger.ts");

const HOUR = 1000 * 60 * 60;
const prices = { gem: 100, sword: 7 };

const OUTSIDE = "Outside script";

let account, saved, counts, today;

beforeEach(() => {
  account = { meat: 1000, inventory: { gem: 1 }, storage: {}, turns: 0, time: 0 };
  saved = {};
  counts = 0;
  today = "20260101";
});

/** Start looper: only what was saved carries over from an earlier run. */
function startLooper() {
  const day = today;
  return new Ledger({
    script: "script",
    day,
    count: () => {
      counts++;
      const items = { ...account.inventory };
      for (const [name, quantity] of Object.entries(account.storage)) {
        items[name] = (items[name] ?? 0) + quantity;
      }
      return { meat: account.meat, items, turns: account.turns, time: account.time };
    },
    price: (name) => prices[name],
    load: () => saved[day] && JSON.parse(saved[day]),
    save: (state) => (saved[day] = JSON.stringify(state)),
  });
}

/** What was booked to a quest, or to one tag in it. */
function booked(ledger, quest, tag) {
  const report = ledger.report().quests.find((x) => x.quest === quest);
  return tag ? report?.tags.find((x) => x.tag === tag) : report?.total;
}

/** The quantity gained or lost of each item. */
function itemChanges(ledger) {
  return Object.fromEntries(ledger.report().items.map(({ name, quantity }) => [name, quantity]));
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
  ledger.switchTo("Aftercore", "Garbo");
  play({ meat: 500, gems: 3, turns: 10, hours: 1 });
  ledger.switchTo("Aftercore");
  play({ meat: -200, gems: -1, turns: 2, hours: 0.5 });
  ledger.switchTo("Aftercore", "Garbo");
  play({ meat: 50, gems: 2, turns: 5, hours: 0.25 });
  ledger.close();

  const total = { meat: 350, items: 400, turns: 17, hours: 1.75 };
  assert.deepEqual(ledger.report(), {
    quests: [
      {
        quest: "Aftercore",
        total,
        tags: [
          { tag: "Garbo", meat: 550, items: 500, turns: 15, hours: 1.25 },
          { tag: "Other", meat: -200, items: -100, turns: 2, hours: 0.5 },
        ],
      },
    ],
    total,
    items: [{ name: "gem", quantity: 4, value: 400 }],
  });
});

test("ascending and pulling everything come to zero", () => {
  account.inventory.sword = 2;
  const ledger = startLooper();
  ledger.switchTo("Ascend");
  ascend();
  ledger.switchTo("Post");
  pullAll();
  ledger.close();

  const zero = { meat: 0, items: 0, turns: 0, hours: 0 };
  assert.deepEqual(booked(ledger, "Ascend"), zero);
  assert.deepEqual(booked(ledger, "Post"), zero);
  assert.deepEqual(itemChanges(ledger), {});
});

test("items used up or found for the first time are booked", () => {
  const ledger = startLooper();
  ledger.switchTo("Aftercore");
  account.inventory = { sword: 1 };
  ledger.close();

  assert.equal(booked(ledger, "Aftercore", "Other").items, 7 - 100);
  assert.deepEqual(itemChanges(ledger), { gem: -1, sword: 1 });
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
  first.switchTo("Aftercore", "Garbo");
  play({ meat: 100 });
  first.close();
  play({ meat: 7 });

  const second = startLooper();
  second.switchTo("Aftercore", "Garbo");
  play({ meat: 200 });
  second.close();

  assert.equal(booked(second, "Aftercore", "Garbo").meat, 300);
  assert.equal(booked(second, OUTSIDE).meat, 7);
});

test("after a crash, the gap is booked to the label that was running", () => {
  const crashed = startLooper();
  crashed.switchTo("Aftercore", "Garbo");
  play({ meat: 100 });

  const next = startLooper();
  next.switchTo("Post");
  play({ meat: 20 });
  next.close();

  assert.equal(booked(next, "Aftercore", "Garbo").meat, 100);
  assert.equal(booked(next, "Post", "Other").meat, 20);
  assert.equal(booked(next, OUTSIDE), undefined);
});

test("after a crash, restarting on the same label loses nothing", () => {
  startLooper().switchTo("Aftercore", "Garbo");
  play({ meat: 100 });

  const next = startLooper();
  next.switchTo("Aftercore", "Garbo");
  play({ meat: 20 });
  next.close();

  assert.equal(booked(next, "Aftercore", "Garbo").meat, 120);
});

test("exiting without running a task still books what you did by hand", () => {
  const first = startLooper();
  first.switchTo("Aftercore");
  first.close();
  play({ meat: 7 });

  const second = startLooper();
  second.close();

  assert.equal(booked(second, OUTSIDE).meat, 7);
});

test("a new day starts fresh and keeps the old one", () => {
  const yesterday = startLooper();
  yesterday.switchTo("Aftercore");
  play({ meat: 100 });
  yesterday.close();
  play({ meat: 7 });

  today = "20260102";
  const ledger = startLooper();
  assert.deepEqual(ledger.report().quests, []);
  ledger.switchTo("Aftercore");
  play({ meat: 5 });
  ledger.close();

  assert.equal(booked(ledger, "Aftercore", "Other").meat, 5);

  today = "20260101";
  assert.equal(booked(startLooper(), "Aftercore", "Other").meat, 100);
});

test("the same tag in two quests is kept apart", () => {
  const ledger = startLooper();
  ledger.switchTo("Aftercore", "Garbo");
  play({ meat: 10 });
  ledger.switchTo("Post", "Garbo");
  play({ meat: 5 });
  ledger.close();

  assert.equal(booked(ledger, "Aftercore", "Garbo").meat, 10);
  assert.equal(booked(ledger, "Post", "Garbo").meat, 5);
  assert.equal(ledger.report().total.meat, 15);
});

test("the time between runs is left out of the report, but its profit is not", () => {
  const first = startLooper();
  first.switchTo("Aftercore");
  play({ meat: 100, hours: 1 });
  first.close();
  play({ meat: 7, turns: 2, hours: 5 });

  const second = startLooper();
  second.close();

  const { quests, total } = second.report();
  assert.deepEqual(quests[1], {
    quest: OUTSIDE,
    total: { meat: 7, items: 0, turns: 2, hours: 0 },
    tags: [],
  });
  assert.deepEqual(total, { meat: 107, items: 0, turns: 2, hours: 1 });
});

test("item changes are listed from most gained to most lost", () => {
  account.inventory = { sword: 5, rock: 1 };
  const ledger = startLooper();
  ledger.switchTo("Aftercore");
  account.inventory = { gem: 1, sword: 2, rock: 1 };
  ledger.close();

  assert.deepEqual(ledger.report().items, [
    { name: "gem", quantity: 1, value: 100 },
    { name: "sword", quantity: -3, value: -21 },
  ]);
});
