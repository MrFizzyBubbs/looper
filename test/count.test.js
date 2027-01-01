/* eslint-env node */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadLooper } = require("./helpers/looper");

/** Run the real count on an account that owns only what is given. */
function countItems({ familiars = {}, activeFamiliar, workshed = "none", places = {} }) {
  const all = Object.keys(familiars).map((name) => ({ name }));
  const active = all.find(({ name }) => name === activeFamiliar);
  const nothing = { name: "none" };
  const item = (name) => (name === "none" ? nothing : { name, toString: () => name });
  const wornBy = (familiar) => item(familiars[familiar?.name]?.wearing ?? "none");
  const worn = wornBy(active);
  const place = (name) => () => places[name] ?? {};

  const looper = loadLooper({
    realCount: true,
    game: {
      $item: ([name]) => item(name),
      toItem: item,
      Familiar: { all: () => all },
      have: ({ name }) => familiars[name]?.owned ?? true,
      myFamiliar: () => active,
      familiarEquippedEquipment: wornBy,
      Slot: { all: () => ["familiar"] },
      equippedItem: () => worn,
      equippedAmount: ({ name }) => (name !== "none" && name === worn.name ? 1 : 0),
      getInventory: place("inventory"),
      getShop: place("shop"),
      getCloset: place("closet"),
      getDisplay: place("display"),
      getCampground: place("campground"),
      getWorkshed: () => item(workshed),
      GARDEN_ITEMS: {
        rock: item("packet of rock seeds"),
        grass: item("packet of tall grass seeds"),
      },
      getStorage: place("storage"),
      getFreePulls: place("freePulls"),
      getNoPulls: place("noPulls"),
    },
  });
  return looper.load("src/ledger/count").countOwned().items;
}

test("gear is counted once for every familiar wearing it", () => {
  const items = countItems({
    familiars: {
      Mosquito: { wearing: "tiny hat" },
      Leprechaun: { wearing: "tiny hat" },
      "Baby Gravy Fairy": { wearing: "tiny shoes" },
      "Levitating Potato": {},
    },
    places: { inventory: { "tiny hat": 1 } },
  });
  assert.deepEqual(items, { "tiny hat": 3, "tiny shoes": 1 });
});

test("the active familiar's gear is counted once, as equipment", () => {
  const items = countItems({
    familiars: { Mosquito: { wearing: "tiny hat" }, Leprechaun: { wearing: "tiny hat" } },
    activeFamiliar: "Mosquito",
  });
  assert.deepEqual(items, { "tiny hat": 2 });
});

test("familiars you don't have are left out", () => {
  const items = countItems({ familiars: { Mosquito: { wearing: "tiny hat", owned: false } } });
  assert.deepEqual(items, {});
});

test("storage includes free pulls and items that can't be pulled", () => {
  const items = countItems({
    places: {
      inventory: { gem: 1 },
      storage: { gem: 2, sword: 1 },
      freePulls: { ticket: 3 },
      noPulls: { trophy: 1 },
    },
  });
  assert.deepEqual(items, { gem: 3, sword: 1, ticket: 3, trophy: 1 });
});

test("ascending doesn't change the count", () => {
  const before = countItems({ places: { inventory: { gem: 2, ticket: 3, trophy: 1 } } });
  const after = countItems({
    places: { storage: { gem: 2 }, freePulls: { ticket: 3 }, noPulls: { trophy: 1 } },
  });
  assert.deepEqual(after, before);
});

test("installing a workshed or planting a garden doesn't change the count", () => {
  const before = countItems({
    places: { inventory: { "model train set": 1, "packet of rock seeds": 2 } },
  });
  const after = countItems({
    workshed: "model train set",
    places: {
      inventory: { "packet of rock seeds": 1 },
      // KoLmafia gives the garden's age as its seeds' quantity, and lists more than items you own
      campground: { "model train set": 1, "packet of rock seeds": 5, "groveling gravel": 3 },
    },
  });
  assert.deepEqual(after, before);
});
