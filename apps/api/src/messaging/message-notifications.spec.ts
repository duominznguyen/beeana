import { decideMessageNotification, messagePreview } from './message-notifications.js';

describe('decideMessageNotification', () => {
  it('starts a new notification (with a deferred email) when the recipient had read everything', () => {
    expect(decideMessageNotification({ wasUnread: false, existing: null })).toEqual({ kind: 'start' });
    // Thông báo cũ còn sót (chưa đọc) cũng được thay bằng chuỗi mới
    expect(decideMessageNotification({ wasUnread: false, existing: { id: 'n1', count: 3 } })).toEqual({
      kind: 'start',
    });
  });

  it('adds to the unread notification without another email', () => {
    expect(decideMessageNotification({ wasUnread: true, existing: { id: 'n1', count: 2 } })).toEqual({
      kind: 'update',
      notificationId: 'n1',
      count: 3,
    });
  });

  it('creates a silent notification when unread messages have none', () => {
    expect(decideMessageNotification({ wasUnread: true, existing: null })).toEqual({ kind: 'silent' });
  });
});

describe('messagePreview', () => {
  it('collapses whitespace into one line', () => {
    expect(messagePreview('  Chào anh,\n\nnhà còn   trống không?  ')).toBe('Chào anh, nhà còn trống không?');
  });

  it('cuts long messages without splitting a character', () => {
    const body = 'Xin chào '.repeat(30);
    const preview = messagePreview(body, 20);
    expect([...new Intl.Segmenter('vi', { granularity: 'grapheme' }).segment(preview)]).toHaveLength(20);
    expect(preview.endsWith('…')).toBe(true);
    // Chữ có dấu tổ hợp (e + dấu) đếm là một ký tự
    const combined = 'ế'.repeat(10);
    expect(messagePreview(combined, 5)).toBe(`${'ế'.repeat(4)}…`);
  });

  it('keeps short messages as they are', () => {
    expect(messagePreview('Cảm ơn!', 20)).toBe('Cảm ơn!');
  });
});
