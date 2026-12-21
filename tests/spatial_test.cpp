#include "amr/scenario.hpp"
#include <iostream>
#include <random>
#include <stdexcept>
using namespace amr;
#define CHECK(x) do { if(!(x)) throw std::runtime_error("check failed: " #x); } while(false)

void compare(const World& w) {
    Evaluator e(w,Method::Exact),c(w,Method::CertifiedCache),
              i(w,Method::IndexedExact),ic(w,Method::IndexedCache),
              sc(w,Method::SplitCache),wc(w,Method::WitnessCache);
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
            CHECK(ref==sc.query(a,b,t));
            CHECK(ref==wc.query(b,a,t));
        }
    }
    CHECK(i.stats().index_builds==2);
    CHECK(i.stats().index_refits>0);
    CHECK(ic.stats().cache_hits>0);
    CHECK(ic.stats().obstacle_checks<=i.stats().obstacle_checks);
}
void network_compare(const Scenario& scene) {
    std::vector<Delivery> ref;
    std::vector<Attempt> attempt_ref;
    MacStats mac_ref;
    std::uint64_t events=0;
    for(auto m:{Method::Exact,Method::CertifiedCache,Method::IndexedExact,Method::IndexedCache,Method::SplitCache,Method::WitnessCache}) {
        MacNetwork network(scene.world,m,scene.mac);
        std::size_t count=0,attempt_count=0;
        network.set_attempt_observer([&](const Attempt& a) {
            if(m==Method::Exact) attempt_ref.push_back(a);
            else {CHECK(attempt_count<attempt_ref.size()); CHECK(a==attempt_ref[attempt_count]);}
            ++attempt_count;
        });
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
        CHECK(network.unfinished_packets()==0);
        CHECK(attempt_count==attempt_ref.size());
        if(m==Method::Exact) {events=network.executed_events(); mac_ref=network.mac_stats();}
        else {CHECK(network.executed_events()==events); CHECK(mac_ref.recovery_equals(network.mac_stats()));}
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
    // Static and mobile occlusion change independently. A fast unrelated
    // robot must not shorten a blocked mobile witness certificate.
    const World changing({{{0,0},{0,1},.4},{{10,0},{0,1},.4},
        {{5,0},{0,.5},.4},{{8,8},{1,0},.4}}, {},
        {{{{2,-.5},{3,-.5},{3,.5},{2,.5}}}});
    Evaluator ex(changing,Method::Exact),ss(changing,Method::SplitCache),ww(changing,Method::WitnessCache);
    for(int j=0;j<=400;++j) {
        const double t=j*.005;
        const auto r=ex.query(0,1,t);
        CHECK(r==ss.query(1,0,t));CHECK(r==ww.query(0,1,t));
        if(j==0) CHECK(r.static_blocked&&r.mobile_blocked);
        if(j==120) CHECK(!r.static_blocked&&r.mobile_blocked);
        if(j==400) CHECK(!r.blocked());
    }
    CHECK(ss.stats().blocked_hits>0);
    CHECK(ww.stats().witness_hits>0);
    CHECK(ww.stats().static_hits>0&&ww.stats().mobile_hits>0);
    // Backward queries cannot reuse a future certificate.
    CHECK(ex.query(0,1,0)==ww.query(0,1,0));
    // When the old blocker leaves, the full BVH must find another blocker.
    const World handoff({{{0,0},{},.4},{{10,0},{},.4},{{3,0},{0,1},.4},
                         {{7,-1},{0,1},.4}});
    Evaluator he(handoff,Method::Exact),hw(handoff,Method::WitnessCache);
    for(double t:{0.,.1,1.,2.,0.}) {
        const auto r=he.query(0,1,t);
        CHECK(r==hw.query(1,0,t));
        if(t==1.) CHECK(r.mobile_blocked);
        if(t==2.) CHECK(!r.mobile_blocked);
    }
    CHECK(hw.stats().witness_tests>hw.stats().witness_hits);
    // Tangency, endpoint-inside polygon, zero-speed grazing; both variants.
    for(double offset:{-1e-8,-1e-10,0.0,1e-10,1e-8}) {
        World w({{{0,0},{0,1},.4},{{10,0},{0,1},.4},{{5,.4+offset},{},.4}},
            {},{{{{-1,offset},{3,offset},{3,1},{-1,1}}}});
        Evaluator ref(w,Method::Exact),s(w,Method::SplitCache),c(w,Method::WitnessCache);
        for(double t:{0.,1e-10,1e-9,1e-8,.1,.4,1.,2.,0.}) {
            const auto r=ref.query(0,1,t);
            CHECK(r==s.query(0,1,t));CHECK(r==c.query(1,0,t));
        }
    }
    // Deliberately force two different unordered links into one slot.
    // Replacement must discard, never reuse, the old witness.
    const World collision({{{0,0},{},.4},{{10,0},{},.4},{{5,0},{},.4}});
    Evaluator ce(collision,Method::Exact),cc(collision,Method::WitnessCache,1);
    for(auto ab:{std::pair<std::size_t,std::size_t>{0,1},{0,2},{1,0},{0,1}}) {
        CHECK(ce.query(ab.first,ab.second,0)==cc.query(ab.first,ab.second,0));
    }
    CHECK(cc.stats().certificate_slots==1);
    CHECK(cc.stats().certificate_empty==1);
    CHECK(cc.stats().certificate_replacements==2);
    CHECK(cc.stats().certificate_key_hits==1);
    for(int j=1;j<argc;++j) {
        auto scene=load_scenario(std::string(argv[j]));
        network_compare(scene);
        // Cross-feature interaction: cumulative material propagation and
        // physical ACK/retry must preserve ordered logical AND control traces.
        scene.mac.ack_enabled=true;
        scene.mac.radio.loss.obstruction_model=1;
        network_compare(scene);
    }
    std::cout<<"spatial and full-delivery comparison tests passed\n";
}
