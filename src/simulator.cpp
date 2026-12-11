#include "amr/simulator.hpp"

#include <cmath>
#include <limits>
#include <stdexcept>
#include <utility>

namespace amr {

double seconds(Tick time) noexcept {
    return static_cast<double>(time)/nanoseconds_per_second;
}

Tick duration_ticks(long double value) {
    const long double ticks = std::ceil(value*nanoseconds_per_second);
    // 2^63 is exactly representable even where long double equals double.
    if (!std::isfinite(ticks) || value<0 || ticks>=std::ldexp(1.0L,63))
        throw std::invalid_argument("invalid or overflowing duration");
    return static_cast<Tick>(ticks);
}

Tick checked_add(Tick a, Tick b) {
    if (a<0 || b<0 || b>std::numeric_limits<Tick>::max()-a)
        throw std::overflow_error("invalid event time");
    return a+b;
}

void Simulator::schedule_at(Tick time, Action action) {
    if (time<now_ || !action) throw std::invalid_argument("invalid event");
    if (sequence_==std::numeric_limits<std::uint64_t>::max())
        throw std::overflow_error("event sequence exhausted");
    events_.push({time,sequence_++,std::move(action)});
}

void Simulator::schedule_after(Tick delay, Action action) {
    schedule_at(checked_add(now_,delay),std::move(action));
}

void Simulator::run_until(Tick end) {
    if (running_ || end<now_) throw std::invalid_argument("invalid run horizon");
    running_=true;
    try {
        while (!events_.empty() && events_.top().time<=end) {
            Event event=events_.top();
            events_.pop();
            now_=event.time;
            ++executed_;
            event.action();
        }
        now_=end;
        running_=false;
    } catch (...) {
        running_=false;
        throw;
    }
}

} // namespace amr
