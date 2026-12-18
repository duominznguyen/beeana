import { jsonReplacer } from './json.js';

describe('jsonReplacer', () => {
  it('chuyển BigInt sang number khi serialize', () => {
    expect(
      JSON.stringify({ totalPrice: 2_550_000n, nested: [{ fee: 450_000n }] }, jsonReplacer),
    ).toBe('{"totalPrice":2550000,"nested":[{"fee":450000}]}');
  });

  it('giữ nguyên các kiểu khác', () => {
    expect(JSON.stringify({ a: 1, b: 'x', c: null }, jsonReplacer)).toBe(
      '{"a":1,"b":"x","c":null}',
    );
  });

  it('báo lỗi thay vì làm sai số khi BigInt vượt khoảng an toàn', () => {
    expect(() =>
      JSON.stringify({ v: BigInt(Number.MAX_SAFE_INTEGER) + 1n }, jsonReplacer),
    ).toThrow(RangeError);
  });
});
