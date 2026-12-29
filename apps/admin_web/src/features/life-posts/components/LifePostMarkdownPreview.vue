<script setup lang="ts">
import MarkdownIt from "markdown-it";
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    markdown?: string;
    emptyText?: string;
    dense?: boolean;
  }>(),
  {
    markdown: "",
    emptyText: "",
    dense: false
  }
);

const renderer = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true
});

const renderedMarkdown = computed(() => {
  const value = props.markdown.trim();
  return value ? renderer.render(value) : "";
});
</script>

<template>
  <div
    v-if="renderedMarkdown"
    class="markdown-preview"
    :class="{ 'markdown-preview--dense': dense }"
    v-html="renderedMarkdown"
  />
  <div
    v-else-if="emptyText"
    class="markdown-preview markdown-preview--empty text-medium-emphasis"
    :class="{ 'markdown-preview--dense': dense }"
  >
    {{ emptyText }}
  </div>
</template>

<style scoped>
.markdown-preview {
  color: var(--mbc-text);
  font-size: var(--mbc-size-body);
  line-height: 1.65;
}

.markdown-preview--dense {
  font-size: var(--mbc-size-table);
  line-height: 1.55;
}

.markdown-preview--empty {
  color: var(--mbc-text-3);
  font-style: italic;
}

.markdown-preview :deep(h1),
.markdown-preview :deep(h2),
.markdown-preview :deep(h3) {
  font-weight: 600;
  line-height: 1.3;
  margin: 0 0 var(--mbc-space-sm);
}

.markdown-preview :deep(h1),
.markdown-preview :deep(h2) {
  font-size: var(--mbc-size-section);
}

.markdown-preview :deep(h3) {
  font-size: var(--mbc-size-body);
}

.markdown-preview :deep(p),
.markdown-preview :deep(ul),
.markdown-preview :deep(ol),
.markdown-preview :deep(blockquote) {
  margin: 0 0 var(--mbc-space-md);
}

.markdown-preview :deep(ul),
.markdown-preview :deep(ol) {
  padding-left: var(--mbc-space-xl);
}

.markdown-preview :deep(blockquote) {
  border-left: 2px solid var(--mbc-line-strong);
  color: var(--mbc-text-2);
  padding: var(--mbc-space-sm) var(--mbc-space-md);
  background: var(--mbc-surface-subtle);
  border-radius: 0 var(--mbc-radius-sm) var(--mbc-radius-sm) 0;
}

.markdown-preview :deep(a) {
  color: var(--mbc-accent);
  font-weight: 500;
}

.markdown-preview :deep(:last-child) {
  margin-bottom: 0;
}
</style>
