const appUrl = new URL(import.meta.url);
const rulesUrl = new URL("./lottery.js", appUrl);
rulesUrl.search = appUrl.search;
const { GAMES, MAIN_COUNT, matchTicket, sanitizeState, sorted, validSelection } = await import(rulesUrl.href);

const SITE_TITLE = "台灣彩券對獎";
const STORAGE_KEY = "tw-lotto-checker:v1";
const find = (id) => document.getElementById(id);
const format = (number) => String(number).padStart(2, "0");
const amountFormatter = new Intl.NumberFormat("zh-TW");
const formatAmount = (amount) => `${amountFormatter.format(amount)} 元`;

const quickActions = find("quick-actions");
const quickMenu = find("quick-menu");
const menuToggle = find("menu-toggle");
const dialog = find("picker");
const firstZone = find("first-zone");
const secondZone = find("second-zone");
const savePicker = find("save-picker");
const resetPicker = find("reset-picker");
const removeTicketButton = document.createElement("button");
removeTicketButton.type = "button";
removeTicketButton.className = "button button-delete";
removeTicketButton.textContent = "刪除這組";
resetPicker.before(removeTicketButton);

let state = sanitizeState(null);
let storageAvailable = true;
let gameKey = null;
let picker = null;
let saving = false;

function storageWarning() {
  const notice = find("storage-notice");
  notice.textContent = "目前無法儲存到這個瀏覽器，關閉或重新整理頁面後，本次變更可能遺失。";
  notice.hidden = false;
}

function readState() {
  if (!storageAvailable) return state;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return sanitizeState(raw && JSON.parse(raw));
  } catch {
    storageAvailable = false;
    storageWarning();
    return state;
  }
}

function updateState(applyChange) {
  const apply = () => {
    state = readState();
    applyChange(state);
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      storageAvailable = false;
      storageWarning();
    }
  };
  return navigator.locks ? navigator.locks.request(STORAGE_KEY, apply) : Promise.resolve(apply());
}

function ball(number, className = "", label = "") {
  const prefix = label ? `<span class="sr-only">${label} </span>` : "";
  return `<span class="ball ${className}">${prefix}${format(number)}</span>`;
}

function balls(main, extra, extraLabel) {
  const extraBall = extra === null ? "" : ball(extra, "ball-extra ball-extra-separate", extraLabel);
  return `<div class="balls">${main.map((number) => ball(number)).join("")}${extraBall}</div>`;
}

const empty = (text) => `<p class="empty">${text}</p>`;

function setMenuOpen(open) {
  quickMenu.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
}

function renderGame() {
  if (!gameKey) return;
  const { tickets, draw } = state[gameKey];
  const { extraLabel } = GAMES[gameKey];
  const ticketList = tickets.map((ticket, index) => `
    <article class="entry">
      <div class="entry-header">
        <h3>第 ${index + 1} 組</h3>
        <button class="entry-action" type="button" data-edit="${index}"
          aria-label="編輯第 ${index + 1} 組">編輯</button>
      </div>
      ${balls(sorted(ticket.main), ticket.extra, extraLabel)}
    </article>`);

  find("tickets").innerHTML = ticketList.join("") || empty("還沒有號碼，點「新增」儲存一組。");
  find("draw").innerHTML = draw ? `
    <div class="draw-row">
      <h3 class="draw-label">開獎順序</h3>
      ${balls(draw.main, draw.extra, extraLabel)}
    </div>
    <div class="draw-row">
      <h3 class="draw-label">排序號碼</h3>
      ${balls(sorted(draw.main), draw.extra, extraLabel)}
    </div>
    <p class="extra-legend">${extraLabel}</p>` : empty("點「設定」，依開獎順序選號。");

  const results = find("results");
  const winCount = find("win-count");
  winCount.hidden = true;
  if (!tickets.length || !draw) {
    results.innerHTML = empty(tickets.length ? "設定開獎號碼後，就會自動對獎。" : "新增我的號碼後，即可對獎。");
    return;
  }

  const matches = tickets.map((ticket) => matchTicket(gameKey, ticket, draw));
  const fixedTotal = matches.reduce((total, match) => total + (match.fixedAmount ?? 0), 0);
  winCount.textContent = `${matches.filter((match) => match.prize).length} / ${tickets.length} 組中獎`;
  winCount.hidden = false;
  const summary = fixedTotal > 0 ? `
    <div class="payout-summary">
      <p class="payout-total"><span>固定獎金合計</span><strong>${formatAmount(fixedTotal)}</strong></p>
      <p class="muted">表定稅前金額，實際以當期公告為準。</p>
    </div>` : "";
  const rows = tickets.map((ticket, index) => {
    const { hits, extraHit, prize, fixedAmount } = matches[index];
    const mainBalls = sorted(ticket.main).map((number) => {
      if (hits.has(number)) return ball(number, "ball-hit", "命中");
      if (gameKey === "lotto" && extraHit && number === draw.extra) {
        return ball(number, "ball-extra-hit", "命中特別號");
      }
      return ball(number, "ball-miss", "未命中");
    }).join("");
    const extraBall = gameKey === "power"
      ? ball(ticket.extra, `ball-extra-separate ${extraHit ? "ball-extra-hit" : "ball-miss"}`,
          extraHit ? "第二區命中" : "第二區未命中") : "";
    return `<article class="entry">
      <div class="entry-header">
        <h3>第 ${index + 1} 組</h3>
        <span class="result-status ${prize ? "winner" : ""}">${prize ?? "未中獎"}</span>
      </div>
      <div class="balls">${mainBalls}${extraBall}</div>
      <div class="result-details">
        <p class="muted">命中 ${hits.size} 顆${extraHit ? `＋${extraLabel}` : ""}</p>
        ${prize ? `<p class="result-payout">${fixedAmount === null ? "獎金依當期公告" : formatAmount(fixedAmount)}</p>` : ""}
      </div>
    </article>`;
  }).join("");
  results.innerHTML = summary + rows;
}

