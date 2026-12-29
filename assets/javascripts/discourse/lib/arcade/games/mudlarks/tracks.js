// The eight tracks, seen from straight above in a world of 1280 by 905. This is
// plain geometry without any drawing: the pictures of the tracks were rendered
// from the same numbers, so a change here needs new pictures, see the README.
export const WORLD = { width: 1280, height: 905 };

// From the middle of the road to its edge, and how far apart the points are that
// a road is made of.
export const HALF_WIDTH = 62;
const SPACING = 8;

// Every corner is [x, y], rounded off with a radius. What lies on the road is
// placed on the straight that leaves a corner: [corner, how far along, what].
// `start` is the straight with the line, and where on it.
export const TRACKS = [
  {
    key: "quarry",
    radius: 105,
    corners: [
      [110, 125],
      [1170, 125],
      [1170, 790],
      [820, 790],
      [820, 440],
      [460, 440],
      [460, 790],
      [110, 790],
    ],
    start: [0, 0.34],
    bits: [
      [0, 0.74, "hump"],
      [1, 0.5, "table"],
      [7, 0.5, "hump"],
    ],
  },
  {
    key: "beach",
    radius: 105,
    corners: [
      [110, 125],
      [660, 125],
      [660, 440],
      [910, 440],
      [910, 125],
      [1170, 125],
      [1170, 790],
      [110, 790],
    ],
    start: [6, 0.3],
    bits: [
      [0, 0.5, "hump"],
      [5, 0.5, "water"],
      [6, 0.72, "whoops"],
      [7, 0.5, "hump"],
    ],
  },
  {
    key: "farm",
    radius: 100,
    corners: [
      [110, 125],
      [460, 125],
      [820, 790],
      [1170, 790],
      [1170, 125],
      [820, 125],
      [460, 790],
      [110, 790],
    ],
    start: [7, 0.4],
    bits: [
      [1, 0.22, "hump"],
      [1, 0.8, "mud"],
      [3, 0.5, "double"],
      [5, 0.22, "mud"],
      [5, 0.8, "hump"],
    ],
  },
  {
    key: "forest",
    radius: 100,
    corners: [
      [110, 125],
      [1170, 125],
      [1170, 345],
      [400, 345],
      [400, 565],
      [1170, 565],
      [1170, 790],
      [110, 790],
    ],
    start: [0, 0.3],
    bits: [
      [0, 0.68, "double"],
      [2, 0.5, "mud"],
      [4, 0.5, "table"],
      [6, 0.35, "whoops"],
      [6, 0.7, "hump"],
    ],
  },
  {
    key: "canyon",
    radius: 110,
    corners: [
      [110, 125],
      [640, 325],
      [1170, 125],
      [1170, 790],
      [640, 590],
      [110, 790],
    ],
    start: [2, 0.24],
    bits: [
      [0, 0.45, "double"],
      [1, 0.55, "hump"],
      [2, 0.7, "hump"],
      [3, 0.5, "whoops"],
      [4, 0.5, "table"],
      [5, 0.5, "double"],
    ],
  },
  {
    key: "snow",
    radius: 100,
    corners: [
      [110, 230],
      [350, 125],
      [1170, 125],
      [1170, 790],
      [900, 790],
      [900, 400],
      [610, 400],
      [440, 790],
      [110, 790],
    ],
    start: [1, 0.28],
    bits: [
      [1, 0.64, "double"],
      [2, 0.5, "ice"],
      [4, 0.5, "hump"],
      [6, 0.5, "whoops"],
      [8, 0.55, "table"],
    ],
  },
  {
    key: "scrapyard",
    radius: 100,
    corners: [
      [110, 125],
      [900, 125],
      [900, 790],
      [1170, 790],
      [1170, 440],
      [420, 440],
      [420, 790],
      [110, 790],
    ],
    start: [0, 0.3],
    bits: [
      [0, 0.68, "table"],
      [1, 0.24, "hump"],
      [1, 0.78, "mud"],
      [4, 0.64, "double"],
      [7, 0.5, "whoops"],
    ],
  },
  {
    key: "volcano",
    radius: 100,
    corners: [
      [110, 125],
      [610, 125],
      [610, 790],
      [1170, 790],
      [1170, 125],
      [880, 125],
      [880, 455],
      [340, 455],
      [340, 790],
      [110, 790],
    ],
    start: [9, 0.4],
    bits: [
      [0, 0.5, "double"],
      [1, 0.2, "hump"],
      [1, 0.8, "hump"],
      [2, 0.5, "whoops"],
      [3, 0.5, "table"],
      [6, 0.2, "mud"],
    ],
  },
];

const wave = (share) => (1 - Math.cos(share * Math.PI * 2)) / 2;
// Rises and falls in a straight line, with a rounded foot and top.
const ramp = (share) => {
  const up = Math.min(share, 1 - share) * 2;
  return up * up * (3 - 2 * up) * 0.4 + up * 0.6;
};

// The things on the road: how long, how high at a share of that length, and
// what the ground is like. They are the same from both sides.
const BITS = {
  hump: { length: 150, height: (share) => 30 * ramp(share) },
  table: {
    length: 230,
    height: (share) => {
      const end = Math.min(share, 1 - share) * 230;
      return end >= 75 ? 26 : 26 * ramp(end / 150);
    },
  },
  double: {
    length: 250,
    height: (share) => 24 * ramp((share * 2) % 1),
  },
  whoops: { length: 220, height: (share) => 9 * wave((share * 5) % 1) },
  water: { length: 130, height: () => 0, ground: "water" },
  mud: { length: 140, height: () => 0, ground: "mud" },
  ice: { length: 240, height: () => 0, ground: "ice" },
};

