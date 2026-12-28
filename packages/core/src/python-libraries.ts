import { Fault } from "./index";

export function pythonLibraryRequest(source: string) {
  const lines = source.split(/\r?\n/);
  const declarations = lines.filter((line) => /^#\s*hq-requires:/i.test(line));
  if (!declarations.length) return;
  const pins = declarations.flatMap((line) =>
    line
      .slice(line.indexOf(":") + 1)
      .trim()
      .toLowerCase()
      .split(/[,\s]+/),
  );
  if (
    pins.length > 4 ||
    pins.some(
      (pin) =>
        !/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?==[0-9][a-z0-9.]{0,31}$/.test(
          pin,
        ),
    ) ||
    new Set(pins.map((pin) => pin.split("==")[0])).size !== pins.length
  )
    throw new Fault("invalid_python_requirements");
  return {
    pins,
    director: lines.some((line) =>
      /^#\s*hq-review:\s*director\s*$/i.test(line),
    ),
  };
}
