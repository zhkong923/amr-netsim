#include "amr/mac.hpp"

#include <algorithm>
#include <cmath>
#include <cstring>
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

MacNetwork::MacNetwork(const World& world, Method method, MacConfig config,std::size_t certificate_limit,bool material_index,double sweep_seconds,double candidate_seconds)
    : world_(world),config_(config),geometry_(world,method,certificate_limit,material_index,sweep_seconds==-1?config.bvh_sweep_ms/1000:sweep_seconds,
      candidate_seconds==-1?config.material_cache_ms/1000:candidate_seconds,config.fast_bvh),nodes_(world.size()),
      cca_busy_until_(world.size(),0),rng_(config.seed) {
    const auto& r=config_.radio;
    if (world.size()<2 || !std::isfinite(r.bitrate_bps) || r.bitrate_bps<=0 ||
        !std::isfinite(r.tx_dbm) || !std::isfinite(r.sensitivity_dbm) ||
        !std::isfinite(config_.noise_dbm) || !std::isfinite(config_.cca_dbm) ||
        !std::isfinite(config_.sinr_threshold_db) || config_.sinr_threshold_db<=0 ||
        !std::isfinite(config_.bvh_sweep_ms) || config_.bvh_sweep_ms<0 || config_.bvh_sweep_ms>1000 ||
        !std::isfinite(config_.material_cache_ms) || config_.material_cache_ms<0 || config_.material_cache_ms>1000 ||
        config_.slot_ns<=0 || (config_.ack_enabled &&
        (config_.cw_max<config_.cw || config_.retry_limit>16 || config_.sifs_ns<=0 ||
         config_.ack_bytes==0)))
        throw std::invalid_argument("invalid MAC configuration");
    noise_mw_=milliwatts(config_.noise_dbm);
    cca_mw_=milliwatts(config_.cca_dbm);
    if (noise_mw_<=0 || cca_mw_<=0) throw std::invalid_argument("underflowing noise/CCA power");
    const double strongest=r.loss.received_dbm(r.tx_dbm,1,{});
    (void)milliwatts(strongest);
    if(config_.binary_power_cache&&r.loss.obstruction_model==0) power_cache_.resize(32768);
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
    node.attempt=0; node.delivered=false; node.awaiting_ack=false;
    node.window=config_.cw;
    if (config_.dcf_idle_access && node.post_pending) return;
    node.idle_slots=0;
    const auto id=static_cast<NodeId>(&node-nodes_.data());
    node.idle_access=config_.dcf_idle_access && !node.transmitting && !node.ack_reserved &&
        cca_busy_until_[id]<=now();
    node.backoff=node.idle_access?0:std::uniform_int_distribution<unsigned>(0,node.window)(rng_);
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
    if (std::none_of(nodes_.begin(),nodes_.end(),[](const Node& n){return (n.head || n.post_pending) && !n.transmitting && !n.awaiting_ack && !n.ack_reserved;})) return;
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
        if ((!n.head && !n.post_pending) || n.transmitting || n.awaiting_ack || n.ack_reserved || n.eligible_at>now()) continue;
        if ((cca_snapshot_time_==now()?cca_before_ack_[i]:cca_busy_until_[i])>now()-config_.slot_ns) {
            ++mac_.cca_busy_slots;
            n.idle_slots=0;
            // Idle access is conditional on remaining idle through DIFS.
            if (n.idle_access) {
                n.idle_access=false;
                n.backoff=std::uniform_int_distribution<unsigned>(0,n.window)(rng_);
            }
        } else if (n.idle_slots<config_.difs_slots) {
            ++n.idle_slots;
            ++mac_.difs_slots;
        } else if (n.backoff) {
            --n.backoff;
            ++mac_.backoff_slots;
        } else {
            n.post_pending=false;
            n.idle_access=false;
            if (n.head) ready.push_back(i);
        }
    }
    if (ready.size()>1) {
        ++mac_.simultaneous_batches;
        mac_.simultaneous_transmissions+=ready.size();
    }
    for (auto i:ready) start(i);
    if (!ready.empty()) { refresh_on_start(); }
    ensure_slot();
}

void MacNetwork::start(NodeId src) {
    auto& n=nodes_[src];
    const auto p=*n.head;
    const auto bytes=static_cast<std::uint64_t>(p.payload_bytes)+config_.radio.overhead_bytes;
    const Tick airtime=std::max<Tick>(1,duration_ticks(8.0L*bytes/config_.radio.bitrate_bps));
    if (n.attempt==0) ++stats_.started_packets;
    else ++mac_.retries;
    ++n.attempt;
    ++mac_.data_attempts;
    launch(p,false,n.attempt,n.window,airtime);
}

