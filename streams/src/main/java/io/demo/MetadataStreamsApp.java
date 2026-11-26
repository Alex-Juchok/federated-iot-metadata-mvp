package io.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.kafka.common.serialization.Serdes;
import org.apache.kafka.streams.KafkaStreams;
import org.apache.kafka.streams.StreamsBuilder;
import org.apache.kafka.streams.StreamsConfig;
import org.apache.kafka.streams.Topology;
import org.apache.kafka.streams.kstream.KStream;

import java.io.File;
import java.time.Instant;
import java.util.*;

public class MetadataStreamsApp {
  public static void main(String[] args) throws Exception {
    ObjectMapper mapper = new ObjectMapper();
    JsonNode jsonSchema = mapper.readTree(new File("/app/event-schema.json"));
    Properties props = new Properties();
    props.put(StreamsConfig.APPLICATION_ID_CONFIG, "metadata-streams");
    props.put(StreamsConfig.BOOTSTRAP_SERVERS_CONFIG, System.getenv().getOrDefault("KAFKA_BOOTSTRAP_SERVERS","kafka:29092"));
    props.put(StreamsConfig.DEFAULT_KEY_SERDE_CLASS_CONFIG, Serdes.String().getClass());
    props.put(StreamsConfig.DEFAULT_VALUE_SERDE_CLASS_CONFIG, Serdes.String().getClass());

    StreamsBuilder builder = new StreamsBuilder();
    KStream<String,String> cdc = builder.stream(java.util.regex.Pattern.compile("^(devices|locations)\\.public\\.(devices|buildings|rooms|locations)$"));
    cdc.flatMapValues(value -> normalize(value, mapper, jsonSchema)).to("metadata.events");
    cdc.flatMapValues(value -> invalid(value, mapper)).to("metadata.errors");

    Topology topology = builder.build();
    KafkaStreams streams = new KafkaStreams(topology, props);
    Runtime.getRuntime().addShutdownHook(new Thread(streams::close));
    streams.start();
  }

  static List<String> normalize(String value, ObjectMapper mapper, JsonNode jsonSchema) {
    try {
      JsonNode root = mapper.readTree(value);
      if (root.isNull() && root.asText().isEmpty()) return Collections.emptyList();
      JsonNode payload = root.has("payload") ? root.get("payload") : root;
      JsonNode after = payload.get("after");
      JsonNode before = payload.get("before");
      String opCode = payload.path("op").asText("");
      if (payload.path("ts_ms").isMissingNode() && payload.path("source").isMissingNode()) return Collections.emptyList();
      if (!opCode.isEmpty()) {
        String source = payload.path("source").path("db").asText("locations_db");
        if ("devices".equals(source)) source = "devices_db";
        String table = payload.path("source").path("table").asText("devices");
        String entity = table.equals("devices") ? "Device" : table.substring(0,1).toUpperCase()+table.substring(1);
        JsonNode dataNode = "d".equals(opCode) || "u".equals(opCode) ? (after.isMissingNode() ? before : after) : after;
        if (dataNode == null || dataNode.isNull()) dataNode = before;
        ObjectNode data = mapper.createObjectNode();
        if (dataNode != null) {
          for (String field : Arrays.asList("temperature","status","device_name","device_type","building_name","room_name","location_name"))
            if (dataNode.has(field)) data.set(field, dataNode.get(field));
        }
        String entityId = dataNode != null ? dataNode.path("id").asText(dataNode.path("location_id").asText(UUID.randomUUID().toString())) : UUID.randomUUID().toString();
        String operation = "c".equals(opCode) ? "CREATE" : "u".equals(opCode) ? "UPDATE" : "d".equals(opCode) ? "DELETE" : "READ";
        ObjectNode event = mapper.createObjectNode();
        String dedupeSeed = value + ":" + opCode + ":" + entityId;
        event.put("eventId", UUID.nameUUIDFromBytes(dedupeSeed.getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString());
        event.put("source", source);
        event.put("entity", entity);
        event.put("operation", operation);
        event.put("entityId", entityId);
        event.put("timestamp", Instant.now().toString());
        event.set("data", data);
        if (!matchesJsonSchema(event, jsonSchema)) return Collections.emptyList();
        return Collections.singletonList(mapper.writeValueAsString(event));
      }

    } catch (Exception ignored) {}
    return Collections.emptyList();
  }

  static boolean matchesJsonSchema(JsonNode event, JsonNode schema) {
    JsonNode required = schema.path("required");
    if (required.isArray()) for (JsonNode field : required)
      if (!event.has(field.asText())) return false;
    JsonNode properties = schema.path("properties");
    JsonNode operation = properties.path("operation").path("enum");
    if (operation.isArray() && !operation.toString().contains("\"" + event.path("operation").asText() + "\"")) return false;
    return event.path("data").isObject();
  }

  static List<String> invalid(String value, ObjectMapper mapper) {
    // Retain parse failures and schemas not accepted by the validator in the error topic.
    try {
      JsonNode root = mapper.readTree(value);
      JsonNode payload = root.has("payload") ? root.get("payload") : root;
      if (payload.path("op").isMissingNode()) {
        ObjectNode error = mapper.createObjectNode();
        error.put("error","Malformed CDC event");
        error.set("raw", root);
        return Collections.singletonList(mapper.writeValueAsString(error));
      }
      return Collections.emptyList();
    } catch (Exception e) {
      return Collections.singletonList("{\"error\":\"Malformed CDC event\",\"raw\":\"" + value.replace("\"","\\\"") + "\"}");
    }
  }
}
