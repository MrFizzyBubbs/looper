import { Args, getTasks } from "grimoire-kolmafia";
import { print } from "kolmafia";
import { args } from "./args";
import { LoopEngine } from "./engine/engine";
import { printReport } from "./ledger";
import { debug, isDMTDuplicable, rolloverTurns } from "./lib";
import { planDay } from "./day";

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

  if (args.debug.abort && !tasks.some((task) => task.name === args.debug.abort)) {
    throw `Unable to identify task ${args.debug.abort}`;
  }

  const engine = new LoopEngine(tasks, args.debug.completedtasks?.split(",") ?? []);
  try {
    if (args.debug.list) {
      listTasks(engine);
      return;
    }

    engine.run();
  } finally {
    engine.destruct();
    if (!args.debug.list) printReport(engine.ledger.report());
  }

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
