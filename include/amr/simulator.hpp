#pragma once

#include <cstddef>
#include <cstdint>
#include <functional>
#include <queue>
#include <vector>

namespace amr {

// Integer nanoseconds avoid ambiguous ordering caused by floating-point time.
using Tick = std::int64_t;
constexpr Tick nanoseconds_per_second = 1000000000;
double seconds(Tick time) noexcept;
Tick duration_ticks(long double seconds);
Tick checked_add(Tick a, Tick b);

class Simulator {
public:
    using Action = std::function<void()>;
    Simulator() = default;
    Simulator(const Simulator&) = delete;
    Simulator& operator=(const Simulator&) = delete;
    Tick now() const noexcept { return now_; }
    std::size_t pending() const noexcept { return events_.size(); }
    std::uint64_t executed() const noexcept { return executed_; }

    // Same-time events execute in insertion order, including events created
    // by a callback. Events in the past and nested run_until are errors.
    void schedule_at(Tick time, Action action);
    void schedule_after(Tick delay, Action action);
    void run_until(Tick inclusive_end);

private:
    struct Event {
        Tick time;
        std::uint64_t sequence;
        Action action;
    };
    struct Later {
        bool operator()(const Event& a, const Event& b) const noexcept {
            return a.time != b.time ? a.time > b.time : a.sequence > b.sequence;
        }
    };
    std::priority_queue<Event, std::vector<Event>, Later> events_;
    Tick now_{};
    std::uint64_t sequence_{}, executed_{};
    bool running_{};
};

} // namespace amr
