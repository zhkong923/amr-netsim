#include "amr/scenario.hpp"
#include <chrono>
#include <array>
#include <cmath>
#include <limits>
#include <cstring>
#include <iomanip>
#include <fstream>
#include <sstream>
#include <iostream>
#include <stdexcept>
#ifdef __linux__
#include <sys/resource.h>
#endif

namespace {
using namespace amr;
// Constant-memory ordered fingerprint, including presence bits and exact double bits.
// This is a regression check, not a proof of trace identity.
struct Fingerprint {
    std::uint64_t hash=14695981039346656037ULL;
    void add(std::uint64_t v) {
        hash^=v; hash*=1099511628211ULL;
    }
    void real(double d) {
        std::uint64_t bits;
        static_assert(sizeof(bits)==sizeof(d));
        // Equal signed zeros should hash equally.
        if(d==0) d=0;
        std::memcpy(&bits,&d,sizeof(bits)); add(bits);
    }
    template<class T> void opt(const std::optional<T>& v) {
        add(v.has_value()); if(v) add(static_cast<std::uint64_t>(*v));
    }
    void opt_real(const std::optional<double>& v) {
        add(v.has_value()); if(v) real(*v);
    }
    void delivery(const Delivery& d) {
        add(d.packet.id); add(d.packet.source); opt(d.packet.destination);
        add(d.packet.payload_bytes); add(d.packet.generated); add(d.receiver);
        add(d.completed); add(static_cast<unsigned>(d.outcome)); opt_real(d.received_dbm);
        opt_real(d.min_sinr_db); opt(d.transmission_started);
        add(d.blockage.has_value());
        if(d.blockage) {add(d.blockage->static_blocked);add(d.blockage->mobile_blocked);}
    }
};
Method method(const std::string& name) {
    if(name=="exact") return Method::Exact;
    if(name=="cache") return Method::CertifiedCache;
    if(name=="index") return Method::IndexedExact;
    if(name=="index_cache") return Method::IndexedCache;
    if(name=="split_cache") return Method::SplitCache;
    if(name=="witness_cache") return Method::WitnessCache;
    throw std::invalid_argument("unknown geometry method");
}
long peak_rss_kib() {
#ifdef __linux__
    // VmHWM is the process address-space RSS high-water mark after exec.
    // ru_maxrss alone may retain a larger value from the parent before exec.
    std::ifstream in("/proc/self/status");
    for(std::string line;std::getline(in,line);) if(line.rfind("VmHWM:",0)==0) {
        std::istringstream value(line.substr(6));
        long kib;
        if(value>>kib) return kib;
    }
    rusage usage{};
    if(getrusage(RUSAGE_SELF,&usage)==0) return usage.ru_maxrss;
#endif
    return -1;
}
}
int main(int argc,char** argv) {
    try {
        if(argc<3) throw std::invalid_argument("usage: amr_benchmark <scene.amr> <method> [--local|--application] [--cache-slots N] [--material-scan] [--swept-bvh-ms N] [--material-cache-ms N] [--fast-bvh] [--shared-channel-sum] [--binary-power-cache]");
        bool local=false, application=false, material_index=true, fast_bvh=false, shared_channel_sum=false, binary_power_cache=false;
        std::size_t slots=default_certificate_slots;
        double sweep_ms=0,candidate_ms=0;
        for(int i=3;i<argc;++i) {
            std::string opt=argv[i];
            if(opt=="--local") local=true;
            else if(opt=="--binary-power-cache") binary_power_cache=true;
            else if(opt=="--shared-channel-sum") shared_channel_sum=true;
            else if(opt=="--fast-bvh") fast_bvh=true;
            else if(opt=="--material-scan") material_index=false;
            else if(opt=="--application") local=application=true;
            else if((opt=="--swept-bvh-ms"||opt=="--material-cache-ms") && i+1<argc) {
                std::string arg=argv[++i]; std::size_t used=0;
                double& value=opt=="--swept-bvh-ms"?sweep_ms:candidate_ms;
                value=std::stod(arg,&used);
                if(used!=arg.size()||!std::isfinite(value)||value<0||value>1000)
                    throw std::invalid_argument("invalid spatial reuse interval");
            }
            else if(opt=="--cache-slots" && i+1<argc) {
                std::string arg=argv[++i];
                if(arg.empty()||arg.find_first_not_of("0123456789")!=std::string::npos)
                    throw std::invalid_argument("invalid cache slots");
                auto value=std::stoull(arg);
                if(!value||value>std::numeric_limits<std::size_t>::max())
                    throw std::invalid_argument("invalid cache slots");
                slots=static_cast<std::size_t>(value);
            } else throw std::invalid_argument("unknown benchmark option");
        }
        auto scene=amr::load_scenario(std::string(argv[1]));
        scene.mac.fast_bvh=fast_bvh; scene.mac.shared_channel_sum=shared_channel_sum; scene.mac.binary_power_cache=binary_power_cache;
        const auto m=method(argv[2]);
        Fingerprint fingerprint;
        const auto start=std::chrono::steady_clock::now();
        amr::MacNetwork net(scene.world,m,scene.mac,slots,material_index,sweep_ms/1000,candidate_ms/1000);
        constexpr std::array<int,4> radii{4,6,10,20};
        struct Local {
            std::uint64_t intended{},received{},weak{},interference{},half{},queue{},timely{};
            long double delay{};
        };
        std::array<Local,radii.size()> cohort{};
        net.set_observer([&](const amr::Delivery& d){
            fingerprint.delivery(d);
            if(!local) return;
            // Match application_study.py: generation in [1,4) seconds,
            // a 300 ms deadline, with completion allowed in the drain interval.
            if(application && (d.packet.generated<1000000000LL || d.packet.generated>=4000000000LL)) return;
            // Application interest is defined at generation, including queue drops.
            // No change to broadcast reception, power, or medium access.
            const auto t=seconds(d.packet.generated);
            const auto a=scene.world.position(d.packet.source,t);
            const auto b=scene.world.position(d.receiver,t);
            const auto dist=std::hypot(a.x-b.x,a.y-b.y);
            for(std::size_t i=0;i<radii.size();++i) if(dist<=radii[i]) {
                auto& c=cohort[i]; ++c.intended;
                switch(d.outcome) {
                    case Outcome::Received: ++c.received; c.delay+=seconds(d.completed-d.packet.generated)*1000;
                        if(d.completed-d.packet.generated<=300000000LL) ++c.timely;
                        break;
                    case Outcome::BelowSensitivity: ++c.weak; break;
                    case Outcome::Interference: ++c.interference; break;
                    case Outcome::HalfDuplex: ++c.half; break;
                    case Outcome::QueueFull: ++c.queue; break;
                }
            }
        });
        if(scene.mac.ack_enabled) net.set_attempt_observer([&](const Attempt& a){
            fingerprint.add(a.packet_id); fingerprint.add(a.number); fingerprint.add(a.source);
            fingerprint.add(a.receiver); fingerprint.add(a.ack); fingerprint.add(a.cw);
            fingerprint.add(a.start); fingerprint.add(a.end); fingerprint.add(static_cast<unsigned>(a.outcome));
            fingerprint.real(a.power_dbm); fingerprint.real(a.min_sinr_db);
            fingerprint.add(a.blockage.static_blocked); fingerprint.add(a.blockage.mobile_blocked);
        });
        amr::schedule_traffic(net,scene);
        net.run_until(scene.duration);
        const double ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
        const auto& n=net.stats(); const auto& g=net.geometry_stats(); const auto& mac=net.mac_stats();
        for(auto v:{n.generated_packets,n.started_packets,n.completed_packets,n.pending_copies(),
                    mac.slot_events,mac.cca_busy_slots,mac.backoff_slots,mac.difs_slots,
                    mac.simultaneous_batches,mac.simultaneous_transmissions,static_cast<std::uint64_t>(mac.peak_active),
                    net.executed_events()}) fingerprint.add(v);
        if(scene.mac.ack_enabled) for(auto v:{net.unfinished_packets(),mac.data_attempts,mac.data_failed_attempts,
                    mac.retries,mac.duplicate_data,mac.ack_attempts,mac.ack_received,mac.ack_failed,
                    mac.ack_suppressed,mac.ack_timeouts,mac.retry_exhausted}) fingerprint.add(v);
        std::cout<<"method,nodes,seed,sim_seconds,generated,started,completed,intended,received,weak,interference,"
                    "half_duplex,queue_dropped,pending,pdr,mean_delay_ms,goodput_bps,events,queries,checks,cache_hits,"
                    "box_tests,index_builds,index_refits,static_hits,mobile_hits,blocked_hits,witness_tests,witness_hits,wall_ms,peak_rss_kib,sim_seconds_per_wall_second,fingerprint,"
                    "certificate_slots,certificate_empty,certificate_replacements,certificate_key_hits,material_box_tests,material_chord_tests,sweep_ms,candidate_ms,material_candidate_hits,material_candidate_misses,material_candidate_oversize,fast_bvh,shared_channel_sum,channel_sum_passes,binary_power_cache,power_cache_hits,power_cache_misses";
        if(scene.mac.ack_enabled)
            std::cout<<",unfinished_packets,data_attempts,unicast_failed_attempts,retries,duplicate_data,ack_attempts,ack_received,ack_failed,ack_suppressed,ack_timeouts,retry_exhausted";
        if(local) for(auto r:radii) {
            for(const char* name:{"intended","received","weak","interference","half","queue","pdr","mean_delay_ms","timely"})
                std::cout<<",r"<<r<<'_'<<name;
        }
        std::cout<<'\n';
        std::cout<<std::setprecision(17)<<argv[2]<<','<<scene.world.size()<<','<<scene.mac.seed<<','<<amr::seconds(scene.duration)
            <<','<<n.generated_packets<<','<<n.started_packets<<','<<n.completed_packets<<','<<n.intended_copies
            <<','<<n.received_copies<<','<<n.weak_copies<<','<<n.interference_copies<<','<<n.half_duplex_copies
            <<','<<n.queue_dropped_copies<<','<<n.pending_copies()<<','<<n.delivery_ratio()<<','<<n.mean_delay_ms()
            <<','<<n.goodput_bps(scene.duration)<<','<<net.executed_events()<<','<<g.queries<<','<<g.obstacle_checks
            <<','<<g.cache_hits<<','<<g.index_box_tests<<','<<g.index_builds<<','<<g.index_refits<<','<<g.static_hits<<','<<g.mobile_hits<<','<<g.blocked_hits
            <<','<<g.witness_tests<<','<<g.witness_hits<<','<<ms
            <<','<<peak_rss_kib()<<','<<amr::seconds(scene.duration)*1000/ms<<','<<std::hex<<fingerprint.hash<<std::dec<<','<<g.certificate_slots<<','<<g.certificate_empty
            <<','<<g.certificate_replacements<<','<<g.certificate_key_hits<<','<<g.material_box_tests<<','<<g.material_chord_tests<<','<<sweep_ms<<','<<candidate_ms<<','<<g.material_candidate_hits<<','<<g.material_candidate_misses<<','<<g.material_candidate_oversize<<','<<fast_bvh<<','<<shared_channel_sum<<','<<mac.channel_sum_passes<<','<<binary_power_cache<<','<<mac.power_cache_hits<<','<<mac.power_cache_misses;
        if(scene.mac.ack_enabled)
            std::cout<<','<<net.unfinished_packets()<<','<<mac.data_attempts<<','<<mac.data_failed_attempts<<','<<mac.retries
                <<','<<mac.duplicate_data<<','<<mac.ack_attempts<<','<<mac.ack_received<<','<<mac.ack_failed
                <<','<<mac.ack_suppressed<<','<<mac.ack_timeouts<<','<<mac.retry_exhausted;
        if(local) for(const auto& c:cohort) {
            std::cout<<','<<c.intended<<','<<c.received<<','<<c.weak<<','<<c.interference<<','<<c.half<<','<<c.queue
                <<','<<(c.intended?static_cast<double>(c.received)/c.intended:0)
                <<','<<(c.received?static_cast<double>(c.delay/c.received):0)<<','<<c.timely;
        }
        std::cout<<'\n';
        return n.pending_copies()||net.unfinished_packets()?1:0;
    } catch(const std::exception& e) {std::cerr<<e.what()<<'\n';return 2;}
}
