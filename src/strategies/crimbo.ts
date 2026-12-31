import { availableAmount, Item, myAdventures, myAscensions, print } from "kolmafia";
import { get, set } from "libram";
import { args } from "../args";
import { LoopTask } from "../engine/engine";
import { bestTub, mineGiantVein, soak } from "../labyrinth";
import { cliExecuteThrow } from "../lib";
import { isStooperDrunk } from "../organs";
import { garboNobarf } from "./common";
import { garbo } from "./garbo";
import { Strategy } from "./strategy";

// Every element is covered after three tubs.
const MAX_SOAKS = 3;

const ELEMENTAL_GEMS = new Map<string, Item>([
  ["hot", Item.get("Hell ruby")],
  ["cold", Item.get("Hell sapphire")],
  ["stench", Item.get("Hell emerald")],
  ["spooky", Item.get("Hell hematite")],
  ["sleaze", Item.get("Hell amethyst")],
]);

// Progress is kept per ascension because the strategy runs both before and after ascending.
const PROGRESS = "_looperCrimboProgress";

function progress(): string[] {
  const prefix = `${myAscensions()}:`;
  return get(PROGRESS, "")
    .split(",")
    .filter((entry) => entry.startsWith(prefix))
    .map((entry) => entry.slice(prefix.length));
}

function recordProgress(step: string): void {
  const steps = [...progress(), step];
  set(PROGRESS, steps.map((step) => `${myAscensions()}:${step}`).join(","));
}

function crimboStep(name: string, action: () => void): LoopTask {
  return {
    name,
    completed: () => progress().includes(name) || myAdventures() === 0 || isStooperDrunk(),
    do: () => {
      action();
      recordProgress(name);
    },
    limit: { tries: 1 },
    tracking: "Crimbo",
  };
}

function giantVein(): void {
  const byAmount = [...ELEMENTAL_GEMS]
    .sort(([, a], [, b]) => availableAmount(a) - availableAmount(b))
    .map(([element]) => element);
  // Physical veins hold Hell diamonds
  mineGiantVein(["physical", ...byAmount]);
}

function tubPiles(): void {
  const soaked = progress()
    .filter((step) => step.startsWith("soak "))
    .map((step) => step.slice("soak ".length));
  // An interrupted run may have soaked without collecting the piles
  if (soaked.length > 0) cliExecuteThrow("crimbo mode=piles");

  while (soaked.length < MAX_SOAKS && myAdventures() > 0) {
    const tub = bestTub(soaked);
    if (!tub || tub.piles <= args.minor.crimbotubpiles) {
      print(`Not soaking, the best tub would help with ${tub?.piles ?? 0} gem piles`, "blue");
      return;
    }
    print(`Soaking for ${tub.resists.join(" and ")} (${tub.piles} gem piles left)`, "blue");
    soak(tub);
    soaked.push(tub.room.element);
    recordProgress(`soak ${tub.room.element}`);
    cliExecuteThrow("crimbo mode=piles");
  }
}

export const crimbo: Strategy = {
  name: "crimbo",
  tasks: (ascend: boolean) => [
    garboNobarf(ascend),
    crimboStep("Crimbo Towers", () => cliExecuteThrow("crimbo mode=towers")),
    crimboStep("Crimbo Giant Vein", giantVein),
    crimboStep("Crimbo Piles", () => cliExecuteThrow("crimbo mode=piles")),
    crimboStep("Crimbo Tub Piles", tubPiles),
    crimboStep("Crimbo Veins", () => cliExecuteThrow("crimbo mode=vein element=physical")),
    ...garbo.tasks(ascend),
  ],
};
