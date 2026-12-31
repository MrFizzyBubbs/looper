import { bufferToFile, fileToBuffer, myName, print, todayToString, toItem } from "kolmafia";
import { sumNumbers } from "libram";
import { loopValue, numberWithCommas } from "../lib";
import { countOwned } from "../snapshot";
import { Ledger, Line, OUTSIDE } from "./ledger";

export function createLedger(): Ledger {
  const path = `profit/${myName()}/ledger.json`;
  return new Ledger({
    today: todayToString(),
    count: countOwned,
    price: (itemName) => loopValue(toItem(itemName)),
    // fileToBuffer returns an empty string for files that don't exist
    load: () => JSON.parse(fileToBuffer(path) || "null") ?? undefined,
    save: (state) => bufferToFile(JSON.stringify(state), path),
  });
}

function sumLines(lines: Line[]): Line {
  return {
    meat: sumNumbers(lines.map((line) => line.meat)),
    items: sumNumbers(lines.map((line) => line.items)),
    turns: sumNumbers(lines.map((line) => line.turns)),
    hours: sumNumbers(lines.map((line) => line.hours)),
  };
}

function printLine(name: string, { meat, items, turns, hours }: Line, color: string): void {
  const time = name === OUTSIDE ? "" : ` + ${hours.toFixed(2)} hours`;
  print(
    `${name}: ${numberWithCommas(meat)} meat + ${numberWithCommas(
      Math.round(items)
    )} items (${turns} turns${time})`,
    color
  );
}

export function printReport(ledger: Ledger): void {
  print("");
  print("== Daily Loop Profit ==");

  const lines = Object.entries(ledger.lines).map(([label, line]) => {
    const [quest, tag] = label.split("@");
    // Leave out the time between runs, when looper wasn't running
    return { quest, tag, line: label === OUTSIDE ? { ...line, hours: 0 } : line };
  });
  for (const quest of new Set(lines.map((x) => x.quest))) {
    const questLines = lines.filter((x) => x.quest === quest);
    printLine(quest, sumLines(questLines.map((x) => x.line)), "blue");
    for (const { tag, line } of questLines) {
      if (tag) printLine(`* ${tag}`, line, "green");
    }
  }

  const total = sumLines(lines.map((x) => x.line));
  printLine("Total", total, "black");
  print(
    `So far today, you have generated ${numberWithCommas(
      Math.round(total.meat + total.items)
    )} meat`
  );

  const items = Object.entries(ledger.itemChanges())
    .map(([name, quantity]) => ({ name, quantity, value: quantity * loopValue(toItem(name)) }))
    .sort((a, b) => b.value - a.value);
  print("Extreme Items:");
  for (const { name, quantity, value } of [...items.slice(0, 5), ...items.slice(5).slice(-5)]) {
    print(
      `${numberWithCommas(quantity)} ${name} worth ${numberWithCommas(Math.round(value))} total`
    );
  }
}
