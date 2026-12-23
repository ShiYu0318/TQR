/** Passes on at most one value every `ms`, the latest one; a value equal to the last one passed on is dropped. */
export function throttleLatest<T>(ms: number, pass: (value: T) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined, latest: T, last: T | undefined;
  return {
    push(value: T) {
      latest = value;
      timer ??= setTimeout(() => {
        timer = undefined;
        if (latest === last) return;
        last = latest;
        pass(latest);
      }, ms);
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
