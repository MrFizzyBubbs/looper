/* eslint-env node */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { loadLooper } = require("./helpers/looper");

const src = path.join(__dirname, "../src");

test("the report is printed with subtotals, a total and the extreme items", () => {
  const output = [];
  const { load } = loadLooper({ game: { print: (line) => output.push(line) } });
  const items = [600, 500, 400, 300, 200, 100, -10, -20, -30, -40, -50, -60].map((value) => ({
    name: `item${value}`,
    quantity: value * 10,
    value,
  }));
  load("src/ledger/index").printReport({
    quests: [
      {
        quest: "Aftercore",
        total: { meat: 1234567, items: 99.6, turns: 12, hours: 1.5 },
        tags: [{ tag: "Garbo", meat: 1234567, items: 99.6, turns: 12, hours: 1.5 }],
      },
      { quest: "Outside looper", total: { meat: -5, items: 0, turns: 1, hours: 0 }, tags: [] },
    ],
    total: { meat: 1234562, items: 99.6, turns: 13, hours: 1.5 },
    items,
  });

  assert.deepEqual(output, [
    "",
    "== Daily Loop Profit ==",
    "Aftercore: 1,234,567 meat + 100 items (12 turns + 1.50 hours)",
    "* Garbo: 1,234,567 meat + 100 items (12 turns + 1.50 hours)",
    "Outside looper: -5 meat + 0 items (1 turns)",
    "Total: 1,234,562 meat + 100 items (13 turns + 1.50 hours)",
    "So far today, you have generated 1,234,662 meat",
    "Extreme Items:",
    "6,000 item600 worth 600 total",
    "5,000 item500 worth 500 total",
    "4,000 item400 worth 400 total",
    "3,000 item300 worth 300 total",
    "2,000 item200 worth 200 total",
    "-200 item-20 worth -20 total",
    "-300 item-30 worth -30 total",
    "-400 item-40 worth -40 total",
    "-500 item-50 worth -50 total",
    "-600 item-60 worth -60 total",
  ]);
});

test("each character, script and day has its own file", () => {
  const files = {};
  let today = "20260101";
  const { load } = loadLooper({
    game: {
      todayToString: () => today,
      bufferToFile: (text, file) => (files[file] = text),
      fileToBuffer: (file) => files[file] ?? "",
    },
  });
  const { createLedger } = load("src/ledger/index");
  const run = (script) => {
    const ledger = createLedger({ script, price: () => 0 });
    ledger.switchTo("Quest");
    ledger.close();
    return ledger;
  };
  run("looper");
  run("other");
  today = "20260102";
  run("looper");

  assert.deepEqual(Object.keys(files), [
    "ledger/tester/looper/20260101.json",
    "ledger/tester/other/20260101.json",
    "ledger/tester/looper/20260102.json",
  ]);
  assert.equal(JSON.parse(files["ledger/tester/looper/20260101.json"]).version, 1);
  // A second run picks up where the first left off, with the time in between outside the script
  const quests = run("looper").report().quests;
  assert.deepEqual(
    quests.map(({ quest }) => quest),
    ["Quest", "Outside looper"]
  );
});

test("the ledger folder could be its own package", () => {
  const importsOf = (file) =>
    [...fs.readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
  const files = fs
    .readdirSync(src, { recursive: true })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => path.join(src, name));
  const folder = path.join(src, "ledger");
  const isInside = (file) => file.startsWith(folder + path.sep);
  assert.ok(files.some(isInside));

  for (const file of files) {
    for (const name of importsOf(file)) {
      const target = path.resolve(path.dirname(file), name);
      if (isInside(file)) {
        const allowed = ["kolmafia", "libram"].includes(name) || isInside(target);
        assert.ok(allowed, `${file} imports ${name} from the rest of looper`);
      } else if (name.startsWith(".")) {
        assert.ok(!isInside(target), `${file} imports ${name} instead of the ledger's index`);
      }
    }
  }
});
