export class SerializedTransactionQueue {
  private queue: Promise<void> = Promise.resolve();

  async run<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export function cloneMapRecords<V extends Record<string, unknown>>(
  source: Map<string, V>
): Map<string, V> {
  return new Map([...source.entries()].map(([key, value]) => [key, { ...value }]));
}
