/**
 * Cho các tác vụ chạy lần lượt, cách nhau ít nhất `intervalMs` (vd Nominatim công khai: 1 request/giây
 * cho cả ứng dụng). Tác vụ chờ quá `maxWaitMs` thì bị từ chối luôn thay vì xếp hàng mãi.
 */
export class RateGate {
  private nextSlot = 0;

  constructor(
    private readonly intervalMs: number,
    private readonly maxWaitMs: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    const now = this.now();
    const slot = Math.max(now, this.nextSlot);
    const wait = slot - now;
    if (wait > this.maxWaitMs) {
      throw new RateGateBusyError();
    }
    this.nextSlot = slot + this.intervalMs;
    if (wait > 0) {
      await this.sleep(wait);
    }
    return task();
  }
}

export class RateGateBusyError extends Error {
  constructor() {
    super('Too many requests queued');
  }
}
