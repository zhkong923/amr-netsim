#include "amr/scenario.hpp"
#include <iostream>
#include <random>
#include <stdexcept>
using namespace amr;
#define CHECK(x) do { if(!(x)) throw std::runtime_error("check failed: " #x); } while(false)

void compare(const World& w) {
    Evaluator e(w,Method::Exact),c(w,Method::CertifiedCache),
              i(w,Method::IndexedExact),ic(w,Method::IndexedCache);
    std::mt19937 rng(17);
    for(int step=0;step<110;++step) {
        const double t=step<100?step*0.025:(110-step)*0.1;
        for(int k=0;k<200;++k) {
            const auto a=rng()%w.size(),b=rng()%w.size();
            if(a==b) continue;
            const auto ref=e.query(a,b,t);
            CHECK(ref==c.query(b,a,t));
            CHECK(ref==i.query(a,b,t));
            CHECK(ref==ic.query(b,a,t));
        }
    }
    CHECK(i.stats().index_builds==2);
    CHECK(i.stats().index_refits>0);
    CHECK(ic.stats().cache_hits>0);
    CHECK(ic.stats().obstacle_checks<=i.stats().obstacle_checks);
}
void network_compare(const Scenario& scene) {
    std::vector<Delivery> ref;
    std::uint64_t events=0;
    for(auto m:{Method::Exact,Method::CertifiedCache,Method::IndexedExact,Method::IndexedCache}) {
        MacNetwork network(scene.world,m,scene.mac);
        std::size_t count=0;
        network.set_observer([&](const Delivery& d) {
            if(m==Method::Exact) ref.push_back(d);
            else {
                CHECK(count<ref.size());
                const auto& r=ref[count];
                CHECK(d.packet.id==r.packet.id && d.packet.source==r.packet.source &&
                    d.packet.destination==r.packet.destination && d.packet.payload_bytes==r.packet.payload_bytes &&
                    d.packet.generated==r.packet.generated && d.receiver==r.receiver &&
                    d.completed==r.completed && d.outcome==r.outcome && d.received_dbm==r.received_dbm &&
                    d.min_sinr_db==r.min_sinr_db && d.transmission_started==r.transmission_started &&
                    d.blockage==r.blockage);
            }
            ++count;
        });
        schedule_traffic(network,scene); network.run_until(scene.duration);
        CHECK(count==ref.size());
        CHECK(network.stats().pending_copies()==0);
        if(m==Method::Exact) events=network.executed_events();
        else CHECK(network.executed_events()==events);
    }
}
int main(int argc,char** argv) {
    std::mt19937 rng(123);
    std::uniform_real_distribution<double> pos(-20,20),vel(-2,2),rad(0,1);
    for(int trial=0;trial<5;++trial) {
        std::vector<Robot> robots;
        std::vector<Obstacle> discs;
        std::vector<Polygon> polys;
        for(int j=0;j<32;++j) {
            Vec2 p{pos(rng),pos(rng)};
            robots.push_back({p,{},rad(rng),{{0.7,{p.x+vel(rng),p.y+vel(rng)}},
                {1.5,{p.x+vel(rng),p.y+vel(rng)}}}});
        }
        for(int j=0;j<8;++j) {
            const double x=pos(rng),y=pos(rng);
            discs.push_back({{x,y},rad(rng)});
            polys.push_back({{{x+1,y},{x+3,y},{x+3,y+0.5},{x+1,y+0.5}}});
        }
        compare(World(std::move(robots),std::move(discs),std::move(polys)));
    }
    for(double offset:{-1e-8,-1e-10,0.0,1e-10,1e-8}) {
        World w({{{0,0},{},.4},{{10,0},{},.4},{{5,.4+offset},{},.4}},
            {},{{{{2,offset},{3,offset},{3,1},{2,1}}}});
        Evaluator e(w,Method::Exact),i(w,Method::IndexedExact),ic(w,Method::IndexedCache);
        const auto r=e.query(0,1,0);
        CHECK(r==i.query(0,1,0));CHECK(r==ic.query(0,1,0));CHECK(r==ic.query(1,0,1));
    }
    World empty({{{1,1},{},0},{{1,1},{},0}});
    Evaluator i(empty,Method::IndexedExact),ic(empty,Method::IndexedCache);
    CHECK(!i.query(0,1,0).blocked());CHECK(!ic.query(0,1,0).blocked());
    CHECK(!ic.query(1,0,100).blocked());CHECK(ic.stats().cache_hits==1);
    for(int j=1;j<argc;++j) network_compare(load_scenario(std::string(argv[j])));
    std::cout<<"spatial and full-delivery comparison tests passed\n";
}
