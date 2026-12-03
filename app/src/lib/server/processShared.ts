export function processShared<T>(name: string, create: () => T): T {
  const key = Symbol.for(`alkawari.${name}`);
  if (!Reflect.has(globalThis, key)) Reflect.set(globalThis, key, create());
  return Reflect.get(globalThis, key) as T;
}
