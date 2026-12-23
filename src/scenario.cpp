#include "amr/scenario.hpp"

#include <cmath>
#include <fstream>
#include <limits>
#include <set>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace amr {
namespace {
using Tokens=std::vector<std::string>;
long double number(const std::string& s) {
    std::size_t end=0;
    const auto v=std::stold(s,&end);
    if(end!=s.size() || !std::isfinite(v)) throw std::invalid_argument("invalid number: "+s);
    return v;
}
double real(const std::string& s) {
    const auto v=static_cast<double>(number(s));
    if(!std::isfinite(v)) throw std::invalid_argument("number exceeds double range: "+s);
    return v;
}
std::uint64_t uint(const std::string& s,std::uint64_t max) {
    if(s.empty()) throw std::invalid_argument("missing integer");
    std::uint64_t v=0;
    for(char c:s) {
        if(c<'0' || c>'9') throw std::invalid_argument("invalid unsigned integer: "+s);
        const auto digit=static_cast<unsigned>(c-'0');
        if(digit>max || v>(max-digit)/10) throw std::invalid_argument("integer out of range: "+s);
        v=v*10+digit;
    }
    return v;
}
Tick ticks(const std::string& s) {return duration_ticks(number(s));}
void arity(const Tokens& t,std::size_t n) {
    if(t.size()!=n) throw std::invalid_argument("wrong number of fields for "+t.front());
}
Vec2 point(const Tokens& t,std::size_t i) {return {real(t.at(i)),real(t.at(i+1))};}
std::optional<MaterialLoss> material(const Tokens& t,std::size_t n) {
    if(t.size()==n) return {};
    arity(t,n+2);
    return MaterialLoss{real(t[n]),real(t[n+1])};
}
void set(MacConfig& c,const std::string& k,const std::string& v) {
    auto& r=c.radio;
    if(k=="seed") c.seed=static_cast<std::uint32_t>(uint(v,UINT32_MAX));
    else if(k=="binary_power_cache") c.binary_power_cache=uint(v,1)!=0;
    else if(k=="shared_channel_sum") c.shared_channel_sum=uint(v,1)!=0;
    else if(k=="fast_bvh") c.fast_bvh=uint(v,1)!=0;
    else if(k=="bvh_sweep_ms") c.bvh_sweep_ms=real(v);
    else if(k=="material_cache_ms") c.material_cache_ms=real(v);
    else if(k=="slot_ns") c.slot_ns=static_cast<Tick>(uint(v,INT64_MAX));
    else if(k=="difs_slots") c.difs_slots=static_cast<unsigned>(uint(v,1000000));
    else if(k=="dcf_idle_access") c.dcf_idle_access=uint(v,1)!=0;
    else if(k=="ack_enabled") c.ack_enabled=uint(v,1)!=0;
    else if(k=="retry_limit") c.retry_limit=static_cast<unsigned>(uint(v,16));
    else if(k=="cw_max") c.cw_max=static_cast<unsigned>(uint(v,1000000));
    else if(k=="sifs_ns") c.sifs_ns=static_cast<Tick>(uint(v,INT64_MAX));
    else if(k=="ack_bytes") c.ack_bytes=static_cast<unsigned>(uint(v,UINT32_MAX));
    else if(k=="cw") c.cw=static_cast<unsigned>(uint(v,1000000));
    else if(k=="cca_dbm") c.cca_dbm=real(v);
    else if(k=="noise_dbm") c.noise_dbm=real(v);
    else if(k=="sinr_threshold_db") c.sinr_threshold_db=real(v);
    else if(k=="bitrate_bps") r.bitrate_bps=real(v);
    else if(k=="overhead_bytes") r.overhead_bytes=static_cast<std::uint32_t>(uint(v,UINT32_MAX));
    else if(k=="tx_dbm") r.tx_dbm=real(v);
    else if(k=="sensitivity_dbm") r.sensitivity_dbm=real(v);
    else if(k=="waiting_capacity") r.waiting_capacity=static_cast<std::size_t>(uint(v,1000000));
    else if(k=="reference_db") r.loss.reference_db=real(v);
    else if(k=="exponent") r.loss.exponent=real(v);
    else if(k=="static_loss_db") r.loss.static_loss_db=real(v);
    else if(k=="mobile_loss_db") r.loss.mobile_loss_db=real(v);
    else if(k=="obstruction_model") r.loss.obstruction_model=static_cast<unsigned>(uint(v,1));
    else if(k=="static_loss_db_per_m") r.loss.static_loss_db_per_m=real(v);
    else if(k=="mobile_loss_db_per_m") r.loss.mobile_loss_db_per_m=real(v);
    else throw std::invalid_argument("unknown parameter: "+k);
}
}

