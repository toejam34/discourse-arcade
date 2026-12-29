import { tune } from "./garage.js";
import { HALF_WIDTH } from "./tracks.js";

// How trucks move. Everything is in the world of the tracks, with heights in
// the same measure, and seconds.
const GRAVITY = 430;
const REACH = 19;
const EDGE = HALF_WIDTH - 16;
const BOOST_SECONDS = 1.15;
const BOOST_PUSH = 420;
const BOOST_SPEED = 135;

// What the ground does to grip, to speed, and to how hard the wheels push.
const GROUNDS = {
  dirt: { grip: 1, drag: 0, push: 1 },
  bumps: { grip: 0.9, drag: 0, push: 1 },
  water: { grip: 0.8, drag: 0.75, push: 0.9 },
  mud: { grip: 0.6, drag: 0.55, push: 0.8 },
  ice: { grip: 0.3, drag: 0, push: 0.75 },
};

export const turnTo = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export default class Truck {
  boost = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  flying = false;
  airtime = 0;
  // What happened in the last step, for sounds and sparks.
  news = [];

  constructor({ key, parts, nitro = 0, pace = 1 }) {
    Object.assign(this, { key, parts, nitro, pace });
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // How far the truck slides sideways, compared to where it points.
  get slide() {
    return this.vy * Math.cos(this.angle) - this.vx * Math.sin(this.angle);
  }

  // Puts the truck on the road, standing still.
  park(track, along, aside) {
    const place = track.at(along, aside);
    Object.assign(this, {
      x: place.x,
      y: place.y,
      z: place.height,
      angle: place.angle,
      along,
      aside,
      dx: place.dx,
      dy: place.dy,
      floor: place.height,
      ground: place.ground,
      slope: place.slope,
      vx: 0,
      vy: 0,
      vz: 0,
      boost: 0,
      flying: false,
      airtime: 0,
      news: [],
    });
  }

  useNitro() {
    if (this.nitro > 0 && this.boost <= 0) {
      this.nitro -= 1;
      this.boost = BOOST_SECONDS;
      this.news.push({ kind: "nitro" });
    }
  }

  // `steer` goes from -1, left, to 1, right.
  step(dt, track, { steer = 0, gas = false, brake = false }) {
    const parts = tune(this.parts);
    const ground = GROUNDS[this.ground];
    const boosting = this.boost > 0;
    this.boost = Math.max(this.boost - dt, 0);

    const grounded = this.flying ? 0.35 : 1;
    const rolling = Math.min(this.speed / 90, 1);
    this.angle = turnTo(
      this.angle +
        steer *
          parts.turn *
          (0.3 + 0.7 * rolling) *
          (this.flying ? 0.5 : 1) *
          dt
    );

    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    let ahead = this.vx * cos + this.vy * sin;
    let aside = this.vy * cos - this.vx * sin;

    if (boosting) {
      const top = parts.speed * this.pace + BOOST_SPEED;
      ahead += Math.max(1 - ahead / top, 0) * (parts.push + BOOST_PUSH) * dt;
    } else if (gas) {
      const top = parts.speed * this.pace;
      ahead +=
        (1 - ahead / top) *
        parts.push *
        this.pace *
        ground.push *
        grounded *
        dt;
    } else if (brake) {
      ahead -= (ahead > 0 ? 420 : 160 * (1 + ahead / 90)) * grounded * dt;
    } else {
      ahead *= Math.exp(-0.9 * grounded * dt);
    }
    if (!this.flying) {
      aside *= Math.exp(-parts.grip * ground.grip * dt);
      ahead *= Math.exp(-ground.drag * dt);
      // Uphill is slower, downhill is faster.
      const uphill = this.slope * (cos * this.dx + sin * this.dy);
      ahead -= uphill * GRAVITY * 0.45 * dt;
    }
    this.vx = ahead * cos - aside * sin;
    this.vy = ahead * sin + aside * cos;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.follow(track);
    this.stayOnRoad(track);
    this.bounce(dt, track, parts);
  }

  follow(track) {
    const { along, aside } = track.locate(this.x, this.y, this.along);
    const place = track.at(along);
    Object.assign(this, {
      along,
      aside,
      dx: place.dx,
      dy: place.dy,
      slope: place.slope,
      floor: place.height,
    });
    if (place.ground !== this.ground) {
      this.ground = place.ground;
      if (!this.flying) {
        this.news.push({ kind: "enter", ground: place.ground });
      }
    }
  }

  // The barriers push back, and a truck that scrapes along one is straightened.
  stayOnRoad() {
    const over = Math.abs(this.aside) - EDGE;
    this.scraping = over > 0;
    if (over <= 0) {
      return;
    }
    const side = Math.sign(this.aside);
    const nx = -this.dy * side;
    const ny = this.dx * side;
    this.x -= nx * over;
    this.y -= ny * over;
    this.aside = EDGE * side;
    const into = this.vx * nx + this.vy * ny;
    if (into > 0) {
      this.vx -= nx * into * 1.35;
      this.vy -= ny * into * 1.35;
      const kept = 1 - Math.min(into / 700, 0.35);
      this.vx *= kept;
      this.vy *= kept;
      if (into > 45) {
        this.news.push({ kind: "wall", force: into, nx, ny });
      }
    }
    const forward =
      Math.cos(this.angle) * this.dx + Math.sin(this.angle) * this.dy;
    const road = Math.atan2(this.dy, this.dx) + (forward < -0.3 ? Math.PI : 0);
    this.angle = turnTo(this.angle + turnTo(road - this.angle) * 0.05);
  }

  // Up and down: over the bumps, through the air and back.
  bounce(dt, track, parts) {
    const along = this.vx * this.dx + this.vy * this.dy;
    const rise = this.slope * along;
    if (!this.flying) {
      // The ground falls away faster than the truck can.
      if (rise < this.vz - GRAVITY * dt - 1 && this.vz > 30) {
        this.flying = true;
        this.airtime = 0;
        this.z = this.floor;
      } else {
        // Hitting a slope costs speed, less so with good shocks.
        const jolt = rise - this.vz;
        if (jolt > 30) {
          const kept = 1 - Math.min(jolt / 1500, 0.08) * (1 - parts.spring);
          this.vx *= kept;
          this.vy *= kept;
          this.news.push({ kind: "bump", force: jolt });
        }
        this.vz = rise;
        this.z = this.floor;
        return;
      }
    }

    this.airtime += dt;
    this.vz -= GRAVITY * dt;
    this.z += this.vz * dt;
    if (this.z > this.floor) {
      return;
    }
    const force = rise - this.vz;
    this.z = this.floor;
    this.flying = false;
    this.vz = rise;
    const kept = 1 - Math.min(force / 520, 0.5) * (1 - parts.spring);
    this.vx *= kept;
    this.vy *= kept;
    this.news.push({ kind: "land", force, airtime: this.airtime });
  }
}

// Two trucks shove each other. The heavier one gives way less.
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const gap = Math.hypot(dx, dy) || 1;
  if (gap >= REACH * 2 || Math.abs(a.z - b.z) > 16) {
    return;
  }
  const nx = dx / gap;
  const ny = dy / gap;
  const weightA = tune(a.parts).weight;
  const weightB = tune(b.parts).weight;
  const shareA = weightB / (weightA + weightB);
  const over = REACH * 2 - gap;
  a.x -= nx * over * shareA;
  a.y -= ny * over * shareA;
  b.x += nx * over * (1 - shareA);
  b.y += ny * over * (1 - shareA);
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) {
    return;
  }
  const push = closing * 1.4;
  a.vx -= nx * push * shareA;
  a.vy -= ny * push * shareA;
  b.vx += nx * push * (1 - shareA);
  b.vy += ny * push * (1 - shareA);
  if (closing > 35) {
    a.news.push({
      kind: "shunt",
      force: closing,
      x: a.x + dx / 2,
      y: a.y + dy / 2,
    });
  }
}
