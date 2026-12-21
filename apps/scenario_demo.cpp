#include "amr/scenario.hpp"

#include <algorithm>
#include <chrono>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <stdexcept>

namespace {
using namespace amr;
namespace fs=std::filesystem;
struct Result {
    NetworkStats net;
    MacStats mac;
    Stats geometry;
    std::uint64_t events{};
    double wall_ms{};
    std::vector<Delivery> trace;
    std::vector<Attempt> attempts;
    std::uint64_t unfinished{};
};
Result run(const Scenario& scene,Method method) {
    Result r;
    MacNetwork mac(scene.world,method,scene.mac);
    mac.set_observer([&](const Delivery& d){r.trace.push_back(d);});
    if(scene.mac.ack_enabled) mac.set_attempt_observer([&](const Attempt& a){r.attempts.push_back(a);});
    schedule_traffic(mac,scene);
    const auto start=std::chrono::steady_clock::now();
    mac.run_until(scene.duration);
    r.wall_ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
    r.unfinished=mac.unfinished_packets(); r.net=mac.stats(); r.mac=mac.mac_stats(); r.geometry=mac.geometry_stats(); r.events=mac.executed_events();
    return r;
}
bool equal(const Delivery& a,const Delivery& b) {
    return a.packet.id==b.packet.id && a.packet.source==b.packet.source &&
        a.packet.destination==b.packet.destination && a.packet.payload_bytes==b.packet.payload_bytes &&
        a.packet.generated==b.packet.generated && a.receiver==b.receiver && a.completed==b.completed &&
        a.outcome==b.outcome && a.received_dbm==b.received_dbm && a.min_sinr_db==b.min_sinr_db &&
        a.transmission_started==b.transmission_started && a.blockage==b.blockage;
}
const char* header="method,generated,started,completed,queue_dropped_packets,intended_copies,received_copies,"
    "weak_copies,interference_copies,half_duplex_copies,queue_dropped_copies,pending_copies,pdr_resolved,"
    "mean_delay_ms,goodput_bps,cca_busy_slots,backoff_slots,peak_active,geometry_queries,geometry_checks,"
    "cache_hits,events,wall_ms,unfinished_packets,data_attempts,unicast_failed_attempts,retries,duplicate_data,"
    "ack_attempts,ack_received,ack_failed,ack_suppressed,ack_timeouts,retry_exhausted,material_box_tests,material_chord_tests,index_refits,material_candidate_hits,material_candidate_misses,material_candidate_oversize,channel_sum_passes,power_cache_hits,power_cache_misses";
void print(std::ostream& out,const char* name,const Result& r,Tick duration) {
    const auto& n=r.net;
    out<<std::setprecision(17)<<name<<','<<n.generated_packets<<','<<n.started_packets<<','<<n.completed_packets
       <<','<<n.queue_dropped_packets<<','<<n.intended_copies<<','<<n.received_copies<<','<<n.weak_copies
       <<','<<n.interference_copies<<','<<n.half_duplex_copies<<','<<n.queue_dropped_copies<<','<<n.pending_copies()
       <<','<<n.delivery_ratio()<<','<<n.mean_delay_ms()<<','<<n.goodput_bps(duration)
       <<','<<r.mac.cca_busy_slots<<','<<r.mac.backoff_slots<<','<<r.mac.peak_active<<','<<r.geometry.queries
       <<','<<r.geometry.obstacle_checks<<','<<r.geometry.cache_hits<<','<<r.events<<','<<r.wall_ms<<','<<r.unfinished<<','<<r.mac.data_attempts<<','<<r.mac.data_failed_attempts
       <<','<<r.mac.retries<<','<<r.mac.duplicate_data<<','<<r.mac.ack_attempts<<','<<r.mac.ack_received
       <<','<<r.mac.ack_failed<<','<<r.mac.ack_suppressed<<','<<r.mac.ack_timeouts<<','<<r.mac.retry_exhausted
       <<','<<r.geometry.material_box_tests<<','<<r.geometry.material_chord_tests<<','<<r.geometry.index_refits
       <<','<<r.geometry.material_candidate_hits<<','<<r.geometry.material_candidate_misses
       <<','<<r.geometry.material_candidate_oversize<<','<<r.mac.channel_sum_passes<<','<<r.mac.power_cache_hits<<','<<r.mac.power_cache_misses<<'\n';
}
std::ofstream file(const fs::path& path) {
    std::ofstream out(path);
    if(!out) throw std::runtime_error("cannot write "+path.string());
    out.exceptions(std::ios::badbit|std::ios::failbit);
    out<<std::setprecision(17);
    return out;
}
template<class T> void opt(std::ostream& out,const std::optional<T>& value) {
    if(value) out<<*value;
}
void export_trace(const fs::path& dir,const Scenario& scene,const Result& exact,const Result& cached,const char* reference_name,const char* trace_name) {
    if(fs::exists(dir) && (!fs::is_directory(dir) || !fs::is_empty(dir)))
        throw std::runtime_error("trace destination must be a new or empty directory");
    fs::create_directories(dir);
    {
        auto out=file(dir/"manifest.csv");
        out<<"map_width_m,map_height_m,duration_ns,sample_period_ns,seed,nodes,reference_method,trace_method,ack_enabled,neighbor_timeout_ns,freshness_deadline_ns\n"
           <<scene.map_size.x<<','<<scene.map_size.y<<','<<scene.duration<<','<<scene.sample_period<<','
           <<scene.mac.seed<<','<<scene.world.size()<<','<<reference_name<<','<<trace_name<<','<<scene.mac.ack_enabled<<','<<scene.neighbor_timeout<<','<<scene.freshness_deadline<<'\n';
    }
    {
        auto out=file(dir/"robots.csv"); out<<"id,radius_m\n";
        for(NodeId i=0;i<scene.world.size();++i) out<<i<<','<<scene.world.robot(i).radius<<'\n';
    }
    {
        auto out=file(dir/"trajectories.csv");out<<"id,time_s,x_m,y_m\n";
        for(NodeId i=0;i<scene.world.size();++i) {
            const auto& r=scene.world.robot(i);
            out<<i<<",0,"<<r.initial.x<<','<<r.initial.y<<'\n';
            for(const auto& w:r.waypoints) out<<i<<','<<w.time<<','<<w.position.x<<','<<w.position.y<<'\n';
        }
    }
    {
        auto out=file(dir/"obstacles.csv"); out<<"kind,id,vertex,x_m,y_m,radius_m\n";
        std::size_t id=0;
        for(const auto& o:scene.world.obstacles())
            out<<"disc,"<<id++<<",0,"<<o.center.x<<','<<o.center.y<<','<<o.radius<<'\n';
        for(const auto& p:scene.world.polygons()) {
            std::size_t vertex=0;
            for(auto v:p.vertices) out<<"polygon,"<<id<<','<<vertex++<<','<<v.x<<','<<v.y<<",\n";
            ++id;
        }
    }
    {
        auto out=file(dir/"positions.csv"); out<<"time_ns,id,x_m,y_m\n";
        for(Tick t=0;;) {
            for(NodeId i=0;i<scene.world.size();++i) {
                const auto p=scene.world.position(i,seconds(t));
                out<<t<<','<<i<<','<<p.x<<','<<p.y<<'\n';
            }
            if(t==scene.duration) break;
            t+=std::min(scene.sample_period,scene.duration-t);
        }
    }
    {
        auto out=file(dir/"deliveries.csv");
        out<<"packet_id,source,destination,receiver,payload_bytes,generated_ns,tx_start_ns,completed_ns,"
              "outcome,power_dbm,min_sinr_db,static_blocked,mobile_blocked\n";
        for(const auto& d:cached.trace) {
            out<<d.packet.id<<','<<d.packet.source<<',';
            if(d.packet.destination) out<<*d.packet.destination; else out<<"broadcast";
            out<<','<<d.receiver<<','<<d.packet.payload_bytes<<','<<d.packet.generated<<',';
            opt(out,d.transmission_started); out<<','<<d.completed<<','<<outcome_name(d.outcome)<<',';
            opt(out,d.received_dbm);out<<',';opt(out,d.min_sinr_db);out<<',';
            if(d.blockage) out<<d.blockage->static_blocked;
            out<<',';if(d.blockage) out<<d.blockage->mobile_blocked;
            out<<'\n';
        }
    }
    if(scene.mac.ack_enabled) {
        auto out=file(dir/"attempts.csv");
        out<<"packet_id,attempt,source,receiver,kind,cw,tx_start_ns,completed_ns,outcome,power_dbm,min_sinr_db,static_blocked,mobile_blocked\n";
        for(const auto& a:cached.attempts)
            out<<a.packet_id<<','<<a.number<<','<<a.source<<','<<a.receiver<<','<<(a.ack?"ack":"data")<<','
               <<a.cw<<','<<a.start<<','<<a.end<<','<<outcome_name(a.outcome)<<','<<a.power_dbm
               <<','<<a.min_sinr_db<<','<<a.blockage.static_blocked<<','<<a.blockage.mobile_blocked<<'\n';
    }
    {
        auto out=file(dir/"summary.csv");out<<header<<'\n';
        print(out,reference_name,exact,scene.duration);print(out,trace_name,cached,scene.duration);
    }
}
} // namespace