Scenario load_scenario(std::istream& input) {
    std::vector<Robot> robots;
    std::vector<Obstacle> discs;
    std::vector<Polygon> polygons;
    std::vector<Traffic> traffic;
    MacConfig mac;
    Tick duration=0,sample=0,neighbor_timeout=0,freshness_deadline=0;
    Vec2 map{};
    std::set<std::string> singleton,parameters;
    std::string line;
    std::size_t line_no=0;
    while(std::getline(input,line)) {
        ++line_no;
        line=line.substr(0,line.find('#'));
        std::istringstream stream(line);
        Tokens t; std::string token;
        while(stream>>token) t.push_back(token);
        if(t.empty()) continue;
        try {
            const auto& key=t[0];
            if(key=="map" || key=="duration" || key=="sample") {
                if(!singleton.insert(key).second) throw std::invalid_argument("duplicate "+key);
                if(key=="map") {arity(t,3);map=point(t,1);}
                else {arity(t,2);(key=="duration"?duration:sample)=ticks(t[1]);}
            } else if(key=="set") {
                arity(t,3);
                if(!parameters.insert(t[1]).second) throw std::invalid_argument("duplicate parameter");
                if(t[1]=="neighbor_timeout_ns") neighbor_timeout=static_cast<Tick>(uint(t[2],INT64_MAX));
                else if(t[1]=="freshness_deadline_ns") freshness_deadline=static_cast<Tick>(uint(t[2],INT64_MAX));
                else set(mac,t[1],t[2]);
            } else if(key=="robot") {
                const auto m=material(t,5);
                if(uint(t[1],10000)!=robots.size() || robots.size()>=10000)
                    throw std::invalid_argument("robot IDs must be contiguous from zero");
                robots.push_back({point(t,3),{},real(t[2]),{},m});
            } else if(key=="waypoint") {
                arity(t,5);
                const auto id=uint(t[1],10000);
                if(id>=robots.size()) throw std::invalid_argument("waypoint requires an existing robot");
                robots[id].waypoints.push_back({real(t[2]),point(t,3)});
            } else if(key=="disc") {
                const auto m=material(t,4);discs.push_back({point(t,1),real(t[3]),m});
            } else if(key=="rect") {
                const auto m=material(t,5);
                auto a=point(t,1),b=point(t,3);
                if(a.x>=b.x || a.y>=b.y) throw std::invalid_argument("rectangle needs min < max");
                polygons.push_back({{a,{b.x,a.y},b,{a.x,b.y}},m});
            } else if(key=="polygon") {
                if(t.size()<2) throw std::invalid_argument("missing polygon vertex count");
                const auto n=uint(t[1],1000);
                if(n<3) throw std::invalid_argument("wrong polygon vertex count");
                Polygon p; p.material=material(t,2+2*n);
                for(std::size_t j=0;j<n;++j) p.vertices.push_back(point(t,2+2*j));
                polygons.push_back(std::move(p));
            } else if(key=="traffic") {
                arity(t,7);
                Traffic q{};
                q.source=uint(t[1],10000);
                if(t[2]!="broadcast") q.destination=uint(t[2],10000);
                q.first=ticks(t[3]); q.period=ticks(t[4]); q.count=uint(t[5],1000000);
                q.bytes=static_cast<std::uint32_t>(uint(t[6],UINT32_MAX));
                traffic.push_back(q);
            } else throw std::invalid_argument("unknown directive: "+key);
        } catch(const std::exception& e) {
            throw std::invalid_argument("scenario line "+std::to_string(line_no)+": "+e.what());
        }
    }
    if(input.bad()) throw std::runtime_error("scenario read failure");
    if(map.x<=0 || map.y<=0 || duration<=0 || sample<=0 || robots.size()<2 || traffic.empty())
        throw std::invalid_argument("scenario requires positive map/duration/sample, at least two robots and traffic");
    auto in_map=[&](Vec2 p){return p.x>=0 && p.y>=0 && p.x<=map.x && p.y<=map.y;};
    for(const auto& r:robots) {
        if(!in_map(r.initial)) throw std::invalid_argument("robot starts outside map");
        for(const auto& w:r.waypoints)
            if(!in_map(w.position)) throw std::invalid_argument("waypoint outside map");
    }
    for(const auto& o:discs)
        if(!in_map({o.center.x-o.radius,o.center.y-o.radius}) ||
           !in_map({o.center.x+o.radius,o.center.y+o.radius}))
            throw std::invalid_argument("disc outside map");
    for(const auto& p:polygons) for(auto v:p.vertices)
        if(!in_map(v)) throw std::invalid_argument("polygon outside map");
    for(const auto& q:traffic) {
        if(q.source>=robots.size() || (q.destination && (*q.destination>=robots.size() || *q.destination==q.source)) ||
           q.period<=0 || q.count==0 || q.bytes==0 || q.first>=duration ||
           q.count-1>static_cast<std::uint64_t>((duration-1-q.first)/q.period))
            throw std::invalid_argument("invalid traffic or generation outside run horizon");
    }
    if((neighbor_timeout>0)!=(freshness_deadline>0))
        throw std::invalid_argument("neighbor_timeout_ns and freshness_deadline_ns must both be positive or disabled");
    World world(std::move(robots),std::move(discs),std::move(polygons));
    // Validate radio/MAC parameters through its authoritative constructor.
    { MacNetwork validate(world,Method::Exact,mac); }
    return {std::move(world),mac,duration,sample,map,std::move(traffic),neighbor_timeout,freshness_deadline};
}

Scenario load_scenario(const std::string& path) {
    std::ifstream input(path);
    if(!input) throw std::runtime_error("cannot open scenario: "+path);
    return load_scenario(input);
}
void schedule_traffic(MacNetwork& net,const Scenario& scene) {
    for(const auto& q:scene.traffic)
        net.schedule_periodic(q.first,q.period,q.count,q.source,q.destination,q.bytes);
}
const char* outcome_name(Outcome o) noexcept {
    switch(o) {
        case Outcome::Received:return "received";
        case Outcome::BelowSensitivity:return "weak";
        case Outcome::QueueFull:return "queue_full";
        case Outcome::Interference:return "sinr_failure";
        case Outcome::HalfDuplex:return "half_duplex";
    }
    return "unknown";
}

} // namespace amr
