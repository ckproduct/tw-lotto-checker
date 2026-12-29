export const GAMES = {
  power: { name: "威力彩", max: 38, secondMax: 8, extraLabel: "第二區" },
  lotto: { name: "大樂透", max: 49, extraLabel: "特別號" },
};

export const MAIN_COUNT = 6;

// Index by the number of matched regular balls. The award depends on the extra ball.
const PRIZES = {
  power: {
    regular: [null, null, null, "玖獎", "陸獎", "肆獎", "貳獎"],
    extra: [null, "普獎", "捌獎", "柒獎", "伍獎", "參獎", "頭獎"],
  },
  lotto: {
    regular: [null, null, null, "普獎", "伍獎", "參獎", "頭獎"],
    extra: [null, null, "柒獎", "陸獎", "肆獎", "貳獎", "頭獎"],
  },
};

const validNumber = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;
export const sorted = (numbers) => [...numbers].sort((a, b) => a - b);

export function validSelection(gameKey, value, isDraw) {
  const game = GAMES[gameKey];
  const main = value?.main;
  if (!Array.isArray(main) || main.length !== MAIN_COUNT ||
      new Set(main).size !== MAIN_COUNT || !Array.from(main).every((n) => validNumber(n, game.max))) {
    return false;
  }

  if (game.secondMax) return validNumber(value.extra, game.secondMax);
  if (isDraw) return validNumber(value.extra, game.max) && !main.includes(value.extra);
  return value.extra === null;
}

export function matchTicket(gameKey, ticket, draw) {
  const drawn = new Set(draw.main);
  const hits = new Set(ticket.main.filter((number) => drawn.has(number)));
  const extraHit = gameKey === "power" ? ticket.extra === draw.extra : ticket.main.includes(draw.extra);
  const prizes = PRIZES[gameKey];
  return {
    hits,
    extraHit,
    prize: (extraHit ? prizes.extra : prizes.regular)[hits.size],
  };
}

export function sanitizeState(saved) {
  return Object.fromEntries(Object.keys(GAMES).map((gameKey) => {
    const record = saved?.[gameKey];
    const tickets = Array.isArray(record?.tickets)
      ? record.tickets.filter((ticket) => typeof ticket?.id === "string" &&
          validSelection(gameKey, ticket, false))
      : [];
    const draw = validSelection(gameKey, record?.draw, true) ? record.draw : null;
    return [gameKey, { tickets, draw }];
  }));
}
