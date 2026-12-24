// An original tune in the spirit of late-1980s Amiga shoot-'em-ups: a
// breakbeat, a rolling bass, brass stabs and a lead over the top.
//
// Every string is one bar of 16 steps. In drum bars "x" is a hit and "o" a
// softer one. In note bars each step is two characters: a note and its
// octave, ".." for nothing, or "--" to hold the note before. Sharps are lower
// case, so "f3" is F sharp in octave 3.
const DRUMS = {
  beat: {
    kick: "x..o..x...x..x..",
    snare: "....x..o.o..x...",
    hat: "x.xxx.xxx.xxx.xo",
  },
  fill: {
    kick: "x..o..x...x.....",
    snare: "....x..o..x.xoxx",
    hat: "x.xxx.xxx.x.....",
  },
  build: {
    kick: "x...x...x...x...",
    snare: "............o.ox",
    hat: "..x...x...x...x.",
  },
};

const BASS = {
  d: "D2..D2D3....C3D2..D2..F2G2..a2C3",
  f: "F2..F2F3....D3F2..F2..G2a2..C3D3",
  g: "G2..G2G3....F3G2..G2..a2C3..D3F3",
  a: "A2..A2A3....G3A2..A2..G2F2..E2C2",
};

const STAB = {
  d: "............D4F4A4........D4F4A4",
};

const LEAD = {
  a1: "A4----G4----F4--D4------....C4D4",
  a2: "F4----G4----A4--C5------A4--G4--",
  a3: "a4----A4----G4--F4------....D4F4",
  a4: "E4----G4----A4----------C5--c5--",
  b1: "D5----C5--A4--..C5----A4--G4--..",
  b2: "F5----D5--C5--..D5----C5--A4--..",
  b3: "G5----F5--D5--..F5----D5--C5--..",
  b4: "E5----C5--A4--..G4--A4--C5--E5--",
};

const ARP = {
  d: "D4A4D5A4F4A4D5A4D4A4D5A4F4A4D5A4",
  f: "F4C5F5C5A4C5F5C5F4C5F5C5A4C5F5C5",
  g: "G4D5G5D5a4D5G5D5G4D5G5D5a4D5G5D5",
  a: "A4E5A5E5C5E5A5E5A4E5A5E5C5E5A5E5",
};

export const TURBO_DEFENCE_SONG = {
  bpm: 114,
  bars: [
    { drums: DRUMS.build, bass: BASS.d },
    { drums: DRUMS.build, bass: BASS.d },
    { drums: DRUMS.beat, bass: BASS.d, stab: STAB.d },
    { drums: DRUMS.fill, bass: BASS.d, stab: STAB.d },

    { drums: DRUMS.beat, bass: BASS.d, lead: LEAD.a1 },
    { drums: DRUMS.beat, bass: BASS.f, lead: LEAD.a2 },
    { drums: DRUMS.beat, bass: BASS.g, lead: LEAD.a3 },
    { drums: DRUMS.fill, bass: BASS.a, lead: LEAD.a4 },
    { drums: DRUMS.beat, bass: BASS.d, lead: LEAD.a1, arp: ARP.d },
    { drums: DRUMS.beat, bass: BASS.f, lead: LEAD.a2, arp: ARP.f },
    { drums: DRUMS.beat, bass: BASS.g, lead: LEAD.a3, arp: ARP.g },
    { drums: DRUMS.fill, bass: BASS.a, lead: LEAD.a4, arp: ARP.a },

    { drums: DRUMS.beat, bass: BASS.d, lead: LEAD.b1, arp: ARP.d },
    { drums: DRUMS.beat, bass: BASS.f, lead: LEAD.b2, arp: ARP.f },
    { drums: DRUMS.beat, bass: BASS.g, lead: LEAD.b3, arp: ARP.g },
    { drums: DRUMS.fill, bass: BASS.a, lead: LEAD.b4, arp: ARP.a },
    { drums: DRUMS.beat, bass: BASS.d, stab: STAB.d, arp: ARP.d },
    { drums: DRUMS.fill, bass: BASS.d, stab: STAB.d },
  ],
};
