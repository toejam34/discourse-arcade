// Who says what in Epochs. Every faction has its own staff, with their own
// voices, and every event has several lines. The words are in the translations,
// and the recordings have the same names.
//
// How many lines there are for each event, for every faction.
export const LINES = {
  weapon: 8,
  defence: 6,
  shield: 5,
  epoch: 6,
  researched: 3,
  behind: 4,
  lab: 3,
  mine: 3,
  low: 3,
  exhausted: 3,
  mine_lost: 2,
  factory: 3,
  produced: 3,
  factory_lost: 2,
  lab_lost: 2,
  settled: 3,
  captured: 4,
  struck: 3,
  victory: 4,
  attacked: 4,
  crumbling: 3,
  repelled: 3,
  lost: 3,
  incoming: 2,
  nuked: 2,
  deterred: 2,
  defeat: 3,
  broken: 3,
  pause: 3,
};
// The lines that only one faction's staff has, on top of those.
export const OWN_LINES = { weapon: 2, epoch: 1, captured: 1, victory: 1 };
// What the leaders say themselves.
export const LEADER_LINES = {
  cry: 2,
  propose: 2,
  accept: 2,
  refuse: 3,
  taunt: 3,
  beaten: 2,
};
// There is also a line for every single thing that can be designed.
export const MADE = ["weapon", "defence", "shield"];
const MADE_CHANCE = 0.45;

function several(count, line) {
  return Array.from({ length: count }, (_, index) => line(index));
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [list[i], list[other]] = [list[other], list[i]];
  }
  return list;
}

export default class Voices {
  #random;
  // For each kind of message, the lines that are still to be said, and the last
  // one that was.
  #waiting = new Map();
  #last = new Map();

  constructor(random = Math.random) {
    this.#random = random;
  }

  // What the staff of a leader say about an event. epoch is that of the thing
  // that was designed.
  staff(event, leader, epoch) {
    if (MADE.includes(event) && this.#random() < MADE_CHANCE) {
      return {
        text: `made.${event}.${epoch}`,
        file: `${leader}/${event}-made-${epoch}`,
      };
    }
    return this.#take(`${leader}/${event}`, () => this.#lines(event, leader));
  }

  leader(mood, leader) {
    return this.#take(`${leader}/leader-${mood}`, () =>
      several(LEADER_LINES[mood], (index) => ({
        text: `leaders.${leader}.${mood}.${index}`,
        file: `${leader}/leader-${mood}-${index}`,
      }))
    );
  }

  // The recordings that the staff of a leader need next, in this epoch.
  coming(leader, epoch) {
    return [
      ...MADE.map((kind) => `${leader}/${kind}-made-${epoch}`),
      ...Object.keys(LINES).map(
        (event) =>
          this.#deck(`${leader}/${event}`, () => this.#lines(event, leader)).at(
            -1
          ).file
      ),
    ];
  }

  #lines(event, leader) {
    return [
      ...several(LINES[event], (index) => ({
        text: `says.${event}.${index}`,
        file: `${leader}/${event}-${index}`,
      })),
      ...several(OWN_LINES[event] ?? 0, (index) => ({
        text: `own.${leader}.${event}.${index}`,
        file: `${leader}/${event}-own-${index}`,
      })),
    ];
  }

  // The lines that are still to be said, the next one last. Every line gets its
  // turn before any is repeated, and never twice in a row.
  #deck(name, all) {
    let waiting = this.#waiting.get(name);
    if (!waiting?.length) {
      waiting = shuffle(all(), this.#random);
      if (waiting.length > 1 && waiting.at(-1).file === this.#last.get(name)) {
        waiting.unshift(waiting.pop());
      }
      this.#waiting.set(name, waiting);
    }
    return waiting;
  }

  #take(name, all) {
    const line = this.#deck(name, all).pop();
    this.#last.set(name, line.file);
    return line;
  }
}
