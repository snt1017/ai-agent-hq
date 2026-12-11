import {
  defaultAppearance,
  Fault,
  maxDesks,
  required,
  type Appearance,
} from "@ai-hq/core";
import { db } from "./database";

export async function appearance(): Promise<Appearance> {
  const row = await db.workspaceAppearance.findUnique({ where: { id: 1 } });
  return {
    ...defaultAppearance,
    ...(row?.settings as Partial<Appearance> | null),
  };
}
function color(value: unknown) {
  if (typeof value !== "string" || !/^#[a-f0-9]{6}$/i.test(value))
    throw new Fault("invalid_appearance");
  return value.toLowerCase();
}
function logo(value: unknown) {
  if (value === "") return "";
  if (
    typeof value !== "string" ||
    value.length > 50000 ||
    !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)
  )
    throw new Fault("invalid_logo");
  const image = Buffer.from(value.slice(22), "base64");
  if (
    image.length < 33 ||
    image.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    image.toString("ascii", 12, 16) !== "IHDR" ||
    [16, 20].some(
      (offset) =>
        image.readUInt32BE(offset) < 1 || image.readUInt32BE(offset) > 128,
    )
  )
    throw new Fault("invalid_logo");
  return value;
}
export async function saveAppearance(value: unknown) {
  if (!value || typeof value !== "object")
    throw new Fault("invalid_appearance");
  const fields = value as Record<string, unknown>;
  const desks = fields.desks;
  if (
    typeof desks !== "number" ||
    !Number.isInteger(desks) ||
    desks < 1 ||
    desks > maxDesks
  )
    throw new Fault("invalid_desk_count");
  const settings = {
    brand: required(fields.brand, "invalid_appearance", 60),
    subtitle: required(fields.subtitle, "invalid_appearance", 64),
    officeTitle: required(fields.officeTitle, "invalid_appearance", 60),
    sign: required(fields.sign, "invalid_appearance", 28),
    accent: color(fields.accent),
    wall: color(fields.wall),
    background: color(fields.background),
    logo: logo(fields.logo),
    desks,
  };
  await db.workspaceAppearance.upsert({
    where: { id: 1 },
    create: { id: 1, settings },
    update: { settings },
  });
  return settings;
}
