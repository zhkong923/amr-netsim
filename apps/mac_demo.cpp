#include "amr/mac.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <random>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
using namespace amr;
struct Run {
    NetworkStats net;
    MacStats mac;
    Stats geometry;
    std::uint64_t events{};
    double wall_ms{};
    std::vector<Delivery> trace;
};
struct Traffic { Tick first,interval; std::size_t count; NodeId src; std::optional<NodeId> dst; std::uint32_t bytes; };
Run run(const World& world,Method method,MacConfig config,const std::vector<Traffic>& traffic,Tick horizon) {
    MacNetwork net(world,method,config);
    Run r;
    net.set_observer([&](const Delivery& d){r.trace.push_back(d);});
    for(const auto& t:traffic) net.schedule_periodic(t.first,t.interval,t.count,t.src,t.dst,t.bytes);
    const auto start=std::chrono::steady_clock::now();
    net.run_until(horizon);
    r.wall_ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
    r.net=net.stats(); r.mac=net.mac_stats(); r.geometry=net.geometry_stats(); r.events=net.executed_events();
    return r;
}
bool equal(const Delivery& a,const Delivery& b) {
    return a.packet.id==b.packet.id && a.packet.source==b.packet.source &&
           a.packet.destination==b.packet.destination && a.packet.payload_bytes==b.packet.payload_bytes &&
           a.packet.generated==b.packet.generated && a.receiver==b.receiver &&
           a.completed==b.completed && a.outcome==b.outcome &&
           a.received_dbm==b.received_dbm && a.min_sinr_db==b.min_sinr_db &&
           a.transmission_started==b.transmission_started && a.blockage==b.blockage;
}
void print(const char* name,const Run& r,Tick end) {
    const auto& s=r.net; const auto& m=r.mac; const auto& g=r.geometry;
    std::cout<<name<<','<<s.generated_packets<<','<<s.started_packets<<','<<s.completed_packets<<','
             <<s.queue_dropped_packets<<','<<s.intended_copies<<','<<s.received_copies<<','
             <<s.weak_copies<<','<<s.interference_copies<<','<<s.half_duplex_copies<<','
             <<s.queue_dropped_copies<<','<<s.pending_copies()<<','<<s.delivery_ratio()<<','
             <<s.mean_delay_ms()<<','<<s.goodput_bps(end)<<','<<m.cca_busy_slots<<','
             <<m.backoff_slots<<','<<m.simultaneous_batches<<','<<m.peak_active<<','
             <<g.queries<<','<<g.obstacle_checks<<','<<g.cache_hits<<','<<r.events<<','<<r.wall_ms<<'\n';
}
MacConfig isolated_config() {
    MacConfig c; c.slot_ns=1000; c.difs_slots=0; c.cw=0;
    c.radio.bitrate_bps=8000000; c.radio.overhead_bytes=0;
    c.radio.loss.mobile_loss_db=0; c.radio.loss.static_loss_db=0;
    c.radio.sensitivity_dbm=-90; c.noise_dbm=-100; c.sinr_threshold_db=10;
    return c;
}
} // namespace

