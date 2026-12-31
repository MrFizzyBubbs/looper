/* eslint-env node */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { errorFrom, loadLooper } = require("./helpers/looper");

const ASCENSION_PATHS = ["cs", "casual", "smol", "robot"];
const PATHS = [...ASCENSION_PATHS, "custom", "none"];
const STRATEGIES = ["garbo", "freecandy", "chrono", "crimbo"];
const OPTIONAL = ["Duplicate", "Kickstart Liver", "Burnsger", "Doc Clock", "Mad Liquor"];

function planTasks(looper, path, strategy) {
  Object.assign(looper.load("src/args").args.major, { path, strategy });
  return looper.getTasks(looper.load("src/day").planDay().quests);
}

/** Run a plan's real task list, controlling only which tasks are ready. */
function runPlan(looper, tasks, isReady) {
  const { LoopEngine } = looper.load("src/engine/engine");
  const ran = [];
  const engine = new LoopEngine(
    tasks.map((task) => ({
      ...task,
      completed: () => ran.includes(task.name),
      ready: () => isReady(task),
    })),
    []
  );
  engine.execute = (task) => ran.push(task.name);
  const error = errorFrom(() => engine.run());
  return { ran, error, skipped: [...engine.skippedTasks] };
}

const shortName = (task) => task.name.split("/")[1];
const names = (tasks) => tasks.map((task) => task.name);

for (const path of PATHS) {
  for (const strategy of STRATEGIES) {
    test(`${path} with ${strategy} runs in order or stops`, () => {
      const looper = loadLooper();
      const tasks = planTasks(looper, path, strategy);
      const optional = tasks.filter((task) => task.optional);

      assert.equal(tasks[0].name, "Setup/Git Update");
      assert.equal(tasks[tasks.length - 1].name, "Cleanup/Kmail");
      const legs = ASCENSION_PATHS.includes(path) ? 2 : 1;
      assert.deepEqual(optional.map(shortName), Array(legs).fill(OPTIONAL).flat());

      const everything = runPlan(looper, tasks, () => true);
      assert.deepEqual(everything, { ran: names(tasks), error: undefined, skipped: [] });

      const required = runPlan(looper, tasks, (task) => !task.optional);
      assert.deepEqual(required, {
        ran: names(tasks.filter((task) => !task.optional)),
        error: undefined,
        skipped: names(optional),
      });

      for (const blocked of tasks.filter((task) => task.ready && !task.optional)) {
        const { ran, error } = runPlan(looper, tasks, (task) => task.name !== blocked.name);
        assert.equal(error, `Task ${blocked.name} is not ready`);
        assert.deepEqual(ran, names(tasks.slice(0, tasks.indexOf(blocked))));
      }
    });
  }
}

test("every path refuses to run on the wrong path", () => {
  const looper = loadLooper({ game: { myPath: () => "wrong path" } });
  for (const path of ASCENSION_PATHS) {
    const run = planTasks(looper, path, "garbo").find((task) => shortName(task) === "Run");
    assert.equal(run.ready?.(), false, path);
  }
});

test("auto counts down before a real run, but not in list mode", () => {
  let waits = 0;
  const looper = loadLooper({ game: { wait: () => waits++, holiday: () => "" } });
  const { args } = looper.load("src/args");
  args.debug.list = true;
  planTasks(looper, "none", "auto");
  assert.equal(waits, 0);
  args.debug.list = false;
  planTasks(looper, "none", "auto");
  assert.equal(waits, 1);
});

test("cleanup deletes only unwanted kmail, and checking deletes nothing", () => {
  let inbox = ["CheeseFax", "A Friend", "OnlyFax"].map((senderName) => ({ senderName }));
  const Kmail = {
    inbox: () => inbox,
    delete: (kmails) => (inbox = inbox.filter((kmail) => !kmails.includes(kmail))),
  };
  const cleanup = planTasks(loadLooper({ game: { Kmail } }), "none", "garbo").pop();

  assert.equal(cleanup.completed(), false);
  assert.equal(inbox.length, 3);
  cleanup.do();
  assert.deepEqual(inbox, [{ senderName: "A Friend" }]);
  assert.equal(cleanup.completed(), true);
});

test("batfellow=false leaves the batfellow tasks out", () => {
  const looper = loadLooper();
  looper.load("src/args").args.minor.batfellow = false;
  assert.deepEqual(looper.load("src/paths/common").batfellow(), []);
});

function duplicateTask(game) {
  const looper = loadLooper({
    game: {
      $familiar: ([name]) => ({ name, fightsLimit: 5, fightsToday: 0 }),
      get: (property, fallback) => {
        if (property === "encountersUntilDMTChoice") return 0;
        return property === "logPreferenceChangeFilter" ? "" : fallback;
      },
      inebrietyLimit: () => 14,
      myAdventures: () => 50,
      myInebriety: () => 14,
      ...game,
    },
  });
  const task = looper
    .load("src/paths/common")
    .breakfast()
    .find(({ name }) => name === "Duplicate");
  return { looper, task };
}

test("Duplicate is only skipped without adventures or once Stooper drunk", () => {
  assert.equal(duplicateTask({}).task.ready(), true);
  assert.equal(duplicateTask({ myAdventures: () => 0 }).task.ready(), false);
  assert.equal(duplicateTask({ myInebriety: () => 15 }).task.ready(), false);
});

