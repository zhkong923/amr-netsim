#pragma once

#include "amr/geometry.hpp"
#include "amr/packet.hpp"
#include "amr/simulator.hpp"

#include <deque>
#include <functional>
#include <optional>
#include <utility>
#include <vector>

namespace amr {

// v0.2: contention-free, independent transmissions from different senders;
// no interference, carrier sense, ACK, retransmission or half-duplex yet.
struct NetworkConfig {
    double bitrate_bps{6e6};
    std::uint32_t overhead_bytes{40};
    double tx_dbm{20.0};
    double sensitivity_dbm{-75.0};
    double propagation_mps{299792458.0};
    std::size_t waiting_capacity{32}; // excludes packet currently transmitting
    LossModel loss{};
};

struct NetworkStats {
    std::uint64_t generated_packets{}, started_packets{}, completed_packets{};
    std::uint64_t queue_dropped_packets{};
    std::uint64_t intended_copies{}, received_copies{}, weak_copies{}, queue_dropped_copies{};
    std::uint64_t interference_copies{}, half_duplex_copies{};
    std::uint64_t received_payload_bytes{};
    long double delay_sum_ns{};
    Tick max_delay_ns{};

    void record(const Delivery& d);
    std::uint64_t resolved_copies() const noexcept;
    std::uint64_t pending_copies() const noexcept;
    double delivery_ratio() const noexcept; // received / resolved (not pending)
    double mean_delay_ms() const noexcept;  // successful copies only
    double goodput_bps(Tick elapsed) const noexcept; // aggregate received payload
};

class Network {
public:
    using Observer=std::function<void(const Delivery&)>;
    Network(const World& world, Method method, NetworkConfig config={});
    Network(const Network&)=delete;
    Network& operator=(const Network&)=delete;
    Network(Network&&)=delete;
    Network& operator=(Network&&)=delete;
    void schedule_packet(Tick at, NodeId source, std::optional<NodeId> dest, std::uint32_t bytes);
    void schedule_periodic(Tick first, Tick interval, std::size_t count,
                           NodeId source, std::optional<NodeId> dest, std::uint32_t bytes);
    void run_until(Tick end) { sim_.run_until(end); }
    Tick now() const noexcept { return sim_.now(); }
    std::uint64_t executed_events() const noexcept { return sim_.executed(); }
    const NetworkStats& stats() const noexcept { return stats_; }
    const Stats& geometry_stats() const noexcept { return geometry_.stats(); }
    void set_observer(Observer observer) { observer_=std::move(observer); }

private:
    struct Node { bool busy{}; std::deque<Packet> waiting; };
    void validate_packet(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) const;
    void generate(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes);
    void start(Packet packet);
    void finish(NodeId src);
    void deliver(const Packet& packet, NodeId receiver, Outcome outcome, std::optional<double> power);
    template<class F> void each_receiver(const Packet& packet, F&& f) {
        if (packet.destination) f(*packet.destination);
        else for (NodeId id=0; id<world_.size(); ++id) if (id!=packet.source) f(id);
    }
    const World& world_;
    NetworkConfig config_;
    Simulator sim_;
    Evaluator geometry_;
    std::vector<Node> nodes_;
    NetworkStats stats_;
    Observer observer_;
    std::uint64_t next_id_{};
};

} // namespace amr
