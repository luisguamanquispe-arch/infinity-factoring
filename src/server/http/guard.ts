import { AppError } from "@/server/http/errors";

export async function orDenied<T>(
  work: () => Promise<T>,
  statuses: number[] = [403],
): Promise<{ denied: true } | { denied: false; value: T }> {
  try {
    return { denied: false, value: await work() };
  } catch (error) {
    if (error instanceof AppError && statuses.includes(error.status)) return { denied: true };
    throw error;
  }
}
