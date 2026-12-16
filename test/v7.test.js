// Ported from cryppit/shield-receipt test/v7.test.ts (MIT, Cryppit); unchanged apart from removed types and the
// wallet line of the copy.
// NU8 (v7) transactions: post-quantum (PQ) transparent outputs, which Zebra lists in `pqvout` apart from `vout`, and
// the v7 coinbase, which has no transparent input. Fixtures: real Testnet v7 transactions decoded as Zebra serializes
// them (see each fixture's _note); Blockchair has no Zcash Testnet to record from.
import { describe, expect, it } from "./expect.js";

import { readAddress } from "../src/address.js";
import { describe as words } from "../src/copy.js";
import { judge } from "../src/judge.js";
import { readBlockchairTx } from "../src/tx.js";
import { edited, fixture } from "./fixtures.js";

const read = (f) => {
  const r = readBlockchairTx(f.raw, f.dashboard, f.txid);
  if ("notFound" in r || "undecoded" in r) throw new Error("fixture not read");
  return r;
};

describe("v7: post-quantum transparent outputs", () => {
  it("reads PQ outputs after the legacy outputs, numbered as Zebra numbers them", () => {
    const tx = read(fixture("v7-transparent-and-pq"));
    expect(tx.outputs).toEqual([
      { n: 0, scriptHex: "76a914b3304400de9749416a9b8a2ce17e858b3658d57988ac", valueZat: 5000000, address: "t1aD4nED8ovq5twRLcMraYAer5aZzLJVDTs" },
      { n: 1, scriptHex: "", valueZat: 44455000, address: null, pq: true },
    ]);
  });

  it("counts a transaction that paid only PQ outputs as paying transparent outputs, not none", () => {
    const v = judge(read(fixture("v7-pq-outputs-only")), null);
    expect(v).toEqual({ kind: "transparent-only", outputs: 2, pqOutputs: 2 });
    expect(words(v, { addressGiven: false }).lines[0]).toBe(
      "This transaction paid 2 transparent outputs, 2 of them post-quantum (NU8). Your wallet will show whether one of them was yours.",
    );
  });

  it("never matches a PQ output to a t1 address", () => {
    const v = judge(read(fixture("v7-pq-outputs-only")), readAddress("t1aD4nED8ovq5twRLcMraYAer5aZzLJVDTs"));
    expect(v).toEqual({ kind: "not-paid", reason: "no-match" });
  });

  it("still finds the legacy output that paid a t1 address", () => {
    const v = judge(read(fixture("v7-transparent-and-pq")), readAddress("t1aD4nED8ovq5twRLcMraYAer5aZzLJVDTs"));
    expect(v).toEqual({ kind: "transparent", output: { n: 0, valueZat: 5000000 }, couldShield: false });
  });

  it("reads an Ironwood landing next to a PQ output", () => {
    const v = judge(read(fixture("v7-ironwood-and-pq")), null);
    expect(v).toEqual({ kind: "shielded", parts: [{ pool: "ironwood", amountZat: 5000000, from: "transparent" }] });
  });

  it("does not call a pool paying a PQ output a shielded-to-shielded landing", () => {
    // Ironwood paying out (balance above zero) while a PQ output takes value: the chain can't say whether Ironwood
    // also paid itself, so this is unclear, as it is for a legacy transparent output.
    const f = edited("v7-ironwood-and-pq", (t) => { t.ironwood.valueBalanceZat = 39453000; });
    expect(judge(read(f), null)).toEqual({ kind: "unclear", pools: ["ironwood"] });
  });
});

describe("v7: coinbase", () => {
  it("knows a v7 coinbase by its coinbase bundle, which has no transparent input", () => {
    const f = edited("v7-transparent-and-pq", (t, dash) => {
      t.vin = []; delete t.pqvin;
      t.coinbase = { blockHeight: 3685001, blockSubsidy: 1.5625, blockSubsidyZat: 156250000, lockboxDeposits: [], coinbaseData: "" };
      delete dash.is_coinbase;
    });
    expect(read(f).coinbase).toBe(true);
  });
});
