import { describe, expect, it } from "vitest";
import { setProfileStepMode, setStepMode, stepsEnabled } from "./liveLocation";

describe("modalità passi", () => {
  it("il profilo in carrozzina spegne i passi anche fuori dal navigatore", () => {
    setStepMode(null);
    setProfileStepMode(false);
    expect(stepsEnabled()).toBe(false);
  });

  it("il navigatore vince sul profilo e all'uscita torna il profilo", () => {
    setProfileStepMode(false);
    setStepMode(true); // percorso a piedi aperto da un utente in carrozzina
    expect(stepsEnabled()).toBe(true);
    setStepMode(null);
    expect(stepsEnabled()).toBe(false); // prima dell'uscita tornava sempre true
  });

  it("senza profilo si cammina", () => {
    setStepMode(null);
    setProfileStepMode(true);
    expect(stepsEnabled()).toBe(true);
  });
});
