import DynamicWidget from './DynamicWidget';

export default function EventsJournal({ manifestId = 'events-widget' }: { manifestId?: string }) {
  return <DynamicWidget manifestId={manifestId} />;
}
