import { z } from 'zod';

export const ComponentFrameworkSchema = z.enum([
  'astro',
  'react',
  'vue',
  'svelte',
  'web-component',
]);

export const ApplicationManifestSchema = z.object({
  application: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    version: z.string().min(1),
    title: z.string().min(1),
  }).strict(),
  settings: z.object({
    theme: z.string().min(1),
    language: z.string().min(1),
  }).passthrough(),
  layouts: z.array(z.object({
    id: z.string().min(1),
    header: z.object({
      title: z.string().min(1),
      subtitle: z.string().optional(),
    }).strict(),
    sidebar: z.object({
      enabled: z.boolean(),
      title: z.string().optional(),
    }).strict(),
    footer: z.object({
      text: z.string().optional(),
    }).strict(),
    main: z.object({
      className: z.string().optional(),
    }).strict(),
  }).strict()).min(1),
  navigation: z.array(z.object({
    label: z.string().min(1),
    path: z.string().min(1),
    icon: z.string().optional(),
    order: z.number().int(),
  }).strict()),
  pages: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    path: z.string().min(1),
    layout: z.string().min(1),
    sections: z.array(z.object({
      id: z.string().min(1),
      component: z.string().min(1),
      renderer: ComponentFrameworkSchema,
      renderMode: z.enum(['static', 'server', 'island']),
      hydrate: z.enum(['load', 'idle', 'visible', 'media']).optional(),
      hydrateMedia: z.string().optional(),
      manifestRef: z.string().optional(),
      region: z.enum(['header', 'sidebar', 'main', 'footer']),
      group: z.string().optional(),
      order: z.number().int(),
      config: z.record(z.string(), z.unknown()),
    }).strict()).min(1),
  }).strict()).min(1),
}).strict().superRefine((manifest, ctx) => {
  const layoutIds = new Set(manifest.layouts.map(layout => layout.id));
  if (layoutIds.size !== manifest.layouts.length) {
    ctx.addIssue({ code: 'custom', path: ['layouts'], message: 'Layout ids must be unique' });
  }
  const pagePaths = new Set<string>();
  for (const [pageIndex, page] of manifest.pages.entries()) {
    if (pagePaths.has(page.path)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pages', pageIndex, 'path'],
        message: `Duplicate page path: ${page.path}`,
      });
    }
    pagePaths.add(page.path);
    if (!layoutIds.has(page.layout)) {
      ctx.addIssue({
        code: 'custom',
        path: ['pages', pageIndex, 'layout'],
        message: `Unknown layout: ${page.layout}`,
      });
    }

    const sectionIds = new Set<string>();
    for (const [sectionIndex, section] of page.sections.entries()) {
      if (sectionIds.has(section.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'sections', sectionIndex, 'id'],
          message: `Duplicate section id: ${section.id}`,
        });
      }
      sectionIds.add(section.id);
      if (section.renderMode === 'island' && !section.hydrate) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'sections', sectionIndex, 'hydrate'],
          message: 'Island sections require a hydration strategy',
        });
      }
      if (section.hydrate === 'media' && !section.hydrateMedia) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'sections', sectionIndex, 'hydrateMedia'],
          message: 'Media hydration requires a media query',
        });
      }
      if (section.renderMode !== 'island' && section.hydrate) {
        ctx.addIssue({
          code: 'custom',
          path: ['pages', pageIndex, 'sections', sectionIndex, 'hydrate'],
          message: 'Only island sections can be hydrated',
        });
      }
    }
  }
});

export type ApplicationManifest = z.infer<typeof ApplicationManifestSchema>;
export type ApplicationPage = ApplicationManifest['pages'][number];
export type ApplicationSection = ApplicationPage['sections'][number];
