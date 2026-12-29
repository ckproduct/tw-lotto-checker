import assert from "node:assert/strict";
import { test } from "node:test";
import { matchTicket, sanitizeState, sorted, validSelection } from "../lottery.js";

const regularDraw = [31, 2, 17, 4, 5, 6];
const misses = [11, 12, 13, 14, 15, 16];

const powerCases = [
  ["未中獎", null, null],
  ["第一區中 1 顆", null, "普獎"],
  ["第一區中 2 顆", null, "捌獎"],
  ["第一區中 3 顆", "玖獎", "柒獎"],
  ["第一區中 4 顆", "陸獎", "伍獎"],
  ["第一區中 5 顆", "肆獎", "參獎"],
  ["第一區中 6 顆", "貳獎", "頭獎"],
];

for (const [hits, [name, withoutExtra, withExtra]] of powerCases.entries()) {
  test(`威力彩：${name}，依第二區判定`, () => {
    const draw = { main: regularDraw, extra: 2 };
    const main = [...regularDraw.slice(0, hits), ...misses.slice(hits)];
    assert.equal(matchTicket("power", { main, extra: 8 }, draw).prize, withoutExtra);
    const matched = matchTicket("power", { main, extra: 2 }, draw);
    assert.equal(matched.prize, withExtra);
    assert.deepEqual([...matched.hits], regularDraw.slice(0, hits));
    assert.equal(matched.extraHit, true);
  });
}

const lottoCases = [
  [null, null], [null, null], [null, "柒獎"], ["普獎", "陸獎"],
  ["伍獎", "肆獎"], ["參獎", "貳獎"], ["頭獎", null],
];

for (const [hits, [withoutExtra, withExtra]] of lottoCases.entries()) {
  test(`大樂透：正選號中 ${hits} 顆，特別號另計`, () => {
    const draw = { main: regularDraw, extra: 49 };
    const main = [...regularDraw.slice(0, hits), ...misses.slice(hits)];
    const unmatched = matchTicket("lotto", { main, extra: null }, draw);
    assert.equal(unmatched.prize, withoutExtra);
    assert.equal(unmatched.extraHit, false);
    if (hits === 6) return;
    main[5] = 49;
    const matched = matchTicket("lotto", { main, extra: null }, draw);
    assert.equal(matched.prize, withExtra);
    assert.equal(matched.hits.size, hits);
    assert.equal(matched.extraHit, true);
  });
}

test("大樂透拒絕重複的特別號，威力彩兩區可有相同數字", () => {
  const draw = { main: regularDraw, extra: 2 };
  assert.equal(validSelection("lotto", draw, true), false);
  assert.equal(validSelection("power", draw, true), true);
  assert.equal(validSelection("power", { ...draw, extra: 9 }, true), false);
  assert.equal(validSelection("lotto", { main: [1, 1, 2, 3, 4, 5], extra: null }, false), false);
  assert.equal(validSelection("power", { main: [39, 2, 3, 4, 5, 6], extra: 8 }, false), false);
});

test("從儲存資料還原開獎順序，排序後原資料保持原順序", () => {
  const draw = { main: regularDraw, extra: 49 };
  const state = sanitizeState({ lotto: { draw, tickets: [null, { id: "a", main: [1], extra: null }] } });
  assert.deepEqual(sorted(state.lotto.draw.main), [2, 4, 5, 6, 17, 31]);
  assert.deepEqual(state.lotto.draw.main, [31, 2, 17, 4, 5, 6]);
  assert.deepEqual(state.lotto.tickets, []);
  assert.deepEqual(state.power, { draw: null, tickets: [] });
});
