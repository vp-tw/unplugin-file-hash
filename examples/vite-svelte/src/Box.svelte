<script lang="ts">
  import { FILE_HASH } from "@vp-tw/unplugin-file-hash";

  // Read at module scope on purpose: a constant declared below this line would
  // throw instead of producing a wrong value.
  const seed = FILE_HASH;
  const boxClass = `box-${seed}`;
</script>

<div class={boxClass}>{boxClass}</div>

<style>
  div {
    color: rebeccapurple;
  }
</style>
