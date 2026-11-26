CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_name VARCHAR(128) NOT NULL,
  device_type VARCHAR(64) NOT NULL,
  location_id INTEGER NOT NULL,
  temperature NUMERIC(5,2),
  status VARCHAR(32) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO devices (id,device_name,device_type,location_id,temperature,status)
VALUES
 ('11111111-1111-1111-1111-111111111111','Sensor Hall','temperature',101,21.4,'online'),
 ('22222222-2222-2222-2222-222222222222','Motion Lab','motion',102,24.1,'online'),
 ('33333333-3333-3333-3333-333333333333','Humidity Office','humidity',201,20.8,'offline')
ON CONFLICT (id) DO NOTHING;
CREATE PUBLICATION devices_publication FOR TABLE devices;
