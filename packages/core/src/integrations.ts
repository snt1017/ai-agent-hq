import type { Config, Field } from "./index";
import { Fault } from "./index";

interface IntegrationBase {
  id: string;
  fields: Field[];
  validate(config: Config): void;
}
export interface ReportSource extends IntegrationBase {
  capability: "report";
  read(config: Config, signal: AbortSignal): Promise<unknown[]>;
}
export type Ticket = {
  id: string;
  key: string;
  created: number;
  summary: string;
  description: string;
};
export interface ServiceDesk extends IntegrationBase {
  capability: "triage";
  page(
    config: Config,
    offset: number,
    signal: AbortSignal,
  ): Promise<{ tickets: Ticket[]; next: number }>;
  reply(config: Config, ticket: Ticket, signal: AbortSignal): Promise<void>;
}
export interface NotificationChannel extends IntegrationBase {
  capability: "notify";
  notify(config: Config, ticket: Ticket, signal: AbortSignal): Promise<void>;
}
export type PythonResult = { stdout: string; stderr: string; exitCode: number };
export interface PythonExecutor extends IntegrationBase {
  capability: "python";
  execute(source: string, signal: AbortSignal): Promise<PythonResult>;
}
export type IntegrationAdapter =
  | PythonExecutor
  | ReportSource
  | ServiceDesk
  | NotificationChannel;
export function columnNames(value: string) {
  const fields = value.split(",").map((f) => f.trim());
  if (fields.length > 20 || fields.some((f) => !validIdentifier(f)))
    throw new Fault("invalid_configuration");
  return fields;
}
export function validIdentifier(value: string) {
  return /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(value);
}
