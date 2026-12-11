#include "amr/geometry.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

namespace amr {
namespace {
constexpr double margin = 1e-9; // conservative margin (m) for grazing incidences
double norm(Vec2 p) { return std::hypot(p.x, p.y); }
bool finite(Vec2 p) { return std::isfinite(p.x) && std::isfinite(p.y); }
long double cross(Vec2 a,Vec2 b,Vec2 p) {
    return (static_cast<long double>(b.x)-a.x)*(static_cast<long double>(p.y)-a.y)
        -(static_cast<long double>(b.y)-a.y)*(static_cast<long double>(p.x)-a.x);
}
bool within(Vec2 p,Vec2 a,Vec2 b) {
    return p.x>=std::min(a.x,b.x) && p.x<=std::max(a.x,b.x) &&
           p.y>=std::min(a.y,b.y) && p.y<=std::max(a.y,b.y);
}
bool intersects(Vec2 a,Vec2 b,Vec2 c,Vec2 d) {
    const auto ab_c=cross(a,b,c), ab_d=cross(a,b,d);
    const auto cd_a=cross(c,d,a), cd_b=cross(c,d,b);
    if((ab_c==0 && within(c,a,b)) || (ab_d==0 && within(d,a,b)) ||
       (cd_a==0 && within(a,c,d)) || (cd_b==0 && within(b,c,d))) return true;
    return ((ab_c>0 && ab_d<0) || (ab_c<0 && ab_d>0)) &&
           ((cd_a>0 && cd_b<0) || (cd_a<0 && cd_b>0));
}
void valid_radius(double r) {
    if (!std::isfinite(r) || r < 0) throw std::invalid_argument("invalid radius");
}
void valid_time(double time) {
    if (!std::isfinite(time) || time < 0) throw std::invalid_argument("invalid time");
}
} // namespace

World::World(std::vector<Robot> robots, std::vector<Obstacle> obstacles,
             std::vector<Polygon> polygons)
    : robots_(std::move(robots)), obstacles_(std::move(obstacles)), polygons_(std::move(polygons)) {
    for (const auto& r : robots_) {
        valid_radius(r.radius);
        if (!finite(r.initial) || !finite(r.velocity) || !std::isfinite(norm(r.velocity)))
            throw std::invalid_argument("invalid robot motion");
        double speed=norm(r.velocity);
        if (!r.waypoints.empty()) {
            if (speed!=0) throw std::invalid_argument("waypoints and constant velocity are mutually exclusive");
            double last_t=0;
            Vec2 last=r.initial;
            for (const auto& w:r.waypoints) {
                if (!std::isfinite(w.time) || w.time<=last_t || !finite(w.position))
                    throw std::invalid_argument("invalid waypoint order or coordinates");
                const double leg=norm({w.position.x-last.x,w.position.y-last.y})/(w.time-last_t);
                if (!std::isfinite(leg)) throw std::invalid_argument("invalid waypoint speed");
                speed=std::max(speed,leg);
                last_t=w.time; last=w.position;
            }
        }
        // Bound across every leg, including all future turns/speed changes.
        speed_bounds_.push_back(speed);
        max_speed_=std::max(max_speed_,speed);
    }
    for (const auto& o : obstacles_) {
        valid_radius(o.radius);
        if (!finite(o.center)) throw std::invalid_argument("invalid obstacle");
    }
    for (auto& polygon:polygons_) {
        auto& v=polygon.vertices;
        if (v.size()<3) throw std::invalid_argument("polygon needs at least three vertices");
        for (auto p:v) if (!finite(p)) throw std::invalid_argument("invalid polygon vertex");
        // Every other vertex must be strictly on one side of each edge.
        // This rejects concavity, duplicate vertices, collinearity and self-intersections.
        int winding=0;
        for(std::size_t i=0;i<v.size();++i) for(std::size_t j=0;j<v.size();++j) {
            if(j==i || j==(i+1)%v.size()) continue;
            const auto z=cross(v[i],v[(i+1)%v.size()],v[j]);
            if(z==0 || !std::isfinite(z)) throw std::invalid_argument("degenerate polygon");
            const int side=z>0 ? 1 : -1;
            if(winding && side!=winding) throw std::invalid_argument("polygon must be strictly convex");
            winding=side;
        }
        if(winding<0) std::reverse(v.begin(),v.end());
    }
}

Vec2 World::position(std::size_t id, double time) const {
    valid_time(time);
    const auto& r = robot(id);
    Vec2 p;
    if(r.waypoints.empty()) {
        p={r.initial.x+time*r.velocity.x,r.initial.y+time*r.velocity.y};
    } else {
        const auto it=std::upper_bound(r.waypoints.begin(),r.waypoints.end(),time,
            [](double t,const Waypoint& w){return t<w.time;});
        if(it==r.waypoints.end()) p=r.waypoints.back().position;
        else {
            const double prev_t=it==r.waypoints.begin() ? 0 : (it-1)->time;
            const Vec2 prev=it==r.waypoints.begin() ? r.initial : (it-1)->position;
            const double u=(time-prev_t)/(it->time-prev_t);
            p={(1-u)*prev.x+u*it->position.x,(1-u)*prev.y+u*it->position.y};
        }
    }
    if (!finite(p)) throw std::overflow_error("invalid position");
    return p;
}

double distance_to_segment(Vec2 p, Vec2 a, Vec2 b) {
    const Vec2 d{b.x-a.x, b.y-a.y};
    const double len = norm(d);
    if (len == 0) return norm({p.x-a.x, p.y-a.y});
    const Vec2 u{d.x/len, d.y/len};
    const double along = std::clamp((p.x-a.x)*u.x + (p.y-a.y)*u.y, 0.0, len);
    return norm({p.x-a.x-along*u.x, p.y-a.y-along*u.y});
}

double distance_to_polygon(Vec2 a,Vec2 b,const Polygon& polygon) {
    const auto& v=polygon.vertices;
    bool inside_a=true,inside_b=true;
    double gap=std::numeric_limits<double>::infinity();
    for(std::size_t i=0;i<v.size();++i) {
        const auto c=v[i],d=v[(i+1)%v.size()];
        inside_a=inside_a && cross(c,d,a)>=0;
        inside_b=inside_b && cross(c,d,b)>=0;
        if(intersects(a,b,c,d)) return 0;
        gap=std::min({gap,distance_to_segment(a,c,d),distance_to_segment(b,c,d),
                      distance_to_segment(c,a,b),distance_to_segment(d,a,b)});
    }
    return (inside_a || inside_b) ? 0 : gap;
}

LinkState Evaluator::query(std::size_t a, std::size_t b, double time) {
    valid_time(time);
    if (a == b || a >= world_.size() || b >= world_.size())
        throw std::invalid_argument("invalid link endpoints");
    if (a > b) std::swap(a, b);
    ++stats_.queries;
    const auto key = std::make_pair(a, b);
    if (method_ == Method::CertifiedCache) {
        const auto it = clear_.find(key);
        if (it != clear_.end() && time >= it->second.start && time < it->second.end) {
            ++stats_.cache_hits;
            return {};
        }
    }
    const Vec2 pa = world_.position(a,time), pb = world_.position(b,time);
    LinkState result;
    double static_gap = std::numeric_limits<double>::infinity();
    double mobile_gap = std::numeric_limits<double>::infinity();
    for (const auto& o : world_.obstacles()) {
        ++stats_.obstacle_checks;
        const double gap = distance_to_segment(o.center,pa,pb)-o.radius;
        if (gap <= margin) { result.static_blocked = true; break; }
        static_gap = std::min(static_gap,gap);
    }
    if (!result.static_blocked) for(const auto& polygon:world_.polygons()) {
        ++stats_.obstacle_checks;
        const double gap=distance_to_polygon(pa,pb,polygon);
        if(gap<=margin) {result.static_blocked=true; break;}
        static_gap=std::min(static_gap,gap);
    }
    for (std::size_t i=0; i<world_.size(); ++i) {
        if (i==a || i==b) continue;
        ++stats_.obstacle_checks;
        const double gap = distance_to_segment(world_.position(i,time),pa,pb)-world_.robot(i).radius;
        if (gap <= margin) { result.mobile_blocked = true; break; }
        mobile_gap = std::min(mobile_gap,gap);
    }
    if (method_ == Method::CertifiedCache) {
        if (result.blocked()) {
            clear_.erase(key);
        } else {
            // A translating segment moves by at most max(endpoint speeds) * dt.
            // A mobile disc adds at most max(robot speeds) * dt.
            const double endpoint = std::max(world_.speed_bound(a),world_.speed_bound(b));
            const auto horizon = [](double gap, double speed) {
                if (std::isinf(gap) || speed == 0.0)
                    return std::numeric_limits<double>::infinity();
                return std::max(0.0, gap-margin)/speed;
            };
            const double dt = std::min(horizon(static_gap,endpoint),
                                       horizon(mobile_gap,endpoint+world_.max_speed()));
            // Half the clearance horizon also leaves room for floating-point rounding.
            clear_[key] = {time, time + 0.5*dt};
        }
    }
    return result;
}

double LossModel::received_dbm(double tx, double d, LinkState link) const {
    if (!std::isfinite(tx) || !std::isfinite(d) || d < 0 ||
        !std::isfinite(reference_db) || !std::isfinite(exponent) ||
        !std::isfinite(static_loss_db) || !std::isfinite(mobile_loss_db) ||
        exponent < 0 || static_loss_db < 0 || mobile_loss_db < 0)
        throw std::invalid_argument("invalid loss parameters");
    return tx-reference_db-10*exponent*std::log10(std::max(1.0,d))
        -(link.static_blocked ? static_loss_db : 0)
        -(link.mobile_blocked ? mobile_loss_db : 0);
}

} // namespace amr
