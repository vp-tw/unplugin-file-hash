import type { FileHashParameter, ResolvedFileSettings } from "../core/types.js";

export type FileHashFilterPattern =
  string | RegExp | readonly (string | RegExp)[];

export interface FileHashRule {
  include: FileHashFilterPattern;
  exclude?: FileHashFilterPattern;
  salt?: string;
  length?: number;
}

export interface FileHashConfig {
  root?: string;
  salt?: string;
  length?: number;
  rules?: readonly FileHashRule[];
}

export interface FileHashPluginOptions extends FileHashConfig {
  cwd?: string;
  configFile?: string | false;
}

export interface PreparedRule {
  readonly include: FileHashFilterPattern;
  readonly exclude: FileHashFilterPattern | undefined;
  readonly salt: string | undefined;
  readonly length: number | undefined;
  readonly filter: (id: string) => boolean;
}

export interface NormalizedConfig {
  readonly cwd: string;
  readonly root: string;
  readonly salt: string;
  readonly length: number;
  readonly rules: readonly PreparedRule[];
  readonly resolveFileSettings: (id: string) => ResolvedFileSettings;
}

export type StaticFileHashParameter = FileHashParameter;
