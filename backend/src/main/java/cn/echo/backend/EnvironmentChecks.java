package cn.echo.backend;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.TimeUnit;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class EnvironmentChecks {
    @Bean
    HealthIndicator objectStorage(@Value("${echo.minio.url:http://localhost:9000}") URI minio) {
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        HttpRequest request = HttpRequest.newBuilder(minio.resolve("/minio/health/ready"))
                .timeout(Duration.ofSeconds(2))
                .build();
        return () -> {
            try {
                int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
                return status == 200 ? Health.up().build() : Health.down().build();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return Health.down().build();
            } catch (IOException e) {
                return Health.down().build();
            }
        };
    }

    @Bean
    HealthIndicator ffmpeg() {
        return () -> {
            Process process = null;
            try {
                process = new ProcessBuilder("ffmpeg", "-version")
                        .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                        .redirectError(ProcessBuilder.Redirect.DISCARD)
                        .start();
                return process.waitFor(2, TimeUnit.SECONDS) && process.exitValue() == 0
                        ? Health.up().build() : Health.down().build();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return Health.down().build();
            } catch (IOException e) {
                return Health.down().build();
            } finally {
                if (process != null && process.isAlive()) {
                    process.destroyForcibly();
                }
            }
        };
    }
}
