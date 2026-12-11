#include "amr/scenario.hpp"
#include <chrono>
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
        if(argc!=3) throw std::invalid_argument("usage: amr_benchmark <scene.amr> <exact|cache|index|index_cache|split_cache|witness_cache>");
        const auto scene=amr::load_scenario(std::string(argv[1]));
        const auto m=method(argv[2]);
        Fingerprint fingerprint;
        const auto start=std::chrono::steady_clock::now();
        amr::MacNetwork net(scene.world,m,scene.mac);
        net.set_observer([&](const amr::Delivery& d){fingerprint.delivery(d);});
        amr::schedule_traffic(net,scene);
        net.run_until(scene.duration);
        const double ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
        const auto& n=net.stats(); const auto& g=net.geometry_stats(); const auto& mac=net.mac_stats();
        for(auto v:{n.generated_packets,n.started_packets,n.completed_packets,n.pending_copies(),
                    mac.slot_events,mac.cca_busy_slots,mac.backoff_slots,mac.difs_slots,
                    mac.simultaneous_batches,mac.simultaneous_transmissions,static_cast<std::uint64_t>(mac.peak_active),
                    net.executed_events()}) fingerprint.add(v);
        std::cout<<"method,nodes,seed,sim_seconds,generated,started,completed,intended,received,weak,interference,"
                    "half_duplex,queue_dropped,pending,pdr,mean_delay_ms,goodput_bps,events,queries,checks,cache_hits,"
                    "box_tests,index_builds,index_refits,static_hits,mobile_hits,blocked_hits,witness_tests,witness_hits,wall_ms,peak_rss_kib,sim_seconds_per_wall_second,fingerprint\n";
        std::cout<<std::setprecision(17)<<argv[2]<<','<<scene.world.size()<<','<<scene.mac.seed<<','<<amr::seconds(scene.duration)
            <<','<<n.generated_packets<<','<<n.started_packets<<','<<n.completed_packets<<','<<n.intended_copies
            <<','<<n.received_copies<<','<<n.weak_copies<<','<<n.interference_copies<<','<<n.half_duplex_copies
            <<','<<n.queue_dropped_copies<<','<<n.pending_copies()<<','<<n.delivery_ratio()<<','<<n.mean_delay_ms()
            <<','<<n.goodput_bps(scene.duration)<<','<<net.executed_events()<<','<<g.queries<<','<<g.obstacle_checks
            <<','<<g.cache_hits<<','<<g.index_box_tests<<','<<g.index_builds<<','<<g.index_refits<<','<<g.static_hits<<','<<g.mobile_hits<<','<<g.blocked_hits
            <<','<<g.witness_tests<<','<<g.witness_hits<<','<<ms
            <<','<<peak_rss_kib()<<','<<amr::seconds(scene.duration)*1000/ms<<','<<std::hex<<fingerprint.hash<<'\n';
        return n.pending_copies()?1:0;
    } catch(const std::exception& e) {std::cerr<<e.what()<<'\n';return 2;}
}
