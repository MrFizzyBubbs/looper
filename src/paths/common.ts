import { CombatStrategy } from "grimoire-kolmafia";
import {
  cliExecute,
  drink,
  eat,
  getPlayerId,
  getStorage,
  hippyStoneBroken,
  isOnline,
  itemAmount,
  mallPrice,
  myAdventures,
  myAscensions,
  myClosetMeat,
  myFullness,
  myInebriety,
  myMeat,
  mySign,
  myStorageMeat,
  putCloset,
  pvpAttacksLeft,
  retrieveItem,
  runChoice,
  takeCloset,
  toInt,
  toUrl,
  use,
  visitUrl,
  wait,
} from "kolmafia";
import {
  $effects,
  $familiar,
  $item,
  $items,
  $location,
  Clan,
  get,
  getRemainingLiver,
  getRemainingStomach,
  have,
  Macro,
  set,
} from "libram";
import { args } from "../args";
import { cliExecuteThrow, withCloseted } from "../lib";
import { LoopTask } from "../engine/engine";
import { isStooperDrunk } from "../organs";

const astralContainers = $items`astral hot dog dinner, astral six-pack, [10882]carton of astral energy drinks`;

export function pullAll(): LoopTask {
  return {
    name: "Pull All",
    completed: () => Object.keys(getStorage()).length === 0 && myStorageMeat() === 0,
    do: () => cliExecute("pull all"),
    post: () => cliExecute("refresh all"),
    limit: { tries: 1 },
  };
}

export function breakfast(): LoopTask[] {
  return [
    breakStone(),
    {
      name: "Closet Meat",
      completed: () => myMeat() <= args.minor.maxmeat || myClosetMeat() > 0,
      do: () => cliExecute(`closet put ${myMeat() - args.minor.maxmeat} meat`),
      limit: { tries: 1 },
    },
    {
      name: "Rain-Doh",
      completed: () => !have($item`can of Rain-Doh`),
      do: () => use($item`can of Rain-Doh`),
      limit: { tries: 1 },
    },
    {
      name: "Astral Constainer",
      completed: () => astralContainers.every((item) => !have(item)),
      do: () => astralContainers.filter((item) => have(item)).forEach((item) => use(item)),
      limit: { tries: 1 },
    },
    {
      name: "Every Skill",
      completed: () => get("_bookOfEverySkillUsed", false),
      do: () => use($item`The Big Book of Every Skill`),
      limit: { tries: 1 },
    },
    {
      name: "Enable Reverser",
      completed: () => get("backupCameraReverserEnabled"),
      do: () => cliExecute("backupcamera reverser on"),
      limit: { tries: 1 },
    },
    {
      name: "Tune Moon",
      completed: () => mySign() === args.minor.tune || get("moonTuned"),
      do: () => cliExecute(`spoon ${args.minor.tune}`),
      limit: { tries: 1 },
    },
    {
      name: "Duplicate",
      optional: true,
      ready: () =>
        myAdventures() > 0 &&
        !isStooperDrunk() &&
        get("encountersUntilDMTChoice") <=
          $familiar`Machine Elf`.fightsLimit - $familiar`Machine Elf`.fightsToday,
      completed: () => get("lastDMTDuplication") >= myAscensions(),
      prepare: () => {
        set("choiceAdventure1125", `1&iid=${toInt(args.minor.duplicate)}`);
      },
      do: $location`The Deep Machine Tunnels`,
      post: () => {
        // Prevent PvP theft
        putCloset(itemAmount(args.minor.duplicate), args.minor.duplicate);
        // Clear these to avoid interrupting garbo
        set("_lastCombatWon", true);
        set("_lastCombatLost", false);
      },
      acquire: () => [
        { item: args.minor.duplicate, get: () => takeCloset(1, args.minor.duplicate) },
      ],
      choices: { 1119: 4 },
      combat: new CombatStrategy().macro(new Macro().attack().repeat()),
      outfit: {
        weapon: $items`Fourth of May Cosplay Saber, Space Trip safety headphones, keg shield`,
        familiar: $familiar`Machine Elf`,
        modifier: "muscle",
      },
      limit: { tries: 6 },
    },
    {
      name: "Detective Solver",
      completed: () => get("_detectiveCasesCompleted") >= 3,
      do: () => cliExecuteThrow("Detective Solver"),
      limit: { tries: 1 },
    },
    {
      name: "Clan Fortune",
      completed: () => get("_clanFortuneConsultUses") >= 3 || !isOnline("CheeseFax"),
      do: () =>
        Clan.with("Bonus Adventures from Hell", () =>
          cliExecute(`fortune ${getPlayerId("CheeseFax")}`)
        ),
      post: () => wait(10),
      limit: { tries: 3 },
    },
    {
      name: "Breakfast",
      completed: () => get("breakfastCompleted"),
      do: () => cliExecute("breakfast"),
      limit: { tries: 1 },
    },
  ];
}

