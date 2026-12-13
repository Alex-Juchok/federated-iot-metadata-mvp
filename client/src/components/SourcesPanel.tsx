import DynamicWidget from './DynamicWidget';

export default function SourcesPanel({ manifestId = 'sources-widget' }: { manifestId?: string }) {
  return <DynamicWidget manifestId={manifestId} />;
}