int main(int argc,char** argv) {
    using namespace amr;
    try {
        const std::string scenario=argc>1 ? argv[1] : "hidden";
        if (scenario!="hidden" && scenario!="sensed" && scenario!="crossing" && scenario!="fleet")
            throw std::invalid_argument("usage: amr_mac_demo [hidden | sensed | crossing | fleet [nodes] [rounds]]");
        if ((scenario!="fleet" && argc>2) || argc>4) throw std::invalid_argument("unexpected arguments");
        const int n=scenario=="fleet" ? (argc>2 ? std::stoi(argv[2]) : 100) : 3;
        const int rounds=scenario=="fleet" ? (argc>3 ? std::stoi(argv[3]) : 10) : 1;
        if(n<2 || n>500 || rounds<1 || rounds>100 ||
           static_cast<long long>(n)*(n-1)*rounds>2000000)
            throw std::invalid_argument("use 2..500 nodes, 1..100 rounds, <= 2 million potential copies");
        std::vector<Robot> robots;
        std::vector<Obstacle> obstacles;
        std::vector<Traffic> traffic;
        MacConfig config;
        Tick end;
        if(scenario=="hidden" || scenario=="sensed") {
            robots={{{-50,0},{0,0},0.1},{{0,0},{0,0},0.1},{{50,0},{0,0},0.1}};
            config=isolated_config(); config.cca_dbm=scenario=="hidden" ? -57 : -65;
            traffic={{0,1,1,0,1,100},{10000,1,1,2,1,100}};
            end=300000;
        } else if(scenario=="crossing") {
            robots={{{0,0},{0,0},0.4},{{10,0},{0,0},0.4},{{5,-2},{0,1},0.4}};
            config.radio.sensitivity_dbm=-50;
            traffic={{0,100000000,41,0,1,256}};
            end=4200000000;
        } else {
            std::mt19937 rng(42);
            std::uniform_real_distribution<double> coord(0,50),angle(0,6.283185307179586);
            for(int i=0;i<n;++i) {
                const auto theta=angle(rng);
                robots.push_back({{coord(rng),coord(rng)},{std::cos(theta),std::sin(theta)},0.4});
                traffic.push_back({static_cast<Tick>(i)*100000000/n,100000000,
                                   static_cast<std::size_t>(rounds),static_cast<NodeId>(i),std::nullopt,256});
            }
            obstacles={{{15,15},1.5},{{35,25},2.0}};
            end=static_cast<Tick>(rounds)*100000000+300000000;
        }
        const World world(std::move(robots),std::move(obstacles));
        const auto exact=run(world,Method::Exact,config,traffic,end);
        const auto cached=run(world,Method::CertifiedCache,config,traffic,end);
        const auto common=std::min(exact.trace.size(),cached.trace.size());
        std::size_t mismatches=std::max(exact.trace.size(),cached.trace.size())-common;
        for(std::size_t i=0;i<common;++i) if(!equal(exact.trace[i],cached.trace[i])) ++mismatches;
        std::cout<<std::setprecision(10);
        std::cout<<"scenario="<<scenario<<",nodes="<<n<<",sim_seconds="<<seconds(end)<<",seed="<<config.seed<<'\n';
        std::cout<<"method,generated,started,completed,queue_dropped_packets,intended_copies,received_copies,"
                   "weak_copies,interference_copies,half_duplex_copies,queue_dropped_copies,pending_copies,"
                   "pdr_resolved,mean_delay_ms,goodput_bps,cca_busy_slots,backoff_slots,simultaneous_batches,"
                   "peak_active,geometry_queries,geometry_checks,cache_hits,events,wall_ms\n";
        print("exact",exact,end); print("cached",cached,end);
        // Compare event counters too, to catch unintended MAC scheduling changes.
        const bool same_schedule=exact.events==cached.events &&
            exact.mac.slot_events==cached.mac.slot_events &&
            exact.mac.cca_busy_slots==cached.mac.cca_busy_slots &&
            exact.mac.backoff_slots==cached.mac.backoff_slots &&
            exact.mac.difs_slots==cached.mac.difs_slots &&
            exact.mac.simultaneous_batches==cached.mac.simultaneous_batches &&
            exact.mac.simultaneous_transmissions==cached.mac.simultaneous_transmissions &&
            exact.mac.peak_active==cached.mac.peak_active;
        std::cout<<"delivery_mismatches="<<mismatches<<",same_schedule="<<same_schedule<<'\n';
        return mismatches || !same_schedule || exact.net.pending_copies() || cached.net.pending_copies() ? 1 : 0;
    } catch(const std::exception& e) {
        std::cerr<<e.what()<<'\n';
        return 2;
    }
}
