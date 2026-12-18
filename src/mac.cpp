#include "amr/mac.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

namespace amr {
namespace {
long double milliwatts(double dbm) {
    const auto p=std::pow(10.0L,static_cast<long double>(dbm)/10);
    if (!std::isfinite(p)) throw std::invalid_argument("signal power out of range");
    return p;
}
double ratio_db(long double signal,long double noise) {
    return static_cast<double>(10*(std::log10(signal)-std::log10(noise)));
}
}

MacNetwork::MacNetwork(const World& world, Method method, MacConfig config,std::size_t certificate_limit)
    : world_(world),config_(config),geometry_(world,method,certificate_limit),nodes_(world.size()),
      cca_busy_until_(world.size(),0),rng_(config.seed) {
    const auto& r=config_.radio;
    if (world.size()<2 || !std::isfinite(r.bitrate_bps) || r.bitrate_bps<=0 ||
        !std::isfinite(r.tx_dbm) || !std::isfinite(r.sensitivity_dbm) ||
        !std::isfinite(config_.noise_dbm) || !std::isfinite(config_.cca_dbm) ||
        !std::isfinite(config_.sinr_threshold_db) || config_.sinr_threshold_db<=0 ||
        config_.slot_ns<=0)
        throw std::invalid_argument("invalid MAC configuration");
    noise_mw_=milliwatts(config_.noise_dbm);
    cca_mw_=milliwatts(config_.cca_dbm);
    if (noise_mw_<=0 || cca_mw_<=0) throw std::invalid_argument("underflowing noise/CCA power");
    const double strongest=r.loss.received_dbm(r.tx_dbm,1,{});
    (void)milliwatts(strongest);
}

Tick MacNetwork::next_slot() const {
    return checked_add(now(),config_.slot_ns-now()%config_.slot_ns);
}

void MacNetwork::validate_packet(NodeId src,std::optional<NodeId> dst,std::uint32_t bytes) const {
    if (src>=world_.size() || (dst && (*dst>=world_.size() || *dst==src)) || !bytes)
        throw std::invalid_argument("invalid packet");
}

void MacNetwork::schedule_packet(Tick at,NodeId src,std::optional<NodeId> dst,std::uint32_t bytes) {
    validate_packet(src,dst,bytes);
    sim_.schedule_at(at,[this,src,dst,bytes]{generate(src,dst,bytes);});
}

void MacNetwork::schedule_periodic(Tick first,Tick interval,std::size_t count,
                                   NodeId src,std::optional<NodeId> dst,std::uint32_t bytes) {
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

void MacNetwork::arm(Node& node,Packet packet) {
    node.head=packet;
    node.idle_slots=0;
    node.backoff=std::uniform_int_distribution<unsigned>(0,config_.cw)(rng_);
    node.eligible_at=next_slot();
}

void MacNetwork::generate(NodeId src,std::optional<NodeId> dst,std::uint32_t bytes) {
    if (next_id_==std::numeric_limits<std::uint64_t>::max())
        throw std::overflow_error("packet ID exhausted");
    Packet p{next_id_++,src,dst,bytes,now()};
    ++stats_.generated_packets;
    stats_.intended_copies+=dst ? 1 : world_.size()-1;
    auto& node=nodes_[src];
    if (!node.head) arm(node,p);
    else if (node.waiting.size()<config_.radio.waiting_capacity) node.waiting.push_back(p);
    else {
        ++stats_.queue_dropped_packets;
        each_receiver(p,[&](NodeId id){deliver(p,id,Outcome::QueueFull,std::nullopt,std::nullopt);});
    }
    ensure_slot();
}

void MacNetwork::ensure_slot() {
    if (slot_scheduled_) return;
    if (std::none_of(nodes_.begin(),nodes_.end(),[](const Node& n){return n.head && !n.transmitting;})) return;
    slot_scheduled_=true;
    sim_.schedule_at(next_slot(),[this]{slot();});
}

void MacNetwork::slot() {
    slot_scheduled_=false;
    ++mac_.slot_events;
    // All contenders see the same pre-start snapshot. [start,end) intervals
    // guarantee a frame ending at this slot cannot cause a spurious collision.
    std::vector<NodeId> ready;
    for (NodeId i=0;i<nodes_.size();++i) {
        auto& n=nodes_[i];
        if (!n.head || n.transmitting || n.eligible_at>now()) continue;
        if (cca_busy_until_[i]>now()-config_.slot_ns) {
            ++mac_.cca_busy_slots;
            n.idle_slots=0;
        } else if (n.idle_slots<config_.difs_slots) {
            ++n.idle_slots;
            ++mac_.difs_slots;
        } else if (n.backoff) {
            --n.backoff;
            ++mac_.backoff_slots;
        } else ready.push_back(i);
    }
    if (ready.size()>1) {
        ++mac_.simultaneous_batches;
        mac_.simultaneous_transmissions+=ready.size();
    }
    for (auto i:ready) start(i);
    if (!ready.empty()) { update_cca(); assess(); }
    ensure_slot();
}

void MacNetwork::start(NodeId src) {
    auto& n=nodes_[src];
    const auto p=*n.head;
    const auto bytes=static_cast<std::uint64_t>(p.payload_bytes)+config_.radio.overhead_bytes;
    const Tick airtime=std::max<Tick>(1,duration_ticks(8.0L*bytes/config_.radio.bitrate_bps));
    auto f=std::make_shared<Frame>();
    f->packet=p; f->start=now(); f->end=checked_add(now(),airtime);
    f->dbm.resize(world_.size(),-std::numeric_limits<double>::infinity());
    f->mw.resize(world_.size(),0);
    f->min_sinr.resize(world_.size(),std::numeric_limits<double>::infinity());
    f->half_duplex.resize(world_.size(),false);
    f->blockage.resize(world_.size());
    const auto time=seconds(now());
    const auto a=world_.position(src,time);
    // Model all receivers, even if they are not the intended destination:
    // their energy can affect CCA and unrelated receptions.
    for (NodeId i=0;i<world_.size();++i) if (i!=src) {
        const auto b=world_.position(i,time);
        const auto link=geometry_.query(src,i,time);
        f->blockage[i]=link;
        const auto& loss=config_.radio.loss;
        const auto power=loss.obstruction_model==0 ? loss.received_dbm(config_.radio.tx_dbm,
            std::hypot(a.x-b.x,a.y-b.y),link)
            : loss.received_on_link_dbm(config_.radio.tx_dbm,world_,src,i,time,link);
        f->dbm[i]=power;
        f->mw[i]=milliwatts(power);
    }
    n.transmitting=true;
    ++stats_.started_packets;
    active_.push_back(f);
    sim_.schedule_at(f->end,[this,f]{finish(f);});
}

void MacNetwork::update_cca() {
    // Whenever the transmission set changes, aggregate all incident power.
    // If above threshold it remains so at least until the earliest active
    // end. Retain that busy horizon even after a frame has ended, so the
    // next decision cannot mistakenly count a partially busy slot as idle.
    std::vector<long double> energy(world_.size(),0);
    Tick first_end=std::numeric_limits<Tick>::max();
    bool any=false;
    for (const auto& f:active_) if (f->end>now()) {
        any=true;
        first_end=std::min(first_end,f->end);
        for (NodeId i=0;i<world_.size();++i) energy[i]+=f->mw[i];
    }
    if (any) for (NodeId i=0;i<world_.size();++i)
        if (energy[i]>=cca_mw_) cca_busy_until_[i]=std::max(cca_busy_until_[i],first_end);
}

void MacNetwork::assess() {
    // Only starts can worsen a reception. Reassess all overlapping positive-
    // duration frame intervals as a batch, irrespective of source ordering.
    std::vector<long double> total(world_.size(),0);
    std::vector<bool> transmitting(world_.size(),false);
    std::size_t count=0;
    for (const auto& f:active_) if (f->end>now()) {
        ++count;
        transmitting[f->packet.source]=true;
        for (NodeId i=0;i<world_.size();++i) total[i]+=f->mw[i];
    }
    mac_.peak_active=std::max(mac_.peak_active,count);
    for (const auto& f:active_) if (f->end>now()) {
        each_receiver(f->packet,[&](NodeId rx){
            // Long-double summation; clamp tiny cancellation below zero.
            const auto interference=std::max(0.0L,total[rx]-f->mw[rx]);
            const auto sinr=ratio_db(f->mw[rx],noise_mw_+interference);
            f->min_sinr[rx]=std::min(f->min_sinr[rx],sinr);
            f->half_duplex[rx]=f->half_duplex[rx] || transmitting[rx];
        });
    }
}

void MacNetwork::finish(const std::shared_ptr<Frame>& f) {
    auto& n=nodes_[f->packet.source];
    const auto it=std::find(active_.begin(),active_.end(),f);
    if (it==active_.end()) throw std::logic_error("missing active frame");
    active_.erase(it);
    update_cca();
    ++stats_.completed_packets;
    n.transmitting=false;
    n.head.reset();
    if (!n.waiting.empty()) {
        auto p=n.waiting.front(); n.waiting.pop_front(); arm(n,p);
    }
    each_receiver(f->packet,[&](NodeId rx){
        const auto outcome=f->dbm[rx]<config_.radio.sensitivity_dbm ? Outcome::BelowSensitivity :
            f->half_duplex[rx] ? Outcome::HalfDuplex :
            f->min_sinr[rx]<config_.sinr_threshold_db ? Outcome::Interference : Outcome::Received;
        deliver(f->packet,rx,outcome,f->dbm[rx],f->min_sinr[rx],f->start,f->blockage[rx]);
    });
    ensure_slot();
}

void MacNetwork::deliver(const Packet& p,NodeId rx,Outcome outcome,
                         std::optional<double> power,std::optional<double> sinr,
                         std::optional<Tick> started,std::optional<LinkState> blockage) {
    const Delivery d{p,rx,now(),outcome,power,sinr,started,blockage};
    stats_.record(d);
    const auto observer=observer_;
    if (observer) observer(d);
}

} // namespace amr
