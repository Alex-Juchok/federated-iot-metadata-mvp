import { z } from 'zod';

const PropertySchema = z.object({
  id: z.number(),
  name: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(['string', 'number', 'boolean']),
  unit: z.string().optional(),
});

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
  ]),
  title: z.string().min(1),
});

type WidgetNode = {
  component: 'Container' | 'Row' | 'Column' | 'Text' | 'Value' | 'Status' | 'Button' |
    'DeviceCard' | 'Chart' | 'Table' | 'SourceList' | 'DeviceEditorForm' | 'EventsJournal' |
    'ConnectionStatus';
  variant?: string;
  property?: string;
  value?: string | number | boolean;
  unit?: string;
  title?: string;
  label?: string;
  action?: string;
  columns?: Array<{ key: string; title: string; unit?: string }>;
  children?: WidgetNode[];
};

const NodeSchema: z.ZodType<WidgetNode> = z.lazy(() => z.object({
  component: z.enum([
    'Container',
    'Row',
    'Column',
    'Text',
    'Value',
    'Status',
    'Button',
    'DeviceCard',
    'Chart',
    'Table',
    'SourceList',
    'DeviceEditorForm',
    'EventsJournal',
    'ConnectionStatus',
  ]),
  variant: z.string().optional(),
  property: z.string().optional(),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  unit: z.string().optional(),
  title: z.string().optional(),
  label: z.string().optional(),
  action: z.string().optional(),
  columns: z.array(z.object({
    key: z.string(),
    title: z.string(),
    unit: z.string().optional(),
  })).optional(),
  children: z.array(NodeSchema).optional(),
}).superRefine((node, ctx) => {
  if (node.component === 'Button' && (!node.action || !node.label)) {
    ctx.addIssue({ code: 'custom', message: 'Button requires action and label' });
  }
  if (['Text', 'Value', 'Status', 'Chart'].includes(node.component) &&
      node.property === undefined && node.value === undefined) {
    if (node.component !== 'Chart') {
      ctx.addIssue({ code: 'custom', message: `${node.component} requires property or value` });
    }
  }
}));

export const WidgetManifestSchema = z.object({
  entityType: z.object({
    id: z.number(),
    name: z.string(),
    title: z.string(),
  }),
  properties: z.array(PropertySchema),
  actions: z.array(ActionSchema),
  ui: NodeSchema,
}).strict();

export type WidgetManifest = z.infer<typeof WidgetManifestSchema>;
