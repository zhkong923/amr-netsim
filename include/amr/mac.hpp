#pragma once

#include "amr/network.hpp"
#include <memory>
#include <random>

namespace amr {

// Simplified slotted, one-attempt CSMA/CA; not an IEEE 802.11 implementation.
// Signals are instantaneous across the modeled space and frozen per frame.
struct MacConfig {
    NetworkConfig radio{};
    Tick slot_ns{9000};
    unsigned difs_slots{4};
    unsigned cw{15}; // inclusive uniform random backoff [0,cw]
    double cca_dbm{-82.0};
    double noise_dbm{-95.0};
    double sinr_threshold_db{10.0};
    std::uint32_t seed{42};
};

struct MacStats {
    std::uint64_t slot_events{}, cca_busy_slots{}, backoff_slots{}, difs_slots{};
    std::uint64_t simultaneous_batches{}, simultaneous_transmissions{};
    std::size_t peak_active{};
};

class MacNetwork {
public:
    using Observer=Network::Observer;
    MacNetwork(const World& world, Method method, MacConfig config={},
               std::size_t certificate_limit=default_certificate_slots);
    MacNetwork(const MacNetwork&)=delete;
    MacNetwork& operator=(const MacNetwork&)=delete;
    void schedule_packet(Tick at, NodeId source, std::optional<NodeId> dest, std::uint32_t bytes);
    void schedule_periodic(Tick first, Tick interval, std::size_t count,
                           NodeId source, std::optional<NodeId> dest, std::uint32_t bytes);
    void run_until(Tick end) { sim_.run_until(end); }
    Tick now() const noexcept { return sim_.now(); }
    const NetworkStats& stats() const noexcept { return stats_; }
    const MacStats& mac_stats() const noexcept { return mac_; }
    const Stats& geometry_stats() const noexcept { return geometry_.stats(); }
    std::uint64_t executed_events() const noexcept { return sim_.executed(); }
    void set_observer(Observer observer) { observer_=std::move(observer); }

private:
    struct Node {
        std::optional<Packet> head;
        std::deque<Packet> waiting;
        bool transmitting{};
        Tick eligible_at{};
        unsigned idle_slots{}, backoff{};
    };
    struct Frame {
        Packet packet;
        Tick start, end;
        std::vector<double> dbm;
        std::vector<long double> mw;
        std::vector<double> min_sinr;
        std::vector<bool> half_duplex;
        std::vector<LinkState> blockage;
    };

    Tick next_slot() const;
    void validate_packet(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) const;
    void generate(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes);
    void arm(Node& node, Packet packet);
    void ensure_slot();
    void slot();
    void start(NodeId src);
    void finish(const std::shared_ptr<Frame>& frame);
    void assess();
    void update_cca();
    void deliver(const Packet& p, NodeId rx, Outcome outcome,
                 std::optional<double> power, std::optional<double> sinr,
                 std::optional<Tick> started={}, std::optional<LinkState> blockage={});
    template<class F> void each_receiver(const Packet& packet, F&& f) {
        if (packet.destination) f(*packet.destination);
        else for (NodeId id=0; id<world_.size(); ++id) if (id!=packet.source) f(id);
    }

    const World& world_;
    MacConfig config_;
    Simulator sim_;
    Evaluator geometry_;
    std::vector<Node> nodes_;
    std::vector<Tick> cca_busy_until_;
    std::vector<std::shared_ptr<Frame>> active_;
    std::mt19937 rng_;
    NetworkStats stats_;
    MacStats mac_;
    Observer observer_;
    std::uint64_t next_id_{};
    bool slot_scheduled_{};
    long double noise_mw_{}, cca_mw_{};
};

} // namespace amr