function showPage(focus = false) {
  setMenuOpen(false);
  if (dialog.open) dialog.close();
  const route = location.hash.slice(1);
  gameKey = Object.hasOwn(GAMES, route) ? route : null;
  const title = gameKey ? GAMES[gameKey].name : SITE_TITLE;
  find("page-title").textContent = title;
  document.title = gameKey ? `${title}｜${SITE_TITLE}` : SITE_TITLE;
  find("home-link").hidden = !gameKey;
  find("home").hidden = Boolean(gameKey);
  find("game").hidden = !gameKey;
  renderGame();
  window.scrollTo(0, 0);
  if (focus) find("page-title").focus({ preventScroll: true });
}

function numberButtons(max) {
  return Array.from({ length: max }, (_, index) => {
    const number = index + 1;
    return `<button class="pick-number" type="button" data-number="${number}"
      aria-pressed="false">${format(number)}</button>`;
  }).join("");
}

function openPicker(mode, ticket = null) {
  setMenuOpen(false);
  const isDraw = mode === "draw";
  const game = GAMES[gameKey];
  const original = isDraw ? state[gameKey].draw : ticket;
  picker = {
    gameKey,
    isDraw,
    ticketId: ticket?.id ?? null,
    main: [...(original?.main ?? [])],
    extra: original?.extra ?? null,
  };
  find("picker-heading").textContent = isDraw ? "設定開獎號碼" : ticket ? "編輯我的號碼" : "新增我的號碼";
  find("picker-instructions").textContent = isDraw
    ? game.secondMax ? "依開獎順序點選第一區，再選第二區。" : "依開獎順序點選 6 顆正選號，最後選特別號。"
    : game.secondMax ? "選第一區 6 顆、第二區 1 顆。" : "選 6 顆投注號碼。";
  find("first-zone-label").textContent = game.secondMax ? "第一區" : "號碼";
  firstZone.innerHTML = numberButtons(game.max);
  secondZone.innerHTML = game.secondMax ? numberButtons(game.secondMax) : "";
  find("second-zone-section").hidden = !game.secondMax;
  removeTicketButton.hidden = !ticket;
  refreshPicker();
  dialog.showModal();
  dialog.querySelector(".picker-body").scrollTop = 0;
}

