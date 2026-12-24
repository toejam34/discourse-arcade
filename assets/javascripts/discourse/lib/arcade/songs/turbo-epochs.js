// An original march for Turbo Epochs. See turbo-defence.js for how songs are
// written.
const MARCH = {
  kick: "x.......x.......",
  snare: "....o..oo...x.oo",
  hat: "................",
};
const DRIVE = {
  kick: "x.....x.x.......",
  snare: "....x..o....x.oo",
  hat: "x.x.x.x.x.x.x.x.",
};

const BASS = {
  a: "A2----..A2--..E2A2----..E2--G2--",
  f: "F2----..F2--..C2F2----..C2--F2--",
  g: "G2----..G2--..D2G2----..D2--G2--",
  e: "E2----..E2--..B2E2----..g2--B2--",
};
const ARP = {
  a: "A3..E4..C4..E4..A3..E4..C4..E4..",
  f: "F3..C4..A3..C4..F3..C4..A3..C4..",
  g: "G3..D4..B3..D4..G3..D4..B3..D4..",
  e: "E3..B3..g3..B3..E3..B3..g3..B3..",
};
const LEAD = {
  a1: "E4------A4----B4C5------B4--A4--",
  a2: "A4------F4----G4A4------------..",
  a3: "B4------G4----A4B4------D5--B4--",
  a4: "g4------E4----g4B4------------..",
  b1: "C5----B4A4----E5----C5--A4------",
  b2: "F5----E5C5----A4----C5--F4------",
  b3: "D5----B4G4----D5----B4--G4------",
  b4: "E5----D5B4----g4--A4--B4--g4--..",
};

export const TURBO_EPOCHS_SONG = {
  bpm: 96,
  bars: [
    { drums: MARCH, bass: BASS.a },
    { drums: MARCH, bass: BASS.a, arp: ARP.a },
    { drums: MARCH, bass: BASS.a, arp: ARP.a, lead: LEAD.a1 },
    { drums: MARCH, bass: BASS.f, arp: ARP.f, lead: LEAD.a2 },
    { drums: MARCH, bass: BASS.g, arp: ARP.g, lead: LEAD.a3 },
    { drums: MARCH, bass: BASS.e, arp: ARP.e, lead: LEAD.a4 },
    { drums: DRIVE, bass: BASS.a, arp: ARP.a, lead: LEAD.b1 },
    { drums: DRIVE, bass: BASS.f, arp: ARP.f, lead: LEAD.b2 },
    { drums: DRIVE, bass: BASS.g, arp: ARP.g, lead: LEAD.b3 },
    { drums: DRIVE, bass: BASS.e, arp: ARP.e, lead: LEAD.b4 },
    { drums: DRIVE, bass: BASS.a, arp: ARP.a, lead: LEAD.a1 },
    { drums: DRIVE, bass: BASS.f, arp: ARP.f, lead: LEAD.a2 },
    { drums: DRIVE, bass: BASS.g, arp: ARP.g, lead: LEAD.b3 },
    { drums: DRIVE, bass: BASS.e, arp: ARP.e, lead: LEAD.b4 },
  ],
};
