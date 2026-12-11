#include "amr/network.hpp"

#include <cmath>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <vector>

using namespace amr;
#define CHECK(x) do { if (!(x)) throw std::runtime_error("check failed: " #x); } while(false)

template<class F> void throws(F f) {
    bool ok=false;
    try { f(); } catch(const std::exception&) {ok=true;}
    CHECK(ok);
}

int main() {
    // Chronological events, deterministic tie order, nested same-time event.
    Simulator sim;
    std::vector<int> order;
    sim.schedule_at(20,[&]{order.push_back(3);});
    sim.schedule_at(10,[&]{order.push_back(1); sim.schedule_after(0,[&]{order.push_back(4);});});
    sim.schedule_at(10,[&]{order.push_back(2);});
    sim.run_until(9); CHECK(order.empty() && sim.now()==9 && sim.pending()==3);
    sim.run_until(10); CHECK((order==std::vector<int>{1,2,4}));
    CHECK(sim.executed()==3 && sim.pending()==1);
    sim.run_until(30); CHECK((order==std::vector<int>{1,2,4,3})); CHECK(sim.now()==30);
    throws([&]{sim.schedule_at(29,[]{});});
    throws([&]{sim.run_until(29);});
    throws([&]{sim.schedule_after(-1,[]{});});
    throws([&]{checked_add(std::numeric_limits<Tick>::max(),1);});
    throws([&]{duration_ticks(-0.1L);});
    throws([&]{duration_ticks(std::numeric_limits<long double>::infinity());});
    CHECK(duration_ticks(0.1e-9L)==1);
    sim.schedule_at(31,[&]{throws([&]{sim.run_until(31);});});
    sim.run_until(31);

    const World pair({{{0,0},{0,0},0.4},{{10,0},{0,0},0.4}});
    NetworkConfig config;
    config.bitrate_bps=8000; config.overhead_bytes=0;
    config.propagation_mps=1000; config.waiting_capacity=1;
    Network net(pair,Method::Exact,config);
    std::vector<Delivery> out;
    net.set_observer([&](const Delivery& d){out.push_back(d);});
    for(int i=0;i<3;++i) net.schedule_packet(0,0,1,100);
    net.run_until(0);
    CHECK(net.stats().generated_packets==3 && net.stats().started_packets==1);
    CHECK(net.stats().queue_dropped_packets==1 && net.stats().queue_dropped_copies==1);
    CHECK(net.stats().pending_copies()==2 && out.size()==1 && out[0].packet.id==2);
    CHECK(!out[0].received_dbm && out[0].outcome==Outcome::QueueFull);
    net.run_until(100000000);
    CHECK(net.stats().completed_packets==1 && net.stats().started_packets==2);
    CHECK(net.stats().received_copies==0);
    net.run_until(250000000);
    CHECK(net.stats().received_copies==2 && net.stats().pending_copies()==0);
    CHECK(out[1].packet.id==0 && out[1].completed==110000000);
    CHECK(out[2].packet.id==1 && out[2].completed==210000000);
    CHECK(net.stats().max_delay_ns==210000000);
    CHECK(std::abs(net.stats().mean_delay_ms()-160)<1e-9);
    CHECK(std::abs(net.stats().delivery_ratio()-2.0/3)<1e-12);
    CHECK(std::abs(net.stats().goodput_bps(net.now())-6400)<1e-9);
    throws([&]{net.schedule_packet(net.now(),0,0,1);});
    throws([&]{net.schedule_packet(net.now(),0,3,1);});
    throws([&]{net.schedule_packet(net.now(),0,1,0);});
    throws([&]{net.schedule_periodic(net.now(),0,1,0,1,1);});

    // A third robot crosses the ray. Identical transmission events and
    // every receive result must match between exact and cached.
    const World crossing({{{0,0},{0,0},0.4},{{10,0},{0,0},0.4},{{5,-2},{0,1},0.4}});
    config=NetworkConfig{}; config.sensitivity_dbm=-50;
    Network exact(crossing,Method::Exact,config), cache(crossing,Method::CertifiedCache,config);
    std::vector<Delivery> a,b;
    exact.set_observer([&](const Delivery& d){a.push_back(d);});
    cache.set_observer([&](const Delivery& d){b.push_back(d);});
    for(auto* n:{&exact,&cache}) {
        n->schedule_periodic(0,100000000,41,0,1,256);
        n->run_until(4200000000);
        CHECK(n->stats().generated_packets==41 && n->stats().completed_packets==41);
        CHECK(n->stats().received_copies==32 && n->stats().weak_copies==9);
        CHECK(n->stats().pending_copies()==0);
    }
    CHECK(a.size()==41 && a.size()==b.size());
    for(std::size_t i=0;i<a.size();++i) {
        CHECK(a[i].packet.id==b[i].packet.id && a[i].completed==b[i].completed);
        CHECK(a[i].receiver==b[i].receiver && a[i].outcome==b[i].outcome);
        CHECK(a[i].received_dbm==b[i].received_dbm);
        CHECK((a[i].outcome==Outcome::BelowSensitivity)==(i>=16 && i<=24));
    }
    CHECK(cache.geometry_stats().obstacle_checks<exact.geometry_stats().obstacle_checks);

    // Broadcast is one transmission, not N-1 independent transmissions.
    const World three({{{0,0},{0,0},0.1},{{1,0},{0,0},0.1},{{100,0},{0,0},0.1}});
    config=NetworkConfig{}; config.sensitivity_dbm=-50; config.waiting_capacity=0;
    Network broadcast(three,Method::Exact,config);
    broadcast.schedule_packet(0,0,std::nullopt,100);
    broadcast.schedule_packet(0,0,std::nullopt,100); // full queue
    broadcast.run_until(10000000);
    CHECK(broadcast.stats().generated_packets==2 && broadcast.stats().started_packets==1);
    CHECK(broadcast.stats().completed_packets==1 && broadcast.stats().intended_copies==4);
    CHECK(broadcast.stats().received_copies==1 && broadcast.stats().weak_copies==1);
    CHECK(broadcast.stats().queue_dropped_copies==2 && broadcast.stats().pending_copies()==0);
    CHECK(broadcast.stats().delivery_ratio()==0.25 && broadcast.geometry_stats().queries==2);

    // v0.2 deliberately does not model contention or half-duplex.
    Network independent(pair,Method::Exact);
    independent.schedule_packet(0,0,1,100);
    independent.schedule_packet(0,1,0,100);
    independent.run_until(10000000);
    CHECK(independent.stats().received_copies==2);
    std::cout<<"network tests passed\n";
}