// Straights and arcs, as points at equal distances.
function outline({ corners, radius }) {
  const count = corners.length;
  const ends = corners.map(([x, y], index) => {
    const from = corners[(index + count - 1) % count];
    const to = corners[(index + 1) % count];
    const unit = ([a, b]) => {
      const length = Math.hypot(a - x, b - y);
      return [(a - x) / length, (b - y) / length];
    };
    const [ax, ay] = unit(from);
    const [bx, by] = unit(to);
    const half = Math.acos(ax * bx + ay * by) / 2;
    const cut = radius / Math.tan(half);
    const length = Math.hypot(ax + bx, ay + by);
    const far = radius / Math.sin(half);
    return {
      into: [x + ax * cut, y + ay * cut],
      out: [x + bx * cut, y + by * cut],
      centre: [x + ((ax + bx) / length) * far, y + ((ay + by) / length) * far],
      sweep: Math.PI - 2 * half,
      side: Math.sign(ax * by - ay * bx),
    };
  });

  const pieces = [];
  ends.forEach((end, index) => {
    pieces.push({ ...end, kind: "arc", corner: index });
    const next = ends[(index + 1) % count];
    pieces.push({ kind: "line", corner: index, a: end.out, b: next.into });
  });
  return pieces.map((piece) => {
    if (piece.kind === "line") {
      const { a, b } = piece;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const at = (share) => [
        a[0] + (b[0] - a[0]) * share,
        a[1] + (b[1] - a[1]) * share,
      ];
      return { ...piece, length, at };
    }
    const { into, centre, sweep, side } = piece;
    const first = Math.atan2(into[1] - centre[1], into[0] - centre[0]);
    const at = (share) => {
      const angle = first - side * sweep * share;
      return [
        centre[0] + Math.cos(angle) * radius,
        centre[1] + Math.sin(angle) * radius,
      ];
    };
    return { ...piece, length: sweep * radius, at };
  });
}

// A road that is ready to be driven on. Its points start at the line. With
// `reverse` it is driven the other way round.
export function buildTrack(index, { reverse = false } = {}) {
  const track = TRACKS[index];
  const pieces = outline(track);
  let total = 0;
  const lines = new Map();
  pieces.forEach((piece) => {
    piece.from = total;
    total += piece.length;
    if (piece.kind === "line") {
      lines.set(piece.corner, piece);
    }
  });
  const placeOf = ([corner, share]) => {
    const { from, length } = lines.get(corner);
    return from + length * share;
  };
  const start = placeOf(track.start);
  const bits = track.bits.map(([corner, share, kind]) => ({
    kind,
    middle: (placeOf([corner, share]) - start + total) % total,
    ...BITS[kind],
  }));

  const count = Math.round(total / SPACING);
  const spacing = total / count;
  const points = Array.from({ length: count }, (_, number) => {
    const along = number * spacing;
    const place = (along + start) % total;
    const piece = pieces.findLast(({ from }) => from <= place);
    const [x, y] = piece.at((place - piece.from) / piece.length);
    const point = { x, y, height: 0, ground: "dirt", bend: 0 };
    if (piece.kind === "arc") {
      point.bend = -piece.side / track.radius;
    }
    bits.forEach(({ middle, length, height, ground }) => {
      const share = (along - middle) / length + 0.5;
      if (share >= 0 && share <= 1) {
        point.height = height(share);
        point.ground = ground ?? "bumps";
      }
    });
    return point;
  });
  if (reverse) {
    points.reverse();
    // The line itself stays the first point.
    points.unshift(points.pop());
    points.forEach((point) => (point.bend *= -1));
    bits.forEach((bit) => (bit.middle = (total - bit.middle) % total));
  }
  return new Track({ key: track.key, index, points, spacing, bits });
}

export class Track {
  constructor({ key, index, points, spacing, bits }) {
    Object.assign(this, { key, index, points, spacing, bits });
    this.length = points.length * spacing;
    points.forEach((point, number) => {
      const next = points[(number + 1) % points.length];
      const dx = next.x - point.x;
      const dy = next.y - point.y;
      const length = Math.hypot(dx, dy);
      point.dx = dx / length;
      point.dy = dy / length;
      point.slope = (next.height - point.height) / spacing;
    });
  }

  // The point at a distance along the road, which may be before the line or
  // many laps later. `aside` is how far to the right of the middle.
  at(along, aside = 0) {
    const place = along / this.spacing;
    const number = Math.floor(place);
    const share = place - number;
    const point = this.point(number);
    const next = this.point(number + 1);
    const mix = (name) => point[name] + (next[name] - point[name]) * share;
    return {
      x: mix("x") - point.dy * aside,
      y: mix("y") + point.dx * aside,
      height: mix("height"),
      angle: Math.atan2(point.dy, point.dx),
      dx: point.dx,
      dy: point.dy,
      bend: point.bend,
      slope: point.slope,
      ground: point.ground,
    };
  }

  point(number) {
    const { length } = this.points;
    return this.points[((number % length) + length) % length];
  }

  // Where a place is on the road, near where it was a moment ago: how far along,
  // and how far to the right of the middle. Looking no further is what keeps
  // trucks on their own road where two of them cross.
  locate(x, y, near, reach = 14) {
    const around = Math.round(near / this.spacing);
    let best = null;
    for (let i = around - reach; i <= around + reach; i++) {
      const point = this.point(i);
      const gap = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (!best || gap < best.gap) {
        best = { gap, i, point };
      }
    }
    const { i, point } = best;
    const ahead = (x - point.x) * point.dx + (y - point.y) * point.dy;
    const aside = (y - point.y) * point.dx - (x - point.x) * point.dy;
    return { along: i * this.spacing + ahead, aside };
  }
}
