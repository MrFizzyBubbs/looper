import {
  cliExecute,
  equippedAmount,
  equippedItem,
  Familiar,
  familiarEquippedEquipment,
  getCampground,
  getCloset,
  getDisplay,
  getFreePulls,
  getInventory,
  getNoPulls,
  getShop,
  getStorage,
  Item,
  myClosetMeat,
  myFamiliar,
  myMeat,
  myStorageMeat,
  nowToInt,
  Slot,
  toItem,
  totalTurnsPlayed,
} from "kolmafia";
import { $item, $items, getFoldGroup, have } from "libram";
import { Count } from "./engine/ledger";

const worksheds = [
  "warbear LP-ROM burner",
  "warbear jackhammer drill press",
  "warbear induction oven",
  "warbear high-efficiency still",
  "warbear chemistry lab",
  "warbear auto-anvil",
  "spinning wheel",
  "snow machine",
  "Little Geneticist DNA-Splicing Lab",
  "portable Mayo Clinic",
  "Asdon Martin keyfob",
  "diabolic pizza cube",
  "cold medicine cabinet",
];

const gardens = [
  "packet of pumpkin seeds",
  "Peppermint Pip Packet",
  "packet of dragon's teeth",
  "packet of beer seeds",
  "packet of winter seeds",
  "packet of thanksgarden seeds",
  "packet of tall grass seeds",
  "packet of mushroom spores",
];

function getEquipment(): { [item: string]: number } {
  const items = [...new Set(Slot.all().map((slot) => equippedItem(slot)))];
  return items.reduce((obj, item) => {
    if (equippedAmount(item) > 0) obj[item.name] = equippedAmount(item);
    return obj;
  }, {} as { [item: string]: number });
}

function getTerrariumEquipment(): { [item: string]: number } {
  const items = Familiar.all()
    .filter((fam) => have(fam) && myFamiliar() !== fam)
    .map((fam) => familiarEquippedEquipment(fam))
    .filter((item) => item !== $item`none`);
  return items.reduce(
    (obj, item) => ({ ...obj, [item.name]: (obj[item.name] ?? 0) + 1 }),
    {} as { [item: string]: number }
  );
}

function getTradeableCampground(): { [item: string]: number } {
  const itemNames = Object.keys(getCampground()).filter((x) =>
    [...worksheds, ...gardens].includes(x)
  );
  return itemNames.reduce((obj, itemName) => ({ ...obj, [itemName]: 1 }), {});
}

function myItems(): Map<Item, number> {
  const inv = getInventory();
  const equips = getEquipment();
  const shop = getShop();
  const closet = getCloset();
  const storage = getStorage();
  const freePulls = getFreePulls();
  const noPulls = getNoPulls();
  const camp = getTradeableCampground();
  const terrarium = getTerrariumEquipment();
  const display = getDisplay();
  const overall = new Map<Item, number>();
  for (const itemName in {
    ...inv,
    ...equips,
    ...shop,
    ...closet,
    ...storage,
    ...freePulls,
    ...noPulls,
    ...camp,
    ...terrarium,
    ...display,
  }) {
    overall.set(
      toItem(itemName),
      [inv, equips, shop, closet, storage, freePulls, noPulls, camp, terrarium, display].reduce(
        (a, b) => a + (b[itemName] ?? 0),
        0
      )
    );
  }
  return overall;
}

/** Everything in myItems, with each foldable item counted as a single one of its forms. */
function myItemsByForm(): Map<Item, number> {
  const manyToOne = (primary: Item, mapped: Item[]): [Item, Item][] =>
    mapped.map((target: Item) => [target, primary]);

  const foldable = (item: Item): [Item, Item][] => manyToOne(item, getFoldGroup(item));

  const itemMappings = new Map<Item, Item>([
    ...foldable($item`liar's pants`),
    ...foldable($item`ice pick`),
    ...manyToOne($item`Spooky Putty sheet`, [
      $item`Spooky Putty monster`,
      ...getFoldGroup($item`Spooky Putty sheet`),
    ]),
    ...foldable($item`stinky cheese sword`),
    ...foldable($item`naughty paper shuriken`),
    ...foldable($item`Loathing Legion knife`),
    ...foldable($item`deceased crimbo tree`),
    ...foldable($item`makeshift turban`),
    ...foldable($item`turtle wax shield`),
    ...foldable($item`metallic foil bow`),
    ...foldable($item`ironic moustache`),
    ...foldable($item`bugged balaclava`),
    ...foldable($item`toggle switch (Bartend)`),
    ...foldable($item`mushroom cap`),
    ...manyToOne($item`can of Rain-Doh`, $items`empty Rain-Doh can`),
    ...manyToOne(
      $item`meteorite fragment`,
      $items`meteorite earring, meteorite necklace, meteorite ring`
    ),
    ...manyToOne(
      $item`Sneaky Pete's leather jacket`,
      $items`Sneaky Pete's leather jacket (collar popped)`
    ),
    ...manyToOne($item`Boris's Helm`, $items`Boris's Helm (askew)`),
    ...manyToOne($item`Jarlsberg's pan`, $items`Jarlsberg's pan (Cosmic portal mode)`),
    ...manyToOne(
      $item`tiny plastic sword`,
      $items`grogtini, bodyslam, dirty martini, vesper, cherry bomb, sangria del diablo`
    ),
    ...manyToOne(
      $item`earthenware muffin tin`,
      $items`blueberry muffin, bran muffin, chocolate chip muffin`
    ),
  ]);

  const inventory = new Map<Item, number>();
  for (const [item, quantity] of myItems().entries()) {
    const mappedItem = itemMappings.get(item) ?? item;
    inventory.set(mappedItem, quantity + (inventory.get(mappedItem) ?? 0));
  }
  return inventory;
}

export function countOwned(): Count {
  cliExecute("refresh shop");
  cliExecute("refresh storage");
  cliExecute("refresh inv");
  return {
    meat: myMeat() + myStorageMeat() + myClosetMeat(),
    items: Object.fromEntries(myItemsByForm()),
    turns: totalTurnsPlayed(),
    time: nowToInt(),
  };
}