function fullnessToRemove(): number {
  const drinkDocClock =
    !get("_docClocksThymeCocktailDrunk") &&
    have($item`Doc Clock's thyme cocktail`) &&
    getRemainingLiver() >= 4;
  const drinkMadLiquor =
    !get("_madLiquorDrunk") &&
    have($item`The Mad Liquor`) &&
    getRemainingLiver() - (drinkDocClock ? 4 : 0) >= 3;
  return (drinkDocClock ? 2 : 0) + (drinkMadLiquor ? 1 : 0);
}

export function batfellow(): LoopTask[] {
  if (!args.minor.batfellow) return [];
  return [
    {
      name: "Kickstart Liver",
      optional: true,
      completed: () => myInebriety() >= 2 || get("_mrBurnsgerEaten"),
      ready: () => have($item`Mr. Burnsger`) && getRemainingStomach() >= 4,
      do: () => {
        withCloseted($items`mime army shotglass`, () => {
          if (have($item`astral pilsner`, 2)) drink($item`astral pilsner`, 2);
          else if (mallPrice($item`splendid martini`) < 20_000) drink($item`splendid martini`, 2);
          else throw new Error("Unable to find a suitable booze to kickstart our liver with.");
        });
      },
      effects: $effects`Ode to Booze`,
      limit: { tries: 1 },
    },
    {
      name: "Burnsger",
      optional: true,
      completed: () => get("_mrBurnsgerEaten"),
      ready: () => have($item`Mr. Burnsger`) && getRemainingStomach() >= 4 && myInebriety() >= 2,
      prepare: (): void => {
        if (!get("_milkOfMagnesiumUsed")) {
          retrieveItem($item`milk of magnesium`);
          use($item`milk of magnesium`);
        }
      },
      do: () => eat($item`Mr. Burnsger`),
      limit: { tries: 1 },
    },
    {
      name: "Kickstart Stomach",
      completed: () => myFullness() >= fullnessToRemove(),
      prepare: () => {
        if (!get("_milkOfMagnesiumUsed")) {
          retrieveItem($item`milk of magnesium`);
          use($item`milk of magnesium`);
        }
      },
      do: () => {
        if (mallPrice($item`Yeast of Boris`) < 10_000) {
          eat($item`Boris's bread`, fullnessToRemove());
        } else throw `Unable to find a suitable food to kickstart our stomach with.`;
      },
      limit: { tries: 1 },
    },
    {
      name: "Doc Clock",
      optional: true,
      completed: () => get("_docClocksThymeCocktailDrunk"),
      ready: () =>
        have($item`Doc Clock's thyme cocktail`) && getRemainingLiver() >= 4 && myFullness() >= 2,
      do: () => drink($item`Doc Clock's thyme cocktail`),
      effects: $effects`Ode to Booze`,
      limit: { tries: 1 },
    },
    {
      name: "Mad Liquor",
      optional: true,
      completed: () => get("_madLiquorDrunk"),
      ready: () => have($item`The Mad Liquor`) && getRemainingLiver() >= 3 && myFullness() >= 1,
      do: () => drink($item`The Mad Liquor`),
      effects: $effects`Ode to Booze`,
      limit: { tries: 1 },
    },
  ];
}

export function duffo(): LoopTask[] {
  return [
    {
      name: "Party Fair",
      completed: () => get("_questPartyFair") !== "unstarted",
      do: (): void => {
        visitUrl(toUrl($location`The Neverending Party`));
        if (["food", "booze"].includes(get("_questPartyFairQuest"))) {
          runChoice(1); // Accept quest
        } else {
          runChoice(2); // Decline quest
        }
      },
      limit: { tries: 1 },
    },
    {
      name: "Duffo",
      completed: () =>
        get("_questPartyFairProgress") !== "" ||
        ["", "finished"].includes(get("_questPartyFair")) ||
        !["food", "booze"].includes(get("_questPartyFairQuest")),
      do: () => cliExecuteThrow("duffo go"),
      post: () => Clan.join("Margaretting Tye"),
      limit: { tries: 1 },
    },
  ];
}

export function breakStone(): LoopTask {
  return {
    name: "Break Stone",
    completed: () => hippyStoneBroken(),
    do: () => visitUrl("peevpee.php?action=smashstone&confirm=on"),
    limit: { tries: 1 },
  };
}

function noPvPStances(): boolean {
  const page = visitUrl("peevpee.php?place=fight");
  const pattern = /Use your\s+<select name="stance"><\/select>/;
  return page.match(pattern) !== null;
}

export function pvp(): LoopTask[] {
  return [
    {
      name: "Pledge Allegiance",
      completed: () => !visitUrl("peevpee.php?place=fight").includes("Pledge allegiance to"),
      do: () => visitUrl("peevpee.php?action=pledge&place=fight&pwd"),
      limit: { tries: 1 },
    },
    {
      name: "Swagger",
      ready: () => hippyStoneBroken(),
      completed: () => pvpAttacksLeft() === 0 || noPvPStances(),
      do: () => {
        cliExecute("unequip");
        cliExecute("UberPvPOptimizer");
        cliExecute("swagger");
      },
      limit: { tries: 1 },
    },
  ];
}
