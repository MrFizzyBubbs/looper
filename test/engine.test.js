/* eslint-env node */
const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const { errorFrom, loadLooper } = require("./helpers/looper");

let looper, ran;

beforeEach(() => {
  looper = loadLooper();
  ran = [];
});

function task(name, options = {}) {
  return { name, completed: () => ran.includes(name), do: () => ran.push(name), ...options };
}

function createEngine(tasks, completedTasks = []) {
  const { LoopEngine } = looper.load("src/engine/engine");
  return new LoopEngine(tasks, completedTasks);
}

test("tasks run in list order", () => {
  createEngine([task("A"), task("B"), task("C")]).run();
  assert.deepEqual(ran, ["A", "B", "C"]);
});

test("a required task that isn't ready stops the day", () => {
  const engine = createEngine([task("A"), task("B", { ready: () => false }), task("C")]);
  assert.equal(
    errorFrom(() => engine.run()),
    "Task B is not ready"
  );
  assert.deepEqual(ran, ["A"]);
});

test("an optional task that isn't ready is skipped and remembered", () => {
  const engine = createEngine([
    task("A"),
    task("B", { optional: true, ready: () => false }),
    task("C"),
  ]);
  engine.run();
  assert.deepEqual(ran, ["A", "C"]);
  assert.deepEqual([...engine.skippedTasks], ["B"]);
});

test("a skipped task that becomes ready runs, and is no longer reported", () => {
  const engine = createEngine([
    task("A", { optional: true, ready: () => ran.includes("B") }),
    task("B"),
    task("C"),
  ]);
  engine.run();
  assert.deepEqual(ran, ["B", "A", "C"]);
  assert.equal(engine.skippedTasks.size, 0);
});

test("the error says why a task is unavailable", () => {
  const after = createEngine([task("B", { after: ["A"], ready: () => false }), task("A")]);
  assert.equal(
    errorFrom(() => after.run()),
    "Task B comes after A, which is not completed"
  );

  const limited = createEngine([task("C", { completed: () => false, limit: { skip: 2 } })]);
  assert.equal(
    errorFrom(() => limited.run()),
    "Task C reached its limit.skip of 2"
  );
  assert.deepEqual(ran, ["C", "C"]);
});

test("completedtasks are never run", () => {
  createEngine([task("A"), task("B")], ["A"]).run();
  assert.deepEqual(ran, ["B"]);
});

test("the last count is taken even after an error", () => {
  const engine = createEngine([task("Quest/A", { ready: () => false })]);
  let closed = 0;
  engine.ledger.close = () => closed++;
  errorFrom(() => engine.run());
  assert.equal(closed, 1);
});

test("a failed last count doesn't hide the error that stopped the day", () => {
  const engine = createEngine([task("A", { ready: () => false })]);
  engine.ledger.close = () => {
    throw "count failed";
  };
  assert.equal(
    errorFrom(() => engine.run()),
    "Task A is not ready"
  );
});
