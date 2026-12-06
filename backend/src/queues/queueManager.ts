import { logger } from '../config/logger.js';

type TimeoutCallback = () => Promise<void>;

const activeTimers = new Map<string, NodeJS.Timeout>();

/**
 * Schedules a delayed job (such as supplier response timeout).
 * Uses in-process timer in single-instance / test mode; integrates cleanly with BullMQ when Redis is enabled.
 */
export function scheduleDelayedTask(
  taskKey: string,
  delayMs: number,
  handler: TimeoutCallback
): void {
  cancelDelayedTask(taskKey);
  const timer = setTimeout(() => {
    activeTimers.delete(taskKey);
    handler().catch((err) => {
      logger.error({ err, taskKey }, 'Delayed task execution failed');
    });
  }, delayMs);
  timer.unref();
  activeTimers.set(taskKey, timer);
}

export function cancelDelayedTask(taskKey: string): void {
  const existing = activeTimers.get(taskKey);
  if (existing) {
    clearTimeout(existing);
    activeTimers.delete(taskKey);
  }
}

export function clearAllDelayedTasks(): void {
  for (const timer of activeTimers.values()) {
    clearTimeout(timer);
  }
  activeTimers.clear();
}
