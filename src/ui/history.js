/** Undo / redo of a plain settings object, by snapshots taken after each finished change. */
export class History {
  #undo = [];
  #redo = [];
  #current;

  /** `apply(snapshot)` is called after undo or redo, once the settings are restored. */
  constructor(settings, apply, limit = 100) {
    this.settings = settings;
    this.apply = apply;
    this.limit = limit;
    this.#current = structuredClone(settings);
  }

  /** Records the settings as they are now, if anything changed since the last record. */
  record() {
    if (JSON.stringify(this.settings) === JSON.stringify(this.#current)) return;
    this.#undo.push(this.#current);
    if (this.#undo.length > this.limit) this.#undo.shift();
    this.#redo.length = 0;
    this.#current = structuredClone(this.settings);
  }

  undo() {
    this.#move(this.#undo, this.#redo);
  }

  redo() {
    this.#move(this.#redo, this.#undo);
  }

  #move(from, to) {
    if (!from.length) return;
    to.push(this.#current);
    this.#current = from.pop();
    Object.assign(this.settings, structuredClone(this.#current));
    this.apply();
  }
}
