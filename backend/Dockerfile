FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
RUN --mount=type=cache,target=/root/.m2 mvn -B -DskipTests package

FROM eclipse-temurin:21-jre AS java

FROM buildpack-deps:trixie-curl
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=4 update \
    && apt-get -o Acquire::Retries=4 install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home echo
COPY --from=java /opt/java/openjdk /opt/java
COPY --from=build /app/target/echo-backend.jar /app/echo-backend.jar
USER echo
EXPOSE 8080
ENTRYPOINT ["/opt/java/bin/java", "-jar", "/app/echo-backend.jar"]
