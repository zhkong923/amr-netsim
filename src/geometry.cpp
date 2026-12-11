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
void valid_radius(double r) {
    if (!std::isfinite(r) || r < 0) throw std::invalid_argument("invalid radius");
}
void valid_time(double time) {
    if (!std::isfinite(time) || time < 0) throw std::invalid_argument("invalid time");
}
} // namespace

World::World(std::vector<Robot> robots, std::vector<Obstacle> obstacles)
    : robots_(std::move(robots)), obstacles_(std::move(obstacles)) {
    for (const auto& r : robots_) {
        valid_radius(r.radius);
        if (!finite(r.initial) || !finite(r.velocity) || !std::isfinite(norm(r.velocity)))
            throw std::invalid_argument("invalid robot motion");
        max_speed_ = std::max(max_speed_, norm(r.velocity));
    }
    for (const auto& o : obstacles_) {
        valid_radius(o.radius);
        if (!finite(o.center)) throw std::invalid_argument("invalid obstacle");
    }
}

Vec2 World::position(std::size_t id, double time) const {
    valid_time(time);
    const auto& r = robot(id);
    Vec2 p{r.initial.x + time * r.velocity.x, r.initial.y + time * r.velocity.y};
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
            const double endpoint = std::max(norm(world_.robot(a).velocity),norm(world_.robot(b).velocity));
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
