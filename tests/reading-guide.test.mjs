import test from 'node:test';
import assert from 'node:assert/strict';
import { metricGuides } from '../src/config/metric-guide.ts';
import { readingGuides } from '../src/config/reading-guide.ts';
import { guideGlossary } from '../src/config/guide-glossary.ts';

test('every reading path and related link resolves within its asset and every metric has contextual terms', () => {
  assert.deepEqual(Object.keys(readingGuides).sort(), Object.keys(metricGuides).sort());
  const usedTerms = new Set();
  for (const [asset, metrics] of Object.entries(metricGuides)) {
    const guide = readingGuides[asset];
    const keys = metrics.map((metric) => metric.key);
    assert.deepEqual(Object.keys(guide.metrics).sort(), [...keys].sort());
    assert.ok(guide.priority.length >= 3 && guide.priority.length <= 5);
    assert.equal(new Set(guide.priority.map((step) => step.key)).size, guide.priority.length);
    for (const step of guide.priority) {
      assert.ok(keys.includes(step.key), `${asset}: broken priority ${step.key}`);
      assert.ok(step.label && step.reason);
    }
    assert.equal(
      new Set(guide.priority.map((step) => metrics.find((m) => m.key === step.key).group)).size,
      3,
    );
    for (const [key, reading] of Object.entries(guide.metrics)) {
      assert.ok(reading.related.length >= 1 && reading.related.length <= 3);
      assert.equal(new Set(reading.related).size, reading.related.length);
      for (const target of reading.related) {
        assert.notEqual(target, key, `${asset}/${key}: self reference`);
        assert.ok(keys.includes(target), `${asset}/${key}: broken related ${target}`);
      }
      assert.ok(reading.terms.length >= 1 && reading.terms.length <= 4);
      assert.equal(new Set(reading.terms).size, reading.terms.length);
      for (const term of reading.terms) {
        assert.ok(
          guideGlossary[term]?.label && guideGlossary[term]?.definition,
          `${asset}/${key}: ${term}`,
        );
        usedTerms.add(term);
      }
    }
  }
  assert.deepEqual([...usedTerms].sort(), Object.keys(guideGlossary).sort());
});

test('reading aids keep lending and perpetual liquidation, APR/APY, and valuation scopes distinct', () => {
  assert.ok(readingGuides.aave.metrics.liquidations.terms.includes('health-factor'));
  assert.ok(readingGuides.aave.metrics.liquidations.terms.includes('lending-liquidation'));
  assert.ok(readingGuides.hype.metrics.liquidations.terms.includes('perp-liquidation'));
  assert.equal(readingGuides.hype.metrics.liquidations.terms.includes('health-factor'), false);
  assert.match(guideGlossary.apr.definition, /未包含复利/);
  assert.match(guideGlossary.apy.definition, /复利假设/);
  assert.match(guideGlossary.fdv.definition, /总量还是最大量/);
  assert.match(guideGlossary.mvrv.definition, /Z-Score 不同/);
});
