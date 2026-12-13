import DynamicWidget from './DynamicWidget';

export default function ConnectionStatus({ manifestId = 'connection-status-widget' }: { manifestId?: string }) {
  return <DynamicWidget manifestId={manifestId} />;
}
