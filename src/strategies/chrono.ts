import { myAdventures } from "kolmafia";
import { cliExecuteThrow } from "../lib";
import { isOverdrunk, isStooperDrunk } from "../organs";
import { caldera, garboNobarf, overdrink, stooper } from "./common";
import { Strategy } from "./strategy";

export const chrono: Strategy = {
  name: "chrono",
  tasks: (ascend: boolean) => [
    garboNobarf(ascend),
    {
      name: "Chrono",
      completed: () => myAdventures() === 0 || isStooperDrunk(),
      do: () => cliExecuteThrow("chrono"),
      limit: { tries: 1 },
      tracking: "Chrono",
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
            do: () => cliExecuteThrow("chrono"),
            limit: { tries: 1 },
            tracking: "Chrono",
          },
        ]
      : []),
  ],
};
