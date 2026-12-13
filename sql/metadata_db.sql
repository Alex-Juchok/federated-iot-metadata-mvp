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

CREATE TABLE IF NOT EXISTS ui_manifests (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(128) NOT NULL,
  manifest JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  active_version VARCHAR(32) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_manifests (
  application_id VARCHAR(64) NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  version VARCHAR(32) NOT NULL,
  manifest JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (application_id, version)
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

INSERT INTO ui_manifests (id, title, manifest)
VALUES (
  'temperature-card',
  'Temperature device card',
  '{
    "entityType": {"id": 3, "name": "ac_control", "title": "Air conditioner"},
    "properties": [
      {"id": 101, "name": "name", "title": "Name", "type": "string"},
      {"id": 102, "name": "temperature", "title": "Temperature", "type": "number", "unit": "°C"},
      {"id": 103, "name": "status", "title": "Network state", "type": "string"},
      {"id": 104, "name": "type", "title": "Device type", "type": "string"}
    ],
    "actions": [
      {"id": 109, "name": "increase_temperature", "title": "Increase"},
      {"id": 110, "name": "decrease_temperature", "title": "Decrease"}
    ],
    "ui": {
      "component": "Container",
      "variant": "card",
      "children": [
        {"component": "Row", "variant": "space-between", "children": [
          {"component": "Text", "property": "name", "variant": "title"},
          {"component": "Status", "property": "status"}
        ]},
        {"component": "Row", "variant": "space-between", "children": [
          {"component": "Text", "value": "Temperature"},
          {"component": "Value", "property": "temperature", "unit": "°C"}
        ]},
        {"component": "Chart", "property": "temperature", "title": "Temperature history", "unit": "°C"},
        {"component": "Row", "children": [
          {"component": "Button", "action": "decrease_temperature", "label": "−1 °C"},
          {"component": "Button", "action": "increase_temperature", "label": "+1 °C"}
        ]}
      ]
    }
  }'::jsonb
)
ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, manifest=EXCLUDED.manifest, updated_at=NOW();

INSERT INTO applications (id, name, active_version)
VALUES ('iot-metadata', 'Federated IoT Metadata', '1.0.0')
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, active_version=EXCLUDED.active_version, updated_at=NOW();

INSERT INTO application_manifests (application_id, version, manifest)
VALUES (
  'iot-metadata',
  '1.0.0',
  '{
    "application": {
      "id": "iot-metadata",
      "name": "Federated IoT Metadata",
      "version": "1.0.0",
      "title": "Federated IoT Metadata"
    },
    "settings": {
      "theme": "light",
      "language": "en"
    },
    "layouts": [
      {
        "id": "default",
        "header": {
          "title": "Federated IoT Metadata",
          "subtitle": "Trino | Debezium | Kafka Streams"
        },
        "sidebar": {
          "enabled": false
        },
        "footer": {},
        "main": {
          "className": "application-main"
        }
      }
    ],
    "navigation": [
      {"label": "Sources", "path": "#sources", "order": 1},
      {"label": "Devices", "path": "#devices", "order": 2},
      {"label": "Events", "path": "#events", "order": 3}
    ],
    "pages": [
      {
        "id": "dashboard",
        "title": "Dashboard",
        "path": "/",
        "layout": "default",
        "sections": [
          {
            "id": "connection-status",
            "component": "ConnectionStatus",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "load",
            "manifestRef": "connection-status-widget",
            "region": "header",
            "order": 1,
            "config": {}
          },
          {
            "id": "sources",
            "component": "SourcesPanel",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "visible",
            "manifestRef": "sources-widget",
            "region": "main",
            "group": "top",
            "order": 10,
            "config": {}
          },
          {
            "id": "device-editor",
            "component": "DeviceEditor",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "idle",
            "manifestRef": "device-editor-widget",
            "region": "main",
            "group": "top",
            "order": 20,
            "config": {}
          },
          {
            "id": "temperature-card",
            "component": "DynamicDeviceCard",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "load",
            "manifestRef": "temperature-card",
            "region": "main",
            "order": 30,
            "config": {}
          },
          {
            "id": "devices",
            "component": "DevicesTable",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "visible",
            "manifestRef": "devices-table-widget",
            "region": "main",
            "order": 40,
            "config": {}
          },
          {
            "id": "events",
            "component": "EventsJournal",
            "renderer": "react",
            "renderMode": "island",
            "hydrate": "idle",
            "manifestRef": "events-widget",
            "region": "main",
            "order": 50,
            "config": {}
          }
        ]
      }
    ]
  }'::jsonb
)
ON CONFLICT (application_id, version) DO UPDATE SET manifest=EXCLUDED.manifest;

INSERT INTO ui_manifests (id, title, manifest)
VALUES
(
  'sources-widget',
  'Sources',
  '{
    "entityType":{"id":1,"name":"metadata_source","title":"Source"},
    "properties":[
      {"id":1,"name":"sources","title":"Sources","type":"string"}
    ],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Sources","variant":"title"},
        {"component":"SourceList"}
      ]
    }
  }'::jsonb
),
(
  'devices-table-widget',
  'Devices',
  '{
    "entityType":{"id":2,"name":"device","title":"Device"},
    "properties":[
      {"id":2,"name":"devices","title":"Devices","type":"string"}
    ],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Devices","variant":"title"},
        {"component":"Table","columns":[
          {"key":"name","title":"Name"},
          {"key":"type","title":"Type"},
          {"key":"building","title":"Building"},
          {"key":"room","title":"Room"},
          {"key":"temperature","title":"Temperature","unit":"°C"},
          {"key":"status","title":"Status"}
        ]}
      ]
    }
  }'::jsonb
),
(
  'device-editor-widget',
  'Device editor',
  '{
    "entityType":{"id":2,"name":"device","title":"Device"},
    "properties":[
      {"id":2,"name":"devices","title":"Devices","type":"string"}
    ],
    "actions":[
      {"id":112,"name":"save_device","title":"Save"}
    ],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Device editor","variant":"title"},
        {"component":"DeviceEditorForm"}
      ]
    }
  }'::jsonb
),
(
  'events-widget',
  'Events journal',
  '{
    "entityType":{"id":4,"name":"metadata_event","title":"Event"},
    "properties":[
      {"id":4,"name":"events","title":"Events","type":"string"}
    ],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Events journal","variant":"title"},
        {"component":"EventsJournal"}
      ]
    }
  }'::jsonb
),
(
  'connection-status-widget',
  'Connection status',
  '{
    "entityType":{"id":5,"name":"connection_status","title":"Connection status"},
    "properties":[],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"ConnectionStatus"}
      ]
    }
  }'::jsonb
)
ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, manifest=EXCLUDED.manifest, updated_at=NOW();
