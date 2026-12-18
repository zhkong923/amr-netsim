#pragma once

#include "amr/mac.hpp"
#include <istream>
#include <string>

namespace amr {

struct Traffic {
    NodeId source;
    std::optional<NodeId> destination;
    Tick first, period;
    std::size_t count;
    std::uint32_t bytes;
};

struct Scenario {
    World world;
    MacConfig mac;
    Tick duration, sample_period;
    Vec2 map_size;
    std::vector<Traffic> traffic;
    Tick neighbor_timeout{}, freshness_deadline{}; // optional state-update trace analysis
};

// Strict, dependency-free, line-oriented configuration. Comments begin '#'.
Scenario load_scenario(std::istream& input);
Scenario load_scenario(const std::string& path);
void schedule_traffic(MacNetwork& net,const Scenario& scene);
const char* outcome_name(Outcome outcome) noexcept;

} // namespace amr
