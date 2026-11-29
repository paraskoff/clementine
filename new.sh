#!/bin/sh
# new.sh - create a new Clementine app from a small working template (a to-do list + a test).
#
#   ./new.sh my-app [--dir apps] [--name "My App"]
#
# Then:  ./build.sh apps/my-app         ->  out/my-app.html
#        ./build.sh apps/my-app --tests && ./sour/sour.sh --headless out/my-app.test.html
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
DIR=apps; NAME=""; ID=""

die() { echo "new: $*" >&2; exit 1; }
usage() { sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) shift; [ $# -gt 0 ] || die "--dir needs a value"; DIR=$1 ;;
    --name) shift; [ $# -gt 0 ] || die "--name needs a value"; NAME=$1 ;;
    -h|--help) usage; exit 0 ;;
    -*) die "unknown option: $1" ;;
    *) [ -z "$ID" ] || die "only one app id can be given"; ID=$1 ;;
  esac
  shift
done
[ -n "$ID" ] || { usage >&2; exit 64; }
case "$ID" in [a-z]*) ;; *) die "the id must start with a lowercase letter" ;; esac
case "$ID" in *[!a-z0-9-]*) die "the id may only contain a-z, 0-9 and '-'" ;; esac
if [ -z "$NAME" ]; then
  NAME=$(printf '%s' "$ID" | tr '-' ' ' | awk '{ for (i = 1; i <= NF; i++) $i = toupper(substr($i, 1, 1)) substr($i, 2); print }')
fi
case "$NAME" in *'"'*|*'\'*|*'&'*|*'<'*|*'>'*|*'/'*) die "the name must not contain quotes, backslashes, / & < >" ;; esac

case "$DIR" in /*) ;; *) DIR=$HERE/$DIR ;; esac
APP=$DIR/$ID
[ ! -e "$APP" ] || die "$APP already exists"
mkdir -p "$APP/tests"

cat > "$APP/manifest.json" <<JSON
{
  "id": "$ID",
  "name": "$NAME",
  "description": "",
  "version": "1.0.0",
  "category": "Other",
  "palette": "clementine",
  "entry": "index.html",
  "icon": "icon.png"
}
JSON

cat > "$APP/body.html" <<'HTML'
<!-- Static markup: it is never re-rendered, so it is the right place for forms people type into.
     data-region="main" is filled by render() in app.js. -->
<form class="cl-row" data-action="todo.add">
  <div class="cl-field cl-grow">
    <label class="cl-sr-only" for="todo-text">New to-do</label>
    <input id="todo-text" name="text" placeholder="What needs doing?" required autocomplete="off">
  </div>
  <button class="cl-btn cl-btn-primary" type="submit">Add</button>
</form>
<div data-region="main" class="cl-mt"></div>
HTML

cat > "$APP/app.js" <<'JS'
// Your app: state in, HTML out, actions change state. Everything else (saving, theme, backup,
// sync, settings, modals, toasts) is provided by Clementine. See docs/DEVELOPER_GUIDE.md.
Clementine.createApp({
  id: "__ID__",                       // must match "id" in manifest.json
  name: "__NAME__",
  state: { todos: [] },

  // render() is a pure function of state. It runs again after every state change.
  render({ state, html }) {
    if (!state.todos.length) return html`<div class="cl-empty">Nothing to do. Enjoy!</div>`;
    return html`<ul class="cl-list">
      ${state.todos.map((t) => html`
        <li class="cl-item${t.done ? " is-done" : ""}">
          <label class="cl-check cl-grow">
            <input type="checkbox" data-action="todo.toggle" data-id="${t.id}" ${t.done ? "checked" : ""}>
            <span class="cl-item-title">${t.text}</span>
          </label>
          <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="todo.remove" data-id="${t.id}"
            aria-label="Remove ${t.text}">Remove</button>
        </li>`)}
    </ul>`;
  },

  // Actions are wired from markup: <button data-action="todo.remove" data-id="42">
  actions: {
    "todo.add": ({ state, form, formEl }) => {
      const text = form.text.trim();
      if (!text) return;
      state.todos.unshift({ id: Clementine.uid("todo"), text, done: false });
      formEl.reset();
    },
    "todo.toggle": ({ state, id }) => {
      const t = state.todos.find((x) => x.id === id);
      if (t) t.done = !t.done;
    },
    "todo.remove": ({ state, id }) => {
      state.todos = state.todos.filter((x) => x.id !== id);
    }
  }
});
JS
sed -i "s/__ID__/$ID/g; s/__NAME__/$NAME/g" "$APP/app.js"

cat > "$APP/app.css" <<'CSS'
/* Styles that only this app needs. Layout, forms, buttons, cards, lists, modal and colours come from
   Clementine; use its variables (var(--primary), var(--surface), ...) so every theme keeps working. */
CSS

cat > "$APP/tests/app.test.js" <<'JS'
// Run:  ./build.sh apps/__ID__ --tests && ./sour/sour.sh --headless out/__ID__.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));                            // renders the app into an isolated sandbox
  Sour.cleanup(app.destroy);
  return app;
}

describe("__NAME__", () => {
  it("starts empty", () => {
    const app = start();
    expect(app.$(".cl-empty").textContent).toContain("Nothing to do");
  });

  it("adds, completes and removes a to-do", async () => {
    const app = start();
    type(app.$("#todo-text"), "Buy milk");
    submit(app.$("form"));
    await tick();
    expect(app.$$(".cl-item-title").map((n) => n.textContent)).toEqual(["Buy milk"]);
    expect(app.$("#todo-text").value).toBe("");     // the form was reset

    click(app.$('[data-action="todo.toggle"]'));
    await tick();
    expect(app.state.todos[0].done).toBe(true);

    click(app.$('[data-action="todo.remove"]'));
    await tick();
    expect(app.state.todos).toHaveLength(0);
  });

  it("keeps its data across a restart", async () => {
    const app = start();
    app.state.todos.push({ id: "1", text: "Persist me", done: false });
    await tick();
    app.destroy();
    app.start(mount(""));
    expect(app.state.todos[0].text).toBe("Persist me");
  });
});
JS
sed -i "s/__ID__/$ID/g; s/__NAME__/$NAME/g" "$APP/tests/app.test.js"

cp "$HERE/src/assets/default-icon.png" "$APP/icon.png"

REL=${APP#"$HERE"/}
echo "new: created $REL"
echo "     build:  ./build.sh $REL           (-> out/$ID.html)"
echo "     test:   ./build.sh $REL --tests && ./sour/sour.sh --headless out/$ID.test.html"
