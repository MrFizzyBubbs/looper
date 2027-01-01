import { print } from "kolmafia";
import { Line, Report } from "./ledger";

function numberWithCommas(x: number): string {
  const str = x.toString();
  if (str.includes(".")) return x.toFixed(2);
  return str.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function printLine(name: string, line: Line, color: string, showHours = true): void {
  const { meat, items, turns, hours } = line;
  const time = showHours ? ` + ${hours.toFixed(2)} hours` : "";
  print(
    `${name}: ${numberWithCommas(meat)} meat + ${numberWithCommas(
      Math.round(items)
    )} items (${turns} turns${time})`,
    color
  );
}

export function printReport({ quests, total, items }: Report): void {
  print("");
  print("== Daily Loop Profit ==");

  for (const { quest, total, tags } of quests) {
    // Time outside the script has no tags, and its hours are left out
    printLine(quest, total, "blue", tags.length > 0);
    for (const { tag, ...line } of tags) printLine(`* ${tag}`, line, "green");
  }

  printLine("Total", total, "black");
  print(
    `So far today, you have generated ${numberWithCommas(
      Math.round(total.meat + total.items)
    )} meat`
  );

  print("Extreme Items:");
  for (const { name, quantity, value } of [...items.slice(0, 5), ...items.slice(5).slice(-5)]) {
    print(
      `${numberWithCommas(quantity)} ${name} worth ${numberWithCommas(Math.round(value))} total`
    );
  }
}
