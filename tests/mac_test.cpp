#include "amr/mac.hpp"

#include <cmath>
#include <iostream>
#include <stdexcept>
#include <vector>

using namespace amr;
#define CHECK(x) do { if (!(x)) throw std::runtime_error("check failed: " #x); } while(false)

static MacConfig config() {
    MacConfig c;
    c.slot_ns=1000; c.difs_slots=0; c.cw=0;
    c.radio.bitrate_bps=8000000; c.radio.overhead_bytes=0;
    c.radio.loss.mobile_loss_db=0; c.radio.loss.static_loss_db=0;
    c.radio.sensitivity_dbm=-90; c.cca_dbm=-82; c.noise_dbm=-100;
    c.sinr_threshold_db=10;
    return c;
}

int main() {
    // Two hidden senders: 100 m apart; both 50 m from receiver.
    // Each is -54 dBm at receiver, -60 dBm at other sender.
    const World hidden({{{-50,0},{0,0},0.1},{{0,0},{0,0},0.1},{{50,0},{0,0},0.1}});
    auto c=config(); c.cca_dbm=-57;
    MacNetwork h(hidden,Method::Exact,c);
    std::vector<Delivery> out;
    h.set_observer([&](const Delivery& d){out.push_back(d);});
    h.schedule_packet(0,0,1,100);
    h.schedule_packet(10000,2,1,100); // not simultaneous; CCA cannot hear A
    h.run_until(200000);
    CHECK(out.size()==2 && h.stats().interference_copies==2);
    CHECK(h.stats().received_copies==0 && h.mac_stats().peak_active==2);
    CHECK(h.stats().pending_copies()==0 && h.mac_stats().cca_busy_slots==0);
    CHECK(out[0].min_sinr_db && *out[0].min_sinr_db<1);
    CHECK(out[1].min_sinr_db && *out[1].min_sinr_db<1);

    // Same packets, but the senders can sense one another. A nonzero DIFS
    // also enforces a guard after a partially busy slot.
    c.cca_dbm=-65; c.difs_slots=2;
    MacNetwork sense(hidden,Method::Exact,c);
    out.clear(); sense.set_observer([&](const Delivery& d){out.push_back(d);});
    sense.schedule_packet(0,0,1,101);
    sense.schedule_packet(10000,2,1,100);
    sense.run_until(300000);
    CHECK(out.size()==2 && sense.stats().received_copies==2);
    CHECK(sense.mac_stats().peak_active==1 && sense.mac_stats().cca_busy_slots>0);
    CHECK(out[1].completed>out[0].completed+100000);

    // Random countdown is frozen, not restarted, by busy slots.
    c=config(); c.cw=3; c.difs_slots=2; c.cca_dbm=-57;
    MacNetwork random_hidden(hidden,Method::Exact,c);
    c.cca_dbm=-65;
    MacNetwork random_sensed(hidden,Method::Exact,c);
    for(auto* m:{&random_hidden,&random_sensed}) {
        m->schedule_packet(0,0,1,100);
        m->schedule_packet(10000,2,1,100);
        m->run_until(300000);
    }
    CHECK(random_sensed.mac_stats().cca_busy_slots>0);
    CHECK(random_sensed.mac_stats().backoff_slots==random_hidden.mac_stats().backoff_slots);
    CHECK(random_sensed.stats().received_copies==2);
    CHECK(random_hidden.stats().interference_copies==2);

    // Same-slot decisions cannot serialize by insertion order. A third
    // node sees a collision; the two senders are individually half-duplex.
    const World triangle({{{0,0},{0,0},0.1},{{1,0},{0,0},0.1},{{0.5,1},{0,0},0.1}});
    c=config();
    MacNetwork simultaneous(triangle,Method::Exact,c);
    simultaneous.schedule_packet(0,0,std::nullopt,100);
    simultaneous.schedule_packet(0,1,std::nullopt,100);
    simultaneous.run_until(200000);
    CHECK(simultaneous.stats().received_copies==0);
    CHECK(simultaneous.stats().half_duplex_copies==2);
    CHECK(simultaneous.stats().interference_copies==2);
    CHECK(simultaneous.mac_stats().simultaneous_batches==1);
    CHECK(simultaneous.mac_stats().simultaneous_transmissions==2);
    CHECK(simultaneous.stats().pending_copies()==0);

    // Capture-like near/far test: both start together, desired near signal
    // survives even though the weaker interfering frame fails.
    const World nearfar({{{1,0},{0,0},0.1},{{0,0},{0,0},0.1},{{100,0},{0,0},0.1}});
    MacNetwork nf(nearfar,Method::Exact,c);
    nf.schedule_packet(0,0,1,100);
    nf.schedule_packet(0,2,1,100);
    nf.run_until(200000);
    CHECK(nf.stats().received_copies==1 && nf.stats().interference_copies==1);

    // Signal ending at exactly a slot boundary causes no overlap with
    // a hidden transmission that starts at that boundary.
    c=config(); c.cca_dbm=-57;
    MacNetwork boundary(hidden,Method::Exact,c);
    boundary.schedule_packet(0,0,1,10); // [1000,11000)
    boundary.schedule_packet(10000,2,1,10); // [11000,21000)
    boundary.run_until(30000);
    CHECK(boundary.stats().received_copies==2 && boundary.mac_stats().peak_active==1);

    // A short detectable frame ending inside a slot cannot count as an
    // idle slot. One sender must wait for the next idle interval.
    c=config(); c.radio.bitrate_bps=16000000;
    MacNetwork subslot(triangle,Method::Exact,c);
    std::vector<Delivery> short_frames;
    subslot.set_observer([&](const Delivery& d){short_frames.push_back(d);});
    subslot.schedule_packet(0,0,2,1);     // [1000,1500)
    subslot.schedule_packet(1000,1,2,1);  // earliest eligible slot 2000
    subslot.run_until(10000);
    CHECK(short_frames.size()==2 && short_frames[1].completed==3000+duration_ticks(8.0L/16000000));
    CHECK(subslot.mac_stats().cca_busy_slots==1);

    // FIFO, queue overflow and incremental-run accounting.
    c=config(); c.radio.waiting_capacity=1;
    MacNetwork queue(triangle,Method::Exact,c);
    for(int i=0;i<3;++i) queue.schedule_packet(0,0,std::nullopt,100);
    queue.run_until(0);
    CHECK(queue.stats().queue_dropped_packets==1 && queue.stats().queue_dropped_copies==2);
    CHECK(queue.stats().pending_copies()==4 && queue.stats().started_packets==0);
    queue.run_until(300000);
    CHECK(queue.stats().completed_packets==2 && queue.stats().received_copies==4);
    CHECK(queue.stats().pending_copies()==0 && queue.stats().intended_copies==6);

    // Existing geometry engine, stochastic backoff, and all reception
    // outcomes must remain deterministic between exact and cached modes.
    const World crossing({{{0,0},{0,0},0.4},{{10,0},{0,0},0.4},{{5,-2},{0,1},0.4}});
    c=MacConfig{}; c.radio.sensitivity_dbm=-50;
    MacNetwork exact(crossing,Method::Exact,c), cached(crossing,Method::CertifiedCache,c);
    std::vector<Delivery> a,b;
    exact.set_observer([&](const Delivery& d){a.push_back(d);});
    cached.set_observer([&](const Delivery& d){b.push_back(d);});
    for(auto* n:{&exact,&cached}) {
        n->schedule_periodic(0,100000000,41,0,1,256);
        n->run_until(4200000000);
        CHECK(n->stats().received_copies==33 && n->stats().weak_copies==8);
        CHECK(n->stats().pending_copies()==0 && n->mac_stats().backoff_slots>0);
    }
    CHECK(a.size()==41 && b.size()==a.size());
    for(std::size_t i=0;i<a.size();++i) {
        CHECK(a[i].packet.id==b[i].packet.id && a[i].completed==b[i].completed);
        CHECK(a[i].outcome==b[i].outcome && a[i].received_dbm==b[i].received_dbm);
        CHECK(a[i].min_sinr_db==b[i].min_sinr_db);
    }
    CHECK(cached.geometry_stats().obstacle_checks<exact.geometry_stats().obstacle_checks);
    std::cout<<"mac tests passed\n";
}
