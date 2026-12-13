import DynamicWidget from './DynamicWidget';

export default function DeviceEditor({ manifestId = 'device-editor-widget' }: { manifestId?: string }) {
  return <DynamicWidget manifestId={manifestId} />;
}
