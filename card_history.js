// A deal has one fixed card catalogue. Snapshots only need the ID and
// orientation of each card. IDs start at zero, so use signed (id + 1).
export class DealHistory {
  constructor(state, saved) {
    this.cards = saved?.cards ?? [];
    this.past = saved?.past ?? [];
    this.future = saved?.future ?? [];
    this.initial = saved?.initial ?? this.pack(state);
    this.offset = saved?.offset ?? 0;
  }

  pack(state) {
    return JSON.stringify(state, (_, value) => {
      if (!value?.suit || !Number.isInteger(value.id)) return value;
      this.cards[value.id] ??= { ...value };
      return '@' + ((value.faceUp ? 1 : -1) * (value.id + 1));
    });
  }

  unpack(snapshot) {
    return JSON.parse(snapshot, (_, value) => {
      if (typeof value !== 'string' || !/^@-?\d+$/.test(value)) return value;
      const ref = Number(value.slice(1));
      const card = this.cards[Math.abs(ref) - 1];
      if (!card) throw new Error('Missing saved card');
      return { ...card, faceUp: ref > 0 };
    });
  }

  record(snapshot) {
    this.past.push(snapshot);
    this.future.length = 0;
  }

  travel(state, redo) {
    const from = redo ? this.future : this.past;
    if (!from.length) return null;
    const next = this.unpack(from.at(-1));
    (redo ? this.past : this.future).push(this.pack(state));
    from.pop();
    return next;
  }

  restart() {
    this.past.length = this.future.length = this.offset = 0;
    return this.unpack(this.initial);
  }

  get moves() { return this.offset + this.past.length; }
}
