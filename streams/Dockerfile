FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src ./src
RUN mvn -q -DskipTests package
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/target/metadata-streams-1.0.0.jar app.jar
COPY src/main/resources/event-schema.json /app/event-schema.json
CMD ["java","-jar","app.jar"]
