export type FileHashParameter = string | number | boolean | null;

export interface FileHashCallOptions {
  salt?: string;
  length?: number;
}

export type HashPayloadV1 = readonly [
  "@vp-tw/unplugin-file-hash",
  1,
  string,
  string,
  readonly FileHashParameter[],
];

export interface ResolvedFileSettings {
  readonly salt: string;
  readonly length: number;
}
