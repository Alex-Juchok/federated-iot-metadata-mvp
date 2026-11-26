CREATE TABLE IF NOT EXISTS buildings (
  id INTEGER PRIMARY KEY,
  building_name VARCHAR(128) NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY,
  room_name VARCHAR(128) NOT NULL,
  building_id INTEGER NOT NULL REFERENCES buildings(id)
);
CREATE TABLE IF NOT EXISTS locations (
  location_id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  location_name VARCHAR(128) NOT NULL
);
INSERT INTO buildings (id,building_name) VALUES (1,'Headquarters'),(2,'Research Center') ON CONFLICT DO NOTHING;
INSERT INTO rooms (id,room_name,building_id) VALUES
 (101,'Main Hall',1),(102,'Laboratory',1),(201,'Engineering Office',2) ON CONFLICT DO NOTHING;
INSERT INTO locations (location_id,room_id,location_name) VALUES
 (101,101,'Main Hall'),(102,102,'Laboratory'),(201,201,'Engineering Office') ON CONFLICT DO NOTHING;
CREATE PUBLICATION locations_publication FOR TABLE buildings,rooms,locations;
