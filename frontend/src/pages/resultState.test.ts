import { describe, expect, it } from "vitest";
import type { RouteResult } from "../api/client";
import { initialResult, resultReducer as reduce, type ResultState } from "./resultState";

const r = { query: { wheelchair: true } } as unknown as RouteResult;
const r2 = { query: { wheelchair: false } } as unknown as RouteResult;
const loading: ResultState = initialResult;
const waking: ResultState = { status: "loading", wait: "waking" };
const busy: ResultState = { status: "loading", wait: "busy" };
const done: ResultState = { status: "done", r, nav: false };
const navOn: ResultState = { status: "done", r, nav: true };
const error: ResultState = { status: "error", key: "err_x" };

describe("pagina Risultato: transizioni ammesse", () => {
  it("start: da ogni stato torna a loading senza risveglio né navigatore", () => {
    for (const s of [loading, waking, busy, done, navOn, error]) expect(reduce(s, { type: "start" })).toEqual(initialResult);
  });
  it("wait: loading -> loading in attesa, col motivo", () => {
    expect(reduce(loading, { type: "wait", reason: "waking" })).toEqual(waking);
    expect(reduce(loading, { type: "wait", reason: "busy" })).toEqual(busy);
  });
  it("wait: il motivo cambia mentre si aspetta (spento, poi occupato)", () => {
    expect(reduce(waking, { type: "wait", reason: "busy" })).toEqual(busy);
    expect(reduce(busy, { type: "wait", reason: "waking" })).toEqual(waking);
  });
  it("loaded: loading (anche in attesa) -> done con navigatore spento", () => {
    expect(reduce(loading, { type: "loaded", r })).toEqual(done);
    expect(reduce(waking, { type: "loaded", r })).toEqual(done);
    expect(reduce(busy, { type: "loaded", r })).toEqual(done);
  });
  it("failed: loading -> error", () => {
    expect(reduce(loading, { type: "failed", key: "err_x" })).toEqual(error);
    expect(reduce(waking, { type: "failed", key: "err_x" })).toEqual(error);
    expect(reduce(busy, { type: "failed", key: "err_x" })).toEqual(error);
  });
  it("navStart: done -> done con navigatore", () => {
    expect(reduce(done, { type: "navStart" })).toEqual(navOn);
  });
  it("navStop: done con navigatore -> done", () => {
    expect(reduce(navOn, { type: "navStop" })).toEqual(done);
  });
});

describe("pagina Risultato: eventi fuori posto non cambiano lo stato", () => {
  it("risposta tardiva dopo done o error", () => {
    expect(reduce(done, { type: "loaded", r: r2 })).toBe(done);
    expect(reduce(error, { type: "loaded", r })).toBe(error);
    expect(reduce(done, { type: "failed", key: "x" })).toBe(done);
  });
  it("wait fuori da loading o con lo stesso motivo", () => {
    for (const s of [waking, done, navOn, error]) expect(reduce(s, { type: "wait", reason: "waking" })).toBe(s);
    for (const s of [busy, done, navOn, error]) expect(reduce(s, { type: "wait", reason: "busy" })).toBe(s);
  });
  it("navigatore senza percorso", () => {
    for (const s of [loading, waking, busy, error]) {
      expect(reduce(s, { type: "navStart" })).toBe(s);
      expect(reduce(s, { type: "navStop" })).toBe(s);
    }
    expect(reduce(navOn, { type: "navStart" })).toBe(navOn);
    expect(reduce(done, { type: "navStop" })).toBe(done);
  });
  it("nuova richiesta col navigatore acceso: il nuovo percorso arriva a navigatore spento", () => {
    const s = reduce(reduce(navOn, { type: "start" }), { type: "loaded", r: r2 });
    expect(s).toEqual({ status: "done", r: r2, nav: false });
  });
});
