// A queue that gives the least first, and of those that weigh the same the one that came first. So a way found with it never depends on how the queue is kept.
interface Waiting<T> { weight: number; turn: number; what: T }
const before = (a: Waiting<unknown>, b: Waiting<unknown>) => a.weight < b.weight || a.weight === b.weight && a.turn < b.turn;

export function queue<T>() {
  const heap: Waiting<T>[] = []; let turn = 0;
  return {
    add(weight: number, what: T) { const one = { weight, turn: turn++, what }; let i = heap.length; while (i) { const up = i - 1 >> 1; if (!before(one, heap[up])) break; heap[i] = heap[up]; i = up; } heap[i] = one; },
    /** Takes out the next one, if there is any. */
    next(): { weight: number; what: T } | undefined {
      const first = heap[0], last = heap.pop(); if (!heap.length) return first;
      let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && before(heap[j + 1], heap[j])) j++; if (!before(heap[j], last)) break; heap[i] = heap[j]; i = j; }
      heap[i] = last; return first;
    },
  };
}
