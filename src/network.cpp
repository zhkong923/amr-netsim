#include "amr/network.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>
#include <utility>

namespace amr {

void NetworkStats::record(const Delivery& d) {
    switch (d.outcome) {
    case Outcome::Received: {
        ++received_copies;
        received_payload_bytes+=d.packet.payload_bytes;
        const auto delay=d.completed-d.packet.generated;
        delay_sum_ns+=delay;
        max_delay_ns=std::max(max_delay_ns,delay);
        break;
    }
    case Outcome::BelowSensitivity: ++weak_copies; break;
    case Outcome::QueueFull: ++queue_dropped_copies; break;
    case Outcome::Interference: ++interference_copies; break;
    case Outcome::HalfDuplex: ++half_duplex_copies; break;
    }
}

std::uint64_t NetworkStats::resolved_copies() const noexcept {
    return received_copies+weak_copies+queue_dropped_copies+interference_copies+half_duplex_copies;
}
std::uint64_t NetworkStats::pending_copies() const noexcept {
    return intended_copies-resolved_copies();
}
double NetworkStats::delivery_ratio() const noexcept {
    return resolved_copies() ? static_cast<double>(received_copies)/resolved_copies() : 0;
}
double NetworkStats::mean_delay_ms() const noexcept {
    return received_copies ? static_cast<double>(delay_sum_ns/received_copies/1e6L) : 0;
}
double NetworkStats::goodput_bps(Tick elapsed) const noexcept {
    return elapsed>0 ? static_cast<double>(received_payload_bytes)*8/seconds(elapsed) : 0;
}

Network::Network(const World& world, Method method, NetworkConfig config)
    : world_(world), config_(config), geometry_(world,method), nodes_(world.size()) {
    if (world.size()<2 || !std::isfinite(config.bitrate_bps) || config.bitrate_bps<=0 ||
        !std::isfinite(config.tx_dbm) || !std::isfinite(config.sensitivity_dbm) ||
        !std::isfinite(config.propagation_mps) || config.propagation_mps<=0)
        throw std::invalid_argument("invalid network configuration");
    (void)config_.loss.received_dbm(config_.tx_dbm,1,{});
}

void Network::validate_packet(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) const {
    if (src>=world_.size() || (dst && (*dst>=world_.size() || *dst==src)) || bytes==0)
        throw std::invalid_argument("invalid packet");
}

void Network::schedule_packet(Tick at, NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) {
    validate_packet(src,dst,bytes);
    sim_.schedule_at(at,[this,src,dst,bytes]{generate(src,dst,bytes);});
}

void Network::schedule_periodic(Tick first, Tick interval, std::size_t count,
                               NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) {
    validate_packet(src,dst,bytes);
    if (first<now() || interval<=0) throw std::invalid_argument("invalid periodic traffic");
    if (count && count-1>static_cast<std::uint64_t>((std::numeric_limits<Tick>::max()-first)/interval))
        throw std::overflow_error("periodic traffic exceeds time range");
    Tick at=first;
    for (std::size_t i=0;i<count;++i) {
        schedule_packet(at,src,dst,bytes);
        if (i+1<count) at=checked_add(at,interval);
    }
}

void Network::generate(NodeId src, std::optional<NodeId> dst, std::uint32_t bytes) {
    if (next_id_==std::numeric_limits<std::uint64_t>::max())
        throw std::overflow_error("packet ID exhausted");
    Packet packet{next_id_++,src,dst,bytes,now()};
    ++stats_.generated_packets;
    stats_.intended_copies+=dst ? 1 : world_.size()-1;
    auto& node=nodes_[src];
    if (!node.busy) start(packet);
    else if (node.waiting.size()<config_.waiting_capacity) node.waiting.push_back(packet);
    else {
        ++stats_.queue_dropped_packets;
        each_receiver(packet,[&](NodeId id){deliver(packet,id,Outcome::QueueFull,std::nullopt);});
    }
}

void Network::start(Packet packet) {
    auto& node=nodes_[packet.source];
    const auto bytes=static_cast<std::uint64_t>(packet.payload_bytes)+config_.overhead_bytes;
    const Tick airtime=std::max<Tick>(1,duration_ticks(8.0L*bytes/config_.bitrate_bps));
    const Tick end=checked_add(now(),airtime);
    node.busy=true;
    ++stats_.started_packets;
    sim_.schedule_at(end,[this,src=packet.source]{finish(src);});
    const auto time=seconds(now());
    const auto p=world_.position(packet.source,time);
    // Sample geometry and distance at transmission start; future channel models
    // may instead evaluate multiple segments of the transmission.
    each_receiver(packet,[&](NodeId id){
        const auto q=world_.position(id,time);
        const double d=std::hypot(q.x-p.x,q.y-p.y);
        const auto link=geometry_.query(packet.source,id,time);
        const double power=config_.loss.obstruction_model==0 ? config_.loss.received_dbm(config_.tx_dbm,d,link)
            : config_.loss.received_on_link_dbm(config_.tx_dbm,world_,packet.source,id,time,link);
        const auto arrival=checked_add(end,duration_ticks(static_cast<long double>(d)/config_.propagation_mps));
        const auto outcome=power>=config_.sensitivity_dbm ? Outcome::Received : Outcome::BelowSensitivity;
        sim_.schedule_at(arrival,[this,packet,id,outcome,power]{deliver(packet,id,outcome,power);});
    });
}

void Network::finish(NodeId src) {
    auto& node=nodes_[src];
    ++stats_.completed_packets;
    node.busy=false;
    if (!node.waiting.empty()) {
        auto packet=node.waiting.front();
        node.waiting.pop_front();
        start(packet);
    }
}

void Network::deliver(const Packet& packet, NodeId receiver, Outcome outcome, std::optional<double> power) {
    stats_.record(Delivery{packet,receiver,now(),outcome,power});
    // Copy the observer so replacing it inside a callback is safe.
    const auto observer=observer_;
    if (observer) observer(Delivery{packet,receiver,now(),outcome,power});
}

} // namespace amr
