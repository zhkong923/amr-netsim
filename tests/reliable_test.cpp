#include "amr/mac.hpp"
#include <iostream>
#include <stdexcept>
#include <vector>
using namespace amr;
#define CHECK(x) do { if(!(x)) throw std::runtime_error("check failed: " #x); } while(false)

static MacConfig reliable() {
    MacConfig c;
    c.ack_enabled=true; c.retry_limit=2; c.cw=0; c.cw_max=3;
    c.slot_ns=1000; c.difs_slots=0; c.sifs_ns=16000; c.ack_bytes=14;
    c.radio.bitrate_bps=8000000; c.radio.overhead_bytes=0;
    c.radio.sensitivity_dbm=-90; c.noise_dbm=-110;
    return c;
}

int main() {
    const World clear({{{0,0},{},0.1},{{10,0},{},0.1}});
    auto c=reliable();
    MacNetwork link(clear,Method::Exact,c);
    std::vector<Delivery> deliveries; std::vector<Attempt> attempts;
    link.set_observer([&](const Delivery& d){deliveries.push_back(d);});
    link.set_attempt_observer([&](const Attempt& a){attempts.push_back(a);});
    link.schedule_packet(0,0,1,100);
    link.run_until(101000); // payload decoded, ACK pending
    CHECK(link.stats().received_copies==1 && link.stats().pending_copies()==0);
    CHECK(link.unfinished_packets()==1 && link.stats().completed_packets==0);
    link.run_until(200000);
    CHECK(attempts.size()==2 && attempts[0].start==1000 && attempts[0].end==101000);
    CHECK(!attempts[0].ack && attempts[1].ack && attempts[1].start==117000 && attempts[1].end==131000);
    CHECK(attempts[1].source==1 && attempts[1].receiver==0);
    CHECK(link.unfinished_packets()==0 && link.mac_stats().ack_received==1 && link.mac_stats().retries==0);

    // Every data attempt fails: one terminal receiver-copy, no control frame,
    // and contention windows are 0, 1, 3, then reset for the next packet.
    const World blocked({{{0,0},{},0.1},{{10,0},{},0.1}},{{{5,0},1}});
    c.radio.loss.static_loss_db=100;
    MacNetwork weak(blocked,Method::Exact,c);
    deliveries.clear();attempts.clear();
    weak.set_observer([&](const Delivery& d){deliveries.push_back(d);});
    weak.set_attempt_observer([&](const Attempt& a){attempts.push_back(a);});
    weak.schedule_packet(0,0,1,100); weak.schedule_packet(0,0,1,100);
    weak.run_until(2000000);
    CHECK(deliveries.size()==2 && weak.stats().weak_copies==2 && weak.stats().started_packets==2);
    CHECK(weak.mac_stats().data_attempts==6 && weak.mac_stats().retries==4 && weak.mac_stats().ack_attempts==0);
    CHECK(weak.mac_stats().retry_exhausted==2 && weak.mac_stats().ack_timeouts==6);
    CHECK(attempts.size()==6 && attempts[0].cw==0 && attempts[1].cw==1 && attempts[2].cw==3 && attempts[3].cw==0);

    // Artificial fast blocker crosses only at ACK start (not data start).
    // The first payload is delivered, reverse ACK fails, retry duplicates are
    // suppressed, second ACK succeeds. Geometry freezes at frame start.
    const World moving({{{0,0},{},0.1},{{10,0},{},0.1},{{5,-1.18},{0,10000},0.05}});
    c=reliable();c.radio.loss.mobile_loss_db=100;
    MacNetwork duplicate(moving,Method::Exact,c), cached(moving,Method::WitnessCache,c);
    deliveries.clear();attempts.clear();std::vector<Attempt> comparison;
    duplicate.set_observer([&](const Delivery& d){deliveries.push_back(d);});
    duplicate.set_attempt_observer([&](const Attempt& a){attempts.push_back(a);});
    cached.set_attempt_observer([&](const Attempt& a){comparison.push_back(a);});
    for(auto* net:{&duplicate,&cached}) {
        net->schedule_packet(0,0,1,100);
        net->run_until(500000);
        CHECK(net->stats().received_copies==1 && net->stats().completed_packets==1);
        CHECK(net->mac_stats().data_attempts==2 && net->mac_stats().duplicate_data==1);
        CHECK(net->mac_stats().ack_attempts==2 && net->mac_stats().ack_failed==1 &&
              net->mac_stats().ack_received==1 && net->mac_stats().ack_timeouts==1);
    }
    CHECK(attempts==comparison && attempts.size()==4 && attempts[1].outcome==Outcome::BelowSensitivity);
    CHECK(deliveries.size()==1 && deliveries[0].completed==101000);

    // ACK exhausted does not retroactively turn a received payload into a loss.
    c.retry_limit=0;
    MacNetwork unconfirmed(moving,Method::Exact,c);
    unconfirmed.schedule_packet(0,0,1,100);
    unconfirmed.run_until(500000);
    CHECK(unconfirmed.stats().received_copies==1 && unconfirmed.mac_stats().retry_exhausted==1 &&
          unconfirmed.mac_stats().ack_received==0 && unconfirmed.unfinished_packets()==0);

    // SIFS ACK and a contending data frame start on the same slot. The
    // contender sees preceding idle energy, not energy from the new ACK.
    const World four({{{0,0},{},0.1},{{10,0},{},0.1},{{10,1},{},0.1},{{0,1},{},0.1}});
    c=reliable(); c.retry_limit=0;
    MacNetwork boundary(four,Method::Exact,c);
    attempts.clear();
    boundary.set_attempt_observer([&](const Attempt& a){attempts.push_back(a);});
    boundary.schedule_packet(0,0,1,100);
    boundary.schedule_packet(116000,2,3,100);
    boundary.run_until(500000);
    bool same_time_data=false,same_time_ack=false;
    for(const auto& a:attempts) {
        if(!a.ack && a.source==2 && a.start==117000) same_time_data=true;
        if(a.ack && a.source==1 && a.start==117000 && a.outcome==Outcome::Interference) same_time_ack=true;
    }
    CHECK(same_time_data && same_time_ack && boundary.unfinished_packets()==0);

    // ACK enabled does not change broadcast semantics or create ACK storms.
    c=reliable();
    MacNetwork broadcast(clear,Method::Exact,c);
    broadcast.schedule_packet(0,0,std::nullopt,100);
    broadcast.run_until(200000);
    CHECK(broadcast.stats().received_copies==1 && broadcast.mac_stats().ack_attempts==0 &&
          broadcast.mac_stats().retries==0 && broadcast.mac_stats().data_attempts==1);
    std::cout<<"reliable MAC tests passed\n";
}
