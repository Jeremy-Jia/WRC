export function assetURL(name) {
  return globalThis.WILDLINE_ASSETS?.[name] ?? `assets/${name}`;
}
