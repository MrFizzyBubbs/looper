import { CombatStrategy } from "grimoire-kolmafia";
import { bjornifyFamiliar, cliExecute, useSkill } from "kolmafia";
import {
  $effect,
  $familiar,
  $item,
  $location,
  $skill,
  get,
  Macro,
  uneffect,
  withProperties,
} from "libram";
import { cliExecuteThrow } from "../lib";
import { areOrgansFull, isOverdrunk, isStooperDrunk } from "../organs";
import { LoopTask } from "../engine/engine";

function distillateAdvs(): number {
  return Math.round(get("familiarSweat") ** 0.4);
}

export function garboNobarf(ascend: boolean): LoopTask {
  return {
    name: "Garbo Nobarf",
    completed: () => (get("_garboCompleted", "") !== "" && areOrgansFull()) || isStooperDrunk(),
    do: () => cliExecuteThrow(`garbo nobarf ${ascend ? "ascend" : ""}`),
    limit: { tries: 1 },
    tracking: "Garbo",
  };
}

export function stooper(): LoopTask {
  return {
    name: "Stooper",
    ready: () => distillateAdvs() >= 9 && areOrgansFull(),
    completed: () => isStooperDrunk(),
    do: () => cliExecute("drink stillsuit distillate"),
    limit: { tries: 1 },
  };
}

export function overdrink(command: string): LoopTask {
  return {
    name: "Overdrink",
    completed: () => isOverdrunk(),
    do: () =>
      withProperties({ spiceMelangeUsed: true, currentMojoFilters: 3 }, () =>
        cliExecuteThrow(command)
      ),
    outfit: { familiar: $familiar`Stooper` },
    limit: { tries: 1 },
  };
}

export function caldera(): LoopTask {
  return {
    name: "Caldera",
    completed: () => get("hallowienerVolcoino"),
    prepare: () => {
      bjornifyFamiliar($familiar`Warbear Drone`);
      useSkill($skill`Cannelloni Cocoon`);
    },
    do: $location`The Bubblin' Caldera`,
    post: () => {
      if (get("hallowienerVolcoino")) uneffect($effect`Drenched in Lava`);
    },
    acquire: [{ item: $item`heat-resistant sheet metal`, price: 5000, optional: true }],
    outfit: {
      weapon: $item`June cleaver`,
      offhand: $item`Drunkula's wineglass`,
      back: $item`Buddy Bjorn`,
      acc1: $item`lucky gold ring`,
      acc2: $item`mafia thumb ring`,
      acc3: $item`Mr. Screege's spectacles`,
      familiar: $familiar`Puck Man`,
      modifier: "mainstat",
    },
    combat: new CombatStrategy().macro(Macro.attack().repeat()),
    limit: { tries: 10 }, // Clear intro adventure
  };
}
