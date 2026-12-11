// Checkboxes and the options they switch: each option is indented under its checkbox (`--depth`, see style.css) and
// only shown while the checkbox is checked (or unchecked, with `whenChecked: false`).
export class Toggles {
  #links = [];
  #depths = new Map();

  /** Link a parent checkbox before its nested ones, so nested options hide along with their parent. */
  link(checkbox, options, { whenChecked = true } = {}) {
    const depth = (this.#depths.get(checkbox) ?? 0) + 1;
    for (const option of options) {
      this.#depths.set(option, depth);
      option.domElement.style.setProperty('--depth', depth);
    }
    this.#links.push({ checkbox, options, whenChecked });
    checkbox.onChange(() => this.refresh());
  }

  refresh() {
    for (const { checkbox, options, whenChecked } of this.#links) {
      const visible = !checkbox._hidden && checkbox.getValue() === whenChecked;
      options.forEach((option) => option.show(visible));
    }
  }
}