int main(int argc,char** argv) {
    try {
        if(argc<2 || argc>4 || (argc==4 && std::string(argv[3])!="--indexed"))
            throw std::invalid_argument("usage: amr_scenario <scene.amr> [new-trace-directory [--indexed]]");
        const bool indexed=argc==4;
        const char* reference_name=indexed?"index":"exact";
        const char* trace_name=indexed?"witness_cache":"cached";
        const auto scene=amr::load_scenario(std::string(argv[1]));
        // The comparison CLI retains two traces in memory. The simulation
        // library itself does not impose this particular size limit.
        std::uint64_t copies=0, attempts=0;
        for(const auto& q:scene.traffic) {
            const auto per=q.destination ? 1 : scene.world.size()-1;
            if(q.count>2000000/per || q.count*per>2000000-copies)
                throw std::invalid_argument("comparison CLI limit: 2 million intended copies");
            copies+=q.count*per;
            if(scene.mac.ack_enabled && q.destination) {
                const auto upper=2ULL*(scene.mac.retry_limit+1)*q.count;
                if(upper>2000000-attempts) throw std::invalid_argument("comparison CLI limit: 2 million potential unicast attempts");
                attempts+=upper;
            }
        }
        if(argc>=3 && scene.duration/scene.sample_period>5000000/static_cast<Tick>(scene.world.size())-2)
            throw std::invalid_argument("trace limit: 5 million position rows");
        const auto exact=run(scene,indexed?amr::Method::IndexedExact:amr::Method::Exact);
        const auto cached=run(scene,indexed?amr::Method::WitnessCache:amr::Method::CertifiedCache);
        const auto common=std::min(exact.trace.size(),cached.trace.size());
        std::size_t mismatches=std::max(exact.trace.size(),cached.trace.size())-common;
        for(std::size_t i=0;i<common;++i) if(!equal(exact.trace[i],cached.trace[i])) ++mismatches;
        const bool same_schedule=exact.attempts==cached.attempts && exact.mac.recovery_equals(cached.mac) &&
            exact.unfinished==cached.unfinished && exact.events==cached.events &&
            exact.net.generated_packets==cached.net.generated_packets &&
            exact.net.started_packets==cached.net.started_packets &&
            exact.net.completed_packets==cached.net.completed_packets &&
            exact.net.pending_copies()==cached.net.pending_copies() &&
            exact.mac.slot_events==cached.mac.slot_events &&
            exact.mac.cca_busy_slots==cached.mac.cca_busy_slots &&
            exact.mac.backoff_slots==cached.mac.backoff_slots &&
            exact.mac.difs_slots==cached.mac.difs_slots &&
            exact.mac.simultaneous_batches==cached.mac.simultaneous_batches &&
            exact.mac.simultaneous_transmissions==cached.mac.simultaneous_transmissions &&
            exact.mac.peak_active==cached.mac.peak_active;
        std::cout<<"nodes="<<scene.world.size()<<",sim_seconds="<<amr::seconds(scene.duration)
                 <<",polygons="<<scene.world.polygons().size()<<",discs="<<scene.world.obstacles().size()<<'\n';
        std::cout<<header<<'\n';print(std::cout,reference_name,exact,scene.duration);print(std::cout,trace_name,cached,scene.duration);
        std::cout<<"delivery_mismatches="<<mismatches<<",same_schedule="<<same_schedule<<'\n';
        if(argc>=3 && !mismatches && same_schedule && !exact.net.pending_copies() && !cached.net.pending_copies() && !exact.unfinished && !cached.unfinished) {export_trace(argv[2],scene,exact,cached,reference_name,trace_name);std::cout<<"trace_dir="<<argv[2]<<'\n';}
        return mismatches || !same_schedule || exact.net.pending_copies() || cached.net.pending_copies() || exact.unfinished || cached.unfinished ? 1 : 0;
    } catch(const std::exception& e) {
        std::cerr<<e.what()<<'\n'; return 2;
    }
}
