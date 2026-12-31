/* eslint-env node */
const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const { errorFrom, loadLooper } = require("./helpers/looper");

let output, ran, counts, account;

beforeEach(() => {
  output = [];
  ran = [];
  counts = 0;
  account = { meat: 0, items: {}, turns: 0, time: 0 };
});

/** Run looper's main with a short day: Work, then an optional task that isn't ready, then Rest. */
function runLooper(command, { game = {}, work = () => undefined } = {}) {
  const task = (name, action = () => undefined, options = {}) => ({
    name,
    completed: () => ran.includes(name),
    do: () => {
      ran.push(name);
      action();
    },
    ...options,
  });
  const tasks = [
    task("Work", work),
    task("Extra", undefined, { optional: true, ready: () => false }),
    task("Rest"),
  ];
  const { load } = loadLooper({
    game: { print: (line = "") => output.push(line), ...game },
    modules: {
      "src/day": { planDay: () => ({ quests: [{ name: "Quest", tasks }] }) },
      "src/profit/count": {
        countOwned: () => {
          counts++;
          return { ...account };
        },
      },
    },
  });
  return errorFrom(() => load("src/main").main(command));
}

const indexOf = (text) => output.findIndex((line) => line.includes(text));

test("a full day prints the report, then skipped tasks, then rollover turns", () => {
  const work = () => (account = { ...account, meat: 1500, turns: 3 });
  const setAutoAttack = () => output.push("settings restored");
  assert.equal(runLooper("", { work, game: { setAutoAttack } }), undefined);

  assert.deepEqual(ran, ["Work", "Rest"]);
  assert.ok(output.includes("* Other: 1,500 meat + 0 items (3 turns + 0.00 hours)"));
  const order = ["settings restored", "== Daily Loop Profit ==", "Quest/Extra", "Will lose"];
  const positions = order.map(indexOf);
  assert.ok(!positions.includes(-1), `missing one of ${order}`);
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b)
  );
});

test("an error still prints the report, but not the end of the day", () => {
  const work = () => {
    account = { ...account, meat: 1500 };
    throw "Fight was lost; stop.";
  };
  assert.equal(runLooper("", { work }), "Fight was lost; stop.");
  assert.notEqual(indexOf("Total: 1,500 meat"), -1);
  assert.equal(indexOf("Will lose"), -1);
});

test("list shows every task without running or counting anything", () => {
  assert.equal(runLooper("list"), undefined);
  assert.deepEqual(output, [
    "Quest/Work: Available",
    "Quest/Extra: Not Available",
    "Quest/Rest: Available",
  ]);
  assert.deepEqual(ran, []);
  assert.equal(counts, 0);
});

test("help doesn't count anything", () => {
  assert.equal(runLooper("help"), undefined);
  assert.deepEqual(ran, []);
  assert.equal(counts, 0);
});

test("abort stops at the named task, even if it is completed or not ready", () => {
  assert.equal(runLooper("abort=Quest/Rest"), "Abort requested on task Quest/Rest");
  assert.deepEqual(ran, ["Work"]);

  ran = ["Work"];
  assert.equal(runLooper("abort=Quest/Work"), "Abort requested on task Quest/Work");
  assert.deepEqual(ran, ["Work"]);

  assert.equal(runLooper("abort=Quest/Extra"), "Abort requested on task Quest/Extra");
});

test("abort with a misspelled task stops before anything runs", () => {
  assert.equal(runLooper("abort=Quest/Wrok"), "Unable to identify task Quest/Wrok");
  assert.deepEqual(ran, []);
});

test("an item that can't be duplicated stops before anything runs", () => {
  const error = runLooper("", { game: { itemType: () => "hat" } });
  assert.match(error, /cannot be duplicated; change it with the "duplicate" argument$/);
  assert.deepEqual(ran, []);
});
