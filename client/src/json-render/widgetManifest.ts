import { z } from 'zod';

const PropertySchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(['string', 'number', 'boolean', 'object', 'array']),
  unit: z.string().optional(),
  path: z.string().optional(),
  itemField: z.string().optional(),
}).strict();

const ActionSchema = z.object({
  id: z.number(),
  name: z.enum([
    'increase_temperature',
    'decrease_temperature',
    'change_mode',
    'refresh_device',
    'enable_device',
    'disable_device',
    'save_device',
    'refresh_sources',
    'refresh_events',
    'cancel_device_edit',
  ]),
  title: z.string().min(1),
}).strict();

const OptionSchema = z.object({
  value: z.union([z.string(), z.number()]),
  label: z.string(),
}).strict();

const RepeatSchema = z.object({
  property: z.string().min(1),
  key: z.string().optional(),
  filters: z.array(z.object({
    property: z.string().min(1),
    statePath: z.string().startsWith('/'),
    operator: z.enum(['contains', 'equals']).default('equals'),
  }).strict()).optional(),
  sort: z.object({
    statePath: z.string().startsWith('/'),
    fields: z.array(z.string().min(1)).min(1),
  }).strict().optional(),
}).strict();

type WidgetNode = {
  component: string;
  variant?: string;
  property?: string;
  value?: string | number | boolean;
  unit?: string;
  title?: string;
  label?: string;
  header?: boolean;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  action?: string;
  params?: Record<string, string | number | boolean | null | { $state: string } | { $item: string }>;
  options?: Array<{ value: string | number; label: string }>;
  optionsProperty?: string;
  optionsValue?: string;
  optionsLabel?: string;
  populate?: {
    fields: Record<string, string>;
    originalPath?: string;
  };
  derive?: {
    property: string;
    valueField: string;
    matchFields: Record<string, string>;
    outputField: string;
    targetPath: string;
    filterOptions?: boolean;
  };
  repeat?: z.infer<typeof RepeatSchema>;
  columns?: Array<{ key: string; title: string; unit?: string }>;
  children?: WidgetNode[];
};

const ComponentSchema = z.enum([
  'Container', 'Row', 'Column', 'Text', 'Value', 'Status', 'Button', 'Chart',
  'Table', 'TableHead', 'TableBody', 'TableRow', 'TableCell',
  'Form', 'Field', 'Input', 'NumberInput', 'Select', 'Checkbox',
  'DeviceCard', 'SourceList', 'DeviceEditorForm', 'EventsJournal', 'ConnectionStatus',
]);

const NodeSchema: z.ZodType<WidgetNode> = z.lazy(() => z.object({
  component: ComponentSchema,
  variant: z.string().optional(),
  property: z.string().optional(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  unit: z.string().optional(),
  title: z.string().optional(),
  label: z.string().optional(),
  header: z.boolean().optional(),
  placeholder: z.string().optional(),
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  action: z.string().optional(),
  params: z.record(z.string(), z.union([
    z.string(), z.number(), z.boolean(), z.null(),
    z.object({ $state: z.string() }).strict(),
    z.object({ $item: z.string() }).strict(),
  ])).optional(),
  options: z.array(OptionSchema).optional(),
  optionsProperty: z.string().optional(),
  optionsValue: z.string().optional(),
  optionsLabel: z.string().optional(),
  populate: z.object({
    fields: z.record(z.string(), z.string().startsWith('/')),
    originalPath: z.string().startsWith('/').optional(),
  }).strict().optional(),
  derive: z.object({
    property: z.string(),
    valueField: z.string(),
    matchFields: z.record(z.string(), z.string().startsWith('/')),
    outputField: z.string(),
    targetPath: z.string().startsWith('/'),
    filterOptions: z.boolean().optional(),
  }).strict().optional(),
  repeat: RepeatSchema.optional(),
  columns: z.array(z.object({
    key: z.string(),
    title: z.string(),
    unit: z.string().optional(),
  }).strict()).optional(),
  children: z.array(NodeSchema).optional(),
}).strict().superRefine((node, ctx) => {
  if (node.component === 'Button' && (!node.action || !node.label)) {
    ctx.addIssue({ code: 'custom', message: 'Button requires action and label' });
  }
  if (node.component === 'Select' && !node.property) {
    ctx.addIssue({ code: 'custom', message: 'Select requires a bound property' });
  }
  if (node.repeat && !['Container', 'Row', 'Column', 'TableBody', 'TableRow'].includes(node.component)) {
    ctx.addIssue({ code: 'custom', message: 'Repeat is only supported on collection containers' });
  }
}));

export const WidgetManifestSchema = z.object({
  entityType: z.object({
    id: z.number(),
    name: z.string(),
    title: z.string(),
  }).strict(),
  properties: z.array(PropertySchema),
  actions: z.array(ActionSchema),
  ui: NodeSchema,
}).strict().superRefine((manifest, ctx) => {
  const propertyNames = new Set(manifest.properties.map(property => property.name));
  const actionNames = new Set<string>(manifest.actions.map(action => action.name));
  if (propertyNames.size !== manifest.properties.length) {
    ctx.addIssue({ code: 'custom', path: ['properties'], message: 'Property names must be unique' });
  }
  if (actionNames.size !== manifest.actions.length) {
    ctx.addIssue({ code: 'custom', path: ['actions'], message: 'Action names must be unique' });
  }
  const validateNode = (node: WidgetNode, path: (string | number)[]) => {
    if (node.property && !propertyNames.has(node.property)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'property'], message: `Unknown property: ${node.property}` });
    }
    if (node.optionsProperty && !propertyNames.has(node.optionsProperty)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'optionsProperty'], message: `Unknown options property: ${node.optionsProperty}` });
    }
    if (node.derive && !propertyNames.has(node.derive.property)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'derive', 'property'], message: `Unknown derive property: ${node.derive.property}` });
    }
    if (node.action && !actionNames.has(node.action)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'action'], message: `Action is not declared: ${node.action}` });
    }
    if (node.repeat && !propertyNames.has(node.repeat.property)) {
      ctx.addIssue({ code: 'custom', path: [...path, 'repeat', 'property'], message: `Unknown repeat property: ${node.repeat.property}` });
    }
    if (node.repeat) {
      const source = manifest.properties.find(property => property.name === node.repeat?.property);
      if (source?.type !== 'array' || !source.path) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'repeat', 'property'],
          message: 'Repeat source must be an array property bound to runtime state',
        });
      }
      for (const [index, filter] of (node.repeat.filters ?? []).entries()) {
        const filterProperty = manifest.properties.find(property => property.name === filter.property);
        if (!filterProperty?.itemField) {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'repeat', 'filters', index, 'property'],
            message: 'Collection filters must reference an itemField property',
          });
        }
      }
    }
    if (node.component === 'Select' && node.property) {
      const binding = manifest.properties.find(property => property.name === node.property);
      if (!binding?.path) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'property'],
          message: 'Select must bind to a runtime state path',
        });
      }
      if (!node.options && !node.optionsProperty) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: 'Select requires manifest-defined options or an optionsProperty',
        });
      }
    }
    for (const [index, child] of (node.children ?? []).entries()) {
      validateNode(child, [...path, 'children', index]);
    }
  };
  validateNode(manifest.ui, ['ui']);
});

export type WidgetManifest = z.infer<typeof WidgetManifestSchema>;
