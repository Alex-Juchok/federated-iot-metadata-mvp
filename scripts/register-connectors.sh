#!/bin/sh
CONNECT_URL=http://kafka-connect:8083
for i in $(seq 1 60); do
  if curl -fsS "$CONNECT_URL/connectors" >/dev/null; then break; fi
  sleep 2
done

cat > /tmp/devices.json <<'JSON'
{
  "name":"devices-connector",
  "config":{
    "connector.class":"io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname":"devices_db",
    "database.port":"5432",
    "database.user":"devices",
    "database.password":"devices",
    "database.dbname":"devices_db",
    "topic.prefix":"devices",
    "table.include.list":"public.devices",
    "plugin.name":"pgoutput",
    "publication.name":"devices_publication",
    "slot.name":"devices_slot",
    "snapshot.mode":"initial",
    "tombstones.on.delete":"false",
    "decimal.handling.mode":"double"
  }
}
JSON

cat > /tmp/locations.json <<'JSON'
{
  "name":"locations-connector",
  "config":{
    "connector.class":"io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname":"locations_db",
    "database.port":"5432",
    "database.user":"locations",
    "database.password":"locations",
    "database.dbname":"locations_db",
    "topic.prefix":"locations",
    "table.include.list":"public.buildings,public.rooms,public.locations",
    "plugin.name":"pgoutput",
    "publication.name":"locations_publication",
    "slot.name":"locations_slot",
    "snapshot.mode":"initial",
    "tombstones.on.delete":"false"
  }
}
JSON

curl -sS -X POST -H 'Content-Type: application/json' --data @/tmp/devices.json "$CONNECT_URL/connectors" >/dev/null
curl -sS -X POST -H 'Content-Type: application/json' --data @/tmp/locations.json "$CONNECT_URL/connectors" >/dev/null
