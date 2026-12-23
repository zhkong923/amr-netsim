// Controlled 802.11a ad hoc two-source fan-in reference (ns-3.41).
// Matrix loss imposes only the known inter-sender obstruction; no imported
// AMR geometry, packet outcome, or MAC schedule is used.
#include <ns3/core-module.h>
#include <ns3/network-module.h>
#include <ns3/mobility-module.h>
#include <ns3/propagation-module.h>
#include <ns3/wifi-module.h>
#include <array>
#include <iostream>
#include <stdexcept>

using namespace ns3;
namespace {
constexpr unsigned count=200, bytes=256;
constexpr uint16_t protocol=0x88b5;
struct Record {int64_t generated{}, arrival{}; unsigned received{}; bool accepted{};};
std::array<std::array<Record,count>,2> records{};
bool Receive(Ptr<NetDevice>,Ptr<const Packet> packet,uint16_t proto,const Address&) {
    if(proto!=protocol || packet->GetSize()!=bytes) throw std::runtime_error("invalid sink packet");
    uint8_t id[3]; packet->CopyData(id,3);
    unsigned sender=id[0], seq=(unsigned(id[1])<<8)|id[2];
    if(sender>=2 || seq>=count) throw std::runtime_error("invalid packet identity");
    auto& r=records[sender][seq];
    if(r.received++==0) r.arrival=Simulator::Now().GetNanoSeconds();
    return true;
}
// Record the actual first few PHY starts for collision timing diagnosis.
void TxBegin(unsigned source,Ptr<const Packet>,double) {
    static std::array<unsigned,3> n{};
    if(n[source]++<8) std::cerr<<"phy_start,"<<source<<','<<Simulator::Now().GetNanoSeconds()<<'\n';
}
void Send(Ptr<NetDevice> dev,Address dst,unsigned sender,unsigned seq) {
    std::array<uint8_t,bytes> payload{};
    payload[0]=sender; payload[1]=seq>>8; payload[2]=seq&255;
    auto& r=records[sender][seq];
    r.generated=Simulator::Now().GetNanoSeconds();
    r.accepted=dev->Send(Create<Packet>(payload.data(),payload.size()),dst,protocol);
}
}
int main(int argc,char** argv) {
    bool hidden=false,unicast=false,stagger=false;
    unsigned seed=42,periodUs=5000,offsetUs=0,maxAttempts=0;
    CommandLine cmd(__FILE__);
    cmd.AddValue("hidden","65 dB inter-sender excess loss",hidden);
    cmd.AddValue("unicast","Unicast with native ACK/retries",unicast);
    cmd.AddValue("stagger","Offset second transmitter by half a period",stagger);
    cmd.AddValue("offsetUs","Explicit second source offset (microseconds)",offsetUs);
    cmd.AddValue("seed","Independent random seed",seed);
    cmd.AddValue("periodUs","Generation interval in microseconds",periodUs);
    cmd.AddValue("maxAttempts","Max failed short-frame attempts (0: native default)",maxAttempts);
    cmd.Parse(argc,argv);
    if(maxAttempts>17 || seed==0 || (periodUs!=5000 && periodUs!=500) || offsetUs>=periodUs || (offsetUs&&stagger)) return 2;
    if(stagger) offsetUs=periodUs/2;
    RngSeedManager::SetSeed(seed); RngSeedManager::SetRun(1);
    NodeContainer nodes; nodes.Create(3);
    auto positions=CreateObject<ListPositionAllocator>();
    positions->Add(Vector(2,2,0)); positions->Add(Vector(7,10,0)); positions->Add(Vector(12,2,0));
    MobilityHelper mobility; mobility.SetPositionAllocator(positions);
    mobility.SetMobilityModel("ns3::ConstantPositionMobilityModel"); mobility.Install(nodes);
    auto loss=CreateObject<LogDistancePropagationLossModel>();
    loss->SetAttribute("ReferenceDistance",DoubleValue(1));
    loss->SetAttribute("ReferenceLoss",DoubleValue(40));
    loss->SetAttribute("Exponent",DoubleValue(2));
    auto matrix=CreateObject<MatrixPropagationLossModel>();
    matrix->SetAttribute("DefaultLoss",DoubleValue(0));
    if(hidden) matrix->SetLoss(nodes.Get(0)->GetObject<MobilityModel>(),
        nodes.Get(2)->GetObject<MobilityModel>(),65,true);
    loss->SetNext(matrix);
    auto channel=CreateObject<YansWifiChannel>();
    channel->SetPropagationLossModel(loss);
    channel->SetPropagationDelayModel(CreateObject<ConstantSpeedPropagationDelayModel>());
    YansWifiPhyHelper phy; phy.SetChannel(channel);
    phy.Set("TxPowerStart",DoubleValue(20)); phy.Set("TxPowerEnd",DoubleValue(20));
    phy.Set("TxGain",DoubleValue(0)); phy.Set("RxGain",DoubleValue(0));
    phy.Set("RxSensitivity",DoubleValue(-70));
    WifiHelper wifi; wifi.SetStandard(WIFI_STANDARD_80211a);
    Config::SetDefault("ns3::WifiRemoteStationManager::NonUnicastMode",StringValue("OfdmRate6Mbps"));
    wifi.SetRemoteStationManager("ns3::ConstantRateWifiManager","DataMode",StringValue("OfdmRate6Mbps"),
        "ControlMode",StringValue("OfdmRate6Mbps"),"RtsCtsThreshold",UintegerValue(65535));
    if(maxAttempts) Config::SetDefault("ns3::WifiRemoteStationManager::MaxSsrc",UintegerValue(maxAttempts));
    WifiMacHelper mac; mac.SetType("ns3::AdhocWifiMac");
    auto devices=wifi.Install(phy,mac,nodes);
    wifi.AssignStreams(devices,0);
    for(unsigned i=0;i<3;++i) {
        auto dev=DynamicCast<WifiNetDevice>(devices.Get(i));
        if(!dev->GetPhy()->TraceConnectWithoutContext("PhyTxBegin",MakeBoundCallback(&TxBegin,i)))
            throw std::runtime_error("missing PHY transmission trace");
    }
    devices.Get(1)->SetReceiveCallback(MakeCallback(&Receive));
    for(unsigned sender=0;sender<2;++sender) {
        auto dev=devices.Get(sender*2);
        const Address dst=unicast?devices.Get(1)->GetAddress():dev->GetBroadcast();
        for(unsigned seq=0;seq<count;++seq)
            Simulator::Schedule(Seconds(1)+MicroSeconds(seq*periodUs+(sender?offsetUs:0)),
                &Send,dev,dst,sender,seq);
    }
    Simulator::Stop(Seconds(4)); Simulator::Run();
    std::cout<<"source,sequence,generated_ns,accepted,received,duplicates,delay_ns\n";
    for(unsigned i=0;i<2;++i) for(unsigned j=0;j<count;++j) {
        auto r=records[i][j];
        std::cout<<i*2<<','<<j<<','<<r.generated<<','<<r.accepted<<','<<(r.received>0)<<','
            <<(r.received?r.received-1:0)<<',';
        if(r.received) std::cout<<r.arrival-r.generated;
        std::cout<<'\n';
    }
    Simulator::Destroy();
}
