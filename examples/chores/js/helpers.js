/* Helpers: plain data in, plain data out. They never touch the notebook or the screen. */

const freshUi = () => ({ showDone: true });          // a page of the notebook that stays on this device

const cleanName = (text) => String(text || "").trim();

const makeChore = (name) => ({ id: Clementine.uid("chore"), name: cleanName(name), done: false });

const findChore = (chores, id) => chores.find((c) => c.id === id);

// a copy, so the notebook is not changed by looking
const visibleChores = (chores, showDone) => chores.filter((c) => showDone || !c.done);

const countDone = (chores) => chores.filter((c) => c.done).length;

function summaryText(chores) {
  if (!chores.length) return "No chores yet";
  const done = countDone(chores);
  if (done === chores.length) return `All ${done} chores done. Well done!`;
  return `${done} of ${chores.length} chores done`;
}
