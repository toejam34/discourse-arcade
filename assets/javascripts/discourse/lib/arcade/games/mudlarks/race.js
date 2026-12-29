import { drive, spirit } from "./rivals.js";
import { collide } from "./trucks.js";

export const LAPS = 4;

// Rows of the starting grid, from the back: behind the line, and to the side.
const GRID = [
  { back: 40, aside: -27 },
  { back: 74, aside: 27 },
  { back: 108, aside: -27 },
  { back: 142, aside: 27 },
];

const FINDS = [
  { kind: "cash", worth: 1_000, share: 5 },
  { kind: "cash", worth: 2_500, share: 2 },
  { kind: "nitro", worth: 1, share: 4 },
  { kind: "nitro", worth: 3, share: 1 },
];
const MOST_FINDS = 3;

// One race of four trucks, from the grid to the flag. It knows nothing of
// pictures or sounds, but collects what happened in `news`.
export default class Race {
  time = 0;
  finds = [];
  nextFind = 4;
  news = [];
  finished = [];

  constructor({ track, trucks, random }) {
    Object.assign(this, { track, trucks, random });
    trucks.forEach((truck, index) => {
      const { back, aside } = GRID[index];
      truck.park(track, -back, aside);
      truck.lap = 0;
      truck.lapStart = 0;
      truck.bestLap = null;
      truck.cash = 0;
      truck.place = index + 1;
      truck.finishedAt = null;
    });
  }

  // `inputs` says what the trucks do that aren't driven by the computer.
  step(dt, inputs = {}) {
    this.time += dt;
    const you = this.trucks.find(({ key }) => key in inputs);
    this.trucks.forEach((truck) => {
      const input = inputs[truck.key];
      const wanted =
        input && truck.finishedAt === null ? input : drive(truck, this);
      if (wanted.nitro) {
        truck.useNitro();
      }
      // After the flag they roll on slowly.
      const pace = truck.pace;
      if (truck.finishedAt !== null) {
        truck.pace = 0.55;
      } else if (you && truck !== you) {
        truck.pace *= spirit(truck, you);
      }
      truck.step(dt, this.track, wanted);
      truck.pace = pace;
    });
    this.trucks.forEach((a, index) =>
      this.trucks.slice(index + 1).forEach((b) => collide(a, b))
    );
    this.countLaps();
    this.rank();
    this.stepFinds(dt);
    this.trucks.forEach((truck) =>
      truck.news
        .splice(0)
        .forEach((item) =>
          this.news.push({ x: truck.x, y: truck.y, ...item, truck })
        )
    );
  }

  countLaps() {
    this.trucks.forEach((truck) => {
      const lap = Math.floor(truck.along / this.track.length) + 1;
      if (lap <= truck.lap) {
        return;
      }
      truck.lap = lap;
      if (lap === 1 || truck.finishedAt !== null) {
        return;
      }
      const seconds = this.time - truck.lapStart;
      truck.lapStart = this.time;
      truck.bestLap = Math.min(truck.bestLap ?? Infinity, seconds);
      if (lap > LAPS) {
        truck.finishedAt = this.time;
        this.finished.push(truck);
        truck.news.push({ kind: "finish", place: this.finished.length });
      } else {
        truck.news.push({ kind: "lap", lap });
      }
    });
  }

  rank() {
    const running = this.trucks
      .filter((truck) => truck.finishedAt === null)
      .sort((a, b) => b.along - a.along);
    this.order = [...this.finished, ...running];
    this.order.forEach((truck, index) => (truck.place = index + 1));
  }

  // Money and nitro turn up on the road, for whoever gets there first.
  stepFinds(dt) {
    this.nextFind -= dt;
    if (this.nextFind <= 0 && this.finds.length < MOST_FINDS) {
      this.nextFind = 4 + this.random() * 5;
      this.addFind();
    }
    this.finds = this.finds.filter((find) => {
      find.age += dt;
      const taker = this.trucks.find(
        (truck) =>
          truck.finishedAt === null &&
          Math.hypot(truck.x - find.x, truck.y - find.y) < 32 &&
          truck.z - find.z < 14
      );
      if (taker) {
        if (find.kind === "cash") {
          taker.cash += find.worth;
        } else {
          taker.nitro += find.worth;
        }
        taker.news.push({ ...find, kind: "find", what: find.kind });
      }
      return !taker && find.age < 14;
    });
  }

  addFind() {
    const all = FINDS.reduce((sum, { share }) => sum + share, 0);
    let left = this.random() * all;
    const { kind, worth } = FINDS.find(({ share }) => (left -= share) < 0);
    const place = this.track.at(
      this.random() * this.track.length,
      (this.random() * 2 - 1) * 34
    );
    this.finds.push({
      kind,
      worth,
      x: place.x,
      y: place.y,
      z: place.height,
      age: 0,
    });
  }
}
