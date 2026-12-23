#pragma once

#include "amr/network.hpp"
#include <memory>
#include <random>

namespace amr {

// Simplified slotted CSMA/CA with optional physical ACK/retries; not IEEE 802.11 compliant.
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
    bool ack_enabled{false};
    bool dcf_idle_access{false}; // optional idle access and post-backoff; still slotted
    unsigned retry_limit{3}; // additional attempts after the initial data frame
    unsigned cw_max{1023};
    Tick sifs_ns{16000};
    bool fast_bvh{false};
    bool shared_channel_sum{false};
    bool binary_power_cache{false};
    double bvh_sweep_ms{}, material_cache_ms{}; // optional exact geometry acceleration
    unsigned ack_bytes{14}; // total control-frame bytes at the configured rate
};

struct MacStats {
    std::uint64_t slot_events{}, cca_busy_slots{}, backoff_slots{}, difs_slots{};
    std::uint64_t simultaneous_batches{}, simultaneous_transmissions{};
    std::size_t peak_active{};
    std::uint64_t channel_sum_passes{}, power_cache_hits{}, power_cache_misses{};
    std::uint64_t data_attempts{}, data_failed_attempts{}, retries{}, duplicate_data{};
    std::uint64_t ack_attempts{}, ack_received{}, ack_failed{}, ack_suppressed{}, ack_timeouts{}, retry_exhausted{};
    bool recovery_equals(const MacStats& b) const noexcept {
        return data_attempts==b.data_attempts && data_failed_attempts==b.data_failed_attempts &&
            retries==b.retries && duplicate_data==b.duplicate_data && ack_attempts==b.ack_attempts &&
            ack_received==b.ack_received && ack_failed==b.ack_failed && ack_suppressed==b.ack_suppressed &&
            ack_timeouts==b.ack_timeouts && retry_exhausted==b.retry_exhausted;
    }
};

// One completed physical transmission per event. ACK source/destination are
// reversed from the original logical packet. No ACK is a receiver-copy.
struct Attempt {
    std::uint64_t packet_id;
    unsigned number;
    NodeId source, receiver;
    bool ack;
    unsigned cw;
    Tick start, end;
    Outcome outcome;
    double power_dbm, min_sinr_db;
    LinkState blockage;
    bool operator==(const Attempt& b) const noexcept {
        return packet_id==b.packet_id && number==b.number && source==b.source && receiver==b.receiver &&
            ack==b.ack && cw==b.cw && start==b.start && end==b.end && outcome==b.outcome && power_dbm==b.power_dbm &&
            min_sinr_db==b.min_sinr_db && blockage==b.blockage;
    }
};

class MacNetwork {
public:
    using Observer=Network::Observer;
    MacNetwork(const World& world, Method method, MacConfig config={},
               std::size_t certificate_limit=default_certificate_slots, bool material_index=true, double sweep_seconds=-1, double candidate_seconds=-1);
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
    void set_attempt_observer(std::function<void(const Attempt&)> observer) { attempt_observer_=std::move(observer); }
    std::uint64_t unfinished_packets() const noexcept {
        return stats_.generated_packets-stats_.completed_packets-stats_.queue_dropped_packets;
    }

private:
    struct Node {
        std::optional<Packet> head;
        std::deque<Packet> waiting;
        bool transmitting{}, awaiting_ack{}, ack_reserved{}, delivered{};
        unsigned attempt{}, window{};
        Tick eligible_at{};
        unsigned idle_slots{}, backoff{};
        bool post_pending{}, idle_access{};
    };
    struct Frame {
        Packet packet;
        bool ack{};
        unsigned attempt{}, window{};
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
    void launch(Packet p, bool ack, unsigned attempt, unsigned window, Tick airtime);
    void send_ack(const Packet& p, unsigned attempt, unsigned window);
    void ack_timeout(const std::shared_ptr<Frame>& f, Outcome data_outcome);
    void release(Node& n);
    Tick ack_airtime() const;
    Outcome outcome(const Frame& f, NodeId rx) const;
    void observe_attempt(const Frame& f, NodeId rx, Outcome result);
    void finish(const std::shared_ptr<Frame>& frame);
    void assess(const std::vector<long double>* shared=nullptr);
    void update_cca(bool assess_now=false);
    void refresh_on_start();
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
    // Control frames may start exactly on a contention slot boundary.
    // Preserve the pre-start CCA state for that slot before a same-time ACK.
    std::vector<Tick> cca_before_ack_;
    Tick cca_snapshot_time_{-1};
    std::vector<std::shared_ptr<Frame>> active_;
    struct PowerEntry {
        std::uint64_t key{};
        unsigned flags{};
        bool valid{};
        double dbm{};
        long double mw{};
    };
    // Bounded exact-input memoization; never used for material chord loss.
    std::vector<PowerEntry> power_cache_;
    std::mt19937 rng_;
    NetworkStats stats_;
    MacStats mac_;
    Observer observer_;
    std::function<void(const Attempt&)> attempt_observer_;
    std::uint64_t next_id_{};
    bool slot_scheduled_{};
    long double noise_mw_{}, cca_mw_{};
};

} // namespace amr
