// Optional ns-3 3.41 control experiment, not an AMR geometry implementation.
// Isolated 802.11a ad-hoc packets, same distance/nominal path attenuation.
// No IP/ARP traffic. ReferenceLoss is varied to IMPOSE known excess loss.
#include <ns3/core-module.h>
#include <ns3/network-module.h>
#include <ns3/mobility-module.h>
#include <ns3/propagation-module.h>
#include <ns3/wifi-module.h>
#include <array>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <stdexcept>

using namespace ns3;
namespace {
constexpr unsigned count=10;
constexpr uint32_t bytes=256;
constexpr uint16_t protocol=0x88b5; // local experimental EtherType
std::array<int64_t,count> arrival{};
std::array<int64_t,count> generated{};
std::array<unsigned,count> deliveries{};
bool Receive(Ptr<NetDevice>,Ptr<const Packet> p,uint16_t proto,const Address&) {
    if(proto!=protocol || p->GetSize()!=bytes) throw std::runtime_error("unexpected packet");
    uint8_t id=255;
    p->CopyData(&id,1);
    if(id>=count) throw std::runtime_error("invalid packet ID");
    if(deliveries[id]++==0) arrival[id]=Simulator::Now().GetNanoSeconds();
    return true;
}
void Send(Ptr<NetDevice> dev,Address dst,unsigned seq) {
    std::array<uint8_t,bytes> data{};
    data[0]=static_cast<uint8_t>(seq);
    generated[seq]=Simulator::Now().GetNanoSeconds();
    if(!dev->Send(Create<Packet>(data.data(),data.size()),dst,protocol))
        throw std::runtime_error("NetDevice rejected offered packet");
}
void SetLoss(Ptr<LogDistancePropagationLossModel> loss,double extra) {
    loss->SetAttribute("ReferenceLoss",DoubleValue(40+extra));
}
}
int main(int argc,char** argv) {
    double distance=10, extra=0;
    bool crossing=false,unicast=false;
    uint32_t seed=42;
    CommandLine cmd(__FILE__);
    cmd.AddValue("distance","Endpoint separation (metres)",distance);
    cmd.AddValue("extra","Imposed excess loss (dB)",extra);
    cmd.AddValue("crossing","Impose loss only during blocked window",crossing);
    cmd.AddValue("unicast","Enable normal Wi-Fi unicast ACK/retry",unicast);
    cmd.AddValue("seed","Independent ns-3 RNG seed",seed);
    cmd.Parse(argc,argv);
    if(!std::isfinite(distance)||distance<=1||!std::isfinite(extra)||extra<0||seed==0) return 2;
    RngSeedManager::SetSeed(seed);
    RngSeedManager::SetRun(1);
    NodeContainer nodes;
    nodes.Create(2);
    MobilityHelper mobility;
    auto positions=CreateObject<ListPositionAllocator>();
    positions->Add(Vector(0,0,0));
    positions->Add(Vector(distance,0,0));
    mobility.SetPositionAllocator(positions);
    mobility.SetMobilityModel("ns3::ConstantPositionMobilityModel");
    mobility.Install(nodes);
    auto loss=CreateObject<LogDistancePropagationLossModel>();
    loss->SetAttribute("ReferenceDistance",DoubleValue(1));
    loss->SetAttribute("Exponent",DoubleValue(2));
    SetLoss(loss,crossing?0:extra);
    auto channel=CreateObject<YansWifiChannel>();
    channel->SetPropagationLossModel(loss);
    channel->SetPropagationDelayModel(CreateObject<ConstantSpeedPropagationDelayModel>());
    YansWifiPhyHelper phy;
    phy.SetChannel(channel);
    phy.Set("TxPowerStart",DoubleValue(20));
    phy.Set("TxPowerEnd",DoubleValue(20));
    phy.Set("TxGain",DoubleValue(0));
    phy.Set("RxGain",DoubleValue(0));
    phy.Set("RxSensitivity",DoubleValue(-70));
    WifiHelper wifi;
    wifi.SetStandard(WIFI_STANDARD_80211a);
    Config::SetDefault("ns3::WifiRemoteStationManager::NonUnicastMode",StringValue("OfdmRate6Mbps"));
    wifi.SetRemoteStationManager("ns3::ConstantRateWifiManager",
        "DataMode",StringValue("OfdmRate6Mbps"),"ControlMode",StringValue("OfdmRate6Mbps"));
    WifiMacHelper mac;
    mac.SetType("ns3::AdhocWifiMac");
    auto devices=wifi.Install(phy,mac,nodes);
    devices.Get(1)->SetReceiveCallback(MakeCallback(&Receive));
    if(crossing) {
        // AMR moving disc crosses y=5 at 2s; radius .4m, speed 1.5m/s.
        // This known schedule is imposed, not computed from ns-3 geometry.
        Simulator::Schedule(Seconds(2.0-.4/1.5),&SetLoss,loss,extra);
        Simulator::Schedule(Seconds(2.0+.4/1.5),&SetLoss,loss,0.0);
    }
    const Address dst=unicast?devices.Get(1)->GetAddress():devices.Get(0)->GetBroadcast();
    for(unsigned i=0;i<count;++i)
        Simulator::Schedule(Seconds(1)+MilliSeconds(200*i),&Send,devices.Get(0),dst,i);
    Simulator::Stop(Seconds(4.2));
    Simulator::Run();
    std::cout<<"sequence,received,duplicates,delay_ns\n";
    for(unsigned i=0;i<count;++i) {
        std::cout<<i<<','<<(deliveries[i]>0)<<','<<(deliveries[i]?deliveries[i]-1:0)<<',';
        if(deliveries[i]) std::cout<<arrival[i]-generated[i];
        std::cout<<'\n';
    }
    Simulator::Destroy();
}
