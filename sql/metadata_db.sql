CREATE TABLE IF NOT EXISTS metadata_sources (
  id VARCHAR(64) PRIMARY KEY,
  source_name VARCHAR(128) NOT NULL,
  source_type VARCHAR(64) NOT NULL,
  connection_settings JSONB NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'registered',
  entity_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS entity_mappings (
  id VARCHAR(64) PRIMARY KEY,
  source_id VARCHAR(64) NOT NULL REFERENCES metadata_sources(id),
  entity_name VARCHAR(128) NOT NULL,
  mapping_rules JSONB NOT NULL,
  json_schema JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schema_versions (
  id SERIAL PRIMARY KEY,
  source_id VARCHAR(64) NOT NULL REFERENCES metadata_sources(id),
  version VARCHAR(32) NOT NULL,
  description JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO metadata_sources (id, source_name, source_type, connection_settings, status, entity_count)
VALUES
 ('devices_db','Devices','PostgreSQL','{"catalog":"devices","schema":"public","table":"devices"}','online',1),
 ('locations_db','Locations','PostgreSQL','{"catalog":"locations","schema":"public","table":"locations"}','online',1)
ON CONFLICT (id) DO UPDATE SET status='online';

INSERT INTO entity_mappings (id, source_id, entity_name, mapping_rules, json_schema)
VALUES
 ('devices-device','devices_db','Device',
  '{"id":"id","name":"device_name","type":"device_type","locationId":"location_id","temperature":"temperature","status":"status","updatedAt":"updated_at"}',
  '{"type":"object","required":["id","name","type","locationId","temperature","status"],"properties":{"id":{"type":"string"},"name":{"type":"string"},"type":{"type":"string"},"locationId":{"type":"integer"},"temperature":{"type":"number"},"status":{"type":"string"}}}'
  ),
 ('locations-location','locations_db','Location',
  '{"id":"location_id","name":"room_name","buildingId":"building_id"}',
  '{"type":"object","required":["id","name"]}'
 )
ON CONFLICT (id) DO NOTHING;