void MacNetwork::launch(Packet p,bool ack,unsigned attempt,unsigned window,Tick airtime) {
    const auto src=p.source;
    auto f=std::make_shared<Frame>();
    f->packet=p; f->ack=ack; f->attempt=attempt; f->window=window;
    f->start=now(); f->end=checked_add(now(),airtime);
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
        if(!power_cache_.empty()) {
            // Use the exact distance argument to the unchanged binary model.
            // Distinct rays can share a result only when distance bits and
            // both blockage flags are identical. Radio config is immutable.
            const double d=std::hypot(a.x-b.x,a.y-b.y);
            std::uint64_t key;
            static_assert(sizeof(key)==sizeof(d));
            std::memcpy(&key,&d,sizeof(key));
            const unsigned flags=unsigned(link.static_blocked)+2*unsigned(link.mobile_blocked);
            // Mix all distance bits (including exponent) before bounded lookup.
            auto hash=key^(0x9e3779b97f4a7c15ULL*(flags+1));
            hash=(hash^(hash>>30))*0xbf58476d1ce4e5b9ULL;
            hash=(hash^(hash>>27))*0x94d049bb133111ebULL;
            hash^=hash>>31;
            auto& entry=power_cache_[hash%power_cache_.size()];
            if(entry.valid&&entry.key==key&&entry.flags==flags) ++mac_.power_cache_hits;
            else {
                ++mac_.power_cache_misses;
                const auto power=loss.received_dbm(config_.radio.tx_dbm,d,link);
                entry={key,flags,true,power,milliwatts(power)};
            }
            f->dbm[i]=entry.dbm; f->mw[i]=entry.mw;
        } else {
            const auto power=loss.obstruction_model==0 ? loss.received_dbm(config_.radio.tx_dbm,
                std::hypot(a.x-b.x,a.y-b.y),link)
                : geometry_.material_power(loss,config_.radio.tx_dbm,src,i,time,link);
            f->dbm[i]=power;
            f->mw[i]=milliwatts(power);
        }
    }
    nodes_[src].transmitting=true;
    if (config_.dcf_idle_access) {
        // A radio cannot count down its own local transmission as idle.
        cca_busy_until_[src]=std::max(cca_busy_until_[src],f->end);
        nodes_[src].idle_slots=0;
    }
    active_.push_back(f);
    sim_.schedule_at(f->end,[this,f]{finish(f);});
}

void MacNetwork::refresh_on_start() {
    if(config_.shared_channel_sum) update_cca(true);
    else {update_cca(); assess();}
}

void MacNetwork::update_cca(bool assess_now) {
    // Whenever the transmission set changes, aggregate all incident power.
    // If above threshold it remains so at least until the earliest active
    // end. Retain that busy horizon even after a frame has ended, so the
    // next decision cannot mistakenly count a partially busy slot as idle.
    ++mac_.channel_sum_passes;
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
    if(assess_now) assess(&energy);
}

