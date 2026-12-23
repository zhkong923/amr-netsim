#include "amr/mac.hpp"
#include <stdexcept>
#include <vector>
using namespace amr;
#define CHECK(x) do {if(!(x)) throw std::runtime_error("check failed: " #x);} while(false)
int main() {
    const World world({{{0,0},{},.1},{{10,0},{},.1},{{20,0},{},.1}});
    MacConfig c; c.dcf_idle_access=true; c.slot_ns=1000; c.difs_slots=2;
    c.cw=15; c.radio.bitrate_bps=8000000; c.radio.overhead_bytes=0;
    c.radio.sensitivity_dbm=-90; c.noise_dbm=-110;
    auto run=[&](Method method, bool simultaneous) {
        MacNetwork net(world,method,c);
        std::vector<Attempt> records;
        net.set_attempt_observer([&](const Attempt& a){records.push_back(a);});
        net.schedule_packet(100000,0,1,100);
        net.schedule_packet(simultaneous?100000:110000,2,1,100);
        net.run_until(1000000);
        CHECK(records.size()==2 && net.unfinished_packets()==0);
        CHECK(records[0].start==103000);
        if(simultaneous) {
            CHECK(records[1].start==records[0].start);
            CHECK(net.stats().received_copies==0);
        } else {
            CHECK(records[1].start>=records[0].end+2000);
            CHECK(net.stats().received_copies==2);
        }
        return records;
    };
    for(bool sync:{false,true}) CHECK(run(Method::Exact,sync)==run(Method::WitnessCache,sync));
    // Queued frame consumes existing post-backoff, not a new draw.
    auto paired=[&](Tick second) {
        MacNetwork net(world,Method::Exact,c);
        std::vector<Attempt> records;
        net.set_attempt_observer([&](const Attempt& a){records.push_back(a);});
        net.schedule_packet(100000,0,1,100);
        net.schedule_packet(second,0,1,100);
        net.run_until(1000000);
        CHECK(records.size()==2 && net.stats().received_copies==2);
        return records[1].start;
    };
    CHECK(paired(150000)==paired(203001)); // queued vs arrives during post-backoff
    CHECK(paired(500000)==503000); // completed post-backoff: no fresh random draw
}
