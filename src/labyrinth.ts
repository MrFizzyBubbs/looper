import {
  availableChoiceOptions,
  handlingChoice,
  myAdventures,
  print,
  runChoice,
  visitUrl,
} from "kolmafia";

const GRID_SIZE = 1333;
const GRID_CENTRE = 666;
const ELEMENTS = ["", "physical", "hot", "cold", "stench", "spooky", "sleaze"];
const MAX_VEIN_ATTEMPTS = 3;

// The two elements each tub, named by its room's element, gives resistance to.
const TUB_RESISTANCES: Record<string, string[]> = {
  hot: ["spooky", "cold"],
  cold: ["stench", "sleaze"],
  stench: ["hot", "spooky"],
  spooky: ["sleaze", "cold"],
  sleaze: ["stench", "hot"],
};

// [grid index, element | exits << 3, code, POI prototype, POI title, guard tower, POI image]
type RoomRow = [number, number, number, number, string, number, string];
// tower grid index -> [the tower outside it, open]
type Towers = Record<string, [number, number]>;
type Protos = Record<string, { k: string }>;
type Updates = {
  rooms: RoomRow[];
  protos?: Protos;
  towers?: Towers;
  spent?: number[];
  seq: number;
  more: boolean;
};

type Room = { index: number; x: number; y: number; element: string };
export type Tub = { room: Room; resists: string[]; piles: number };

// The game lists rooms in the order they were added, and a Map keeps that order, so the last is newest.
const rows = new Map<number, RoomRow>();
const protos: Protos = {};
let towers: Towers | null = null;
let spent = new Set<number>();
let seq = 0;

function refresh(): void {
  if (!towers) {
    const live = /^var LIVE = (.+?);\s*(?:\/\/|$)/m.exec(visitUrl("crimbo26.php", false));
    if (!live) throw "Could not read the Hell Labyrinth map";
    const { towers: liveTowers, protos: liveProtos } = JSON.parse(live[1]);
    towers = (liveTowers ?? {}) as Towers;
    Object.assign(protos, liveProtos);
  }

  for (let more = true; more; ) {
    const updates = JSON.parse(
      visitUrl(`crimbo26.php?action=updates&since=${seq}&mine=1`, false)
    ) as Updates;
    for (const row of updates.rooms) rows.set(row[0], row);
    Object.assign(protos, updates.protos);
    towers = updates.towers ?? towers;
    if (updates.spent) spent = new Set(updates.spent);
    more = updates.more && updates.seq > seq;
    seq = Math.max(seq, updates.seq);
  }
}

// A room is locked while any guard tower on its chain is closed.
function isLocked(gate: number): boolean {
  for (let hops = 0; gate && hops < 100; hops++) {
    const tower = towers?.[gate];
    if (!tower) return false;
    if (!tower[1]) return true;
    gate = tower[0];
  }
  return false;
}

// The unlocked, unused points of interest of a kind, oldest first.
function availablePois(kind: string): Room[] {
  return [...rows.values()]
    .filter((row) => protos[row[3]]?.k === kind && !spent.has(row[0]) && !isLocked(row[5]))
    .map(([index, element]) => ({
      index,
      x: (index % GRID_SIZE) - GRID_CENTRE,
      y: Math.floor(index / GRID_SIZE) - GRID_CENTRE,
      element: ELEMENTS[element & 7],
    }));
}

function distance(room: Room): number {
  return Math.hypot(room.x, room.y);
}

// Takes the option matching the pattern, returning whether it was there to take.
function usePoi(room: Room, pattern: RegExp): boolean {
  const leave = () => visitUrl("crimbo26.php?action=leave", false);
  visitUrl(`crimbo26.php?action=poi&pos=${room.x},${room.y}`, false);
  const options = handlingChoice() ? availableChoiceOptions() : {};
  const option = Object.entries(options).find(([, text]) => pattern.test(text));
  if (option) runChoice(Number(option[0]));
  leave();
  return option !== undefined;
}

/**
 * Mine the newest giant vein of the first element that has any.
 * @param elements The elements to look for, most wanted first.
 */
export function mineGiantVein(elements: string[]): void {
  refresh();
  const veins = availablePois("gembonanza");
  const element = elements.find((element) => veins.some((vein) => vein.element === element));
  const newest = veins
    .filter((vein) => vein.element === element)
    .reverse()
    .slice(0, MAX_VEIN_ATTEMPTS);
  for (const vein of newest) {
    if (usePoi(vein, /take a bunch/i)) return;
  }
  print("Could not mine a giant vein, it may already have been mined today", "red");
}

/**
 * @param soaked The tubs already used, whose elements are assumed to need no more resistance.
 * @returns The farthest tub of the type whose two elements have the most gem piles left.
 */
export function bestTub(soaked: string[]): Tub | null {
  refresh();
  const covered = soaked.flatMap((tub) => TUB_RESISTANCES[tub] ?? []);
  const piles = availablePois("trial").filter((pile) => !covered.includes(pile.element));
  return availablePois("hottub").reduce<Tub | null>((best, room) => {
    const resists = TUB_RESISTANCES[room.element] ?? [];
    const count = piles.filter((pile) => resists.includes(pile.element)).length;
    const better =
      !best || count > best.piles || (count === best.piles && distance(room) > distance(best.room));
    return better ? { room, resists, piles: count } : best;
  }, null);
}

export function soak(tub: Tub): void {
  if (myAdventures() === 0) throw "No adventures left to soak in a tub";
  if (!usePoi(tub.room, /why not/i)) {
    throw `Could not soak in the ${tub.room.element} tub at ${tub.room.x}, ${tub.room.y}`;
  }
}