test("Duplicate takes its item from the closet and never buys it", () => {
  const acquire = (inventory, closet) => {
    const stock = { inventory, closet, bought: 0 };
    const { looper, task } = duplicateTask({
      itemAmount: () => stock.inventory,
      equippedAmount: () => 0,
      takeCloset: (quantity) => {
        if (stock.closet < quantity) return false;
        stock.closet -= quantity;
        stock.inventory += quantity;
        return true;
      },
      buy: () => stock.bought++,
      retrieveItem: () => stock.bought++,
    });
    const { LoopEngine } = looper.load("src/engine/engine");
    const error = errorFrom(() => new LoopEngine([task], []).acquireItems(task));
    return { ...stock, failed: error !== undefined };
  };

  assert.deepEqual(acquire(0, 3), { inventory: 1, closet: 2, bought: 0, failed: false });
  assert.deepEqual(acquire(1, 3), { inventory: 1, closet: 3, bought: 0, failed: false });
  assert.deepEqual(acquire(0, 0), { inventory: 0, closet: 0, bought: 0, failed: true });
});

/** Run the real batfellow tasks against a small model of the organs. */
function runBatfellow(owned) {
  const stomach = 15;
  const liver = 14;
  const items = new Set(owned);
  const eaten = {};
  let full = 0;
  let drunk = 0;

  const looper = loadLooper({
    game: {
      get: (property) => (property === "logPreferenceChangeFilter" ? "" : eaten[property]),
      have: ({ name }) => items.has(name),
      myFullness: () => full,
      myInebriety: () => drunk,
      getRemainingStomach: () => stomach - full,
      getRemainingLiver: () => liver - drunk,
      itemAmount: () => 0,
      mallPrice: () => 1,
      eat: ({ name }, quantity = 1) => {
        if (name !== "Mr. Burnsger") return (full += quantity);
        items.delete(name);
        eaten._mrBurnsgerEaten = true;
        full += 4;
        drunk -= 2;
      },
      drink: ({ name }, quantity = 1) => {
        if (name === "splendid martini") return (drunk += quantity);
        items.delete(name);
        if (name === "Doc Clock's thyme cocktail") {
          eaten._docClocksThymeCocktailDrunk = true;
          drunk += 4;
          full -= 2;
        } else {
          eaten._madLiquorDrunk = true;
          drunk += 3;
          full -= 1;
        }
      },
    },
  });
  const ran = [];
  const tasks = looper.load("src/paths/common").batfellow();
  const engine = new (looper.load("src/engine/engine").LoopEngine)(tasks, []);
  engine.execute = (task) => {
    task.do();
    assert.ok(task.completed(), `${task.name} did not complete`);
    ran.push(task.name);
  };
  assert.equal(
    errorFrom(() => engine.run()),
    undefined
  );
  assert.equal(items.size, 0, `left over: ${[...items]}`);
  return ran;
}

test("batfellow uses every item owned, with only the kickstarts it needs", () => {
  const [burnsger, docClock, madLiquor] = [
    "Mr. Burnsger",
    "Doc Clock's thyme cocktail",
    "The Mad Liquor",
  ];
  const stomach = "Kickstart Stomach";
  const eatBurnsger = ["Kickstart Liver", "Burnsger"];

  assert.deepEqual(runBatfellow([]), []);
  assert.deepEqual(runBatfellow([burnsger]), eatBurnsger);
  assert.deepEqual(runBatfellow([docClock]), [stomach, "Doc Clock"]);
  assert.deepEqual(runBatfellow([madLiquor]), [stomach, "Mad Liquor"]);
  assert.deepEqual(runBatfellow([docClock, madLiquor]), [stomach, "Doc Clock", "Mad Liquor"]);
  assert.deepEqual(runBatfellow([burnsger, docClock, madLiquor]), [
    ...eatBurnsger,
    "Doc Clock",
    "Mad Liquor",
  ]);
});

test("each strategy overdrinks with its own command", () => {
  const overdrink = (strategy, ascend) => {
    const commands = [];
    const properties = [];
    const looper = loadLooper({
      game: {
        cliExecute: (command) => commands.push(command.trim()),
        withProperties: (values, action) => {
          properties.push(values);
          return action();
        },
      },
    });
    const task = looper
      .load(`src/strategies/${strategy}`)
      [strategy].tasks(ascend)
      .find(({ name }) => name === "Overdrink");
    assert.equal(task.outfit.familiar.name, "Stooper");
    assert.deepEqual(task.limit, { tries: 1 });
    task.do();
    assert.deepEqual(properties, [{ spiceMelangeUsed: true, currentMojoFilters: 3 }]);
    return commands;
  };

  assert.deepEqual(overdrink("garbo", true), ["CONSUME NIGHTCAP VALUE 3250"]);
  assert.deepEqual(overdrink("crimbo", true), ["CONSUME NIGHTCAP VALUE 3250"]);
  assert.deepEqual(overdrink("chrono", true), ["CONSUME NIGHTCAP NOMEAT"]);
  assert.deepEqual(overdrink("freecandy", true), ["CONSUME VALUE 15000 NIGHTCAP NOMEAT"]);
  for (const strategy of ["garbo", "crimbo", "chrono"]) {
    assert.deepEqual(overdrink(strategy, false), ["CONSUME NIGHTCAP"]);
  }
  assert.deepEqual(overdrink("freecandy", false), ["CONSUME VALUE 15000 NIGHTCAP"]);
});
