#include "amr/network.hpp"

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
    NetworkStats stats;
    Stats geometry;
    std::uint64_t events;
    double elapsed_ms;
    std::vector<Delivery> deliveries;
};

Run run(const World& world, NetworkConfig config, Method method, bool crossing, int rounds, Tick end) {
    Network net(world,method,config);
    Run result{};
    net.set_observer([&](const Delivery& d){result.deliveries.push_back(d);});
    if (crossing) net.schedule_periodic(0,100000000,41,0,1,256);
    else {
        // Each radio emits one broadcast per round. Deterministic phase
        // offsets avoid a single simultaneous generation burst.
        for (NodeId i=0;i<world.size();++i)
            net.schedule_periodic(static_cast<Tick>(i)*100000000/static_cast<Tick>(world.size()),
                                  100000000,rounds,i,std::nullopt,256);
    }
    const auto start=std::chrono::steady_clock::now();
    net.run_until(end);
    result.elapsed_ms=std::chrono::duration<double,std::milli>(
        std::chrono::steady_clock::now()-start).count();
    result.stats=net.stats();
    result.geometry=net.geometry_stats();
    result.events=net.executed_events();
    return result;
}

bool equal(const Delivery& a,const Delivery& b) {
    return a.packet.id==b.packet.id && a.packet.source==b.packet.source &&
           a.packet.destination==b.packet.destination && a.packet.payload_bytes==b.packet.payload_bytes &&
           a.packet.generated==b.packet.generated && a.receiver==b.receiver &&
           a.completed==b.completed && a.outcome==b.outcome && a.received_dbm==b.received_dbm;
}
void print(const char* method,const Run& r,Tick end) {
    const auto& s=r.stats;
    std::cout<<method<<','<<s.generated_packets<<','<<s.started_packets<<','<<s.completed_packets<<','
             <<s.queue_dropped_packets<<','<<s.intended_copies<<','<<s.received_copies<<','
             <<s.weak_copies<<','<<s.queue_dropped_copies<<','<<s.pending_copies()<<','
             <<s.delivery_ratio()<<','<<s.mean_delay_ms()<<','<<s.goodput_bps(end)<<','
             <<r.geometry.queries<<','<<r.geometry.obstacle_checks<<','<<r.geometry.cache_hits<<','
             <<r.events<<','<<r.elapsed_ms<<'\n';
}
} // namespace

int main(int argc,char** argv) {
    using namespace amr;
    try {
        const std::string scenario=argc>1 ? argv[1] : "crossing";
        if (scenario!="crossing" && scenario!="fleet")
            throw std::invalid_argument("usage: amr_network_demo [crossing | fleet [nodes] [rounds]]");
        const bool crossing=scenario=="crossing";
        if ((crossing && argc>2) || argc>4) throw std::invalid_argument("unexpected arguments");
        const int n=crossing ? 3 : argc>2 ? std::stoi(argv[2]) : 100;
        const int rounds=crossing ? 41 : argc>3 ? std::stoi(argv[3]) : 10;
        if (n<2 || n>500 || rounds<1 || rounds>100 ||
            static_cast<long long>(n)*(n-1)*rounds>2000000)
            throw std::invalid_argument("use 2..500 nodes, 1..100 rounds, <= 2 million potential broadcast copies");
        std::vector<Robot> robots;
        std::vector<Obstacle> obstacles;
        NetworkConfig config;
        if (crossing) {
            robots={{{0,0},{0,0},0.4},{{10,0},{0,0},0.4},{{5,-2},{0,1},0.4}};
            config.sensitivity_dbm=-50;
        } else {
            std::mt19937 rng(42);
            std::uniform_real_distribution<double> coord(0,50),angle(0,6.283185307179586);
            for (int i=0;i<n;++i) {
                const auto theta=angle(rng);
                robots.push_back({{coord(rng),coord(rng)},{std::cos(theta),std::sin(theta)},0.4});
            }
            obstacles={{{15,15},1.5},{{35,25},2.0}};
        }
        const World world(std::move(robots),std::move(obstacles));
        const Tick end=static_cast<Tick>(rounds)*100000000+100000000;
        auto baseline=run(world,config,Method::Exact,crossing,rounds,end);
        auto cached=run(world,config,Method::CertifiedCache,crossing,rounds,end);
        const auto common=std::min(baseline.deliveries.size(),cached.deliveries.size());
        std::size_t mismatches=std::max(baseline.deliveries.size(),cached.deliveries.size())-common;
        for(std::size_t i=0;i<common;++i) if(!equal(baseline.deliveries[i],cached.deliveries[i])) ++mismatches;
        std::cout<<std::setprecision(10);
        std::cout<<"scenario="<<scenario<<",nodes="<<n<<",sim_seconds="<<seconds(end)<<'\n';
        std::cout<<"method,generated,started,completed,queue_dropped_packets,intended_copies,received_copies,"
                   "weak_copies,queue_dropped_copies,pending_copies,pdr_resolved,mean_delay_ms,goodput_bps,"
                   "geometry_queries,geometry_checks,cache_hits,events,wall_ms\n";
        print("exact",baseline,end);
        print("cached",cached,end);
        std::cout<<"delivery_mismatches="<<mismatches<<'\n';
        if(crossing) {
            std::cout<<"below_sensitivity_tx_times_s=";
            bool first=true;
            for(const auto& d:cached.deliveries) if(d.outcome==Outcome::BelowSensitivity) {
                if(!first) std::cout<<',';
                first=false;
                // Crossing has no sender queue, so generation equals start.
                std::cout<<seconds(d.packet.generated);
            }
            std::cout<<'\n';
        }
        return mismatches || baseline.stats.pending_copies() || cached.stats.pending_copies() ? 1 : 0;
    } catch(const std::exception& e) {
        std::cerr<<e.what()<<'\n';
        return 2;
    }
}
