import assert from "node:assert/strict";
import test from "node:test";
import { readStoredIds, readStoredCount, writeStoredValue, toggleStoredId } from "../lib/safe-storage.ts";

function mockedStorage(map, options = {}) {
  globalThis.window = { localStorage: {
    getItem(key) { if (options.denyRead || (options.denyReadback && options.didWrite)) throw new Error("blocked"); return map.get(key) ?? null; },
    setItem(key, value) { if (options.denyWrite) throw new Error("blocked"); options.didWrite = true; if (!options.silentWrite) map.set(key, String(value)); },
  }};
}

test("reads existing saved IDs and report count unchanged", () => {
  const data = new Map([["plugspot:saved","[1,4,6]"],["plugspot:alerts","[2]"],["plugspot:reports","5"]]);
  mockedStorage(data);
  assert.deepEqual(readStoredIds("plugspot:saved"), [1,4,6]);
  assert.deepEqual(readStoredIds("plugspot:alerts"), [2]);
  assert.equal(readStoredCount("plugspot:reports"), 5);
  assert.equal(data.get("plugspot:saved"), "[1,4,6]");
});

test("invalid records do not crash or overwrite original values when reading", () => {
  const data = new Map([["plugspot:saved",'{"oops":1}'],["plugspot:alerts",'[1,"2",-1,null,2]'],["plugspot:reports","NaN"]]);
  mockedStorage(data);
  assert.deepEqual(readStoredIds("plugspot:saved"), []);
  assert.deepEqual(readStoredIds("plugspot:alerts"), [1,2]);
  assert.equal(readStoredCount("plugspot:reports"), 0);
  assert.equal(data.get("plugspot:saved"), '{"oops":1}');
});

test("malformed data or denied browser storage remains nonfatal", () => {
  const data = new Map([["plugspot:saved","["]]);
  mockedStorage(data);
  assert.deepEqual(readStoredIds("plugspot:saved"), []);
  mockedStorage(data, {denyRead: true, denyWrite: true});
  assert.deepEqual(readStoredIds("plugspot:saved"), []);
  assert.equal(readStoredCount("plugspot:reports"), 0);
  assert.equal(writeStoredValue("plugspot:alerts","[4]"), false);
  assert.equal(data.has("plugspot:alerts"), false);
});

test("valid data still persists normally; SSR works without window", () => {
  const data = new Map(); mockedStorage(data);
  assert.equal(writeStoredValue("plugspot:alerts","[3]"), true);
  assert.equal(data.get("plugspot:alerts"), "[3]");
  delete globalThis.window;
  assert.deepEqual(readStoredIds("plugspot:saved"), []);
  assert.equal(readStoredCount("plugspot:reports"), 0);
  assert.equal(writeStoredValue("plugspot:saved","[1]"), false);
});

test("explicit toggles preserve current valid storage and unrelated keys", () => {
  const data = new Map([["plugspot:saved","[1,4]"],["plugspot:alerts","[7]"]]);
  mockedStorage(data);
  assert.deepEqual(toggleStoredId("plugspot:saved", 2), {ids:[1,4,2],added:true});
  assert.deepEqual(toggleStoredId("plugspot:saved", 4), {ids:[1,2],added:false});
  assert.equal(data.get("plugspot:saved"), "[1,2]");
  assert.equal(data.get("plugspot:alerts"), "[7]");
});

test("explicit toggles refuse malformed and mixed-type records", () => {
  for (const raw of ["[","{}",'[1,"2"]',"[null]"]) {
    const data = new Map([["plugspot:saved",raw]]);
    mockedStorage(data);
    assert.equal(toggleStoredId("plugspot:saved",3), null);
    assert.equal(data.get("plugspot:saved"), raw);
  }
});

test("explicit toggles preserve preferences when browser reads or writes are denied", () => {
  for (const options of [{denyRead:true},{denyWrite:true}]) {
    const data = new Map([["plugspot:saved","[1]"]]);
    mockedStorage(data, options);
    assert.equal(toggleStoredId("plugspot:saved",2), null);
    assert.equal(data.get("plugspot:saved"), "[1]");
  }
});

test("explicit first save works; invalid IDs and SSR remain nonfatal", () => {
  const data = new Map();
  mockedStorage(data);
  assert.deepEqual(toggleStoredId("plugspot:saved",2), {ids:[2],added:true});
  assert.equal(toggleStoredId("plugspot:saved",-1), null);
  delete globalThis.window;
  assert.equal(toggleStoredId("plugspot:saved",2), null);
});

test("silent write rejection never reports a preference or report count as persisted", () => {
  const data = new Map([["plugspot:saved","[1]"],["plugspot:reports","5"]]);
  mockedStorage(data, {silentWrite:true});
  assert.equal(toggleStoredId("plugspot:saved",2), null);
  assert.equal(writeStoredValue("plugspot:reports","6"), false);
  assert.equal(data.get("plugspot:saved"), "[1]");
  assert.equal(data.get("plugspot:reports"), "5");
});

test("unreadable write confirmation is not treated as success", () => {
  const data = new Map([["plugspot:saved","[1]"]]);
  mockedStorage(data, {denyReadback:true});
  assert.equal(toggleStoredId("plugspot:saved",2), null);
  assert.equal(data.get("plugspot:saved"), "[1,2]");
});

test("a changed preference snapshot is preserved rather than overwritten", () => {
  for (const key of ["plugspot:saved", "plugspot:alerts"]) {
    let current = "[1]";
    let reads = 0;
    let writes = 0;
    globalThis.window = { localStorage: {
      getItem() { if (++reads === 1) { const old = current; current = "[1,7]"; return old; } return current; },
      setItem(_key, value) { writes++; current = value; },
    }};
    assert.equal(toggleStoredId(key, 2), null);
    assert.equal(current, "[1,7]");
    assert.equal(writes, 0);
  }
});
