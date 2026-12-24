// A clock that can be set. Everything that reads `new Date()` or `Date.now()`
// after this loads gets the pretend time, which still ticks.

const Real = globalThis.Date;
let shift = 0;
export function setClock(iso) {
  shift = Real.parse(iso) - Real.now();
}
globalThis.Date = class extends Real {
  constructor(...args) {
    if (args.length === 0) super(Real.now() + shift);
    else super(...args);
  }
  static now() {
    return Real.now() + shift;
  }
};
if (process.env.PRETEND_NOW) setClock(process.env.PRETEND_NOW);
