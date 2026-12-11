#pragma once

#include "amr/simulator.hpp"
#include "amr/geometry.hpp"
#include <cstddef>
#include <cstdint>
#include <optional>

namespace amr {

using NodeId = std::size_t;

// Absent destination means one link-layer-style broadcast to every other
// modeled radio, not a collection of independently transmitted unicasts.
struct Packet {
    std::uint64_t id;
    NodeId source;
    std::optional<NodeId> destination;
    std::uint32_t payload_bytes;
    Tick generated;
};

enum class Outcome { Received, BelowSensitivity, QueueFull, Interference, HalfDuplex };

struct Delivery {
    Packet packet;
    NodeId receiver;
    Tick completed;
    Outcome outcome;
    // Queue drops do not have a received signal.
    std::optional<double> received_dbm;
    // Only present for the shared-channel model.
    std::optional<double> min_sinr_db{};
    std::optional<Tick> transmission_started{};
    std::optional<LinkState> blockage{};
};

} // namespace amr
