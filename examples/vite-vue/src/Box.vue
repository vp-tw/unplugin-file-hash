<script setup lang="ts">
import { FILE_HASH } from "@vp-tw/unplugin-file-hash";

// Read at module scope on purpose: a constant declared below this line would
// throw instead of producing a wrong value.
const seed = FILE_HASH;
const boxClass = `box-${seed}`;
</script>

<template>
  <div :class="boxClass">{{ boxClass }}</div>
</template>

<style scoped>
div {
  color: rebeccapurple;
}
</style>
