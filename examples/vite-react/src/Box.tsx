import { FILE_HASH } from "@vp-tw/unplugin-file-hash";

// Read at module scope on purpose: a constant declared below this line would
// throw instead of producing a wrong value. The annotation is deliberate too —
// `pnpm --filter ... typecheck` fails if the package stops shipping the
// declaration that types FILE_HASH as a string.
const seed: string = FILE_HASH;

export const boxClass = `box-${seed}`;

export function Box() {
  return <div className={boxClass}>{boxClass}</div>;
}
