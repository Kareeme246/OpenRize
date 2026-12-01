(() => {
  const frozen = Date.parse("2026-09-28T16:41:00-05:00");
  const offset = frozen - Date.now();
  const Real = Date;
  class FrozenDate extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() + offset);
      else super(...args);
    }
    static now() {
      return Real.now() + offset;
    }
  }
  window.Date = FrozenDate;
})();
