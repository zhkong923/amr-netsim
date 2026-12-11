#include "amr/geometry.hpp"

#include <chrono>
#include <cmath>
#include <iostream>
#include <random>
#include <stdexcept>
#include <string>
#include <vector>

int main(int argc, char** argv) {
    try {
        const int n = argc>1 ? std::stoi(argv[1]) : 100;
        const int steps = argc>2 ? std::stoi(argv[2]) : 60;
        if (n<2 || n>1000 || steps<1 || steps>10000)
            throw std::invalid_argument("use 2..1000 nodes and 1..10000 steps");
        std::mt19937 rng(42);
        std::uniform_real_distribution<double> coord(0,50), angle(0,6.283185307179586);
        std::vector<amr::Robot> robots;
        for (int i=0;i<n;++i) {
            const auto theta=angle(rng);
            robots.push_back({{coord(rng),coord(rng)},{std::cos(theta),std::sin(theta)},0.4});
        }
        const amr::World world(std::move(robots), {{{15,15},1.5},{{35,25},2.0}});
        // Same list of sampled link queries for both modes. This range is a
        // benchmark candidate filter, not a simulated reception boundary.
        struct Event { std::size_t a,b; double t; };
        std::vector<Event> events;
        for (int k=0;k<steps;++k) {
            const double t=k*0.1;
            for (std::size_t i=0;i<world.size();++i) {
                const auto a=world.position(i,t);
                for (std::size_t j=i+1;j<world.size();++j) {
                    const auto b=world.position(j,t);
                    if (std::hypot(a.x-b.x,a.y-b.y)<=12.0) events.push_back({i,j,t});
                }
            }
        }
        amr::Evaluator exact(world,amr::Method::Exact), cache(world,amr::Method::CertifiedCache);
        std::vector<amr::LinkState> reference;
        reference.reserve(events.size());
        using Clock=std::chrono::steady_clock;
        auto start=Clock::now();
        for (const auto& e:events) reference.push_back(exact.query(e.a,e.b,e.t));
        auto mid=Clock::now();
        std::size_t errors=0;
        for (std::size_t i=0;i<events.size();++i) {
            const auto& e=events[i];
            if (!(cache.query(e.a,e.b,e.t)==reference[i])) ++errors;
        }
        auto end=Clock::now();
        const auto ms=[](auto t){return std::chrono::duration<double,std::milli>(t).count();};
        std::cout<<"nodes,queries,exact_checks,cached_checks,cache_hits,mismatches,exact_ms,cached_ms\n"
                 <<n<<','<<events.size()<<','<<exact.stats().obstacle_checks<<','
                 <<cache.stats().obstacle_checks<<','<<cache.stats().cache_hits<<','
                 <<errors<<','<<ms(mid-start)<<','<<ms(end-mid)<<'\n';
        return errors ? 1 : 0;
    } catch (const std::exception& e) {
        std::cerr<<e.what()<<'\n';
        return 2;
    }
}
