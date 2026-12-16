// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  site: 'https://dev2.raihaanhumris.my.id',
  integrations: [react()],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
