import { myAdventures } from "kolmafia";
import { get } from "libram";
import { cliExecuteThrow } from "../lib";
import { areOrgansFull, isOverdrunk, isStooperDrunk } from "../organs";
import { caldera, overdrink, stooper } from "./common";
import { Strategy } from "./strategy";
import { LoopTask } from "../engine/engine";

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function getScriptName(command: string): string {
  return capitalize(command.split(" ")[0]);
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

export function createNoBarfStrategy(command: string, overdrunk = false): Strategy {
  const scriptName = getScriptName(command);

  return {
    name: scriptName,
    tasks: (ascend: boolean) => [
      garboNobarf(ascend),
      {
        name: scriptName,
        completed: () => myAdventures() === 0 || isStooperDrunk(),
        do: () => cliExecuteThrow(command),
        limit: { tries: 1 },
        tracking: scriptName,
      },
      stooper(),
      overdrink(`CONSUME NIGHTCAP ${ascend ? "NOMEAT" : ""}`),
      ...(ascend
        ? [
            caldera(),
            {
              name: "Overdrunk",
              ready: () => isOverdrunk(),
              completed: () => myAdventures() === 0,
              do: () => cliExecuteThrow(overdrunk ? command : "garbo ascend"),
              limit: { tries: 1 },
              tracking: scriptName,
            },
          ]
        : []),
    ],
  };
}
