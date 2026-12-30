import { Args, getTasks } from "grimoire-kolmafia";
import { print } from "kolmafia";
import { args } from "./args";
import { LoopEngine } from "./engine/engine";
import { debug, isDMTDuplicable, loopValue, numberWithCommas, rolloverTurns } from "./lib";
import { Snapshot } from "./snapshot";
import { planDay } from "./day";

const snapshotStart = Snapshot.importOrCreate("Start");

export function main(command?: string): void {
  Args.fill(args, command);
  if (args.help) {
    Args.showHelp(args);
    return;
  }

  if (!isDMTDuplicable(args.minor.duplicate)) {
    throw `${args.minor.duplicate} cannot be duplicated; change it with the "duplicate" argument`;
  }

  const tasks = getTasks(planDay().quests);

  // Abort during the prepare() step of the specified task
  if (args.debug.abort) {
    const to_abort = tasks.find((task) => task.name === args.debug.abort);
    if (!to_abort) throw `Unable to identify task ${args.debug.abort}`;
    to_abort.prepare = (): void => {
      throw `Abort requested on task ${to_abort.name}`;
    };
  }

  const engine = new LoopEngine(tasks, args.debug.completedtasks?.split(",") ?? [], "looper");
  try {
    if (args.debug.list) {
      listTasks(engine);
      return;
    }

    engine.run();
  } finally {
    engine.destruct();
  }

  printFulldaySnapshot();

  if (engine.skippedTasks.size > 0) {
    print("Skipped optional tasks:");
    for (const name of engine.skippedTasks) print(name);
  }

  const { actual, lost } = rolloverTurns();
  print(`Will start tomorrow with ${actual} turns (after potato and hourglass)`);
  print(`Will lose ${lost} turns to rollover`, lost > 0 ? "red" : "black");
}

function listTasks(engine: LoopEngine): void {
  for (const task of engine.tasks) {
    if (task.completed()) {
      debug(`${task.name}: Done`, "blue");
    } else if (engine.available(task)) {
      debug(`${task.name}: Available`);
    } else {
      debug(`${task.name}: Not Available`, "red");
    }
  }
}

function printFulldaySnapshot() {
  const { meat, items, itemDetails } = Snapshot.current().diff(snapshotStart).value(loopValue);
  const winners = itemDetails.sort((a, b) => b.value - a.value).slice(0, 5);
  const losers = itemDetails.sort((a, b) => b.value - a.value).slice(-5);

  print("");
  print(
    `So far today, you have generated ${numberWithCommas(
      meat + items
    )} meat, with ${numberWithCommas(meat)} raw meat and ${numberWithCommas(items)} from items`
  );
  print("Extreme Items:");
  for (const detail of [...winners, ...losers]) {
    print(
      `${numberWithCommas(detail.quantity)} ${detail.item} worth ${numberWithCommas(
        Math.round(detail.value)
      )} total`
    );
  }
}
