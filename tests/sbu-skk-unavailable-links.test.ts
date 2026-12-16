import { test } from "node:test";
import assert from "node:assert/strict";
import { SBU_SKK_RENEWAL_HUB } from "../shared/sbu-skk-ebook";

test("unverified SBU/SKK renewal destinations are unavailable and have no href", () => {
  const cards = [
    ...SBU_SKK_RENEWAL_HUB.sbu,
    SBU_SKK_RENEWAL_HUB.skk,
    SBU_SKK_RENEWAL_HUB.annualOss,
  ];
  assert.equal(cards.length, 5);
  for (const card of cards) {
    assert.equal(card.available, false, card.id);
    assert.equal(card.href, undefined, card.id);
  }
});
