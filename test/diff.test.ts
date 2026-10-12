import { describe, it } from 'node:test';
import assert from 'node:assert';
import { diff } from '../src/index.ts';
import type { AnyDiff } from '../src/index.ts';

describe('diff', () => {
  describe('identical values return undefined', () => {
    it('returns undefined for identical objects', () => {
      const obj = { a: 1, b: 2 };
      assert.strictEqual(diff(obj, { a: 1, b: 2 }), undefined);
    });

    it('returns undefined for identical arrays', () => {
      assert.strictEqual(diff([1, 2, 3], [1, 2, 3]), undefined);
    });

    it('returns undefined for identical nested structures', () => {
      const obj = { a: { b: { c: 1 } }, arr: [1, 2] };
      assert.strictEqual(diff(obj, { a: { b: { c: 1 } }, arr: [1, 2] }), undefined);
    });

    it('returns undefined for empty objects', () => {
      assert.strictEqual(diff({}, {}), undefined);
    });

    it('returns undefined for empty arrays', () => {
      assert.strictEqual(diff([], []), undefined);
    });
  });

  describe('edit detection (kind: E)', () => {
    it('detects changed primitive property', () => {
      const result = diff({ a: 1 }, { a: 2 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('includes correct path for edits', () => {
      const result = diff({ a: 1 }, { a: 2 });
      assert.deepStrictEqual(result![0].path, ['a']);
    });

    it('lhs contains original value, rhs contains new value', () => {
      const result = diff({ a: 1 }, { a: 2 });
      const change = result![0] as AnyDiff & { lhs: unknown; rhs: unknown };
      assert.strictEqual(change.lhs, 1);
      assert.strictEqual(change.rhs, 2);
    });

    it('detects multiple edits', () => {
      const result = diff({ a: 1, b: 2 }, { a: 10, b: 20 });
      assert.strictEqual(result!.length, 2);
      assert.ok(result!.every((d) => d.kind === 'E'));
    });
  });

  describe('new property detection (kind: N)', () => {
    it('detects property that exists only in rhs', () => {
      const result = diff({}, { a: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'N');
    });

    it('includes correct path for new properties', () => {
      const result = diff({}, { a: 1 });
      assert.deepStrictEqual(result![0].path, ['a']);
    });

    it('rhs contains the new value, no lhs property', () => {
      const result = diff({}, { a: 1 });
      const change = result![0] as AnyDiff & { rhs: unknown };
      assert.strictEqual(change.rhs, 1);
      assert.ok(!('lhs' in result![0]));
    });
  });

  describe('deleted property detection (kind: D)', () => {
    it('detects property that exists only in lhs', () => {
      const result = diff({ a: 1 }, {});
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'D');
    });

    it('includes correct path for deleted properties', () => {
      const result = diff({ a: 1 }, {});
      assert.deepStrictEqual(result![0].path, ['a']);
    });

    it('lhs contains the deleted value, no rhs property', () => {
      const result = diff({ a: 1 }, {});
      const change = result![0] as AnyDiff & { lhs: unknown };
      assert.strictEqual(change.lhs, 1);
      assert.ok(!('rhs' in result![0]));
    });
  });

  describe('array change detection (kind: A)', () => {
    it('detects added array elements', () => {
      const result = diff({ arr: [1, 2] }, { arr: [1, 2, 3] });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'A');
      const change = result![0] as AnyDiff & { index: number; item: AnyDiff & { rhs: unknown } };
      assert.strictEqual(change.index, 2);
      assert.strictEqual(change.item.kind, 'N');
      assert.strictEqual(change.item.rhs, 3);
    });

    it('detects removed array elements', () => {
      const result = diff({ arr: [1, 2, 3] }, { arr: [1, 2] });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'A');
      const change = result![0] as AnyDiff & { index: number; item: AnyDiff & { lhs: unknown } };
      assert.strictEqual(change.index, 2);
      assert.strictEqual(change.item.kind, 'D');
      assert.strictEqual(change.item.lhs, 3);
    });

    it('detects modified array elements', () => {
      const result = diff({ arr: [1, 2, 3] }, { arr: [1, 20, 3] });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
      assert.deepStrictEqual(result![0].path, ['arr', 1]);
      const change = result![0] as AnyDiff & { lhs: unknown; rhs: unknown };
      assert.strictEqual(change.lhs, 2);
      assert.strictEqual(change.rhs, 20);
    });

    it('detects multiple array additions', () => {
      const result = diff({ arr: [1] }, { arr: [1, 2, 3, 4] });
      assert.strictEqual(result!.length, 3);
      assert.ok(
        result!.every((d) => {
          const change = d as AnyDiff & { item?: AnyDiff };
          return d.kind === 'A' && change.item?.kind === 'N';
        })
      );
    });

    it('detects multiple array removals', () => {
      const result = diff({ arr: [1, 2, 3, 4] }, { arr: [1] });
      assert.strictEqual(result!.length, 3);
      assert.ok(
        result!.every((d) => {
          const change = d as AnyDiff & { item?: AnyDiff };
          return d.kind === 'A' && change.item?.kind === 'D';
        })
      );
    });
  });

  describe('nested objects', () => {
    it('detects changes in deeply nested properties', () => {
      const lhs = { a: { b: { c: { d: 1 } } } };
      const rhs = { a: { b: { c: { d: 2 } } } };
      const result = diff(lhs, rhs);
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('path correctly reflects nesting depth', () => {
      const lhs = { a: { b: { c: 1 } } };
      const rhs = { a: { b: { c: 2 } } };
      const result = diff(lhs, rhs);
      assert.deepStrictEqual(result![0].path, ['a', 'b', 'c']);
    });

    it('detects new nested property', () => {
      const lhs = { a: { b: {} } };
      const rhs = { a: { b: { c: 1 } } };
      const result = diff(lhs, rhs);
      assert.strictEqual(result![0].kind, 'N');
      assert.deepStrictEqual(result![0].path, ['a', 'b', 'c']);
    });
  });

  describe('special types', () => {
    it('detects different dates', () => {
      const date1 = new Date('2020-01-01');
      const date2 = new Date('2020-01-02');
      const result = diff({ d: date1 }, { d: date2 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('identical dates return no diff', () => {
      const date1 = new Date('2020-01-01');
      const date2 = new Date('2020-01-01');
      assert.strictEqual(diff({ d: date1 }, { d: date2 }), undefined);
    });

    it('compares RegExp by pattern string', () => {
      const result = diff({ r: /abc/ }, { r: /def/ });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('identical RegExp patterns return no diff', () => {
      assert.strictEqual(diff({ r: /abc/g }, { r: /abc/g }), undefined);
    });

    it('detects null vs non-null', () => {
      const result = diff({ a: null }, { a: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
      const change = result![0] as AnyDiff & { lhs: unknown };
      assert.strictEqual(change.lhs, null);
    });

    it('detects non-null vs null', () => {
      const result = diff({ a: 1 }, { a: null });
      assert.strictEqual(result!.length, 1);
      const change = result![0] as AnyDiff & { rhs: unknown };
      assert.strictEqual(change.rhs, null);
    });

    it('reports type changes as edits', () => {
      const result = diff({ a: '1' }, { a: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
      const change = result![0] as AnyDiff & { lhs: unknown; rhs: unknown };
      assert.strictEqual(change.lhs, '1');
      assert.strictEqual(change.rhs, 1);
    });

    it('detects array to object type change', () => {
      const result = diff({ a: [1, 2] }, { a: { 0: 1, 1: 2 } });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });
  });

  describe('NaN handling', () => {
    it('NaN compared to NaN produces no diff', () => {
      assert.strictEqual(diff({ a: NaN }, { a: NaN }), undefined);
    });

    it('NaN compared to number produces diff', () => {
      const result = diff({ a: NaN }, { a: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });
  });

  describe('circular references', () => {
    it('does not infinite loop on circular object references', () => {
      const obj1: Record<string, unknown> = { a: 1 };
      obj1.self = obj1;
      const obj2: Record<string, unknown> = { a: 2 };
      obj2.self = obj2;

      const result = diff(obj1, obj2);
      assert.notStrictEqual(result, undefined);
      assert.ok(result!.some((d) => d.path?.includes('a')));
    });

    it('handles circular reference in nested object', () => {
      const obj1: Record<string, Record<string, unknown>> = { nested: { value: 1 } };
      obj1.nested.parent = obj1;
      const obj2: Record<string, Record<string, unknown>> = { nested: { value: 2 } };
      obj2.nested.parent = obj2;

      const result = diff(obj1, obj2);
      assert.notStrictEqual(result, undefined);
    });

    it('collects Dates in added, deleted and replaced values that hold a circular reference', () => {
      // A child that points back at its parent, like a mongoose subdocument's $__parent
      const parent: Record<string, unknown> = { at: new Date(0) };
      const child: Record<string, unknown> = { parent, at: new Date(1) };
      parent.child = child;

      const added = diff({}, { doc: child });
      assert.strictEqual(added!.length, 1);
      assert.deepStrictEqual(added![0].$dates, [
        ['rhs', 'parent', 'at'],
        ['rhs', 'at'],
      ]);

      const deleted = diff({ doc: child }, {});
      assert.deepStrictEqual(deleted![0].$dates, [
        ['lhs', 'parent', 'at'],
        ['lhs', 'at'],
      ]);

      const replaced = diff({ doc: child }, { doc: 1 });
      assert.strictEqual(replaced![0].kind, 'E');
      assert.deepStrictEqual(replaced![0].$dates, [
        ['lhs', 'parent', 'at'],
        ['lhs', 'at'],
      ]);
    });

    it('diffs a value with a parent back-reference against a plain object', () => {
      const owner: Record<string, unknown> = {};
      const subdoc: Record<string, unknown> = { $__parent: owner, _doc: { betId: 1 } };
      owner.betstatus = subdoc;

      const result = diff(subdoc, { betId: 1 });
      assert.deepStrictEqual(
        result!.map((d) => [d.kind, d.path]),
        [
          ['D', ['$__parent']],
          ['D', ['_doc']],
          ['N', ['betId']],
        ]
      );
    });

    it('collects a Date at every path of a shared, non-circular object', () => {
      const shared = { at: new Date(0) };
      const result = diff({}, { x: { a: shared, b: shared } });
      assert.deepStrictEqual(result![0].$dates, [
        ['rhs', 'a', 'at'],
        ['rhs', 'b', 'at'],
      ]);
    });
  });

  describe('additional edge cases', () => {
    it('detects undefined vs null difference', () => {
      // When lhs has undefined, diff treats it as "property doesn't exist"
      // so rhs having null is seen as a "New" property
      const result = diff({ a: undefined }, { a: null });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'N');
      const change = result![0] as AnyDiff & { rhs: unknown };
      assert.strictEqual(change.rhs, null);
    });

    it('detects null vs undefined difference', () => {
      // When rhs has undefined, diff treats it as "property doesn't exist"
      // so lhs having null is seen as a "Deleted" property
      const result = diff({ a: null }, { a: undefined });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'D');
      const change = result![0] as AnyDiff & { lhs: unknown };
      assert.strictEqual(change.lhs, null);
    });

    it('handles very deep nesting (10 levels)', () => {
      const makeDeeply = (depth: number, value: number): Record<string, unknown> => {
        if (depth === 0) return { value };
        return { nested: makeDeeply(depth - 1, value) };
      };
      const lhs = makeDeeply(10, 1);
      const rhs = makeDeeply(10, 2);
      const result = diff(lhs, rhs);
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
      assert.strictEqual(result![0].path!.length, 11); // 10 nested + value
    });

    it('handles empty object vs object with properties', () => {
      const result = diff({}, { a: 1, b: 2 });
      assert.strictEqual(result!.length, 2);
      assert.ok(result!.every((d) => d.kind === 'N'));
    });

    it('handles object with properties vs empty object', () => {
      const result = diff({ a: 1, b: 2 }, {});
      assert.strictEqual(result!.length, 2);
      assert.ok(result!.every((d) => d.kind === 'D'));
    });

    it('handles empty array vs populated array', () => {
      const result = diff({ arr: [] as number[] }, { arr: [1, 2, 3] });
      assert.strictEqual(result!.length, 3);
      assert.ok(
        result!.every((d) => {
          const change = d as AnyDiff & { item?: AnyDiff };
          return d.kind === 'A' && change.item?.kind === 'N';
        })
      );
    });

    it('handles populated array vs empty array', () => {
      const result = diff({ arr: [1, 2, 3] }, { arr: [] as number[] });
      assert.strictEqual(result!.length, 3);
      assert.ok(
        result!.every((d) => {
          const change = d as AnyDiff & { item?: AnyDiff };
          return d.kind === 'A' && change.item?.kind === 'D';
        })
      );
    });

    it('handles boolean value changes', () => {
      const result = diff({ flag: true }, { flag: false });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('handles zero vs non-zero number', () => {
      const result = diff({ num: 0 }, { num: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('handles empty string vs non-empty string', () => {
      const result = diff({ str: '' }, { str: 'hello' });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'E');
    });

    it('returns undefined for two undefined values', () => {
      assert.strictEqual(diff(undefined, undefined), undefined);
    });

    it('returns undefined for two null values', () => {
      assert.strictEqual(diff(null, null), undefined);
    });

    it('detects difference between undefined and a value', () => {
      const result = diff(undefined, { a: 1 });
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'N');
    });

    it('detects difference between a value and undefined', () => {
      const result = diff({ a: 1 }, undefined);
      assert.strictEqual(result!.length, 1);
      assert.strictEqual(result![0].kind, 'D');
    });
  });

  describe('array diff output order guarantee', () => {
    it('outputs array deletions in ascending index order', () => {
      const result = diff({ arr: [1, 2, 3, 4, 5] }, { arr: [1, 2] });
      assert.strictEqual(result!.length, 3);
      const indices = result!.map((d) => (d as AnyDiff & { index: number }).index);
      assert.deepStrictEqual(indices, [2, 3, 4]);
    });

    it('outputs array additions in ascending index order', () => {
      const result = diff({ arr: [1, 2] }, { arr: [1, 2, 3, 4, 5] });
      assert.strictEqual(result!.length, 3);
      const indices = result!.map((d) => (d as AnyDiff & { index: number }).index);
      assert.deepStrictEqual(indices, [2, 3, 4]);
    });

    it('outputs root-level array diffs in ascending index order', () => {
      const result = diff([1, 2, 3, 4, 5], [1, 2]);
      const indices = result!.map((d) => (d as AnyDiff & { index: number }).index);
      assert.deepStrictEqual(indices, [2, 3, 4]);
    });
  });
});
