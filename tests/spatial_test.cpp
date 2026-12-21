#include "amr/scenario.hpp"
#include <iostream>
#include <random>
#include <stdexcept>
using namespace amr;
#define CHECK(x) do { if(!(x)) throw std::runtime_error("check failed: " #x); } while(false)

void compare(const World& w) {
    Evaluator e(w,Method::Exact),c(w,Method::CertifiedCache),
              i(w,Method::IndexedExact),ic(w,Method::IndexedCache),
              sc(w,Method::SplitCache),wc(w,Method::WitnessCache),
              swept(w,Method::WitnessCache,default_certificate_slots,true,.1),
              swept_index(w,Method::IndexedExact,default_certificate_slots,true,.1),
              reused(w,Method::WitnessCache,default_certificate_slots,true,.1,.2),
              fast(w,Method::WitnessCache,default_certificate_slots,true,.1,.2,true),
              fast_index(w,Method::IndexedExact,default_certificate_slots,true,.1,0,true);
    LossModel loss; loss.obstruction_model=1; loss.static_loss_db_per_m=2.3; loss.mobile_loss_db_per_m=4.1;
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
            CHECK(ref==swept.query(a,b,t));
            CHECK(ref==swept_index.query(b,a,t));
            CHECK(ref==reused.query(b,a,t));
            CHECK(ref==fast.query(b,a,t));
            CHECK(ref==fast_index.query(a,b,t));
            if(k%4==0) {
                const auto expected=loss.received_on_link_dbm(20,w,a,b,t,ref);
                CHECK(expected==e.material_power(loss,20,a,b,t,ref));
                CHECK(expected==i.material_power(loss,20,b,a,t,ref));
                CHECK(expected==ic.material_power(loss,20,a,b,t,ref));
                CHECK(expected==sc.material_power(loss,20,b,a,t,ref));
                CHECK(expected==wc.material_power(loss,20,a,b,t,ref));
                CHECK(expected==swept.material_power(loss,20,b,a,t,ref));
                CHECK(expected==swept_index.material_power(loss,20,a,b,t,ref));
                CHECK(expected==reused.material_power(loss,20,b,a,t,ref));
                CHECK(expected==fast.material_power(loss,20,a,b,t,ref));
                CHECK(expected==fast_index.material_power(loss,20,b,a,t,ref));
            }
        }
    }
    CHECK(i.stats().material_box_tests>0);
    CHECK(i.stats().material_chord_tests<e.stats().material_chord_tests);
    CHECK(i.stats().index_builds==2);
    CHECK(i.stats().index_refits>0);
    CHECK(swept_index.stats().index_refits<i.stats().index_refits);
    CHECK(ic.stats().cache_hits>0);
    CHECK(ic.stats().obstacle_checks<=i.stats().obstacle_checks);
}
void network_compare(const Scenario& scene) {
    std::vector<Delivery> ref;
    std::vector<Attempt> attempt_ref;
    MacStats mac_ref;
    std::uint64_t events=0;
    for(double sweep:{0.,.02,.1}) for(bool fast:{false,true}) for(auto m:{Method::Exact,Method::CertifiedCache,Method::IndexedExact,Method::IndexedCache,Method::SplitCache,Method::WitnessCache}) {
        if((sweep>0||fast) && m!=Method::IndexedExact && m!=Method::WitnessCache) continue;
        auto config=scene.mac; config.fast_bvh=fast; config.shared_channel_sum=fast; config.binary_power_cache=fast;
        MacNetwork network(scene.world,m,config,default_certificate_slots,true,sweep,sweep);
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
                {1.5,{p.x+vel(rng),p.y+vel(rng)}}},MaterialLoss{j*0.17,j*.13}});
        }
        for(int j=0;j<8;++j) {
            const double x=pos(rng),y=pos(rng);
            discs.push_back({{x,y},rad(rng),MaterialLoss{j*.33,j*.19}});
            polys.push_back({{{x+1,y},{x+3,y},{x+3,y+0.5},{x+1,y+0.5}},MaterialLoss{j*.07,j*.23}});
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
    // Fast ordinary-scale boxes and mandatory extended-precision fallback.
    // Include near-grazing, tiny directions and large translations.
    for(double shift:{0.,1e6,1e9,1e12}) for(double off:{-1e-7,0.,1e-7}) {
        World w({{{shift,shift},{},.1},{{shift+10,shift},{},.1},
                 {{shift+5,shift+.4+off},{0,.01},.4},{{shift+1e-8,shift},{},.1}},
                {{{shift+5,shift+.5+off},.5}});
        Evaluator exact(w,Method::Exact), fast(w,Method::WitnessCache,1,true,.1,.2,true);
        LossModel l;l.obstruction_model=1;l.static_loss_db_per_m=3;l.mobile_loss_db_per_m=5;
        for(double t:{0.,.000001,.1,.3,0.}) for(std::size_t b:{1u,3u}) {
            const auto r=exact.query(0,b,t);
            CHECK(r==fast.query(b,0,t));
            CHECK(exact.material_power(l,20,0,b,t,r)==fast.material_power(l,20,b,0,t,r));
        }
    }
    // Multiple blockers, different materials, tangency, coincident endpoints
    // and moving overlap. Sorted candidate IDs must give identical power
    // even when the first Boolean witness remains valid.
    {
        World w({{{0,0},{},.4},{{10,0},{},.4},{{5,0},{0,1},.7,{},MaterialLoss{7.1,2.9}},
                 {{7,0},{},.5,{},MaterialLoss{2.7,1.3}},{{0,0},{},.4}},
                 {{{1,0},.3,MaterialLoss{3.5,.7}},{{2,1},1,MaterialLoss{99,99}}},
                 {{{{3,-1},{4,-1},{4,1},{3,1}},MaterialLoss{8.5,1.8}}});
        LossModel l;l.obstruction_model=1;
        Evaluator scan(w,Method::WitnessCache,1,false), indexed(w,Method::WitnessCache,1,true);
        for(double t:{0.,0.1,0.7,0.8,1.,0.3,0.}) for(std::size_t b:{1u,4u}) {
            auto ref=scan.query(0,b,t); CHECK(ref==indexed.query(b,0,t));
            CHECK(scan.material_power(l,20,0,b,t,ref)==indexed.material_power(l,20,b,0,t,ref));
        }
        CHECK(scan.stats().material_box_tests==0);
        CHECK(indexed.stats().material_box_tests>0);
    }
    // A moving obstacle enters and exits while another maintains the Boolean
    // blockage. Candidate reuse must detect its varying chord contribution.
    {
        World w({{{0,0},{},.4},{{10,0},{},.4},{{3,0},{},.5},
                 {{7,-2},{0,4},.5,{},MaterialLoss{17,3}}});
        LossModel l;l.obstruction_model=1;
        Evaluator ref(w,Method::Exact), opt(w,Method::WitnessCache,1,true,.2,1.);
        double prior=0;
        for(double t:{0.,.5,.9,1.,.5,0.}) {
            const auto state=ref.query(0,1,t);CHECK(state==opt.query(1,0,t));
            const auto expected=ref.material_power(l,20,0,1,t,state);
            CHECK(expected==opt.material_power(l,20,1,0,t,state));
            if(t==.5) CHECK(expected!=prior);
            prior=expected;
        }
        CHECK(opt.stats().material_candidate_hits>0);
        CHECK(opt.stats().material_candidate_misses>1);
    }
    // Candidate sets that exceed the bounded storage are never truncated.
    {
        std::vector<Robot> robots{{{0,0},{},.1},{{100,0},{},.1}};
        for(int j=1;j<=40;++j) robots.push_back({{2.*j,0},{},.3});
        World w(std::move(robots));LossModel l;l.obstruction_model=1;
        Evaluator ref(w,Method::Exact),opt(w,Method::WitnessCache,1,true,.1,.2);
        const auto state=ref.query(0,1,0);CHECK(state==opt.query(0,1,0));
        CHECK(ref.material_power(l,20,0,1,0,state)==opt.material_power(l,20,0,1,0,state));
        CHECK(opt.stats().material_candidate_oversize==1);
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