function refreshPicker() {
  const game = GAMES[picker.gameKey];
  const { main, extra, isDraw } = picker;
  const full = main.length === MAIN_COUNT;
  const acceptsSpecial = !game.secondMax && isDraw;
  const selection = isDraw ? main : sorted(main);
  const vacancies = '<span class="ball ball-placeholder">–</span>'.repeat(MAIN_COUNT - main.length);
  const extraPreview = extra !== null ? ball(extra, "ball-extra ball-extra-separate") :
    '<span class="ball ball-placeholder ball-extra-separate">–</span>';
  find("selection").innerHTML = `<div class="balls">${selection.map((number) => ball(number)).join("")}
    ${vacancies}${game.secondMax || acceptsSpecial ? extraPreview : ""}</div>`;
  find("selection-count").textContent = acceptsSpecial && full
    ? extra === null ? "再選 1 顆特別號" : "已選特別號"
    : `${main.length} / ${MAIN_COUNT}`;

  for (const button of firstZone.children) {
    const number = Number(button.dataset.number);
    const special = acceptsSpecial && extra === number;
    const selected = main.includes(number) || special;
    button.classList.toggle("picked-extra", special);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = !selected && full && (!acceptsSpecial || extra !== null);
  }
  for (const button of secondZone.children) {
    const selected = Number(button.dataset.number) === extra;
    button.classList.toggle("picked-extra", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
  savePicker.disabled = saving || !validSelection(picker.gameKey, picker, isDraw);
  resetPicker.disabled = saving || (!main.length && extra === null);
  removeTicketButton.disabled = saving;
}

function chooseNumber(event) {
  const button = event.target.closest("button[data-number]");
  if (!button || saving) return;
  const number = Number(button.dataset.number);
  const game = GAMES[picker.gameKey];
  if (event.currentTarget === secondZone) {
    picker.extra = picker.extra === number ? null : number;
  } else if (picker.main.includes(number)) {
    picker.main = picker.main.filter((item) => item !== number);
  } else if (!game.secondMax && picker.extra === number) {
    picker.extra = null;
  } else if (picker.main.length < MAIN_COUNT) {
    picker.main.push(number);
  } else if (!game.secondMax && picker.isDraw) {
    picker.extra = number;
  }
  refreshPicker();
}

async function commitPicker(apply, focusTarget) {
  if (saving) return;
  saving = true;
  refreshPicker();
  try {
    await updateState(apply);
  } catch (error) {
    console.error(error);
    storageAvailable = false;
    storageWarning();
    await updateState(apply);
  } finally {
    saving = false;
  }
  dialog.close();
  renderGame();
  find(focusTarget).focus({ preventScroll: true });
}

menuToggle.addEventListener("click", () => setMenuOpen(quickMenu.hidden));
find("refresh-page").addEventListener("click", () => {
  const url = new URL(location.href);
  url.searchParams.set("refresh", String(Date.now()));
  location.replace(url.href);
});
document.addEventListener("pointerdown", (event) => {
  if (!quickMenu.hidden && !quickActions.contains(event.target)) setMenuOpen(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || quickMenu.hidden) return;
  setMenuOpen(false);
  menuToggle.focus();
});

find("add-ticket").addEventListener("click", () => openPicker("add"));
find("set-draw").addEventListener("click", () => openPicker("draw"));
find("tickets").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-edit]");
  if (button) openPicker("edit", state[gameKey].tickets[Number(button.dataset.edit)]);
});
find("close-picker").addEventListener("click", () => { if (!saving) dialog.close(); });
dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });
firstZone.addEventListener("click", chooseNumber);
secondZone.addEventListener("click", chooseNumber);
resetPicker.addEventListener("click", () => {
  picker.main = [];
  picker.extra = null;
  refreshPicker();
});
removeTicketButton.addEventListener("click", () => {
  if (!confirm("要刪除這組號碼嗎？")) return;
  const { gameKey: key, ticketId } = picker;
  void commitPicker((latest) => {
    latest[key].tickets = latest[key].tickets.filter((ticket) => ticket.id !== ticketId);
  }, "add-ticket");
});

find("picker-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const { gameKey: key, ticketId, main, extra, isDraw } = picker;
  if (!validSelection(key, picker, isDraw)) return;
  const value = { main: isDraw ? [...main] : sorted(main), extra };
  const id = isDraw ? null : ticketId ?? crypto.randomUUID();
  void commitPicker((latest) => {
    const game = latest[key];
    if (isDraw) {
      game.draw = value;
    } else if (ticketId) {
      game.tickets = game.tickets.map((ticket) => ticket.id === ticketId ? { id, ...value } : ticket);
    } else {
      game.tickets.push({ id, ...value });
    }
  }, isDraw ? "set-draw" : "add-ticket");
});

window.addEventListener("hashchange", () => showPage(true));
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  state = readState();
  renderGame();
});

state = readState();
showPage();
