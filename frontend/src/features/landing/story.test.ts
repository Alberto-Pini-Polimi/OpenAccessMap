import { describe, expect, it } from "vitest";
import { CHAPTERS, cameraAt, drawAccess, drawUsual, fractionAlong, type StoryData } from "./story";

const line: [number, number][] = [
  [9.18, 45.46],
  [9.19, 45.46],
  [9.2, 45.47],
];

const data: StoryData = {
  A: [9.18, 45.46],
  B: [9.2, 45.47],
  lima: [9.205, 45.48],
  usual: { type: "LineString", coordinates: line },
  access: { type: "LineString", coordinates: [...line].reverse() },
  kerbs: { type: "FeatureCollection", features: [] },
  barriers: { type: "FeatureCollection", features: [] },
  stats: { usualM: 1000, accessM: 1200, usualKerbs: 3 },
};

describe("fractionAlong", () => {
  it("is 0 at the start, 1 at the end and grows along the line", () => {
    expect(fractionAlong(line, line[0])).toBeCloseTo(0, 5);
    expect(fractionAlong(line, line[2])).toBeCloseTo(1, 5);
    const a = fractionAlong(line, [9.185, 45.4601]);
    const b = fractionAlong(line, [9.195, 45.4651]);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });
});

describe("route drawing", () => {
  it("draws each route across most of its chapter, not in a single flick", () => {
    const usualSpan = CHAPTERS[3] - CHAPTERS[2];
    const accessSpan = CHAPTERS[7] - CHAPTERS[6];
    expect(usualSpan).toBeGreaterThanOrEqual(0.15);
    expect(accessSpan).toBeGreaterThanOrEqual(0.25);
    expect(drawUsual(CHAPTERS[2])).toBe(0);
    expect(drawUsual(CHAPTERS[3])).toBe(1);
    expect(drawAccess(CHAPTERS[6])).toBe(0);
    expect(drawAccess(CHAPTERS[7])).toBe(1);
    // a mid-chapter scroll position shows a partial line
    const mid = drawAccess((CHAPTERS[6] + CHAPTERS[7]) / 2);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
  });
});

describe("camera", () => {
  it("moves without jumps: small scroll steps give small camera steps", () => {
    let prev = cameraAt(0, data);
    for (let i = 1; i <= 2000; i++) {
      const cam = cameraAt(i / 2000, data);
      expect(Math.abs(cam.zoom - prev.zoom)).toBeLessThan(0.05);
      expect(Math.abs(cam.lng - prev.lng)).toBeLessThan(0.0008);
      expect(Math.abs(cam.lat - prev.lat)).toBeLessThan(0.0008);
      expect(Math.abs(cam.bearing - prev.bearing)).toBeLessThan(0.5);
      expect(cam.pitch).toBeGreaterThanOrEqual(0);
      expect(cam.pitch).toBeLessThanOrEqual(75);
      prev = cam;
    }
  });
});
