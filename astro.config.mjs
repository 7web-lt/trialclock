// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Set SITE_URL to the production domain (e.g. https://trialclock.com) in the hosting build settings.
const site = process.env.SITE_URL ?? 'https://trialclock.pages.dev';

export default defineConfig({
  site,
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.endsWith('/404/') })],
});
