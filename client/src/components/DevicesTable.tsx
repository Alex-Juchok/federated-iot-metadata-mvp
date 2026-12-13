import DynamicWidget from './DynamicWidget';

export default function DevicesTable({ manifestId = 'devices-table-widget' }: { manifestId?: string }) {
  return <DynamicWidget manifestId={manifestId} />;
}
