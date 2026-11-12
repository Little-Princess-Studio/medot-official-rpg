<script setup lang="ts">
import RuntimeCreationOptions from '@core/components/shared/RuntimeCreationOptions.vue';
defineEmits<{ change: [options: Readonly<Record<string, unknown>>, ready: boolean] }>();
const names = ['godot', 'Godot'];
const searchDirectories = ['C:/Godot', 'D:/Godot', 'E:/Godot', 'F:/Godot'];
</script>

<template>
  <RuntimeCreationOptions
    label="Godot"
    :names="names"
    :search-directories="searchDirectories"
    required-version-prefix="4."
    @change="(options, ready) => $emit('change', options, ready)"
  />
</template>
