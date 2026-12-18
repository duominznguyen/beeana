import { toValidationIssues } from './validation.js';

describe('toValidationIssues', () => {
  it('nối đường dẫn bằng dấu chấm, hỗ trợ cả segment dạng { key }', () => {
    expect(
      toValidationIssues([
        { message: 'Required', path: ['rooms', 0, { key: 'beds' }] },
        { message: 'Invalid', path: [] },
        { message: 'Root error' },
      ]),
    ).toEqual([
      { path: 'rooms.0.beds', message: 'Required' },
      { path: '', message: 'Invalid' },
      { path: '', message: 'Root error' },
    ]);
  });
});
