import type { FileHashConfig, FileHashRule } from "./types.js";

type WithoutExtraKeys<Value, Shape> = Value &
  Record<Exclude<keyof Value, keyof Shape>, never>;

type StrictRule<Rule extends FileHashRule> = WithoutExtraKeys<
  Rule,
  FileHashRule
>;

type StrictRules<Rules extends readonly FileHashRule[]> = {
  [Index in keyof Rules]: Rules[Index] extends FileHashRule
    ? StrictRule<Rules[Index]>
    : Rules[Index];
};

type StrictConfig<Config extends FileHashConfig> = WithoutExtraKeys<
  Config,
  FileHashConfig
> &
  (Config extends { rules: infer Rules extends readonly FileHashRule[] }
    ? { rules: StrictRules<Rules> }
    : unknown);

export function defineConfig<const Config extends FileHashConfig>(
  config: StrictConfig<Config>,
): Config {
  return config;
}
