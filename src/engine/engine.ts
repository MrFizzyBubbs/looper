import { Engine, Quest, Task } from "grimoire-kolmafia";
import { print, userConfirm } from "kolmafia";
import { $effect, get, have, PropertiesManager, set, uneffect } from "libram";
import { args } from "../args";
import { debug } from "../lib";
import { Ledger } from "./ledger";
import { createLedger, printReport } from "./profits";

export type LoopTask = Task & {
  /** Report this task's profit under this name within its quest, instead of "Other". */
  tracking?: string;
  /** Skip this task while it is not ready, instead of stopping the day. */
  optional?: boolean;
};
export type LoopQuest = Quest<LoopTask>;

export class LoopEngine extends Engine<never, LoopTask> {
  ledger: Ledger;
  /** Optional tasks that were not ready when their turn came and have not run since. */
  skippedTasks = new Set<string>();

  constructor(tasks: LoopTask[], completedTasks: string[]) {
    const completed_set = new Set<string>(completedTasks.map((n) => n.trim()));
    // Completed tasks are always completed
    tasks = tasks.map((task) => {
      if (completed_set.has(task.name)) return { ...task, completed: () => true };
      return task;
    });
    super(tasks);
    this.ledger = createLedger();

    for (const task of completed_set) {
      if (!this.tasks_by_name.has(task)) debug(`Warning: Unknown completedtask ${task}`);
    }
  }

  /**
   * Get the first unfinished task in list order. Unlike grimoire, which skips any task that is not
   * available, throw if a required task is not available. Only optional tasks are skipped.
   */
  public getNextTask(): LoopTask | undefined {
    for (const task of this.tasks) {
      if (task.name === args.debug.abort) throw `Abort requested on task ${task.name}`;
      if (task.completed()) continue;
      if (this.available(task)) {
        this.skippedTasks.delete(task.name);
        return task;
      }
      if (!task.optional) throw this.unavailableReason(task);
      this.skippedTasks.add(task.name);
    }
    return undefined;
  }

  /** Explain why an unfinished task is not available, checking in the same order as grimoire. */
  private unavailableReason(task: LoopTask): string {
    const skip = task.limit?.skip;
    if (skip !== undefined && this.attempts[task.name] >= skip) {
      return `Task ${task.name} reached its limit.skip of ${skip}`;
    }
    const after = task.after?.find((name) => !this.tasks_by_name.get(name)?.completed());
    if (after) return `Task ${task.name} comes after ${after}, which is not completed`;
    return `Task ${task.name} is not ready`;
  }

  run(actions?: number): void {
    try {
      super.run(actions);
    } finally {
      try {
        this.ledger.close();
      } catch (error) {
        // Don't hide the error that stopped the day
        print(`Unable to take the last profit count: ${error}`, "red");
      }
      printReport(this.ledger);
    }
  }

  execute(task: LoopTask): void {
    if (args.debug.confirm && !userConfirm(`Executing ${task.name}, continue?`)) {
      throw `User rejected execution of task ${task.name}`;
    }

    const questName = task.name.split("/")[0];
    this.ledger.switchTo(`${questName}@${task.tracking ?? "Other"}`);
    super.execute(task);
  }

  post(task: LoopTask): void {
    super.post(task);
    if (get("_lastCombatLost")) throw "Fight was lost; stop.";
    if (have($effect`Beaten Up`)) uneffect($effect`Beaten Up`);
  }

  initPropertiesManager(manager: PropertiesManager): void {
    super.initPropertiesManager(manager);
    manager.set({ valueOfAdventure: args.minor.voa });
    // June cleaver choices, sourced from phccs
    manager.setChoices({
      1467: 3,
      1468: 2,
      1469: 3,
      1470: 2,
      1471: 3,
      1472: 1,
      1473: 1,
      1474: 1,
      1475: 1,
    });
    set("garbo_yachtzeechain", true);
    set("garbo_candydish", true);
    set("garbo_dmtDupeItem", args.minor.duplicate);
  }
}