void MacNetwork::assess(const std::vector<long double>* shared) {
    // Only starts can worsen a reception. Reassess all overlapping positive-
    // duration frame intervals as a batch, irrespective of source ordering.
    std::vector<long double> local;
    if(!shared) {local.assign(world_.size(),0); ++mac_.channel_sum_passes;}
    const auto& total=shared?*shared:local;
    std::vector<bool> transmitting(world_.size(),false);
    std::size_t count=0;
    for (const auto& f:active_) if (f->end>now()) {
        ++count;
        transmitting[f->packet.source]=true;
        if(!shared) for (NodeId i=0;i<world_.size();++i) local[i]+=f->mw[i];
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

Tick MacNetwork::ack_airtime() const {
    return std::max<Tick>(1,duration_ticks(8.0L*config_.ack_bytes/config_.radio.bitrate_bps));
}

Outcome MacNetwork::outcome(const Frame& f,NodeId rx) const {
    return f.dbm[rx]<config_.radio.sensitivity_dbm ? Outcome::BelowSensitivity :
        f.half_duplex[rx] ? Outcome::HalfDuplex :
        f.min_sinr[rx]<config_.sinr_threshold_db ? Outcome::Interference : Outcome::Received;
}

void MacNetwork::observe_attempt(const Frame& f,NodeId rx,Outcome result) {
    if (attempt_observer_ && f.packet.destination)
        attempt_observer_({f.packet.id,f.attempt,f.packet.source,rx,f.ack,f.window,f.start,f.end,result,
                           f.dbm[rx],f.min_sinr[rx],f.blockage[rx]});
}

void MacNetwork::release(Node& n) {
    ++stats_.completed_packets;
    n.awaiting_ack=false;
    n.head.reset();
    if (config_.dcf_idle_access) {
        // Post-backoff also proceeds while the transmit queue is empty.
        // A packet arriving during it inherits the remaining countdown.
        n.post_pending=true;
        n.idle_access=false;
        n.window=config_.cw;
        n.backoff=std::uniform_int_distribution<unsigned>(0,n.window)(rng_);
        n.idle_slots=0;
        n.eligible_at=next_slot();
    }
    if (!n.waiting.empty()) {
        auto p=n.waiting.front(); n.waiting.pop_front(); arm(n,p);
    }
}

void MacNetwork::send_ack(const Packet& p,unsigned attempt,unsigned window) {
    auto& rx=nodes_[*p.destination];
    rx.ack_reserved=false;
    // ACK gets SIFS priority over queued data, without CSMA contention.
    // A radio already transmitting or awaiting its own confirmation cannot respond.
    if (rx.transmitting || rx.awaiting_ack) {
        ++mac_.ack_suppressed;
        ensure_slot();
        return;
    }
    ++mac_.ack_attempts;
    if (now()%config_.slot_ns==0 && cca_snapshot_time_!=now()) {
        cca_snapshot_time_=now();
        cca_before_ack_=cca_busy_until_;
    }
    Packet ack{p.id,*p.destination,p.source,config_.ack_bytes,p.generated};
    launch(ack,true,attempt,window,ack_airtime());
    refresh_on_start();
    ensure_slot();
}

void MacNetwork::ack_timeout(const std::shared_ptr<Frame>& f,Outcome data_outcome) {
    auto& n=nodes_[f->packet.source];
    if (!n.head || n.head->id!=f->packet.id || n.attempt!=f->attempt || !n.awaiting_ack) return;
    ++mac_.ack_timeouts;
    n.awaiting_ack=false;
    if (n.attempt>config_.retry_limit) {
        ++mac_.retry_exhausted;
        // A decoded packet remains delivered even if every reverse ACK was lost.
        // Undelivered copies are resolved once, using the final failed data attempt.
        if (!n.delivered) {
            const auto rx=*f->packet.destination;
            deliver(f->packet,rx,data_outcome,f->dbm[rx],f->min_sinr[rx],f->start,f->blockage[rx]);
        }
        release(n);
    } else {
        n.window=static_cast<unsigned>(std::min<std::uint64_t>(config_.cw_max,
                         2ULL*(static_cast<std::uint64_t>(n.window)+1)-1));
        n.backoff=std::uniform_int_distribution<unsigned>(0,n.window)(rng_);
        n.idle_slots=0;
        n.eligible_at=next_slot();
    }
    ensure_slot();
}

void MacNetwork::finish(const std::shared_ptr<Frame>& f) {
    auto& n=nodes_[f->packet.source];
    const auto it=std::find(active_.begin(),active_.end(),f);
    if (it==active_.end()) throw std::logic_error("missing active frame");
    active_.erase(it);
    update_cca();
    n.transmitting=false;
    if (f->ack) {
        const auto rx=*f->packet.destination;
        const auto result=outcome(*f,rx);
        observe_attempt(*f,rx,result);
        if (result==Outcome::Received) {
            auto& sender=nodes_[rx];
            if (sender.head && sender.head->id==f->packet.id && sender.awaiting_ack && sender.attempt==f->attempt) {
                ++mac_.ack_received;
                release(sender);
            } else throw std::logic_error("ACK without matching pending sender");
        } else ++mac_.ack_failed;
    } else if (config_.ack_enabled && f->packet.destination) {
        const auto rx=*f->packet.destination;
        const auto result=outcome(*f,rx);
        observe_attempt(*f,rx,result);
        n.awaiting_ack=true;
        if (result==Outcome::Received) {
            if (!n.delivered) {
                deliver(f->packet,rx,result,f->dbm[rx],f->min_sinr[rx],f->start,f->blockage[rx]);
                n.delivered=true;
            } else ++mac_.duplicate_data;
            auto& receiver=nodes_[rx];
            // Reserve the control response immediately, so a boundary slot
            // cannot start queued data before SIFS. Do not reserve twice.
            if (!receiver.ack_reserved && !receiver.transmitting && !receiver.awaiting_ack) {
                receiver.ack_reserved=true;
                sim_.schedule_after(config_.sifs_ns,[this,p=f->packet,a=f->attempt,w=f->window]{send_ack(p,a,w);});
            } else ++mac_.ack_suppressed;
        } else ++mac_.data_failed_attempts;
        // A timeout is one ns after the latest possible ACK end, independent
        // of insertion ordering at a shared event timestamp.
        sim_.schedule_after(checked_add(checked_add(config_.sifs_ns,ack_airtime()),1),
                            [this,f,result]{ack_timeout(f,result);});
    } else {
        release(n);
        each_receiver(f->packet,[&](NodeId rx){
            const auto result=outcome(*f,rx);
            observe_attempt(*f,rx,result);
            if (f->packet.destination && result!=Outcome::Received) ++mac_.data_failed_attempts;
            deliver(f->packet,rx,result,f->dbm[rx],f->min_sinr[rx],f->start,f->blockage[rx]);
        });
    }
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
