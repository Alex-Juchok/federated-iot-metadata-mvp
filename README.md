# Federated IoT Metadata MVP

Полностью контейнеризованный MVP объединяет PostgreSQL, Trino, Debezium, Kafka, Kafka Streams, NestJS и Astro.

## Архитектура

`Astro/React Islands` -> `NestJS Gateway` -> `Trino` -> `devices_db` и `locations_db`

Изменения в `devices_db` / `locations_db`: PostgreSQL WAL -> Debezium -> Kafka CDC topics -> Kafka Streams -> `metadata.events` -> NestJS -> Socket.IO -> React и IndexedDB.

Компоненты:
- **metadata_db** — источники и JSON-сопоставления схем.
- **devices_db**, **locations_db** — независимые предметные базы PostgreSQL.
- **Trino** — единственный федеративный SQL-слой чтения.
- **Kafka KRaft** — CDC и нормализованные события.
- **Kafka Connect** — два Debezium-коннектора и logical replication slots.
- **Kafka Streams** — нормализация с deduplication и JSON Schema.
- **NestJS** — REST, federation, Kafka consumer и Socket.IO.
- **Astro** — пять независимых React Islands и Dexie/IndexedDB.
- **Application Manifest** — текущие Layout, навигация, маршрут и секции хранятся отдельно от Widget Manifests; Astro получает активную версию на каждый SSR-запрос.
- **Astro Islands** — секции подключаются через build-time component registry; для React Islands применяются `client:load`, `client:idle`, `client:visible` или `client:media`.

## Запуск одной командой

```powershell
docker compose up -d --build
```

Дождитесь готовности контейнеров:

```powershell
docker compose ps
docker compose logs -f connector-init streams backend
```

Клиент (Astro SSR на Node): http://localhost:4321
API: http://localhost:3000/api  
Trino UI: http://localhost:8080  
Kafka Connect: http://localhost:8083

## API

- `GET /api/metadata/sources`
- `GET /api/metadata/devices`
- `GET /api/metadata/devices/:id`
- `GET /api/metadata/applications/:id/manifest` — активная версия Application Manifest.
- `GET /api/metadata/ui/:id` — отдельный Widget Manifest для json-render.
- `GET /api/events`
- `PATCH /api/demo/devices/:id` с телом `{"temperature":23.5,"status":"online"}`

## Проверки

Проверить федеративный запрос напрямую в Trino:

```powershell
docker compose exec trino trino --execute "SELECT d.device_name, r.room_name, b.building_name FROM devices.public.devices d JOIN locations.public.locations l ON d.location_id=l.location_id JOIN locations.public.rooms r ON l.room_id=r.id JOIN locations.public.buildings b ON r.building_id=b.id"
```

Проверить изменение в исходной базе:

```powershell
docker compose exec devices_db psql -U devices -d devices_db -c "UPDATE devices SET temperature=25.7,status='maintenance',updated_at=NOW() WHERE id='11111111-1111-1111-1111-111111111111';"
docker compose exec devices_db psql -U devices -d devices_db -c "SELECT * FROM devices;"
```

CDC-топик Debezium:

```powershell
docker compose exec kafka kafka-console-consumer --bootstrap-server kafka:29092 --topic devices.public.devices --from-beginning --max-messages 5
```

Нормализованные события:

```powershell
docker compose exec kafka kafka-console-consumer --bootstrap-server kafka:29092 --topic metadata.events --from-beginning
```

Ошибки:

```powershell
docker compose exec kafka kafka-console-consumer --bootstrap-server kafka:29092 --topic metadata.errors --from-beginning
```

Connetcors:

```powershell
curl http://localhost:8083/connectors
curl http://localhost:8083/connectors/devices-connector/status
```

## Демонстрационный сценарий

1. Откройте http://localhost:4321.
2. Проверьте два источника и объединённую таблицу устройств.
3. В Device Editor выберите устройство, измените температуру и состояние.
4. PATCH обновляет только `devices_db`; Debezium публикует CDC в Kafka.
5. Kafka Streams нормализует событие в `metadata.events`.
6. NestJS читает поток и отправляет событие через Socket.IO.
7. Таблица обновляется без перезагрузки, а журнал записывает факт изменения.
8. Перезагрузите страницу: Dexie сначала покажет кеш, затем актуализирует данные через REST.

## Остановка и очистка

```powershell
docker compose down
docker compose down -v
```
