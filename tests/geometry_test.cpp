#include "amr/geometry.hpp"
#include <cmath>
#include <iostream>
#include <stdexcept>

using namespace amr;
#define CHECK(x) do { if (!(x)) throw std::runtime_error("check failed: " #x); } while(false)

int main() {
    CHECK(std::abs(distance_to_segment({1,2},{0,0},{2,0})-2)<1e-12);
    CHECK(std::abs(distance_to_segment({3,0},{0,0},{2,0})-1)<1e-12);
    CHECK(distance_to_segment({0,0},{0,0},{0,0})==0);
    // A and B are stationary; C alone causes a transient blockage.
    const World world({{{0,0},{0,0},0.4},{{10,0},{0,0},0.4},{{5,-2},{0,1},0.4}});
    Evaluator exact(world,Method::Exact), cached(world,Method::CertifiedCache);
    for(int k=0;k<=400;++k) {
        const double t=k*0.01;
        const auto ref=exact.query(0,1,t);
        CHECK(ref==cached.query(1,0,t));
        if(k==0 || k==400) CHECK(!ref.blocked());
        if(k==200) CHECK(ref.mobile_blocked && !ref.static_blocked);
    }
    CHECK(cached.stats().cache_hits>0);
    CHECK(cached.stats().obstacle_checks<exact.stats().obstacle_checks);
    CHECK(cached.query(0,1,2.0).mobile_blocked); // out-of-order timestamp
    const World moving({{{0,0},{0,1},0.4},{{10,0},{0,1},0.4}},{{{5,2},0.4}});
    Evaluator e2(moving,Method::Exact), c2(moving,Method::CertifiedCache);
    for(int k=0;k<=400;++k) {
        double t=k*0.01;
        CHECK(e2.query(0,1,t)==c2.query(0,1,t));
    }
    CHECK(c2.query(0,1,1.6).static_blocked); // tangent
    CHECK(!c2.query(0,1,4).blocked());
    const World empty({{{0,0},{0,0},0.4},{{1,0},{0,0},0.4}});
    Evaluator c3(empty,Method::CertifiedCache);
    CHECK(!c3.query(0,1,0).blocked()); CHECK(!c3.query(1,0,100).blocked());
    CHECK(c3.stats().cache_hits==1);
    const LossModel loss;
    CHECK(std::abs(loss.received_dbm(20,10,{false,false})+40)<1e-12);
    CHECK(std::abs(loss.received_dbm(20,10,{true,true})+75)<1e-12);
    bool invalid=false;
    try { c3.query(0,0,0); } catch(const std::invalid_argument&) { invalid=true; }
    CHECK(invalid);
    std::cout<<"geometry tests passed\n";
}
