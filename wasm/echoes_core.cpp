#include <cmath>

extern "C" {

float vanta_step_horizontal(float velocity, float input, float dt, float max_speed) {
  const float target = input * max_speed;
  const float response = std::fmin(1.0f, dt * 14.0f);
  return velocity + (target - velocity) * response;
}

float vanta_step_vertical(float velocity, float gravity, float dt) {
  return velocity + gravity * dt;
}

int vanta_attack_hits(float distance, int facing, float range) {
  return std::fabs(distance) <= range && (distance == 0.0f || (distance > 0.0f ? 1 : -1) == facing);
}

}
