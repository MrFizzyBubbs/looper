import { bufferToFile, fileToBuffer, Item, myName, todayToString, toItem } from "kolmafia";
import { countOwned } from "./count";
import { Ledger } from "./ledger";

/**
 * Open today's ledger for the current character.
 * @param options.script The script's name, which keeps its ledgers apart from other scripts'.
 * @param options.price What one of an item is worth, in meat.
 */
export function createLedger(options: { script: string; price: (item: Item) => number }): Ledger {
  const { script, price } = options;
  const day = todayToString();
  const path = `ledger/${myName()}/${script}/${day}.json`;
  return new Ledger({
    script,
    day,
    count: countOwned,
    price: (itemName) => price(toItem(itemName)),
    // fileToBuffer returns an empty string for files that don't exist
    load: () => JSON.parse(fileToBuffer(path) || "null") ?? undefined,
    save: (state) => bufferToFile(JSON.stringify(state), path),
  });
}
