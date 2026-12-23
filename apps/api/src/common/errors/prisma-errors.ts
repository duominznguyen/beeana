/** Lỗi Prisma khi vi phạm ràng buộc unique (kể cả partial unique index) */
export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === 'P2002';
}
