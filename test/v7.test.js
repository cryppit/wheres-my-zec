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
import { caseForTx } from "../src/case.js";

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

describe("NU8 day: the explorer has the transaction but has not indexed its block", () => {
  // Real: block 3,685,001, recorded while Blockchair's database was stuck at 3,684,999. Its raw endpoint decodes the
  // transaction; its dashboard has no entry at all (a mempool transaction has one, with block_id -1).
  it("reads it with no height and marks it unindexed", () => {
    const tx = read(fixture("v7-mainnet-unindexed"));
    expect(tx.height).toBeNull();
    expect(tx.unindexed).toBe(true);
  });

  it("does not mark a mempool transaction (block_id -1) unindexed", () => {
    const tx = read(edited("transparent-batch", (_raw, dash) => { dash.block_id = -1; }));
    expect("unindexed" in tx).toBe(false);
  });

  it("does not say it is waiting for a block, since the page can't tell", () => {
    const v = judge(read(fixture("v7-mainnet-unindexed")), null);
    expect(v).toEqual({ kind: "unindexed" });
    const c = words(v, { addressGiven: false });
    expect(c.title).toBe("Not indexed by the explorer yet");
    expect(c.lines.join(" ")).not.toMatch(/waiting for a block/);
  });

  it("gives the case the same words, not 'Not confirmed yet'", () => {
    const f = fixture("v7-mainnet-unindexed");
    const c = caseForTx({ txid: f.txid, tx: read(f), now: Date.parse("2026-12-17T04:30:00Z") });
    expect(c.title).toBe("Not indexed by the explorer yet");
  });
});
