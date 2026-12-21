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
void valid_material(const std::optional<MaterialLoss>& m) {
    if (m && (!std::isfinite(m->fixed_db) || !std::isfinite(m->per_m_db)
              || m->fixed_db < 0 || m->per_m_db < 0))
        throw std::invalid_argument("invalid material loss");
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
        valid_material(r.material);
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
        valid_material(o.material);
        if (!finite(o.center)) throw std::invalid_argument("invalid obstacle");
    }
    for (auto& polygon:polygons_) {
        valid_material(polygon.material);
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

namespace {
// An interior witness is a fixed convex combination of the ray endpoints.
// Clip to the polygon half-planes, then choose the midpoint of the interval.
// Return its distance to the closest supporting line, conservatively rounded.
// Zero means no usable interior certificate (not necessarily a clear ray).
double polygon_depth(Vec2 a,Vec2 b,const Polygon& p) {
    const auto& v=p.vertices;
    long double lo=0,hi=1;
    for(std::size_t i=0;i<v.size();++i) {
        const auto c=v[i],d=v[(i+1)%v.size()];
        const auto f=cross(c,d,a),g=cross(c,d,b);
        if(f<0&&g<0) return 0;
        if(f<0) lo=std::max(lo,-f/(g-f));
        else if(g<0) hi=std::min(hi,f/(f-g));
        if(lo>=hi) return 0;
    }
    const auto t=(lo+hi)/2;
    long double depth=std::numeric_limits<long double>::infinity();
    for(std::size_t i=0;i<v.size();++i) {
        const auto c=v[i],d=v[(i+1)%v.size()];
        // L1 edge length >= Euclidean length: safe inward distance bound.
        const auto length=std::abs(static_cast<long double>(d.x)-c.x)+
                          std::abs(static_cast<long double>(d.y)-c.y);
        const auto inward=((1-t)*cross(c,d,a)+t*cross(c,d,b))/length;
        depth=std::min(depth,inward);
    }
    // The ordinary-precision model uses a further scale-dependent guard.
    long double scale=1+std::abs(a.x)+std::abs(a.y)+std::abs(b.x)+std::abs(b.y);
    for(auto q:v) scale=std::max(scale,1.0L+std::abs(q.x)+std::abs(q.y));
    return static_cast<double>(std::max(0.0L,depth-64*std::numeric_limits<double>::epsilon()*scale));
}

// AABB hierarchy: static topology, dynamic leaf bounds refitted at query time.
struct Box {
    double lo[2], hi[2];
};
Box unite(const Box& a,const Box& b) {
    return {{std::min(a.lo[0],b.lo[0]),std::min(a.lo[1],b.lo[1])},
            {std::max(a.hi[0],b.hi[0]),std::max(a.hi[1],b.hi[1])}};
}
Box disc_box(Vec2 p,double r) {
    return {{std::nextafter(p.x-r,-INFINITY),std::nextafter(p.y-r,-INFINITY)},
            {std::nextafter(p.x+r,INFINITY),std::nextafter(p.y+r,INFINITY)}};
}
Box polygon_box(const Polygon& p) {
    Box b{{p.vertices[0].x,p.vertices[0].y},{p.vertices[0].x,p.vertices[0].y}};
    for(auto v:p.vertices) b=unite(b,{{v.x,v.y},{v.x,v.y}});
    return b;
}
// Precompute ordinary-scale box geometry at build/refit time. The optional
// fast path computes only conservative separation lower bounds, never hits.
struct FastBox {
    double x{},y{},hx{},hy{},scale{};
    bool valid{};
    explicit FastBox(const Box& b) {
        constexpr double limit=1e9;
        for(int i=0;i<2;++i)
            if(!std::isfinite(b.lo[i])||!std::isfinite(b.hi[i])||
               std::abs(b.lo[i])>limit||std::abs(b.hi[i])>limit) return;
        x=b.lo[0]/2+b.hi[0]/2; y=b.lo[1]/2+b.hi[1]/2;
        hx=std::max(x-b.lo[0],b.hi[0]-x); hy=std::max(y-b.lo[1],b.hi[1]-y);
        scale=std::abs(b.lo[0])+std::abs(b.hi[0])+std::abs(b.lo[1])+std::abs(b.hi[1]);
        valid=true;
    }
};
struct Ray {
    long double x,y,dx,dy,ax,ay,pad;
    double fx{},fy{},fdx{},fdy{},fax{},fay{},fscale{},fpad{};
    bool fast{};
    Ray(Vec2 a,Vec2 b,double padding,bool enable_fast):
        x(static_cast<long double>(a.x)/2+static_cast<long double>(b.x)/2),
        y(static_cast<long double>(a.y)/2+static_cast<long double>(b.y)/2),
        dx(static_cast<long double>(b.x)/2-static_cast<long double>(a.x)/2),
        dy(static_cast<long double>(b.y)/2-static_cast<long double>(a.y)/2),
        ax(std::abs(dx)),ay(std::abs(dy)),pad(padding) {
        constexpr double limit=1e9;
        fast=enable_fast&&std::isfinite(padding)&&padding>=0&&padding<=limit&&
            std::abs(a.x)<=limit&&std::abs(a.y)<=limit&&std::abs(b.x)<=limit&&std::abs(b.y)<=limit;
        if(fast) {
            fx=static_cast<double>(x); fy=static_cast<double>(y);
            fdx=static_cast<double>(dx); fdy=static_cast<double>(dy);
            fax=std::abs(fdx); fay=std::abs(fdy); fpad=padding;
            fscale=1+std::abs(a.x)+std::abs(a.y)+std::abs(b.x)+std::abs(b.y)+padding;
        }
    }
    double fast_separation(const FastBox& b) const {
        // The scale-dependent slack covers midpoint, half extent, ray and
        // axis rounding. For the segment-normal test also bound the product
        // error proportional to all operand magnitudes. No uncertain
        // separation is used for pruning or a clearance certificate.
        const double guard=512*std::numeric_limits<double>::epsilon()*(fscale+b.scale);
        const double tx=fx-b.x,ty=fy-b.y,hx=b.hx+fpad,hy=b.hy+fpad;
        const double ag=std::max(std::abs(tx)-hx-fax,std::abs(ty)-hy-fay)-guard;
        if(ag>0) return ag;
        const double denom=fax+fay;
        if(denom<=guard) return 0;
        const double ng=std::abs(tx*fdy-ty*fdx)-hx*fay-hy*fax;
        const double err=guard*(1+std::abs(tx)+std::abs(ty)+hx+hy+denom+guard);
        return ng>err?(ng-err)/(denom+guard):0;
    }
    long double separation(const Box& box) const {
        // Separating axes: box x/y and the segment normal.
        // Inflate by a scale-dependent roundoff allowance; never prune
        // nonfinite bounds. The margin is not a physical RF parameter.
        const long double cx=static_cast<long double>(box.lo[0])/2+static_cast<long double>(box.hi[0])/2;
        const long double cy=static_cast<long double>(box.lo[1])/2+static_cast<long double>(box.hi[1])/2;
        if(!std::isfinite(cx)||!std::isfinite(cy)) return 0;
        const long double guard=64*std::numeric_limits<double>::epsilon()*
            (1+std::abs(cx)+std::abs(cy)+std::abs(x)+std::abs(y)+ax+ay);
        const long double hx=static_cast<long double>(box.hi[0])/2-box.lo[0]/2.0L+pad+guard;
        const long double hy=static_cast<long double>(box.hi[1])/2-box.lo[1]/2.0L+pad+guard;
        const long double tx=x-cx,ty=y-cy;
        const auto axis_gap=std::max(std::abs(tx)-hx-ax,std::abs(ty)-hy-ay);
        if(axis_gap>0) return axis_gap;
        const auto normal_gap=std::abs(tx*dy-ty*dx)-hx*ay-hy*ax;
        // L1 length >= L2 length, hence this is a conservative distance bound.
        return normal_gap>0&&ax+ay>0?normal_gap/(ax+ay):0;
    }
};
class Tree {
    struct Node { Box box; std::size_t id,left,right; FastBox fast; };
    bool fast_{};
    static constexpr std::size_t leaf=std::numeric_limits<std::size_t>::max();
    std::vector<Node> nodes_;
    std::vector<std::size_t> ids_;
    std::size_t build(const std::vector<Box>& boxes,std::size_t lo,std::size_t hi) {
        Box bounds=boxes[ids_[lo]];
        for(auto i=lo+1;i<hi;++i) bounds=unite(bounds,boxes[ids_[i]]);
        const auto n=nodes_.size();
        nodes_.push_back({bounds,ids_[lo],leaf,leaf,FastBox(bounds)});
        if(hi-lo>1) {
            const int axis=(bounds.hi[1]-bounds.lo[1]>bounds.hi[0]-bounds.lo[0])?1:0;
            const auto mid=lo+(hi-lo)/2;
            std::nth_element(ids_.begin()+lo,ids_.begin()+mid,ids_.begin()+hi,[&](auto a,auto b) {
                const auto center=[&](auto i) {
                    const auto& box=boxes[i];
                    return static_cast<long double>(box.lo[axis])/2+static_cast<long double>(box.hi[axis])/2;
                };
                const auto ca=center(a),cb=center(b);
                // Nonfinite centers sort by ID after finite centers.
                if(std::isfinite(ca)!=std::isfinite(cb)) return std::isfinite(ca);
                return std::isfinite(ca)&&ca!=cb ? ca<cb : a<b;
            });
            const auto l=build(boxes,lo,mid),r=build(boxes,mid,hi);
            nodes_[n].left=l; nodes_[n].right=r;
        }
        return n;
    }
    template<class F> bool visit(std::size_t n,const Ray& ray,std::uint64_t& box_tests,double* gap,F& f) const {
        const auto& node=nodes_[n];
        ++box_tests;
        const auto sep=ray.fast&&node.fast.valid?ray.fast_separation(node.fast):ray.separation(node.box);
        if(sep>0) {
            if(gap) *gap=std::min(*gap,static_cast<double>(sep)*0.999999999999);
            return false;
        }
        if(node.left==leaf) return f(node.id);
        return visit(node.left,ray,box_tests,gap,f)||visit(node.right,ray,box_tests,gap,f);
    }
public:
    explicit Tree(bool fast=false):fast_(fast) {}
    void build(const std::vector<Box>& boxes) {
        ids_.resize(boxes.size());
        for(std::size_t i=0;i<ids_.size();++i) ids_[i]=i;
        nodes_.clear();
        if(!ids_.empty()) {nodes_.reserve(2*ids_.size()-1);build(boxes,0,ids_.size());}
    }
    void refit(const std::vector<Box>& boxes) {
        for(auto it=nodes_.rbegin();it!=nodes_.rend();++it) {
            it->box=it->left==leaf?boxes[it->id]:unite(nodes_[it->left].box,nodes_[it->right].box);
            if(fast_) it->fast=FastBox(it->box);
        }
    }
    template<class F> bool visit(Vec2 a,Vec2 b,double pad,Stats& stats,double* gap,F f) const {
        return !nodes_.empty()&&visit(0,Ray(a,b,pad,fast_),stats.index_box_tests,gap,f);
    }
    // A separate exhaustive traversal, never terminate on the first blocker.
    // Sort the result to reproduce the original scan's accumulation order.
    void candidates(Vec2 a,Vec2 b,double pad,std::uint64_t& box_tests,
                    std::vector<std::size_t>& ids) const {
        ids.clear();
        if(nodes_.empty()) return;
        auto collect=[&](std::size_t id){ids.push_back(id);return false;};
        visit(0,Ray(a,b,pad,fast_),box_tests,nullptr,collect);
        std::sort(ids.begin(),ids.end());
    }
};
} // namespace

struct Evaluator::Index {
    Tree fixed,mobile;
    std::vector<Vec2> positions;
    std::vector<Box> boxes;
    std::vector<std::size_t> fixed_candidates,mobile_candidates;
    double last_time=-1, sweep_end=-1, sweep_seconds=0, candidate_seconds=0;
    long double global_coordinate_scale=0;
    static constexpr std::size_t candidate_limit=32, candidate_slots=32768;
    struct Candidate {
        double start=0,end=-1;
        std::vector<std::size_t> ids;
        bool valid(double t) const {return t>=start&&t<end;}
    };
    struct CandidateEntry {
        std::size_t key=std::numeric_limits<std::size_t>::max();
        Candidate fixed,mobile;
    };
    std::vector<CandidateEntry> candidate_entries;
    CandidateEntry& candidate_entry(std::size_t a,std::size_t b,std::size_t count) {
        if(candidate_entries.empty()) candidate_entries.resize(std::min(count*(count-1)/2,candidate_slots));
        const auto key=b*(b-1)/2+a;
        auto& e=candidate_entries[key%candidate_entries.size()];
        if(e.key!=key) {
            // Reuse bounded allocation, but never the old key's validity.
            e.key=key; e.fixed.end=e.mobile.end=-1;
        }
        return e;
    }
    // Position timestamps are independent of the broad-phase bound interval.
    std::vector<double> position_times;
    std::vector<long double> coordinate_scale;
    Vec2 position(const World& w,std::size_t i,double time) {
        if(position_times[i]!=time) {
            positions[i]=w.position(i,time);
            position_times[i]=time;
        }
        return positions[i];
    }
    static constexpr std::size_t none=std::numeric_limits<std::size_t>::max();
    struct Certificate {
        double start=0,end=-1;
        std::size_t witness=none; // none = clear
        bool valid(double t) const {return t>=start&&t<end;}
    };
    struct Entry {
        std::size_t key=none;
        Certificate fixed,mobile;
    };
    std::vector<Entry> entries;
    void init_cache(std::size_t n, std::size_t limit, Stats& stats) {
        if(!limit) throw std::invalid_argument("zero certificate limit");
        if(n>std::numeric_limits<std::size_t>::max()/std::max<std::size_t>(1,n))
            throw std::length_error("too many nodes for link keys");
        // Dense triangular keys for ordinary fleets; bounded direct-mapped
        // replacement above the cap. Collisions only discard certificates.
        entries.resize(std::min(n*(n-1)/2,limit));
        stats.certificate_slots=entries.size();
    }
    Entry& entry(std::size_t a,std::size_t b,Stats& stats) {
        const auto key=b*(b-1)/2+a;
        auto& e=entries[key%entries.size()];
        if(e.key!=key) {
            if(e.key==none) ++stats.certificate_empty;
            else ++stats.certificate_replacements;
            e=Entry{};e.key=key;
        } else ++stats.certificate_key_hits;
        return e;
    }
    explicit Index(const World& w,Stats& stats,double sweep,double candidate,bool fast):
        fixed(fast),mobile(fast),sweep_seconds(sweep),candidate_seconds(candidate) {
        if(candidate_seconds>0 && w.size()>std::numeric_limits<std::size_t>::max()/std::max<std::size_t>(1,w.size()))
            throw std::length_error("too many nodes for candidate keys");
        std::vector<Box> static_boxes;
        for(const auto& o:w.obstacles()) static_boxes.push_back(disc_box(o.center,o.radius));
        for(const auto& p:w.polygons()) static_boxes.push_back(polygon_box(p));
        fixed.build(static_boxes); ++stats.index_builds;
        positions.resize(w.size()); boxes.resize(w.size());
        position_times.assign(w.size(),-1);
        if(sweep_seconds>0||candidate_seconds>0) for(std::size_t i=0;i<w.size();++i) {
            const auto& robot=w.robot(i);
            auto scale=std::max(std::abs(robot.initial.x),std::abs(robot.initial.y));
            for(const auto& wp:robot.waypoints)
                scale=std::max({scale,std::abs(wp.position.x),std::abs(wp.position.y)});
            coordinate_scale.push_back(scale);
            global_coordinate_scale=std::max(global_coordinate_scale,static_cast<long double>(scale));
        }
    }
    void update(const World& w,double time,Stats& stats) {
        if(time==last_time || (sweep_seconds>0 && time>=last_time && time<sweep_end)) return;
        sweep_end=time+sweep_seconds;
        if(!std::isfinite(sweep_end)) sweep_end=time;
        for(std::size_t i=0;i<w.size();++i) {
            const auto p=position(w,i,time);
            double radius=w.robot(i).radius;
            if(sweep_seconds>0) {
                // A ball centered at p contains every position over the forward
                // interval by the global speed bound, including waypoint turns.
                // Inflate for ordinary floating-point interpolation/rounding.
                const long double motion=static_cast<long double>(w.speed_bound(i))*
                    (static_cast<long double>(sweep_end)-time);
                const auto& robot=w.robot(i);
                const long double scale=1+coordinate_scale[i]+std::abs(p.x)+std::abs(p.y)
                    +static_cast<long double>(sweep_end)*std::max(std::abs(robot.velocity.x),std::abs(robot.velocity.y))
                    +motion+radius;
                const long double expanded=radius+motion+64*std::numeric_limits<double>::epsilon()*scale;
                radius=std::nextafter(static_cast<double>(expanded),INFINITY);
            }
            boxes[i]=disc_box(p,radius);
        }
        if(last_time<0) {mobile.build(boxes);++stats.index_builds;}
        else {mobile.refit(boxes);++stats.index_refits;}
        last_time=time;
    }
};
Evaluator::Evaluator(const World& world,Method method,std::size_t certificate_limit,bool material_index,double sweep_seconds,double candidate_seconds,bool fast_bvh)
    :world_(world),method_(method),material_index_(material_index) {
    if(!std::isfinite(sweep_seconds)||sweep_seconds<0||!std::isfinite(candidate_seconds)||candidate_seconds<0)
        throw std::invalid_argument("invalid spatial reuse interval");
    if(method==Method::IndexedExact||method==Method::IndexedCache||
       method==Method::SplitCache||method==Method::WitnessCache)
        index_=std::make_unique<Index>(world,stats_,sweep_seconds,candidate_seconds,fast_bvh);
    if(method==Method::SplitCache||method==Method::WitnessCache)
        if(world.size()>=2) index_->init_cache(world.size(),certificate_limit,stats_);
}
Evaluator::~Evaluator()=default;

LinkState Evaluator::query_split(std::size_t a,std::size_t b,double time) {
    auto& entry=index_->entry(a,b,stats_);
    const bool fh=entry.fixed.valid(time),mh=entry.mobile.valid(time);
    if(fh) {++stats_.static_hits;if(entry.fixed.witness!=Index::none) ++stats_.blocked_hits;}
    if(mh) {++stats_.mobile_hits;if(entry.mobile.witness!=Index::none) ++stats_.blocked_hits;}
    if(fh&&mh) {++stats_.cache_hits;return {entry.fixed.witness!=Index::none,entry.mobile.witness!=Index::none};}
    const auto pa=world_.position(a,time),pb=world_.position(b,time);
    const double endpoint=std::max(world_.speed_bound(a),world_.speed_bound(b));
    const double pad=2*margin;
    const bool revalidate=method_==Method::WitnessCache;
    const auto certify=[&](Index::Certificate& c,std::size_t witness,double distance,double speed) {
        // distance is a lower bound on clear separation or interior depth.
        // A zero-depth grazing hit may be reused only if relative speed is zero.
        const double dt=speed==0||std::isinf(distance)
            ? std::numeric_limits<double>::infinity():0.5*std::max(0.0,distance-margin)/speed;
        c={time,time+dt,witness};
    };
    const auto fixed_check=[&](std::size_t i,double& gap,double& depth) {
        ++stats_.obstacle_checks;
        const auto& discs=world_.obstacles();
        if(i<discs.size()) {
            gap=distance_to_segment(discs[i].center,pa,pb)-discs[i].radius;
            depth=std::max(0.0,-gap);
        } else {
            const auto& p=world_.polygons()[i-discs.size()];
            // Exactly the same narrow-phase predicate as IndexedExact.
            // Interior depth is additional work only after a blocked result.
            gap=distance_to_polygon(pa,pb,p);
            depth=gap<=margin?polygon_depth(pa,pb,p):0;
        }
        return gap<=margin;
    };
    if(!fh) {
        double gap=std::numeric_limits<double>::infinity(),depth=0;
        auto witness=entry.fixed.witness;
        bool blocked=false;
        if(revalidate&&witness!=Index::none) {
            ++stats_.witness_tests;
            blocked=fixed_check(witness,gap,depth);
            if(blocked) ++stats_.witness_hits;
        }
        if(!blocked) {
            witness=Index::none;
            double clearance=std::numeric_limits<double>::infinity();
            blocked=index_->fixed.visit(pa,pb,pad,stats_,&clearance,[&](std::size_t i) {
                double d=0;
                const bool hit=fixed_check(i,d,depth);
                clearance=std::min(clearance,d);
                if(hit) witness=i;
                return hit;
            });
            gap=clearance;
        }
        certify(entry.fixed,witness,blocked?depth:gap,endpoint);
    }
    if(!mh) {
        double gap=std::numeric_limits<double>::infinity();
        auto witness=entry.mobile.witness;
        bool blocked=false;
        if(revalidate&&witness!=Index::none) {
            ++stats_.witness_tests;++stats_.obstacle_checks;
            gap=distance_to_segment(world_.position(witness,time),pa,pb)-world_.robot(witness).radius;
            blocked=gap<=margin;
            if(blocked) ++stats_.witness_hits;
        }
        if(!blocked) {
            witness=Index::none;
            index_->update(world_,time,stats_);
            gap=std::numeric_limits<double>::infinity();
            blocked=index_->mobile.visit(pa,pb,pad,stats_,&gap,[&](std::size_t i) {
                if(i==a||i==b) return false;
                ++stats_.obstacle_checks;
                const double d=distance_to_segment(index_->position(world_,i,time),pa,pb)-world_.robot(i).radius;
                if(d<=margin) {witness=i;gap=d;return true;}
                gap=std::min(gap,d);
                return false;
            });
        }
        const double speed=endpoint+(blocked?world_.speed_bound(witness):world_.max_speed());
        certify(entry.mobile,witness,blocked?std::max(0.0,-gap):gap,speed);
    }
    return {entry.fixed.witness!=Index::none,entry.mobile.witness!=Index::none};
}

LinkState Evaluator::query(std::size_t a, std::size_t b, double time) {
    valid_time(time);
    if (a == b || a >= world_.size() || b >= world_.size())
        throw std::invalid_argument("invalid link endpoints");
    if (a > b) std::swap(a, b);
    ++stats_.queries;
    if(method_==Method::SplitCache||method_==Method::WitnessCache) return query_split(a,b,time);
    const auto key = std::make_pair(a, b);
    const bool cached=method_==Method::CertifiedCache||method_==Method::IndexedCache;
    if (cached) {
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
    if(index_) {
        index_->update(world_,time,stats_);
        // Both indexed modes traverse the SAME boxes with SAME padding.
        // On pruning, the separating-axis gap lower-bounds clearance to every
        // obstacle in that subtree. Reuse certificates can use this bound.
        constexpr double pad=2*margin;
        result.static_blocked=index_->fixed.visit(pa,pb,pad,stats_,cached?&static_gap:nullptr,[&](std::size_t i) {
            ++stats_.obstacle_checks;
            const auto& discs=world_.obstacles();
            const double gap=i<discs.size()?distance_to_segment(discs[i].center,pa,pb)-discs[i].radius
                :distance_to_polygon(pa,pb,world_.polygons()[i-discs.size()]);
            static_gap=std::min(static_gap,gap);
            return gap<=margin;
        });
        result.mobile_blocked=index_->mobile.visit(pa,pb,pad,stats_,cached?&mobile_gap:nullptr,[&](std::size_t i) {
            if(i==a||i==b) return false;
            ++stats_.obstacle_checks;
            const double gap=distance_to_segment(index_->position(world_,i,time),pa,pb)-world_.robot(i).radius;
            mobile_gap=std::min(mobile_gap,gap);
            return gap<=margin;
        });
    } else {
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
    }
    if (cached) {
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
        exponent < 0 || static_loss_db < 0 || mobile_loss_db < 0 ||
        obstruction_model > 1 || !std::isfinite(static_loss_db_per_m) ||
        !std::isfinite(mobile_loss_db_per_m) || static_loss_db_per_m < 0 ||
        mobile_loss_db_per_m < 0)
        throw std::invalid_argument("invalid loss parameters");
    return tx-reference_db-10*exponent*std::log10(std::max(1.0,d))
        -(link.static_blocked ? static_loss_db : 0)
        -(link.mobile_blocked ? mobile_loss_db : 0);
}

namespace {
// Positive length of intersection with the closed disc. A single tangent point
// contributes zero. Use projected distance along the ray to avoid quadratic
// cancellation for thin obstacles far from the source.
double disc_chord(Vec2 a, Vec2 b, Vec2 c, double radius) {
    const long double dx=static_cast<long double>(b.x)-a.x, dy=static_cast<long double>(b.y)-a.y;
    const long double length=std::hypot(dx,dy);
    if (length==0 || radius==0) return 0;
    const long double x=static_cast<long double>(c.x)-a.x, y=static_cast<long double>(c.y)-a.y;
    const long double along=(x*dx+y*dy)/length, perp=(x*dy-y*dx)/length;
    const long double r=radius;
    const long double half_squared=(r-std::abs(perp))*(r+std::abs(perp));
    if (half_squared<=0) return 0;
    const auto half=std::sqrt(half_squared);
    return static_cast<double>(std::max(0.0L,std::min(length,along+half)-std::max(0.0L,along-half)));
}
double polygon_chord(Vec2 a, Vec2 b, const Polygon& p) {
    long double lo=0,hi=1;
    for (std::size_t i=0;i<p.vertices.size();++i) {
        const auto c=p.vertices[i],d=p.vertices[(i+1)%p.vertices.size()];
        const auto f=cross(c,d,a),g=cross(c,d,b);
        // A path on the boundary does not enter the interior.
        if ((f<=0 && g<=0)) return 0;
        if (f<0) lo=std::max(lo,-f/(g-f));
        else if (g<0) hi=std::min(hi,f/(f-g));
        if (lo>=hi) return 0;
    }
    return static_cast<double>((hi-lo)*std::hypot(static_cast<long double>(b.x)-a.x,
                                               static_cast<long double>(b.y)-a.y));
}
} // namespace

namespace {
// Same arithmetic and addition order for both full scan and BVH candidates.
// Positive chords are evaluated afresh; missing candidates have exactly zero
// contribution in the geometric model. No reuse of a blocked-state witness
// as an exhaustive set of intersected objects.
double chord_power(const LossModel& model,double tx,const World& world,
                   std::size_t a,std::size_t b,double time,LinkState link,
                   const std::vector<std::size_t>* fixed,
                   const std::vector<std::size_t>* mobile,Stats* stats,
                   const std::vector<Vec2>* positions=nullptr) {
    if (a>b) std::swap(a,b);
    const auto pa=world.position(a,time), pb=world.position(b,time);
    const auto distance=norm({pa.x-pb.x,pa.y-pb.y});
    if (model.obstruction_model==0) return model.received_dbm(tx,distance,link);
    const auto base=model.received_dbm(tx,distance,{});
    long double loss=0;
    const auto add=[&](double chord,const std::optional<MaterialLoss>& override,
                      MaterialLoss fallback) {
        if(stats) ++stats->material_chord_tests;
        if (chord>0) {
            const auto m=override.value_or(fallback);
            loss+=m.fixed_db+static_cast<long double>(m.per_m_db)*chord;
        }
    };
    if (link.static_blocked) {
        const MaterialLoss fallback{model.static_loss_db,model.static_loss_db_per_m};
        const auto& discs=world.obstacles(); const auto& polys=world.polygons();
        const auto one=[&](std::size_t i) {
            if(i<discs.size()) {
                const auto& o=discs[i]; add(disc_chord(pa,pb,o.center,o.radius),o.material,fallback);
            } else {
                const auto& p=polys[i-discs.size()]; add(polygon_chord(pa,pb,p),p.material,fallback);
            }
        };
        if(fixed) for(auto i:*fixed) one(i);
        else for(std::size_t i=0;i<discs.size()+polys.size();++i) one(i);
    }
    if (link.mobile_blocked) {
        const MaterialLoss fallback{model.mobile_loss_db,model.mobile_loss_db_per_m};
        const auto one=[&](std::size_t i) {
            if(i==a||i==b) return;
            const auto& r=world.robot(i);
            const auto p=positions?(*positions)[i]:world.position(i,time);
            add(disc_chord(pa,pb,p,r.radius),r.material,fallback);
        };
        if(mobile) for(auto i:*mobile) one(i);
        else for(std::size_t i=0;i<world.size();++i) one(i);
    }
    const auto power=static_cast<double>(base-loss);
    if (!std::isfinite(power)) throw std::overflow_error("nonfinite object attenuation");
    return power;
}
} // namespace

double LossModel::received_on_link_dbm(double tx,const World& world,
                                      std::size_t a,std::size_t b,double time,
                                      LinkState link) const {
    return chord_power(*this,tx,world,a,b,time,link,nullptr,nullptr,nullptr);
}

double Evaluator::material_power(const LossModel& loss,double tx,std::size_t a,
                                 std::size_t b,double time,LinkState link) {
    valid_time(time);
    if(a==b||a>=world_.size()||b>=world_.size()) throw std::invalid_argument("invalid link endpoints");
    if(!material_index_||!index_||loss.obstruction_model!=1||!link.blocked())
        return chord_power(loss,tx,world_,a,b,time,link,nullptr,nullptr,&stats_);
    if(a>b) std::swap(a,b);
    const auto pa=world_.position(a,time),pb=world_.position(b,time);
    // Candidate-set cache is independent of the Boolean witnesses. A set is
    // conservative over a forward interval, but every chord uses fresh motion.
    const std::vector<std::size_t>* fixed=&index_->fixed_candidates;
    const std::vector<std::size_t>* mobile=&index_->mobile_candidates;
    if(index_->candidate_seconds>0) {
        auto& entry=index_->candidate_entry(a,b,world_.size());
        const double end=time+index_->candidate_seconds;
        const long double dt=std::isfinite(end)?static_cast<long double>(end)-time:0;
        const auto endpoint=std::max(world_.speed_bound(a),world_.speed_bound(b));
        const auto obtain=[&](bool moving,Index::Candidate& c,std::vector<std::size_t>& scratch)
                ->const std::vector<std::size_t>* {
            if(c.valid(time)) {++stats_.material_candidate_hits;return &c.ids;}
            ++stats_.material_candidate_misses;
            const long double speed=static_cast<long double>(endpoint)+(moving?world_.max_speed():0);
            const long double motion=speed*dt;
            const long double guard=128*std::numeric_limits<double>::epsilon()*
                (1+index_->global_coordinate_scale+static_cast<long double>(world_.max_speed())*time+motion);
            const auto pad=std::nextafter(static_cast<double>(2*margin+motion+guard),INFINITY);
            if(moving) index_->update(world_,time,stats_);
            const auto& tree=moving?index_->mobile:index_->fixed;
            tree.candidates(pa,pb,pad,stats_.material_box_tests,scratch);
            if(moving) scratch.erase(std::remove_if(scratch.begin(),scratch.end(),
                [&](std::size_t i){return i==a||i==b;}),scratch.end());
            if(scratch.size()>Index::candidate_limit||!std::isfinite(end)||end<=time) {
                ++stats_.material_candidate_oversize;
                c.end=-1; return &scratch;
            }
            c.ids.assign(scratch.begin(),scratch.end());c.start=time;c.end=end;
            return &c.ids;
        };
        if(link.static_blocked) fixed=obtain(false,entry.fixed,index_->fixed_candidates);
        if(link.mobile_blocked) mobile=obtain(true,entry.mobile,index_->mobile_candidates);
    } else {
        if(link.static_blocked)
            index_->fixed.candidates(pa,pb,2*margin,stats_.material_box_tests,index_->fixed_candidates);
        if(link.mobile_blocked) {
            index_->update(world_,time,stats_);
            index_->mobile.candidates(pa,pb,2*margin,stats_.material_box_tests,index_->mobile_candidates);
        }
    }
    // Candidate reuse can bypass refitting: never use a stale position vector.
    return chord_power(loss,tx,world_,a,b,time,link,fixed,mobile,&stats_,
        (index_->sweep_seconds>0||index_->candidate_seconds>0)?nullptr:&index_->positions);
}

} // namespace amr
