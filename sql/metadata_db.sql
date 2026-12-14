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
      {"id":1,"name":"sources","title":"Sources","type":"array","path":"/sources"},
      {"id":2,"name":"sourceCount","title":"Source count","type":"number","path":"/counts/sources"},
      {"id":3,"name":"sourceName","title":"Source name","type":"string","itemField":"name"},
      {"id":4,"name":"sourceType","title":"Source type","type":"string","itemField":"type"},
      {"id":5,"name":"sourceStatus","title":"Source status","type":"string","itemField":"status"},
      {"id":6,"name":"sourceEntityCount","title":"Entity count","type":"number","itemField":"entity_count"},
      {"id":7,"name":"connectionSettings","title":"Connection details","type":"object","itemField":"connectionSettings"}
    ],
    "actions":[{"id":201,"name":"refresh_sources","title":"Refresh sources"}],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Sources","variant":"title"},
        {"component":"Row","variant":"space-between","children":[
          {"component":"Text","value":"Registered sources"},
          {"component":"Value","property":"sourceCount"}
        ]},
        {"component":"Button","label":"Refresh status","action":"refresh_sources","params":{}},
        {"component":"Column","repeat":{"property":"sources","key":"id"},"children":[
          {"component":"Container","variant":"card","children":[
            {"component":"Row","variant":"space-between","children":[
              {"component":"Text","property":"sourceName","variant":"title"},
              {"component":"Status","property":"sourceStatus"}
            ]},
            {"component":"Row","children":[
              {"component":"Text","value":"Type:"},
              {"component":"Text","property":"sourceType"}
            ]},
            {"component":"Row","children":[
              {"component":"Text","value":"Entities:"},
              {"component":"Value","property":"sourceEntityCount"}
            ]},
            {"component":"Text","value":"Connection settings"},
            {"component":"Text","property":"connectionSettings","variant":"body"}
          ]}
        ]}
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
      {"id":20,"name":"devices","title":"Devices","type":"array","path":"/devices"},
      {"id":21,"name":"deviceCount","title":"Device count","type":"number","path":"/counts/devices"},
      {"id":22,"name":"deviceName","title":"Device name","type":"string","itemField":"name"},
      {"id":23,"name":"deviceType","title":"Device type","type":"string","itemField":"type"},
      {"id":24,"name":"building","title":"Building","type":"string","itemField":"building"},
      {"id":25,"name":"room","title":"Room","type":"string","itemField":"room"},
      {"id":26,"name":"temperature","title":"Temperature","type":"number","unit":"°C","itemField":"temperature"},
      {"id":27,"name":"deviceStatus","title":"Device status","type":"string","itemField":"status"},
      {"id":28,"name":"deviceSearch","title":"Search devices","type":"string","path":"/filters/deviceSearch"},
      {"id":29,"name":"typeFilter","title":"Filter by type","type":"string","path":"/filters/deviceType"},
      {"id":30,"name":"statusFilter","title":"Filter by status","type":"string","path":"/filters/deviceStatus"},
      {"id":31,"name":"sortOrder","title":"Sort order","type":"string","path":"/filters/deviceSort"},
      {"id":32,"name":"deviceTypes","title":"Device type options","type":"array","path":"/lookups/deviceTypes"},
      {"id":33,"name":"deviceStatuses","title":"Device status options","type":"array","path":"/lookups/statusFilters"}
    ],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Devices","variant":"title"},
        {"component":"Row","variant":"space-between","children":[
          {"component":"Text","value":"Device count"},
          {"component":"Value","property":"deviceCount"}
        ]},
        {"component":"Row","children":[
          {"component":"Field","label":"Search","children":[
            {"component":"Input","property":"deviceSearch","placeholder":"Search device names"}
          ]}
        ]},
        {"component":"Row","children":[
          {"component":"Field","label":"Type","children":[
            {"component":"Select","property":"typeFilter","optionsProperty":"deviceTypes"}
          ]},
          {"component":"Field","label":"Status","children":[
            {"component":"Select","property":"statusFilter","optionsProperty":"deviceStatuses"}
          ]},
          {"component":"Field","label":"Sort","children":[
            {"component":"Select","property":"sortOrder","options":[
            {"value":"none","label":"Default order"},
            {"value":"name:asc","label":"Name A–Z"},
            {"value":"name:desc","label":"Name Z–A"},
            {"value":"type:asc","label":"Type A–Z"},
            {"value":"type:desc","label":"Type Z–A"},
            {"value":"building:asc","label":"Building A–Z"},
            {"value":"building:desc","label":"Building Z–A"},
            {"value":"room:asc","label":"Room A–Z"},
            {"value":"room:desc","label":"Room Z–A"},
            {"value":"temperature:asc","label":"Temperature low–high"},
            {"value":"temperature:desc","label":"Temperature high–low"},
            {"value":"status:asc","label":"Status A–Z"},
            {"value":"status:desc","label":"Status Z–A"}
          ]}
          ]}
        ]},
        {"component":"Table","variant":"devices-table","children":[
          {"component":"TableHead","children":[
            {"component":"TableRow","children":[
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Name"}]},
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Type"}]},
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Building"}]},
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Room"}]},
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Temperature"}]},
              {"component":"TableCell","header":true,"children":[{"component":"Text","value":"Status"}]}
            ]}
          ]},
          {"component":"TableBody","repeat":{
            "property":"devices","key":"id",
            "filters":[
              {"property":"deviceName","statePath":"/filters/deviceSearch","operator":"contains"},
              {"property":"deviceType","statePath":"/filters/deviceType","operator":"equals"},
              {"property":"deviceStatus","statePath":"/filters/deviceStatus","operator":"equals"}
            ],
            "sort":{"statePath":"/filters/deviceSort","fields":["name","type","building","room","temperature","status"]}
          },"children":[
            {"component":"TableRow","children":[
              {"component":"TableCell","children":[{"component":"Text","property":"deviceName"}]},
              {"component":"TableCell","children":[{"component":"Text","property":"deviceType"}]},
              {"component":"TableCell","children":[{"component":"Text","property":"building"}]},
              {"component":"TableCell","children":[{"component":"Text","property":"room"}]},
              {"component":"TableCell","children":[{"component":"Value","property":"temperature","unit":"°C"}]},
              {"component":"TableCell","children":[{"component":"Status","property":"deviceStatus"}]}
            ]}
          ]}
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
      {"id":40,"name":"devices","title":"Devices","type":"array","path":"/devices"},
      {"id":41,"name":"deviceOptions","title":"Device options","type":"array","path":"/devices"},
      {"id":42,"name":"deviceTypes","title":"Device types","type":"array","path":"/lookups/editorDeviceTypes"},
      {"id":43,"name":"buildings","title":"Buildings","type":"array","path":"/lookups/buildings"},
      {"id":44,"name":"rooms","title":"Rooms","type":"array","path":"/lookups/rooms"},
      {"id":45,"name":"statuses","title":"Statuses","type":"array","path":"/lookups/deviceStatuses"},
      {"id":46,"name":"selectedDevice","title":"Selected device","type":"string","path":"/editor/deviceId"},
      {"id":47,"name":"deviceName","title":"Device name","type":"string","path":"/editor/name"},
      {"id":48,"name":"deviceType","title":"Device type","type":"string","path":"/editor/type"},
      {"id":49,"name":"building","title":"Building","type":"string","path":"/editor/building"},
      {"id":50,"name":"room","title":"Room","type":"string","path":"/editor/room"},
      {"id":51,"name":"temperature","title":"Temperature","type":"number","unit":"°C","path":"/editor/temperature"},
      {"id":52,"name":"deviceStatus","title":"Status","type":"string","path":"/editor/status"},
      {"id":53,"name":"locationId","title":"Location id","type":"number","path":"/editor/locationId"},
      {"id":54,"name":"editorMessage","title":"Validation or save result","type":"string","path":"/editor/message"}
    ],
    "actions":[
      {"id":112,"name":"save_device","title":"Save device"},
      {"id":113,"name":"cancel_device_edit","title":"Cancel"}
    ],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Device editor","variant":"title"},
        {"component":"Form","variant":"iot-form","property":"editorMessage","children":[
          {"component":"Field","label":"Select a device","children":[
            {"component":"Select","property":"selectedDevice","optionsProperty":"deviceOptions","optionsValue":"id","optionsLabel":"name","placeholder":"Choose a device","required":true,
             "populate":{"fields":{
               "deviceId":"/editor/deviceId","name":"/editor/name","type":"/editor/type",
               "building":"/editor/building","room":"/editor/room","locationId":"/editor/locationId",
               "temperature":"/editor/temperature","status":"/editor/status"
             },"originalPath":"/editor/original"}}
          ]},
          {"component":"Field","label":"Основная информация","variant":"group","children":[
            {"component":"Field","label":"Название","children":[
              {"component":"Input","property":"deviceName","placeholder":"Device name","required":true}
            ]},
            {"component":"Field","label":"Тип устройства","children":[
              {"component":"Select","property":"deviceType","optionsProperty":"deviceTypes","placeholder":"Choose a type","required":true}
            ]},
            {"component":"Field","label":"Здание","children":[
              {"component":"Select","property":"building","optionsProperty":"buildings","placeholder":"Choose a building","required":true,
               "derive":{"property":"devices","valueField":"building","matchFields":{"room":"/editor/room"},"outputField":"locationId","targetPath":"/editor/locationId"}}
            ]},
            {"component":"Field","label":"Помещение","children":[
              {"component":"Select","property":"room","optionsProperty":"rooms","placeholder":"Choose a room","required":true,
               "derive":{"property":"devices","valueField":"room","matchFields":{"building":"/editor/building"},"outputField":"locationId","targetPath":"/editor/locationId","filterOptions":true}}
            ]}
          ]},
          {"component":"Field","label":"Параметры устройства","variant":"group","children":[
            {"component":"Field","label":"Температура (°C)","children":[
              {"component":"NumberInput","property":"temperature","placeholder":"Temperature","min":-100,"max":100,"step":0.1,"required":true}
            ]},
            {"component":"Field","label":"Статус","children":[
              {"component":"Select","property":"deviceStatus","optionsProperty":"statuses","placeholder":"Choose a status","required":true}
            ]}
          ]},
          {"component":"Row","children":[
            {"component":"Button","label":"Сохранить","variant":"submit","action":"save_device","params":{
              "deviceId":{"$state":"/editor/deviceId"},
              "name":{"$state":"/editor/name"},
              "type":{"$state":"/editor/type"},
              "locationId":{"$state":"/editor/locationId"},
              "temperature":{"$state":"/editor/temperature"},
              "status":{"$state":"/editor/status"}
            }},
            {"component":"Button","label":"Отмена","action":"cancel_device_edit","params":{}}
          ]},
          {"component":"Text","property":"editorMessage","variant":"body"}
        ]}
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
      {"id":60,"name":"events","title":"Events","type":"array","path":"/events"},
      {"id":61,"name":"eventCount","title":"Event count","type":"number","path":"/counts/events"},
      {"id":62,"name":"eventDeviceId","title":"Device id","type":"string","itemField":"entityId"},
      {"id":63,"name":"eventDeviceName","title":"Device name","type":"string","itemField":"deviceName"},
      {"id":64,"name":"eventTime","title":"Event time","type":"string","itemField":"timestamp"},
      {"id":65,"name":"eventType","title":"Event type","type":"string","itemField":"eventType"},
      {"id":66,"name":"eventSeverity","title":"Event severity","type":"string","itemField":"severity"},
      {"id":67,"name":"eventDescription","title":"Event description","type":"string","itemField":"description"},
      {"id":68,"name":"deviceFilter","title":"Filter by device","type":"string","path":"/filters/eventDevice"},
      {"id":69,"name":"severityFilter","title":"Filter by importance","type":"string","path":"/filters/eventSeverity"},
      {"id":70,"name":"eventTypeFilter","title":"Filter by type","type":"string","path":"/filters/eventType"},
      {"id":71,"name":"eventDevices","title":"Device options","type":"array","path":"/lookups/eventDeviceOptions"},
      {"id":72,"name":"eventSeverities","title":"Importance options","type":"array","path":"/lookups/eventSeverities"},
      {"id":73,"name":"eventTypes","title":"Event type options","type":"array","path":"/lookups/eventTypes"},
      {"id":74,"name":"eventSeverityFilter","title":"Filter event severity","type":"string","itemField":"severityFilterValue"}
    ],
    "actions":[{"id":202,"name":"refresh_events","title":"Refresh events"}],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Events journal","variant":"title"},
        {"component":"Row","variant":"space-between","children":[
          {"component":"Text","value":"Total events"},
          {"component":"Value","property":"eventCount"}
        ]},
        {"component":"Row","children":[
          {"component":"Field","label":"Device","children":[
            {"component":"Select","property":"deviceFilter","optionsProperty":"eventDevices"}
          ]},
          {"component":"Field","label":"Importance","children":[
            {"component":"Select","property":"severityFilter","optionsProperty":"eventSeverities"}
          ]},
          {"component":"Field","label":"Event type","children":[
            {"component":"Select","property":"eventTypeFilter","optionsProperty":"eventTypes"}
          ]},
          {"component":"Button","label":"Refresh journal","action":"refresh_events","params":{}}
        ]},
        {"component":"Column","repeat":{
          "property":"events","key":"eventId",
          "filters":[
            {"property":"eventDeviceId","statePath":"/filters/eventDevice","operator":"equals"},
            {"property":"eventSeverityFilter","statePath":"/filters/eventSeverity","operator":"equals"},
            {"property":"eventType","statePath":"/filters/eventType","operator":"equals"}
          ]
        },"children":[
          {"component":"Container","variant":"card","children":[
            {"component":"Row","variant":"space-between","children":[
              {"component":"Text","property":"eventDeviceName","variant":"title"},
              {"component":"Status","property":"eventSeverity"}
            ]},
            {"component":"Row","children":[
              {"component":"Text","value":"Time:"},
              {"component":"Text","property":"eventTime"},
              {"component":"Text","value":"Type:"},
              {"component":"Text","property":"eventType"}
            ]},
            {"component":"Text","property":"eventDescription"}
          ]}
        ]}
      ]
    }
  }'::jsonb
),
(
  'connection-status-widget',
  'Connection status',
  '{
    "entityType":{"id":5,"name":"connection_status","title":"Connection status"},
    "properties":[
      {"id":80,"name":"connections","title":"Connections","type":"array","path":"/connections"},
      {"id":81,"name":"connectionName","title":"Connection name","type":"string","itemField":"name"},
      {"id":82,"name":"connectionStatus","title":"Connection state","type":"string","itemField":"status"},
      {"id":83,"name":"connectionInfo","title":"Connection details","type":"string","itemField":"info"}
    ],
    "actions":[],
    "ui":{
      "component":"Container","variant":"plain","children":[
        {"component":"Text","value":"Connection status","variant":"title"},
        {"component":"Column","repeat":{"property":"connections","key":"name"},"children":[
          {"component":"Row","variant":"space-between","children":[
            {"component":"Text","property":"connectionName","variant":"title"},
            {"component":"Status","property":"connectionStatus"}
          ]},
          {"component":"Text","property":"connectionInfo"}
        ]}
      ]
    }
  }'::jsonb
)
ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, manifest=EXCLUDED.manifest, updated_at=NOW();
