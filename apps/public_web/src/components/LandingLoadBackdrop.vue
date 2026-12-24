<!--
  A quiet outline of the page behind the first load: a bar where the
  navigation goes and lines where the first screen's text goes. It is hidden
  from assistive technology and carries no content of its own.
-->
<template>
  <div class="landing-load-backdrop" aria-hidden="true">
    <div class="landing-load-frame landing-load-frame--nav">
      <i class="landing-load-line landing-load-line--mark" />
      <i class="landing-load-line landing-load-line--short" />
    </div>
    <div class="landing-load-frame landing-load-frame--visit">
      <i class="landing-load-line" />
      <i class="landing-load-line" />
      <i class="landing-load-line" />
    </div>
  </div>
</template>

<style scoped>
.landing-load-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.landing-load-frame {
  position: absolute;
  right: 0;
  left: 0;
  display: flex;
  align-items: center;
  gap: var(--mbc-space-2xl);
  padding-inline: max(var(--landing-gutter), calc((100% - 1120px) / 2));
}

.landing-load-frame--nav {
  top: 0;
  height: 64px;
}

.landing-load-frame--visit {
  bottom: 0;
  height: 96px;
  border-top: 1px solid var(--mbc-forest-line);
  background: var(--mbc-forest-surface);
}

.landing-load-line {
  display: block;
  width: 160px;
  height: 8px;
  border-radius: var(--mbc-radius-full);
  background: var(--mbc-forest-surface-raised);
}

.landing-load-line--mark {
  width: 32px;
  height: 32px;
}

.landing-load-line--short {
  width: 120px;
}

@media (max-width: 599px) {
  .landing-load-frame--visit .landing-load-line:nth-child(n + 2) {
    display: none;
  }
}
</style>
