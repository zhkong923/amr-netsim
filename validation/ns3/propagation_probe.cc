// Independent ns-3 reference for the shared log-distance domain (d > 1 m).
// Input: distance in metres, one per line. Output: distance, received dBm.
#include <ns3/core-module.h>
#include <ns3/mobility-module.h>
#include <ns3/propagation-module.h>
#include <cmath>
#include <iomanip>
#include <iostream>

int main() {
    using namespace ns3;
    auto a = CreateObject<ConstantPositionMobilityModel>();
    auto b = CreateObject<ConstantPositionMobilityModel>();
    auto loss = CreateObject<LogDistancePropagationLossModel>();
    loss->SetAttribute("ReferenceDistance", DoubleValue(1.0));
    loss->SetAttribute("ReferenceLoss", DoubleValue(40.0));
    loss->SetAttribute("Exponent", DoubleValue(2.0));
    a->SetPosition(Vector(0,0,0));
    std::cout << std::setprecision(17);
    double d;
    while (std::cin >> d) {
        if (!std::isfinite(d) || d <= 1.0) return 2;
        b->SetPosition(Vector(d,0,0));
        std::cout << d << ',' << loss->CalcRxPower(20.0,a,b) << '\n';
    }
    return std::cin.eof() ? 0 : 2;
}
