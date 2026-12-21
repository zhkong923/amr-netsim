#pragma once

#include <cstddef>
#include <cstdint>
#include <map>
#include <memory>
#include <optional>
#include <utility>
#include <vector>

namespace amr {

struct Vec2 {
    double x{}, y{};
};

// Metres, seconds, metres/second. A robot is both a radio and a disc occluder.
// Endpoints are excluded from their own direct ray's occluders.
struct Waypoint {
    double time;
    Vec2 position;
};

// Effective excess loss of a crossed object, in dB and dB/metre.
// Parameters are empirical region coefficients, not bulk metal constants.
struct MaterialLoss { double fixed_db{}, per_m_db{}; };

struct Robot {
    Vec2 initial;
    Vec2 velocity;
    double radius{0.4};
    // Nonempty: interpolate from initial at t=0, then hold last point.
    // Constant velocity is only used when waypoints is empty.
    std::vector<Waypoint> waypoints{};
    std::optional<MaterialLoss> material{};
};

struct Obstacle {
    Vec2 center;
    double radius;
    std::optional<MaterialLoss> material{};
};

// Strictly convex polygon, clockwise or counterclockwise on input.
struct Polygon { std::vector<Vec2> vertices; std::optional<MaterialLoss> material{}; };

// Immutable motion and geometry; shared by both evaluators.
class World {
public:
    explicit World(std::vector<Robot> robots, std::vector<Obstacle> obstacles = {},
                   std::vector<Polygon> polygons = {});
    std::size_t size() const noexcept { return robots_.size(); }
    Vec2 position(std::size_t id, double time) const;
    const Robot& robot(std::size_t id) const { return robots_.at(id); }
    const std::vector<Obstacle>& obstacles() const noexcept { return obstacles_; }
    const std::vector<Polygon>& polygons() const noexcept { return polygons_; }
    double max_speed() const noexcept { return max_speed_; }
    double speed_bound(std::size_t id) const { return speed_bounds_.at(id); }
private:
    std::vector<Robot> robots_;
    std::vector<Obstacle> obstacles_;
    std::vector<Polygon> polygons_;
    std::vector<double> speed_bounds_;
    double max_speed_{};
};

struct LinkState {
    bool static_blocked{};
    bool mobile_blocked{};
    bool blocked() const noexcept { return static_blocked || mobile_blocked; }
    bool operator==(const LinkState& b) const noexcept {
        return static_blocked == b.static_blocked && mobile_blocked == b.mobile_blocked;
    }
};

inline constexpr std::size_t default_certificate_slots = 1048576;

struct Stats {
    std::uint64_t queries{}, obstacle_checks{}, cache_hits{};
    std::uint64_t index_box_tests{}, index_builds{}, index_refits{};
    std::uint64_t static_hits{}, mobile_hits{}, blocked_hits{}, witness_tests{}, witness_hits{};
    std::uint64_t certificate_slots{}, certificate_empty{}, certificate_replacements{}, certificate_key_hits{};
    std::uint64_t material_box_tests{}, material_chord_tests{};
    std::uint64_t material_candidate_hits{}, material_candidate_misses{}, material_candidate_oversize{};
};

struct LossModel;

enum class Method { Exact, CertifiedCache, IndexedExact, IndexedCache, SplitCache, WitnessCache };

// v0.5 caches wholly clear rays; v0.6 independently certifies both blockage flags.
// Validity is conservative for this geometry, not a physical RF guarantee.
class Evaluator {
public:
    Evaluator(const World& world, Method method, std::size_t certificate_limit=default_certificate_slots,
              bool material_index=true, double sweep_seconds=0, double candidate_seconds=0, bool fast_bvh=false);
    ~Evaluator();
    Evaluator(const Evaluator&) = delete;
    Evaluator& operator=(const Evaluator&) = delete;
    LinkState query(std::size_t a, std::size_t b, double time);
    // Exact cumulative chord loss for the current ray; indexed methods may
    // prune disjoint objects but never reuse a previous chord or power.
    double material_power(const LossModel& loss,double tx,std::size_t a,std::size_t b,
                          double time,LinkState link);
    const Stats& stats() const noexcept { return stats_; }
private:
    struct Interval { double start, end; };
    struct Index;
    LinkState query_split(std::size_t a,std::size_t b,double time);
    std::unique_ptr<Index> index_;
    const World& world_;
    Method method_;
    bool material_index_;
    Stats stats_;
    std::map<std::pair<std::size_t, std::size_t>, Interval> clear_;
};

double distance_to_segment(Vec2 p, Vec2 a, Vec2 b);
// Minimum distance to the closed, filled convex polygon (zero on intersection).
// Polygon must have passed World validation.
double distance_to_polygon(Vec2 a, Vec2 b, const Polygon& polygon);

// Simplified log-distance plus binary excess loss (not a calibrated RF model).
struct LossModel {
    double reference_db{40.0};          // path loss at 1 m
    double exponent{2.0};
    double static_loss_db{20.0};
    double mobile_loss_db{15.0};
    // 0: legacy binary group loss; 1: cumulative object crossing loss.
    unsigned obstruction_model{0};
    double static_loss_db_per_m{0.0};
    double mobile_loss_db_per_m{0.0};
    double received_dbm(double tx_dbm, double distance_m, LinkState link) const;
    double received_on_link_dbm(double tx_dbm, const World& world,
                                std::size_t a, std::size_t b, double time,
                                LinkState link) const;
};

} // namespace amr
