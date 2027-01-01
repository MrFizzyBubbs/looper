/* eslint-env node */
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.join(__dirname, "../..");
const grimoire = require.resolve("grimoire-kolmafia/dist/index.js");
const compiled = new Map();

function compile(file) {
  if (!compiled.has(file)) {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    compiled.set(file, new Function("require", "module", "exports", outputText));
  }
  return compiled.get(file);
}

/** Stands in for any part of the game a test doesn't model: it can be called, read or looped over. */
function anything() {
  return new Proxy(function () {}, {
    get: (_, key) => {
      if (key === Symbol.toPrimitive) return () => "0";
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.hasInstance) return undefined; // Nothing is an instance of it
      return anything();
    },
    apply: anything,
    construct: anything,
  });
}

function defaultGame() {
  const things = new Map();
  const thing = (name) => {
    if (!things.has(name)) {
      things.set(name, { name, toString: () => name, tradeable: true, discardable: true });
    }
    return things.get(name);
  };
  const one = ([name]) => thing(name);
  const many = ([names]) => names.split(", ").map(thing);

  return {
    $class: one,
    $effect: one,
    $familiar: one,
    $item: one,
    $path: one,
    $effects: many,
    $items: many,
    bufferToFile: () => true,
    choiceFollowsFight: () => false,
    fileToBuffer: () => "",
    get: (property, fallback) => (property === "logPreferenceChangeFilter" ? "" : fallback),
    getProperty: () => "",
    have: () => false,
    inMultiFight: () => false,
    itemType: () => "food",
    Kmail: { inbox: () => [] },
    makeValue: () => ({ value: () => 0 }),
    myAdventures: () => 0,
    myName: () => "tester",
    numericModifier: () => 0,
    clamp: (x, min, max) => Math.min(Math.max(x, min), max),
    print: () => undefined,
    sumNumbers: (numbers) => numbers.reduce((a, b) => a + b, 0),
    todayToString: () => "20260101",
    undelay: (value, ...args) => (typeof value === "function" ? value(...args) : value),
    wait: () => undefined,
  };
}

/**
 * Load looper and grimoire's real code on top of a pretend game.
 * @param options.game Functions from kolmafia, libram and garbo-lib to replace.
 * @param options.modules Looper files to replace, such as { "src/day": { planDay } }.
 * @param options.realCount Whether to load the real count, instead of one that owns nothing.
 */
function loadLooper({ game: overrides = {}, modules = {}, realCount = false } = {}) {
  const game = { ...defaultGame(), ...overrides };
  const library = new Proxy(game, {
    get: (target, key) => (key === "__esModule" ? true : key in target ? target[key] : anything()),
  });
  const emptyCount = { countOwned: () => ({ meat: 0, items: {}, turns: 0, time: 0 }) };
  const replaced = new Map(
    Object.entries({
      ...(realCount ? {} : { "src/ledger/count": emptyCount }),
      ...modules,
    }).map(([name, exports]) => [path.join(root, `${name}.ts`), exports])
  );
  const loaded = new Map();

  function load(file) {
    if (replaced.has(file)) return replaced.get(file);
    if (!loaded.has(file)) {
      const module = { exports: {} };
      loaded.set(file, module);
      const requireFrom = (name) => {
        if (["kolmafia", "libram", "garbo-lib"].includes(name)) return library;
        if (name === "grimoire-kolmafia") return load(grimoire);
        const target = path.join(path.dirname(file), name);
        const extension = path.extname(file);
        const isFile = fs.existsSync(target + extension);
        return load(isFile ? target + extension : path.join(target, `index${extension}`));
      };
      compile(file)(requireFrom, module, module.exports);
    }
    return loaded.get(file).exports;
  }

  const looper = {
    game,
    getTasks: load(grimoire).getTasks,
    load: (name) => load(path.join(root, `${name}.ts`)),
  };
  // Outfits and combat are grimoire's job, and need far more of the game than we model
  Object.assign(looper.load("src/engine/engine").LoopEngine.prototype, {
    dress: () => undefined,
    setCombat: () => undefined,
  });
  return looper;
}

/** The error thrown by an action, as text, or undefined if it finished. */
function errorFrom(action) {
  try {
    action();
    return undefined;
  } catch (error) {
    if (error instanceof Error) throw error; // Looper throws text, so this is a broken test
    return error;
  }
}

module.exports = { errorFrom, loadLooper };
