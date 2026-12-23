import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  niceTicks,
  linearScale,
  smoothPath,
  barPath,
  pickLabels,
  nearestIndex,
} from './chartMath.js'

test('niceTicks covers the data with round, evenly spaced values', () => {
  assert.deepEqual(niceTicks(0, 87), [0, 20, 40, 60, 80, 100])
  const kg = niceTicks(71.7, 73.1)
  assert.ok(kg[0] <= 71.7 && kg.at(-1) >= 73.1)
  assert.ok(kg.every((t) => String(t).length <= 5))
})

test('niceTicks handles equal values, all zeros and whole-number axes', () => {
  assert.ok(niceTicks(70, 70).length >= 2)
  assert.ok(niceTicks(0, 0).length >= 2)
  assert.deepEqual(niceTicks(0, 2, { minStep: 1 }), [0, 1, 2])
})

test('linearScale maps values to pixels, including an inverted y axis', () => {
  const y = linearScale([0, 100], [200, 0])
  assert.equal(y(0), 200)
  assert.equal(y(50), 100)
  assert.equal(y(100), 0)
})

test('smoothPath passes through the points and never overshoots them', () => {
  assert.equal(smoothPath([]), '')
  const path = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 20, y: 10 }])
  assert.ok(path.startsWith('M0,10'))
  assert.ok(path.endsWith('20,10'))
  assert.ok(!path.includes('NaN'))
  const ys = [...path.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]))
  assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= 10)
})

test('barPath keeps the radius inside very small bars', () => {
  assert.ok(!barPath(0, 100, 2, 0).includes('NaN'))
  assert.ok(barPath(0, 99, 20, 1).startsWith('M0,100V100'))
})

test('pickLabels skips labels that would overlap', () => {
  const labels = Array.from({ length: 30 }, (_, i) => `${i + 1} Ara`)
  const xs = labels.map((_, i) => i * 10)
  const picked = pickLabels(labels, xs)
  assert.equal(picked[0], 0)
  assert.ok(picked.length < 10)
  assert.deepEqual(pickLabels(['A', 'B'], [0, 200]), [0, 1])
})

test('nearestIndex finds the closest point', () => {
  assert.equal(nearestIndex([0, 50, 100], 70), 1)
  assert.equal(nearestIndex([0, 50, 100], 500), 2)
})
