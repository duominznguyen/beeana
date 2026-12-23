/** Trục dọc của biểu đồ cột: mốc trên cùng làm tròn đẹp và các vạch chia đều từ 0 */
export interface ChartScale {
  max: number;
  ticks: number[];
}

const NICE_STEPS = [1, 2, 2.5, 5, 10];

/**
 * Chia trục 0..`value` thành khoảng `count` vạch có giá trị tròn (1, 2, 2,5, 5 × 10ⁿ), vd 3,4 triệu
 * với 4 vạch → 0, 1, 2, 3, 4 triệu. Không có dữ liệu (0) thì vẫn có một trục để vẽ.
 */
export function chartScale(value: number, count = 4): ChartScale {
  if (!(value > 0)) {
    return { max: 1, ticks: [0, 1] };
  }
  const rough = value / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = (NICE_STEPS.find((candidate) => candidate * magnitude >= rough) ?? 10) * magnitude;
  const steps = Math.ceil(value / step);
  return { max: steps * step, ticks: Array.from({ length: steps + 1 }, (_, index) => index * step) };
}
