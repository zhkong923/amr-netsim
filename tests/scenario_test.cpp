#include "amr/scenario.hpp"

#include <cmath>
#include <iostream>
#include <sstream>
#include <stdexcept>

using namespace amr;
#define CHECK(x) do { if (!(x)) throw std::runtime_error("check failed: " #x); } while(false)
template<class F> void rejects(F f) {
    bool failed=false;
    try { f(); } catch(const std::exception&) { failed=true; }
    CHECK(failed);
}

int main() {
    const World polygons({{{0,0},{},0.1},{{4,0},{},0.1}}, {},
                         {{{{1,-1},{1,1},{3,1},{3,-1}}}}); // clockwise
    const auto& p=polygons.polygons().front();
    CHECK(distance_to_polygon({0,0},{4,0},p)==0);
    CHECK(distance_to_polygon({1,-1},{3,-1},p)==0); // collinear boundary
    CHECK(distance_to_polygon({2,0},{2,0},p)==0); // degenerate ray inside
    CHECK(distance_to_polygon({0,1},{1,1},p)==0); // corner tangent
    CHECK(std::abs(distance_to_polygon({0,2},{4,2},p)-1)<1e-12);
    CHECK(std::abs(distance_to_polygon({0,0},{0,0},p)-1)<1e-12);
    CHECK(std::abs(distance_to_polygon({0,2},{0,3},p)-std::sqrt(2.0))<1e-12);
    Evaluator e(polygons,Method::Exact);
    CHECK(e.query(0,1,0).static_blocked);
    rejects([]{World({{{0,0},{},0.1},{{4,0},{},0.1}}, {}, {{{{0,0},{2,2},{0,2},{2,0}}}});});
    rejects([]{World({{{0,0},{},0.1},{{4,0},{},0.1}}, {}, {{{{0,0},{2,0},{1,1},{2,2},{0,2}}}});});
    rejects([]{World({{{0,0},{},0.1},{{4,0},{},0.1}}, {}, {{{{0,0},{1,0},{2,0},{0,2}}}});});
    rejects([]{World({{{0,0},{},0.1,{{1,{1,0}},{1,{2,0}}}},{{4,0},{},0.1}});});
    rejects([]{World({{{0,0},{1,0},0.1,{{1,{1,0}}}},{{4,0},{},0.1}});});

    // Third party initially stationary, then moves faster and turns.
    // Old instantaneous-speed caching would fail this case.
    const World turning({{{0,0},{},0.4},{{10,0},{},0.4},
        {{5,2},{},0.4,{{1,{5,2}},{2,{5,-2}},{3,{8,-2}},{4,{8,2}}}}});
    CHECK(turning.max_speed()==4 && turning.speed_bound(2)==4);
    CHECK(turning.position(2,0.5).y==2);
    CHECK(std::abs(turning.position(2,1.5).y)<1e-12);
    CHECK(turning.position(2,3).x==8 && turning.position(2,5).y==2);
    Evaluator exact(turning,Method::Exact),cache(turning,Method::CertifiedCache);
    CHECK(!cache.query(0,1,0).blocked());
    CHECK(cache.query(0,1,1.5).mobile_blocked);
    for(int k=0;k<=500;++k) {
        const auto t=k*0.01;
        CHECK(exact.query(0,1,t)==cache.query(1,0,t));
    }
    CHECK(cache.stats().cache_hits>0);
    // Endpoints accelerate after a stationary pause; shelf clearance changes.
    const World endpoint({{{0,0},{},0.1,{{1,{0,0}},{2,{0,2}}}},
                          {{4,0},{},0.1,{{1,{4,0}},{2,{4,2}}}}},
                         {},{{{{1,1},{3,1},{3,3},{1,3}}}});
    Evaluator ee(endpoint,Method::Exact),ec(endpoint,Method::CertifiedCache);
    CHECK(!ec.query(0,1,0).blocked());
    CHECK(ec.query(0,1,1.75).static_blocked);
    for(int k=0;k<=300;++k) CHECK(ee.query(0,1,k*0.01)==ec.query(0,1,k*0.01));

    const std::string input=
        "map 20 10\nduration 2\nsample 0.1\nset cw 0\nset difs_slots 0\n"
        "robot 0 0.4 1 5\nrobot 1 0.4 10 5\nwaypoint 1 1 11 5\n"
        "rect 4 2 6 3\npolygon 3 12 1 14 1 13 2\ndisc 18 7 1\n"
        "traffic 0 1 0 0.2 4 256\n";
    std::istringstream in(input);
    auto scene=load_scenario(in);
    CHECK(scene.world.size()==2 && scene.world.polygons().size()==2 && scene.world.obstacles().size()==1);
    CHECK(scene.duration==2000000000 && scene.mac.cw==0 && scene.traffic.size()==1);
    CHECK(scene.world.position(1,1.5).x==11);
    MacNetwork net(scene.world,Method::CertifiedCache,scene.mac);
    std::vector<Delivery> out;
    net.set_observer([&](const Delivery& d){out.push_back(d);});
    schedule_traffic(net,scene); net.run_until(scene.duration);
    CHECK(out.size()==4 && net.stats().pending_copies()==0);
    for(const auto& d:out) {
        CHECK(d.transmission_started && d.blockage && !d.blockage->blocked());
        CHECK(d.completed>*d.transmission_started && *d.transmission_started>=d.packet.generated);
    }
    std::istringstream accelerated(input+"set bvh_sweep_ms 10\nset material_cache_ms 250\nset fast_bvh 1\nset shared_channel_sum 1\nset binary_power_cache 1\n");
    auto optimized=load_scenario(accelerated);
    CHECK(optimized.mac.bvh_sweep_ms==10 && optimized.mac.material_cache_ms==250 && optimized.mac.fast_bvh && optimized.mac.shared_channel_sum && optimized.mac.binary_power_cache);
    MacNetwork fast(optimized.world,Method::CertifiedCache,optimized.mac);
    schedule_traffic(fast,optimized); fast.run_until(optimized.duration);
    CHECK(fast.stats().received_copies==net.stats().received_copies);
    for(const auto* bad:{"unknown 0\n","set cw -1\n","set seed -1\n","set cw 2\n",
                         "set slot_ns 0\n","set bvh_sweep_ms -1\n","set material_cache_ms 1001\n","set fast_bvh 2\n","set shared_channel_sum 2\n","set binary_power_cache 2\n","robot 7 0.4 1 1\n","waypoint 1 0 4 4\n",
                         "traffic 0 0 0 0.1 1 256\n","traffic 0 1 0 0.1 100 256\n",
                         "rect 2 2 1 3\n","map 5 5\n",
                         "set obstruction_model 2\n","set static_loss_db_per_m -1\n",
                         "rect 1 1 2 2 -1 3\n","disc 2 2 1 2\n"}) {
        rejects([&]{std::istringstream invalid(input+bad);(void)load_scenario(invalid);});
    }
    std::cout<<"scenario tests passed\n";
}
